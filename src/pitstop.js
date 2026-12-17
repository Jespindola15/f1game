import { clamp } from './clamp.js'
import { lockAt, compounds } from './physics.js'
const base = 3.52
// Maneja el auto por la calle de boxes: entra, respeta el límite, para en su lugar, espera el cambio
// y sale cuando no viene nadie. Lo usan la IA y la asistencia de boxes del jugador.
export const boxOf = (road, e) => road.pit.boxes[(e.box ?? e.team) % road.pit.boxes.length]
export function inLane(road, c) { const P = road.pit, q = P?.at(c.s); if (!q || c.d * P.side <= 0) return null; const p = road.sample(c.s, c.d); return Math.abs(c.d) > p.width + 0.9 && (p.lane || Math.abs(c.d) > q.d - 1.9) ? q : null }
export function steerTo(c, road, dref, slope) {
  const k = road.sample(c.s + 2).k, q = k / Math.max(0.45, 1 - k * c.d), aim = slope + clamp((dref - c.d) * (c.u > 30 ? 0.045 : 0.12), -Math.min(0.3, 6 / Math.max(8, c.u)), Math.min(0.3, 6 / Math.max(8, c.u)))
  return clamp((Math.atan(base * q) + 1.15 * (aim - c.e - Math.atan2(c.v, Math.max(8, c.u)) * 0.6)) / lockAt(c.u), -1, 1)
}
const held = { gas: 0, brake: 1, turn: 0, assist: true }
// traffic: autos que pueden estar en la calle. Devuelve los mandos, o null si el auto no está en boxes.
export function pitControl(e, road, traffic, events, random, now) {
  const P = road.pit, c = e.car, p = e.pit, s = P.local(c.s), B = boxOf(road, e), side = P.side
  p.s0 ??= s; p.d0 ??= c.d; p.slow = c.u < 1.2 && !p.stopped ? (p.slow || 0) + 1 : 0
  const path = (x) => {
    const lane = P.at(x); if (!lane) return p.d0
    // Del carril rápido al lugar del equipo y de vuelta.
    const into = p.stop && !p.done ? clamp((x - (B.s - 21)) / 14, 0, 1) : 0, out = p.done && p.stopped ? clamp((B.s + 17 - x) / 14, 0, 1) : 0, f = Math.max(into, out), w = f * f * (3 - 2 * f)
    // Se arrima desde donde venía, sin volantazos.
    const k = clamp((x - Math.max(p.s0, P.from - 60)) / 78, 0, 1), g = k * k * (3 - 2 * k), to = side * (lane.d + (P.box - lane.d) * w)
    return g < 1 ? p.d0 + (to - p.d0) * g : to
  }
  const L = clamp(3 + c.u * 0.32, 3, 16), ahead = path(s + L), slope = clamp((path(s + L + 1.5) - path(s + L - 1.5)) / 3, -0.5, 0.5)
  let v = s < P.lo - 4 ? Math.min(62, Math.sqrt(P.limit ** 2 + 2 * 14 * Math.max(0, P.lo - 4 - s))) : s <= P.hi ? P.limit - 0.25 : 99
  c.limiter = s >= P.lo - 5 && s <= P.hi ? P.limit - 0.1 : 0
  // En las curvas de acceso manda el agarre disponible.
  const bend = Math.abs(road.sample(c.s + c.u * 0.4).k) / Math.max(0.4, 1 - road.sample(c.s + c.u * 0.4).k * c.d); v = Math.min(v, Math.sqrt(12 * (c.hold || 1) / Math.max(0.0012, bend)))
  // Si llega desde el otro lado de la pista, cruza más despacio.
  const far = Math.abs((P.at(Math.max(s, P.from + 60))?.d ?? 0) * side - p.d0); if (s < Math.max(p.s0, P.from - 60) + 80 && far > 9) v = Math.min(v, Math.max(17, 66 - far * 2.6))
  for (const o of traffic) { if (o === c || o.out) continue; const g = P.local(o.s) - s; if (g > 0.5 && g < 75 && Math.abs(o.d - c.d) < (s < P.lo ? 3.4 : 2.1)) v = Math.min(v, Math.max(0, o.u + Math.sqrt(Math.max(0, 2 * 5 * (g - 8))) - 0.4)) }
  if (p.stop && !p.done) {
    const left = B.s - s
    if (!p.stopped && left < 0.45 && left > -3.5) { p.stopped = true; p.at = now; c.s += left; c.d = B.d; c.e = 0; plan(e, random); events.push({ type: 'box', entry: e }) }
    if (p.stopped) {
      Object.assign(c, { u: 0, v: 0, r: 0, limiter: 0 }); c.jack = Math.min(1, (c.jack || 0) + 0.04); p.t = now - p.at
      if (p.t >= p.hold && !p.worked) { p.worked = true; work(e); c.jack = 0.99 }
      if (p.t >= p.hold + p.need) {
        // Salida segura: espera si se acerca alguien por el carril rápido.
        const busy = traffic.some((o) => { if (o === c || o.out) return false; const g = s - P.local(o.s); return Math.sign(o.d) === side && Math.abs(Math.abs(o.d) - P.fast) < 1.8 && g > -6 && g < 24 && o.u > 2 })
        if (!busy) { p.done = true; c.jack = 0; e.stops++; events.push({ type: 'released', entry: e, time: p.need }) }
      }
      if (!p.done) return { ...held, freeze: true }
    } else v = Math.min(v, Math.sqrt(2 * 7 * Math.max(0.02, left)) + 0.35)
  }
  // Si quedó trabado contra un muro, los mecánicos lo acomodan.
  if (p.slow > 240 && !traffic.some((o) => Math.abs(P.local(o.s) - s) < 7)) { const to = path(s); c.d += clamp(to - c.d, -1, 1) * 0.02; c.e += (slope - c.e) * 0.04; if (p.slow > 480) c.s += 0.02 }
  const err = v - c.u
  return { gas: clamp(err * 0.45 + 0.1, 0, 1), brake: err < -0.5 ? clamp(-err * 0.22, 0, 1) : 0, turn: steerTo(c, road, ahead, slope), ers: 0, drs: 0, assist: true }
}
// Cuánto dura la detención: primero la penalización y después el trabajo.
function plan(e, random) {
  const p = e.pit, c = e.car, wing = e.fixWing !== false && Math.max(c.damage.wl, c.damage.wr) > 0.12
  p.hold = 0; for (const q of e.pens) if (!q.done && (q.type === 'time' || q.type === 'stop')) { p.hold += q.sec; q.done = true }
  const slow = random() < 0.035 ? 1.5 + random() * 4 : 0
  p.need = p.only ? 0 : Math.max(2 + random() * 0.75 + slow, wing ? 7.5 + random() * 2.5 : 0); p.wing = wing
}
function work(e) {
  const p = e.pit, c = e.car, d = c.damage; if (p.only) return
  const set = e.sets?.find((x) => x.kind === e.next && !x.used) || null
  if (set) set.used = true
  c.compound = e.next; e.used.add(e.next)
  const warm = compounds[e.next].low + 6
  c.wheels.forEach((w) => Object.assign(w, { wear: set?.wear || 0, temp: warm, core: warm, dirt: 0, flat: 0, omega: 0, slip: 0 }))
  if (p.wing) { d.wl = d.wr = d.front = 0; d.steer = 0 }
}
// Juegos disponibles en carrera, como queda el reparto de 13 juegos después de la clasificación.
export const startingSets = () => [['soft', 0.06], ['soft', 0.1], ['medium', 0], ['medium', 0.05], ['hard', 0], ['hard', 0], ['inter', 0], ['inter', 0], ['inter', 0], ['inter', 0], ['wet', 0], ['wet', 0], ['wet', 0]].map(([kind, wear]) => ({ kind, wear, used: false }))
