import { clamp } from './track.js'
import { mass, lockAt } from './physics.js'
const base = 3.52
// Trazada de mínima curvatura: relaja la segunda derivada de la posición,
// primero con nodos separados y después con la malla completa.
// Ganancias del seguimiento; se obtienen buscando la vuelta limpia más rápida en los cuatro trazados.
export const tune = { ff: 0.171, look: 0.042, head: 0.32, lat: 0.24, range: 0.68, slow: 0.058, a: 1.05, b: 1.117, us: 0.000063 }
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
  const kk = smooth(k), a0 = 14.2 * tune.a * skill, a1 = 0.0043 * tune.a * skill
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

export function driver(line, { skill = 0.97, seed = 1 } = {}) {
  let lane = 0, want = 0, patience = 0, noise = seed * 1.7, stuck = 0, backing = 0
  const input = { gas: 0, brake: 0, turn: 0, ers: 0, drs: 0, assist: true, reverse: false }
  return function think(c, cars, road, dt) {
    noise += dt
    const u = Math.max(0, c.u), here = road.sample(c.s, c.d)
    let limit = line.v(c.s + u * 0.06) * (skill + 0.008 * Math.sin(noise * 0.37))
    // Lee el tráfico: se abre para adelantar, respeta al que va al lado y levanta si no hay hueco.
    let block = null, gapAhead = 60, left = false, right = false
    for (const o of cars) {
      if (o === c || o.out) continue
      let g = o.s - c.s
      g -= Math.round(g / road.raw) * road.raw
      const side = o.d - c.d
      if (Math.abs(g) < 6.4 && Math.abs(side) < 3.4) side < 0 ? (left = true) : (right = true)
      if (g > 3 && g < 10 + Math.max(6, (u - o.u) * 2.6 + u * 0.3) && Math.abs(side) < 2.5 && g < gapAhead) { gapAhead = g; block = o }
    }
    if (block) {
      patience += dt
      const aim = line.d(c.s + 25), roomL = block.d + here.width, roomR = here.width - block.d
      const go = Math.abs(here.k) > 0.012 ? Math.sign(block.d - aim) * -1 || 1 : roomR > roomL ? 1 : -1
      want = clamp(block.d + go * 2.75 - aim, -here.width * 1.6, here.width * 1.6)
      if (gapAhead < 7.5 + u * 0.07 && Math.abs(block.d - c.d) < 1.95) limit = Math.min(limit, block.u - (gapAhead < 6.6 ? 2 : 0))
    } else if ((patience -= dt * 2) < 0) { patience = 0; want = 0 }
    lane += clamp(want - lane, -dt * 2.6, dt * 2.6)
    const look = c.s + u * tune.look + 1.5, ahead = c.s + u * tune.ff + 1
    let dref = line.d(look) + lane
    const edge = road.sample(look).width - 1.2
    if (left) dref = Math.max(dref, c.d + 0.35)
    if (right) dref = Math.min(dref, c.d - 0.35)
    dref = clamp(dref, -edge, edge)
    if (Math.abs(lane) > 0.8) limit *= 0.975
    const steer = Math.atan(base * line.k(ahead) * (1 + u * u * tune.us)) + tune.head * (line.slope(look) + (want - lane) * 0.004 - c.e - Math.atan2(c.v, Math.max(8, u))) + clamp(((dref - c.d) * tune.lat) / (7 + u * tune.range), -0.16, 0.16)
    const lock = lockAt(u)
    input.turn = clamp(steer / lock, -1, 1)
    limit *= 1 - clamp((Math.abs(dref - c.d) - 0.6) * tune.slow, 0, 0.25)
    const err = limit - u
    input.gas = clamp(err * 0.5 + 0.12, 0, 1)
    input.brake = err < -0.7 ? clamp(-err * 0.24, 0, 1) : 0
    input.ers = err > 4 && c.ers > 25 && Math.abs(here.k) < 0.003
    input.drs = Math.abs(here.k) < 0.002 && c.tow > 0.15 && u > 45
    // Recuperación: si quedó trabado contra una defensa, retrocede enderezando.
    stuck = u < 2.2 && limit > 5 ? stuck + dt : 0
    if (stuck > 1.6) { backing = 1.5; stuck = 0 }
    if (backing > 0) { backing -= dt; input.reverse = true; input.gas = input.brake = 0; input.turn = -Math.sign(line.slope(c.s) - c.e) * 0.8 } else input.reverse = false
    return input
  }
}
