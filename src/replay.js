// Grabación de la carrera y lectura en cualquier instante. Guarda doce estados por segundo de cada
// auto en bloques fijos; entre estado y estado se interpola con la velocidad, así no se nota el paso.
const F = 16, HZ = 12, BLOCK = 240, MOST = 34 * 60 * HZ / BLOCK // hasta 34 minutos; después se pierde lo más viejo
const KINDS = ['soft', 'medium', 'hard', 'inter', 'wet']
const turn = (a, b, f) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * f
export function createTape(S) {
  const raw = S.road.raw, n = S.entries.length, blocks = [], marks = []; let count = 0, first = 0, next = -1e9, watch = null
  const T = {
    S, marks, get from() { return first / HZ + T.base }, get to() { return (count - 1) / HZ + T.base }, base: 0, get length() { return Math.max(0, count - first) }, get bytes() { return blocks.length * BLOCK * (n * F + 5) * 4 },
    tick() {
      if (!count) T.base = S.t
      if (S.t < next - 0.004) return; next = T.base + (count + 1) / HZ
      const at = count % BLOCK; if (!at) { blocks.push(new Float32Array(BLOCK * (n * F + 5))); if (blocks.length > MOST) { blocks.shift(); first += BLOCK } }
      const D = blocks.at(-1); let o = at * (n * F + 5)
      const k = S.sky; D[o++] = k.rain || 0; D[o++] = k.wet || 0; D[o++] = k.cloud || 0; D[o++] = k.dryline || 0; D[o++] = S.race?.sc ? 1 : 0
      for (const e of S.entries) {
        const c = e.car, lap = Math.floor(c.s / raw), d = c.damage
        D[o] = lap; D[o + 1] = c.s - lap * raw; D[o + 2] = c.d; D[o + 3] = c.e; D[o + 4] = c.u; D[o + 5] = c.v; D[o + 6] = c.steer; D[o + 7] = c.rpm; D[o + 8] = c.gear + 16 * Math.max(0, KINDS.indexOf(c.compound)) + 256 * (d.w0 >= 1) + 512 * (d.w1 >= 1) + 1024 * (d.w2 >= 1) + 2048 * (d.w3 >= 1)
        D[o + 9] = (c.drs ? 1 : 0) + (c.boost ? 2 : 0) + (e.out || c.out || e.retired ? 4 : 0) + (c.jack > 0 ? 8 : 0); D[o + 10] = d.wl; D[o + 11] = d.wr; D[o + 12] = d.rear; D[o + 13] = Math.max(d.left, d.right); D[o + 14] = c.ax; D[o + 15] = c.ay; o += F
      }
      count++; look()
    },
    // Momento destacado. weight: cuánto interesa para el resumen.
    mark(type, text, ids = [], weight = 1) { const last = marks.findLast?.((m) => m.type === type); if (last && S.t - last.t < 3) return; marks.push({ t: S.t, type, text, ids, weight }) },
    // Pone a todos los autos como estaban en el instante t.
    read(t, entries = S.entries) {
      const f = Math.min(count - 1.001, Math.max(first, (t - T.base) * HZ)), i = Math.floor(f), g = f - i, row = (k) => { const b = blocks[Math.floor(k / BLOCK) - first / BLOCK]; return [b, (k % BLOCK) * (n * F + 5)] }
      const [A, a0] = row(i), [B, b0] = row(Math.min(count - 1, i + 1)), mix = (k) => A[a0 + k] + (B[b0 + k] - A[a0 + k]) * g
      Object.assign(S.sky, { rain: mix(0), wet: mix(1), cloud: mix(2), dryline: mix(3) })
      entries.forEach((e, q) => {
        const a = a0 + 5 + q * F, b = b0 + 5 + q * F, c = e.car, m = (k) => A[a + k] + (B[b + k] - A[a + k]) * g
        const s0 = A[a] * raw + A[a + 1]; let ds = (B[b] - A[a]) * raw + B[b + 1] - A[a + 1]; const jump = Math.abs(ds) > 30, u0 = A[a + 4] / HZ, u1 = B[b + 4] / HZ, g2 = g * g, g3 = g2 * g
        c.s = jump ? s0 : s0 + (g3 - 2 * g2 + g) * u0 + (3 * g2 - 2 * g3) * ds + (g3 - g2) * u1; c.d = jump ? A[a + 2] : m(2); c.e = jump ? A[a + 3] : turn(A[a + 3], B[b + 3], g); c.u = m(4); c.v = m(5); c.steer = m(6); c.rpm = m(7); c.ax = m(14); c.ay = m(15); c.r = 0; c.impact = 0; c.shift = 0
        const code = A[a + 8], bits = A[a + 9]; c.gear = code % 16; c.compound = KINDS[Math.floor(code / 16) % 16]; c.drs = !!(bits & 1); c.boost = !!(bits & 2); c.out = !!(bits & 4); c.jack = bits & 8 ? 1 : 0
        const D = c.damage; D.wl = A[a + 10]; D.wr = A[a + 11]; D.front = (D.wl + D.wr) / 2; D.rear = A[a + 12]; D.left = D.right = A[a + 13]; for (let w = 0; w < 4; w++) D['w' + w] = Math.floor(code / (256 << w)) % 2 ? 1 : 0
        c.wheels.forEach((w, j) => { w.omega = Math.max(0, c.u) / 0.355; w.spin = (c.s / 0.355) % 6283.1853; w.angle = j < 2 ? c.steer : 0; w.load = 4500; w.travel = 0.01; w.alpha = w.slip = 0; w.brake = c.ax < -8 ? 620 : 330; w.surface = 'asphalt' })
      })
    },
    // Resumen: los momentos con más peso, en orden y sin pisarse.
    highlights(max = 7) {
      const out = []; for (const m of [...marks].sort((a, b) => b.weight - a.weight || a.t - b.t)) { if (out.length >= max) break; const a = Math.max(T.from, m.t - (m.type === 'go' ? 2 : 5)), b = Math.min(T.to, m.t + (m.type === 'go' ? 9 : m.type === 'finish' ? 4 : 5)); if (b - a < 2 || out.some((o) => a < o.b && b > o.a)) continue; out.push({ a, b, m }) }
      return out.sort((a, b) => a.a - b.a)
    },
  }
  // Detecta solo los sobrepasos que se sostienen dos segundos y los cambios de líder.
  function look() {
    if (S.mode !== 'race' || S.phase === 'grid') return
    const p = S.player, pos = S.order.indexOf(p) + 1, lead = S.order[0]; watch ??= { pos, since: S.t, seen: pos, lead, ls: S.t }
    if (pos !== watch.seen) { watch.seen = pos; watch.since = S.t } else if (pos !== watch.pos && S.t - watch.since > 2) { const up = pos < watch.pos, other = S.order[up ? pos : pos - 2]; if (other && !other.pit && !p.pit && !other.retired) marks.push({ t: watch.since, type: 'pass', text: up ? `Pasás a ${other.name}` : `${other.name} te pasa`, ids: [p.id, other.id], weight: (up ? 5 : 3) + 4 / pos }); watch.pos = pos }
    if (lead !== watch.lead && lead) { if (watch.next !== lead) { watch.next = lead; watch.ls = S.t } else if (S.t - watch.ls > 2) { if (lead !== p && watch.lead !== p) marks.push({ t: watch.ls, type: 'lead', text: `${lead.name} toma la punta`, ids: [lead.id, watch.lead.id], weight: 4 }); watch.lead = lead } } else watch.next = null
  }
  return T
}
// Puestos de cámara al costado de la pista: por afuera de las curvas, a distintas alturas.
export function cameraSpots(road, gap = 190) {
  const n = Math.max(8, Math.round(road.raw / gap)), out = []
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) * (road.raw / n), bend = [-40, -20, 0, 20, 40].reduce((a, k) => a + road.sample(s + k).k, 0) / 5, want = Math.abs(bend) < 0.0012 ? (i % 2 ? 1 : -1) : bend > 0 ? -1 : 1
    // En la zona de boxes el muro y el alambrado taparían la vista: ahí va del otro lado.
    const side = road.pit && want === road.pit.side && [-60, 0, 60].some((k) => road.pit.at(s + k)) ? -want : want
    const p = road.sample(s, side), d = side * Math.max(p.width + 1.6, p.wall - 1.1), q = road.sample(s, d), high = [1.5, 4.2, 2.4, 7][i % 4]; out.push({ s, x: q.x, y: q.y + high, z: q.z, high })
  }
  return out
}
// Cámara que mejor ve al auto: la que tiene adelante, hasta que la pasa de largo.
export function pickSpot(spots, s, raw) { let best = null, score = 1e9; for (const p of spots) { let g = p.s - s; g -= Math.round(g / raw) * raw; if (g > -48 && g < score) { score = g; best = p } } return best }
