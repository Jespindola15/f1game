import { clamp } from './track.js'
import { mass, lockAt, wearGrip } from './physics.js'
const base = 3.52
// Trazada de mínima curvatura: relaja la segunda derivada de la posición,
// primero con nodos separados y después con la malla completa.
// Ganancias del seguimiento; se obtienen buscando la vuelta limpia más rápida en los cuatro trazados.
export const tune = { ff: 0.171, look: 0.042, head: 0.32, lat: 0.24, range: 0.68, slow: 0.058, a0: 19, a1: 0.0056, b: 0.96, us: 0.000063 }
export function racingLine(road, skill = 1) {
  const n = Math.round(road.raw / 6), ds = road.raw / n
  const node = Array.from({ length: n }, (_, i) => {
    const p = road.sample(i * ds)
    const L = road.sample(i * ds, -0.1), R = road.sample(i * ds, 0.1)
    return { x: p.x, z: p.z, cx: Math.cos(p.h), cz: Math.sin(p.h), lo: -Math.min(L.width, L.wall - 2) + 1.35, hi: Math.min(R.width, R.wall - 2) - 1.35, k: p.k }
  })
  const d = new Float64Array(n), at = (i) => ((i % n) + n) % n
  // Los anchos medidos tienen saltos: se toma el menor del entorno y se suaviza.
  for (const key of ['lo', 'hi']) {
    const pick = key === 'lo' ? Math.max : Math.min, raw = node.map((p) => (key === 'lo' ? Math.min(-0.6, p.lo) : Math.max(0.6, p.hi)))
    const tight = raw.map((_, i) => pick(...[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((j) => raw[at(i + j)])))
    node.forEach((p, i) => { p[key] = [-4, -3, -2, -1, 0, 1, 2, 3, 4].reduce((q, j) => q + tight[at(i + j)], 0) / 9 })
  }
  const px = (i) => node[i].x + node[i].cx * d[i], pz = (i) => node[i].z + node[i].cz * d[i]
  for (const stride of [12, 6, 3, 2, 1])
    for (let pass = 0; pass < (stride > 2 ? 60 : 24); pass++)
      for (let i = 0; i < n; i++) {
        const a = at(i - stride), b = at(i + stride), c = at(i - 2 * stride), e = at(i + 2 * stride), q = node[i]
        const tx = (4 * (px(a) + px(b)) - px(c) - px(e)) / 6, tz = (4 * (pz(a) + pz(b)) - pz(c) - pz(e)) / 6
        d[i] += 0.6 * (clamp((tx - q.x) * q.cx + (tz - q.z) * q.cz, q.lo, q.hi) - d[i])
      }
  const smooth = (src) => { const out = new Float64Array(n); for (let i = 0; i < n; i++) out[i] = (src[at(i - 1)] + 2 * src[i] + src[at(i + 1)]) / 4; return out }
  let line = smooth(smooth(d))
  const k = new Float64Array(n), slope = new Float64Array(n), v = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    const a = at(i - 2), b = at(i + 2), P = (j) => [node[j].x + node[j].cx * line[j], node[j].z + node[j].cz * line[j]]
    const [ax, az] = P(a), [bx, bz] = P(i), [cx, cz] = P(b)
    const u = [bx - ax, bz - az], w = [cx - bx, cz - bz], cross = u[0] * w[1] - u[1] * w[0]
    k[i] = (2 * cross) / (Math.hypot(...u) * Math.hypot(...w) * Math.hypot(cx - ax, cz - az) || 1)
    slope[i] = (line[b] - line[a]) / (4 * ds)
  }
  // Lateral disponible medida en la pista de derrape: a0 + a1·u².
  const kk = smooth(k), a0 = tune.a0 * skill, a1 = tune.a1 * skill
  for (let i = 0; i < n; i++) v[i] = Math.min(98, Math.sqrt(a0 / Math.max(1e-4, Math.abs(kk[i]) - a1)))
  for (let lap = 0; lap < 2; lap++)
    for (let i = n - 1; i >= 0; i--) {
      const next = v[at(i + 1)], lat = next * next * Math.abs(kk[i]), room = Math.sqrt(Math.max(0.12, 1 - (lat / (a0 + a1 * next * next)) ** 2)),
        brake = (a0 + a1 * next * next) * tune.b * room + (next * next) / mass
      v[i] = Math.min(v[i], Math.sqrt(next * next + 2 * brake * ds))
    }
  const mix = (a, s) => { const f = (((s % road.raw) + road.raw) % road.raw) / ds, i = Math.floor(f) % n, t = f - Math.floor(f); return a[i] + (a[at(i + 1)] - a[i]) * t }
  return { d: (s) => mix(line, s), k: (s) => mix(kk, s), slope: (s) => mix(slope, s), v: (s) => mix(v, s), ds, n }
}

// Carácter de cada piloto. aggr: cuánto arriesga al pasar y defender. calm: cuánto tarda en equivocarse.
export const traits = (seed) => {
  const r = (n) => { const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x) }
  return { aggr: 0.25 + 0.75 * r(1), calm: 0.35 + 0.65 * r(2), start: r(3) }
}
const SIDE = 2.3, LONG = 5.7 // ancho y largo de un auto con su margen
export function driver(line, { skill = 0.97, seed = 1, character = traits(seed) } = {}) {
  const { aggr, calm } = character
  let goal = 0, lane = 0, next = 0, noise = seed * 1.7, stuck = 0, backing = 0, slip = 25 + 40 * calm, error = 0, flaw = 0, held = 0, side = 0, quit = 0
  const input = { gas: 0, brake: 0, turn: 0, ers: 0, drs: 0, assist: true, reverse: false }
  const near = []
  function think(c, cars, road, dt) {
    noise += dt; held += dt
    const u = Math.max(0, c.u), here = road.sample(c.s, c.d), dmg = c.damage, pace = think.skill
    const wrapGap = (g) => g - Math.round(g / road.raw) * road.raw
    let limit = line.v(c.s + u * 0.06) * (pace + 0.006 * Math.sin(noise * 0.37))
    // Con el auto roto va más despacio; sin una rueda se corre y abandona.
    const broken = dmg.w0 >= 1 || dmg.w1 >= 1 || dmg.w2 >= 1 || dmg.w3 >= 1 || dmg.engine > 0.95
    limit *= 1 - (0.08 + 0.17 * Math.min(1, u / 70)) * Math.max(dmg.front, dmg.rear) - 0.05 * (dmg.front + dmg.rear) - 6 * Math.abs(dmg.steer)
    // Gomas frías y pelotón apretado: la primera vuelta se corre con más cuidado.
    if (c.s < 2600 && !c.warm) limit *= 0.9 + 0.1 * clamp(c.s / 2600, 0, 1)
    // Con agua o goma gastada baja el ritmo en la misma proporción que el agarre.
    const rub = wearGrip(c.wheels.reduce((a, w) => a + w.wear, 0) / 4)
    limit *= Math.sqrt((c.hold ?? 1) * rub)
    // Con lisas en el agua no se corre: se vuelve despacio a boxes. También con la goma justa en mucha agua.
    if (c.hold < 0.8) { const thin = clamp((0.8 - c.hold) / 0.4, 0, 1); limit = Math.min(limit * (1 - 0.2 * thin), 88 - 42 * thin) }
    if (c.yield) limit *= 0.95

    // ---- Lectura del tránsito ----
    near.length = 0
    let ahead = null, gapA = 999, behind = null, gapB = 999, boxL = -99, boxR = 99
    for (const o of cars) {
      if (o === c || o.out) continue
      const g = wrapGap(o.s - c.s)
      if (g < -45 || g > (o.u < u - 25 ? 320 : 130)) continue
      near.push(o); o._g = g; o._o = o.d - line.d(o.s)
      const q = o.d - c.d
      if (g > 3 && g < gapA && (Math.abs(q) < 3.2 || g > 25)) { gapA = g; ahead = o }
      if (g < -3 && -g < gapB) { gapB = -g; behind = o }
      // Pared virtual: nunca se cierra sobre alguien que está a la par.
      if (Math.abs(g) < LONG + Math.abs(o.u - u) * 0.25) { if (q < 0) boxL = Math.max(boxL, o.d + SIDE + 0.35); else boxR = Math.min(boxR, o.d - SIDE - 0.35) }
    }
    const opening = c.s < 1100 && !c.warm ? 1 : 0

    // ---- Elección de carril, diez veces por segundo ----
    if ((next -= dt) <= 0) {
      next = 0.1
      // Próxima curva: sentido y distancia.
      let turn = 0, until = 999
      for (let m = 0; m < 260; m += 12) if (Math.abs(line.k(c.s + m)) > 0.006) { turn = Math.sign(line.k(c.s + m)); until = m; break }
      const free = line.v(c.s + 20) * pace, width = road.sample(c.s + 25 + u * 0.3).width - 1.15
      let best = Infinity, pick = goal
      const now = line.d(c.s + 20)
      for (const off of c.still && !near.some((o) => o._g > 0 && o._g < 140 && o.u < 14) ? [0] : [0, -2.7, 2.7, -5.2, 5.2, goal]) {
        const at = clamp(now + off, -width, width), lanes = at - now
        // Salirse de la trazada cuesta, y más en plena curva.
        let cost = 0.16 * Math.abs(lanes) * (until < 40 ? 2.2 : 1) + 0.3 * Math.abs(lanes - goal) * (held < 1.2 ? 2 : 1)
        for (const o of near) {
          const g = o._g, closing = Math.max(u, Math.min(free, u + 9)) - o.u, // Se comparan desvíos respecto de la trazada: valen en cualquier punto donde se encuentren.
            there = line.d(o.s), mine = clamp(there + lanes, -width, width) - there, od = o._o, clear = Math.abs(mine - od)
          if (g > 0) {
            const time = (g - LONG) / Math.max(0.5, closing)
            if (time > 4.2 - 1.2 * (o.u > 15) && g > 22) continue
            if (clear < SIDE) cost += (1 - clear / SIDE) * (2.4 + 1.5 * aggr) * (1.6 - Math.min(1.4, time * 0.35)) + (o.u < 12 ? 5 : 0)
            // Por adentro en la frenada se pasa; por afuera hay que sobrar.
            else if (clear < 4.4 && until < 160 && turn) cost += Math.sign(mine - od) === turn ? -0.5 - 0.6 * aggr : 0.35 * (1 - aggr)
          } else if (g > -LONG - 9 && clear < SIDE && o.u > u - 1) cost += 1.5 * (1 - clear / SIDE) * (g > -LONG - 3 ? 2.5 : 1) * (1.2 - 0.6 * aggr)
        }
        if (at < boxL - 0.1 || at > boxR + 0.1) cost += 4
        // Defensa: un solo movimiento hacia adentro si lo vienen cazando en la recta.
        if (behind && gapB < 16 && behind.u > u + 0.5 && until > 60 && until < 260 && Math.abs(behind.d - c.d) < 3 && (!side || side === turn)) { if (Math.sign(lanes) === turn && Math.abs(lanes) < 4) cost -= 1.1 * aggr }
        if (cost < best) { best = cost; pick = lanes }
      }
      if (Math.abs(pick - goal) > 0.6) { held = 0; side = Math.sign(pick) }
      if (until < 30) side = 0
      goal = c.toPit ? c.toPit * (width - 0.6) - line.d(c.s + 20) : c.yield ? (now > 0 ? -2.7 : 2.7) : pick
    }
    // En plena frenada el auto no admite cambios bruscos de línea.
    const agile = 3.4 - 2.3 * input.brake
    lane += clamp(goal - lane, -dt * agile, dt * agile)

    // ---- Velocidad según lo que tenga adelante ----
    let fight = false
    for (const o of near) {
      const g = o._g; if (g < 2.5) continue
      const od = o.d, overlap = Math.abs(od - c.d) < SIDE - 0.25, joining = Math.abs(o._o - (g > 40 ? goal : lane)) < SIDE - 0.2
      if (g > 60 ? !(overlap && joining) || o.u > u - 12 : !overlap && !(joining && g < 14)) continue
      const room = g - LONG - 0.4 - u * (0.022 - 0.014 * aggr) - 1.2 - opening * u * 0.075
      // Cuenta con que el de adelante sigue frenando como viene.
      const pace_ = Math.max(0, o.u + Math.min(0, o.ax || 0) * 0.2)
      limit = Math.min(limit, pace_ + (room > 0 ? Math.sqrt(2 * (overlap ? 11 : 8) * room) : room * 2.4))
      if (g < 26) { fight = true; limit *= 0.994 }
    }
    // Presión: un error cada tanto, más seguido cuanto menos frío es y con alguien encima.
    if ((slip -= dt * (gapB < 14 ? 2.2 : 1) * (opening ? 0.3 : 1)) < 0) { slip = 18 + 70 * calm * (0.6 + 0.4 * Math.sin(noise * 9)); error = 0.7 + 0.8 * (1 - calm); flaw = Math.sin(noise * 31) > 0 ? 1.02 : 0.94 }
    if (error > 0) { error -= dt; limit *= flaw }

    if (broken) { if (!quit) quit = 1; limit = Math.min(limit, quit > 9 ? 0 : 20); quit += dt; lane = goal = clamp((c.d >= 0 ? 1 : -1) * (here.width + 2.2) - line.d(c.s), -14, 14) }
    const look = c.s + u * tune.look + 1.5, future = c.s + u * tune.ff + 1
    const edge = road.sample(look).width + (broken ? 3 : -1.15)
    let dref = line.d(look) + lane
    if (!broken) { if (boxL > -99) dref = Math.max(dref, Math.min(boxL, c.d + 2)); if (boxR < 99) dref = Math.min(dref, Math.max(boxR, c.d - 2)) }
    dref = clamp(dref, -edge, edge)
    const off = dref - line.d(look), kl = line.k(future), k = kl / Math.max(0.6, 1 - kl * off)
    // El carril de adentro dobla más cerrado y el de afuera más abierto.
    if (Math.abs(off) > 0.5) limit *= Math.min(1.01, Math.sqrt(Math.max(0.5, 1 - line.k(c.s + u * 0.4) * off))) * (1 - 0.02 * Math.min(4, Math.abs(off)))
    const steer = Math.atan(base * k * (1 + u * u * tune.us)) + tune.head * (line.slope(look) + clamp(goal - lane, -1, 1) * 0.008 - c.e - Math.atan2(c.v, Math.max(8, u))) + clamp(((dref - c.d) * tune.lat) / (7 + u * tune.range), -0.16, 0.16)
    input.turn = clamp(steer / lockAt(u), -1, 1)
    limit *= 1 - clamp((Math.abs(dref - c.d) - 1.1) * tune.slow * 0.8, 0, 0.22)
    if (c.cap !== undefined) limit = Math.min(limit, c.cap)
    const err = limit - u
    input.gas = clamp(err * 0.5 + 0.12, 0, 1)
    input.brake = err < -0.7 ? clamp(-err * 0.24, 0, 1) : 0
    const straight = Math.abs(line.k(c.s + u * 0.5)) < 0.003 && Math.abs(here.k) < 0.003
    // La batería se guarda para pelear; si está llena, se gasta en la recta.
    input.ers = err > 3 && straight && !c.still && (c.over ? c.ers > 4 : fight || gapA < 30 || gapB < 14 ? c.ers > 6 : c.ers > 55)
    input.drs = err > -0.5 && Math.abs(goal - lane) < 0.5 && u > 40 && road.zone?.(c.s) !== false && Math.abs(here.k) < 0.002 && Math.abs(line.k(c.s + u * 0.8)) < 0.004
    // En la grava cuesta arrancar: sólo retrocede si de verdad tiene algo adelante.
    const boxed = Math.abs(c.d) > here.wall - 2.4 || Math.abs(c.e) > 1.2 || near.some((o) => o._g > 0 && o._g < 7 && Math.abs(o.d - c.d) < 2.4)
    if (here.surface !== 'asphalt' && u < 12) input.gas = Math.min(input.gas, 0.6)
    stuck = u < 2.2 && limit > 5 ? stuck + dt : 0
    if (stuck > (boxed ? 1.6 : 6)) { backing = 1.5; stuck = 0 }
    if (backing > 0) { backing -= dt; input.reverse = true; input.gas = input.brake = 0; input.turn = -Math.sign(line.slope(c.s) - c.e) * 0.8 } else input.reverse = false
    if (quit > 9) { input.gas = 0; input.brake = 1; input.reverse = false }
    think.retired = quit > 14
    return input
  }
  think.skill = skill; think.character = character; think.retired = false
  return think
}
