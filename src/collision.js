// Choques por impulso en el plano de la pista. El eje t sigue el avance (s) y el
// eje n el desplazamiento lateral (d). Cada contacto cambia velocidad lineal y giro
// según la masa, la inercia y el brazo de palanca del punto golpeado.
export const body = { mass: 802, inertia: 1150, front: 2.72, rear: -2.4, half: 0.95 }
const corners = [
  [body.front, -body.half],
  [body.front, body.half],
  [body.rear, -body.half],
  [body.rear, body.half],
]
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const freshDamage = () => ({ front: 0, rear: 0, left: 0, right: 0, engine: 0, steer: 0, wl: 0, wr: 0, w0: 0, w1: 0, w2: 0, w3: 0 })
// wl y wr: mitades del alerón delantero. w0 a w3: suspensión de cada rueda. Una pieza se suelta al llegar a LOOSE.
export const LOOSE = { wing: 0.6, rear: 0.62, wheel: 1 }

// z adelante, x derecha, dv cambio de velocidad del centro de masa en m/s.
export function hurt(c, z, x, dv) {
  const k = Math.max(0, dv - 1.6)
  c.hit = Math.max(c.hit, dv)
  c.hits++
  if (!k || c.noDamage) return
  const d = c.damage
  const add = (key, f) => (d[key] = clamp(d[key] + k * f, 0, 1))
  if (z > 1.2) {
    // El golpe frontal rompe las dos mitades; el de costado, sobre todo la de ese lado.
    const wide = Math.min(1, Math.abs(x) / 0.9)
    add('wl', 0.1 * (x < 0 ? 1 : 1 - 0.75 * wide)); add('wr', 0.1 * (x > 0 ? 1 : 1 - 0.75 * wide))
    d.front = (d.wl + d.wr) / 2
  }
  if (k > 3 && Math.abs(x) > 0.5) add('w' + ((z > 0 ? 0 : 2) + (x > 0 ? 1 : 0)), 0.095 * (k / (k + 3)))
  if (z < -1.2) add('rear', 0.06)
  if (z < -1.8 && Math.abs(x) < 0.8) add('engine', 0.03)
  add(x < 0 ? 'left' : 'right', 0.05)
  // Una suspensión doblada hace tirar el volante hacia el lado golpeado.
  if (k > 2.5) d.steer = clamp(d.steer + Math.sign(x) * (k - 2.5) * 0.0011, -0.014, 0.014)
}
const toTrack = (c, a, b) => [a * Math.cos(c.e) - b * Math.sin(c.e), a * Math.sin(c.e) + b * Math.cos(c.e)]
function push(c, jt, jn, rt, rn) {
  const [t, n] = toTrack(c, c.u, c.v),
    T = t + jt / body.mass,
    N = n + jn / body.mass
  c.u = clamp(T * Math.cos(c.e) + N * Math.sin(c.e), -25, 102)
  c.v = N * Math.cos(c.e) - T * Math.sin(c.e)
  c.r = clamp(c.r + (rt * jn - rn * jt) / body.inertia, -7, 7)
}

// Absorción según el tipo de defensa: los neumáticos y TecPro devuelven menos que el guardarraíl.
export function hitWall(c, p, restitution = 0.16, friction = 0.5) {
  if (Math.abs(c.d) < p.wall - 3.1 && !(p.inner && Math.abs(c.d) < p.inner + 3.1)) return 0
  let worst = 0
  // Dos pasadas: la esquina delantera puede hacer girar el auto contra la trasera.
  for (let pass = 0; pass < 2; pass++)
    for (const [z, x] of corners) {
      const rt = z * Math.cos(c.e) - x * Math.sin(c.e),
        rn = x * Math.cos(c.e) + z * Math.sin(c.e),
        at = c.d + rn,
        outer = Math.abs(at) - p.wall,
        within = p.inner ? p.inner - Math.abs(at) : -1,
        side = within > 0 ? -Math.sign(at) : Math.sign(at),
        depth = Math.max(outer, within)
      if (depth <= 0) continue
      c.d -= side * depth
      const [vt, vn] = toTrack(c, c.u - c.r * x, c.v + c.r * z),
        into = vn * side
      if (into <= 0) continue
      const jn = ((1 + (into > 2 ? restitution : 0)) * into) / (1 / body.mass + (rt * rt) / body.inertia)
      const jt = clamp(-vt / (1 / body.mass + (rn * rn) / body.inertia), -friction * jn, friction * jn)
      push(c, jt, -side * jn, rt, rn)
      c.impact = Math.max(c.impact, Math.min(1, into / 10))
      worst = Math.max(worst, into)
      hurt(c, z, x, jn / body.mass)
    }
  return worst
}

// En una sala cada computadora mueve sólo sus autos, así que un mismo golpe puede verse en las dos, o en
// una sola. Este registro guarda, por par de autos, lo que ya se aplicó por verlo acá (seen) y por aviso
// del otro (told), para completar lo que falte sin sumarlo dos veces. Se olvida en medio segundo.
const books = new WeakMap()
function book(c, o, now) {
  let all = books.get(c); if (!all) books.set(c, (all = new WeakMap()))
  let b = all.get(o); if (!b) all.set(o, (b = { seen: [0, 0], told: [0, 0], t: now }))
  const f = Math.exp(-Math.max(0, now - b.t) / 0.5); for (const k of ['seen', 'told']) { b[k][0] *= f; b[k][1] *= f } b.t = now
  return b
}
// Parte de v que todavía no estaba cubierta por done. Descuenta de done lo usado.
function missing(done, v) {
  const m = v[0] ** 2 + v[1] ** 2; if (!m) return 0
  const had = clamp((done[0] * v[0] + done[1] * v[1]) / m, 0, 1); done[0] -= v[0] * had; done[1] -= v[1] * had
  return 1 - had
}
// Golpe que vio la computadora de o. q y w: impulso a lo largo y a lo ancho de la pista. z y x: punto del auto.
export function blow(c, o, { q, w, z, x, dv }, now) {
  const b = book(c, o, now), f = missing(b.seen, [q, w]); if (f < 0.02) return 0
  b.told[0] += q * f; b.told[1] += w * f
  const [rt, rn] = toTrack(c, z, x); push(c, q * f, w * f, rt, rn)
  c.impact = Math.max(c.impact, Math.min(1, (dv * f) / 6)); hurt(c, z, x, dv * f)
  return dv * f
}

// Choque entre dos autos: teorema de ejes separadores sobre rectángulos orientados.
export function collide(a, b, road, now = 0, report = null) {
  let ds = b.s - a.s
  ds -= Math.round(ds / road.raw) * road.raw
  if (Math.abs(ds) > 6 || Math.abs(a.d - b.d) > 6) return 0
  const k = road.sample(a.s).k,
    turn = k * ds,
    T = ds * (1 - k * (a.d + b.d) * 0.5),
    N = b.d - a.d,
    mid = (body.front + body.rear) / 2,
    hz = (body.front - body.rear) / 2,
    hx = body.half
  const shape = (c, t, n, e) => {
    const cos = Math.cos(e), sin = Math.sin(e)
    return { c, e, f: [cos, sin], r: [-sin, cos], t: t + mid * cos, n: n + mid * sin, ot: t, on: n }
  }
  const A = shape(a, 0, 0, a.e), B = shape(b, T, N, b.e + turn)
  let depth = Infinity, axis
  for (const [x, y] of [A.f, A.r, B.f, B.r]) {
    const span = (S) => hz * Math.abs(S.f[0] * x + S.f[1] * y) + hx * Math.abs(S.r[0] * x + S.r[1] * y),
      gap = (B.t - A.t) * x + (B.n - A.n) * y,
      over = span(A) + span(B) - Math.abs(gap)
    if (over <= 0) return 0
    if (over < depth) { depth = over; axis = gap < 0 ? [-x, -y] : [x, y] }
  }
  // Punto de contacto: promedio de las esquinas de un auto dentro del otro.
  const points = []
  const inside = (P, Q) => {
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const t = P.t + i * hz * P.f[0] + j * hx * P.r[0], n = P.n + i * hz * P.f[1] + j * hx * P.r[1],
        dt = t - Q.t, dn = n - Q.n
      if (Math.abs(dt * Q.f[0] + dn * Q.f[1]) <= hz + 0.02 && Math.abs(dt * Q.r[0] + dn * Q.r[1]) <= hx + 0.02) points.push([t, n])
    }
  }
  inside(A, B); inside(B, A)
  if (!points.length) points.push([(A.t + B.t) / 2, (A.n + B.n) / 2])
  const t = points.reduce((q, p) => q + p[0], 0) / points.length, n = points.reduce((q, p) => q + p[1], 0) / points.length
  const local = (S) => {
    const rt = t - S.ot, rn = n - S.on, z = rt * S.f[0] + rn * S.f[1], x = rt * S.r[0] + rn * S.r[1]
    const u = S.c.u - S.c.r * x, v = S.c.v + S.c.r * z
    // Un auto ajeno tarda unas décimas en mostrar el golpe que ya se le avisó: se cuenta desde ahora.
    const far = S.c.remote && !(a.remote && b.remote) ? book(S.c, S === A ? b : a, now).seen : null, g = S.e - S.c.e, P = far ? [(far[0] * Math.cos(g) - far[1] * Math.sin(g)) / body.mass, (far[0] * Math.sin(g) + far[1] * Math.cos(g)) / body.mass] : [0, 0]
    return { rt, rn, z, x, vt: u * S.f[0] + v * S.r[0] + P[0], vn: u * S.f[1] + v * S.r[1] + P[1] }
  }
  const la = local(A), lb = local(B), [nx, ny] = axis
  // Los autos remotos los mueve su dueño: acá pesan igual pero no se corrigen.
  const wa = a.remote ? 0 : 1, wb = b.remote ? 0 : 1, total = wa + wb || 1
  const shift = Math.max(0, depth - 0.01)
  a.s -= (nx * shift * wa) / total; a.d -= (ny * shift * wa) / total
  b.s += (nx * shift * wb) / total; b.d += (ny * shift * wb) / total
  const rvt = lb.vt - la.vt, rvn = lb.vn - la.vn, closing = -(rvt * nx + rvn * ny)
  if (closing <= 0) return 0
  const arm = (l, x, y) => l.rt * y - l.rn * x,
    inv = (x, y) => 2 / body.mass + (arm(la, x, y) ** 2 + arm(lb, x, y) ** 2) / body.inertia
  const j = ((1 + (closing > 1.5 ? 0.14 : 0)) * closing) / inv(nx, ny)
  const tx = -ny, ty = nx, slide = rvt * tx + rvn * ty, f = clamp(-slide / inv(tx, ty), -0.42 * j, 0.42 * j)
  const it = nx * j + tx * f, jn = ny * j + ty * f
  for (const [S, l, sign, free] of [[A, la, -1, wa], [B, lb, 1, wb]]) {
    // El impulso está en el eje de A; para B se gira por la curvatura entre ambos.
    const c = S.c, cos = Math.cos(S.e - c.e), sin = Math.sin(S.e - c.e), q = sign * it, w = sign * jn, Q = q * cos + w * sin, W = w * cos - q * sin
    // El golpe que recibe un auto ajeno se le avisa a su dueño.
    if (!free) { if (wa + wb) { const k = book(c, S === A ? b : a, now); k.seen[0] += Q; k.seen[1] += W; report?.(c, { q: Q, w: W, z: l.z, x: l.x, dv: j / body.mass }) } continue }
    let f = 1; if (!(wa && wb)) { const k = book(c, S === A ? b : a, now); f = missing(k.told, [Q, W]); k.seen[0] += Q * f; k.seen[1] += W * f }
    push(c, Q * f, W * f, l.rt * cos + l.rn * sin, l.rn * cos - l.rt * sin)
    c.impact = Math.max(c.impact, Math.min(1, closing * f / 10))
    hurt(c, l.z, l.x, j * f / body.mass)
  }
  return closing
}

// Rebufo y aire sucio detrás de otro auto.
export function wake(c, others, road) {
  let tow = 0, dirty = 0
  for (const o of others) {
    if (o === c || o.u < 20) continue
    let gap = o.s - c.s
    gap -= Math.round(gap / road.raw) * road.raw
    const side = Math.abs(o.d - c.d)
    if (gap < 4 || gap > 70 || side > 3) continue
    const f = (1 - gap / 70) * (1 - side / 3)
    tow = Math.max(tow, f); dirty = Math.max(dirty, f * (gap < 35 ? 1 : 0.5))
  }
  c.tow += (tow - c.tow) * 0.04
  c.dirty += (dirty - c.dirty) * 0.04
}
