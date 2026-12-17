import { packCar, validCar, KINDS } from './protocol.js'
const DELAY = 120, MOST = 400
// Muestra a los demás un poco en el pasado para tener siempre dos estados entre los que
// interpolar. El retraso se ajusta solo a lo que tardan en llegar los paquetes.
export function remoteCar(car, raw) {
  const buf = []
  let delay = DELAY, want = DELAY
  return {
    push(t, a, now = t) {
      if (!Number.isFinite(t) || t > now + 2000 || !validCar(a) || (buf.length && t <= buf.at(-1).t)) return
      // Sube enseguida con un paquete lento y baja de a poco.
      const need = Math.min(MOST, Math.max(DELAY, now - t + 65)); want = need > want ? need : want + (need - want) * 0.01
      buf.push({ t, a }); if (buf.length > 16) buf.shift()
    },
    get delay() { return delay },
    stale: (now) => !buf.length || now - buf.at(-1).t > 3000,
    apply(now, dt) {
      if (!buf.length) return
      delay += Math.max(-dt * 60, Math.min(dt * 150, want - delay))
      const t = now - delay
      while (buf.length > 2 && buf[1].t <= t) buf.shift()
      const A = buf[0], B = buf[1] || A, span = B.t - A.t
      const f = span ? Math.max(0, (t - A.t) / span) : 0, g = Math.min(f, 1), late = Math.min(0.25, Math.max(0, t - B.t) / 1000)
      const mix = (i) => A.a[i] + (B.a[i] - A.a[i]) * g, u = mix(3)
      car.s = mix(0) + u * late; car.d = mix(1); car.e = mix(2); car.u = u; car.v = mix(4); car.r = mix(5); car.steer = mix(6)
      car.gear = B.a[7]; car.rpm = mix(8); car.drs = !!B.a[9]; const q = car.damage; q.wl = B.a[10]; q.wr = B.a[11]; q.front = (q.wl + q.wr) / 2; q.rear = B.a[12]; q.left = q.right = B.a[14]; car.out = !!(B.a[13] & 16); car.compound = KINDS[B.a[15] & 7] || 'medium'; car.limiter = B.a[15] & 8 ? 22 : 0; car.jack = B.a[15] & 16 ? 1 : 0; for (let i = 0; i < 4; i++) q['w' + i] = B.a[13] & (1 << i) ? 1 : 0
      car.wheels.forEach((w, i) => { w.angle = i < 2 ? car.steer : 0; w.omega = Math.max(0, u) / 0.355; w.spin += w.omega * dt; w.load = 4500; w.travel = 0.01 })
    },
  }
}
// Une una sesión de carrera con una sala: cada uno simula su auto y el anfitrión también la IA.
export function linkRace(room, session, transport) {
  const links = new Map()
  for (const e of session.entries) if (e.remote) { const r = remoteCar(e.car, session.road.raw); links.set(e.id, r); e.sync = (dt) => r.apply(transport.now(), dt) }
  let next = 0, told = 0, count = 0, outbox = []
  const heard = new Map(), MOST_HIT = 45
  // Golpes recibidos: el que avisa tiene que ser dueño del auto que chocó y estar cerca. Cada aviso vale una vez.
  function blows(m) {
    for (const a of m.b.slice(0, 12)) {
      if (!Array.isArray(a) || a.length !== 8 || ![0, 3, 4, 5, 6, 7].every((i) => Number.isFinite(a[i]))) continue
      const [n, by, to, q, w, z, x, dv] = a; if (n <= (heard.get(m.from) ?? -1)) continue
      heard.set(m.from, n)
      if (by !== m.from && !(String(by).startsWith('ai') && m.from === room.state.host)) continue
      const e = session.entries.find((k) => k.id === to), o = session.entries.find((k) => k.id === by); if (!e || !o || e.remote || !o.remote) continue
      let gap = o.car.s - e.car.s; gap -= Math.round(gap / session.road.raw) * session.road.raw
      const force = Math.hypot(q, w) / 802; if (Math.abs(gap) > 45 || force > MOST_HIT || Math.abs(z) > 3.5 || Math.abs(x) > 2) continue
      session.blows.push({ e, o, k: { q, w, z, x, dv: Math.min(Math.max(0, dv), force + 1) } })
    }
  }
  const off = room.on((type, m) => {
    if (type === 'snap') for (const [id, a] of Object.entries(m.cars || {})) if (id === m.from || (id.startsWith('ai') && m.from === room.state.host)) links.get(id)?.push(m.at, a, transport.now())
    if (type === 'snap' && Array.isArray(m.b)) blows(m)
    if (type === 'snap' && m.rc !== undefined && m.from === room.state.host) session.race?.remote(m.rc)
    // Tiempos y vueltas de la clasificación: cada uno informa los de sus autos.
    if (type === 'snap' && m.q && session.quali) for (const [id, a] of Object.entries(m.q)) if ((id === m.from || (id.startsWith('ai') && m.from === room.state.host)) && Array.isArray(a) && a.every(Number.isFinite) && a[0] >= 0 && a[0] < 900) session.quali.mark(id, a[0], Math.min(9, Math.max(0, a[1])), !!a[2])
    if (type === 'left') { const e = session.entries.find((x) => x.id === m.id); if (e) e.out = true }
  })
  return {
    update() {
      const now = transport.now()
      if (now < next) return
      next = now + 50
      const cars = {}, Q = session.quali; let q
      if (Q && now > told) { told = now + 700; q = {}; for (const e of session.entries) if (!e.remote) q[e.id] = [Math.round((Q.times[e.id] || 0) * 1000) / 1000, Q.laps[e.id] || 0, Q.done[e.id] ? 1 : 0] }
      for (const e of session.entries) if (!e.remote) cars[e.human ? room.me().id : e.id] = packCar(e.car)
      // Cada golpe viaja en cuatro envíos seguidos por si alguno se pierde.
      for (const k of session.sent.values()) outbox.push({ left: 4, a: [++count, k.by, k.to, Math.round(k.q), Math.round(k.w), Math.round(k.z * 100) / 100, Math.round(k.x * 100) / 100, Math.round(k.dv * 100) / 100] })
      session.sent.clear(); outbox = outbox.filter((k) => k.left-- > 0).slice(-12)
      room.snap({ at: now, cars, ...(outbox.length ? { b: outbox.map((k) => k.a) } : {}), ...(q ? { q } : {}), ...(room.isHost() ? { rc: session.race?.pack() ?? null } : {}) })
    },
    stop: off,
  }
}
