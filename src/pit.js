import { clamp } from './clamp.js'
// Calle de boxes en coordenadas de pista. Cada sede define costado, entrada y salida (metros desde
// la línea de meta). `keys` da el eje real medido: [s, distancia, altura, baranda derecha, baranda izquierda]. De ahí sale el eje de la calle, el muro que la separa y los lugares de parada.
export const TEAMS = 11
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t) }
export function pitPlan(rows, length, o) {
  const n = rows.length, ds = length / n, wrap = (i) => ((i % n) + n) % n, side = o.side, col = side < 0 ? 4 : 9
  const row = (s) => rows[wrap(Math.round(s / ds))]
  // Curvatura para que la calle nunca pase el centro de una curva cerrada.
  const bend = (s) => { const a = row(s - 6), b = row(s), c = row(s + 6), u = [b[0] - a[0], b[2] - a[2]], v = [c[0] - b[0], c[2] - b[2]]; return Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) / ((Math.hypot(...u) + Math.hypot(...v)) / 2) }
  const from = o.in, to = o.out
  let first = to; for (let s = 20; s < to; s += 4) if (Math.abs(bend(s)) > 0.03) { first = s; break }
  const a = o.a ?? from + 95; let b = o.b ?? Math.min(to - 105, first - 8)
  const near = (s) => row(s)[col + 1], edge = (s) => row(s)[col]
  // Muro de boxes a distancia constante: la mayor que entra en todo el tramo.
  let wall = o.wall ?? Infinity; if (!o.wall) for (let s = a; s <= b; s += 4) wall = Math.min(wall, near(s), edge(s) + 3.4)
  const fast = o.fast ?? wall + 2.7, box = o.box ?? wall + 6.5, out = o.gar ?? wall + 9.4
  const keys = o.keys
  let list = []
  build: for (;;) {
  list = []
  for (let s = from; s <= to + ds; s += ds) {
    let d, y = 0, right = 0, left = 0
    if (keys) { let i = 0; while (i < keys.length - 2 && keys[i + 1][0] < s) i++; const A = keys[i], B = keys[i + 1], t = smooth((s - A[0]) / (B[0] - A[0])); d = A[1] + (B[1] - A[1]) * t; y = (A[2] || 0) + ((B[2] || 0) - (A[2] || 0)) * t; if (A[3] && B[3]) { right = A[3] + (B[3] - A[3]) * t; left = A[4] + (B[4] - A[4]) * t } } else {
      const road = edge(s) + 2.35, on = edge(s) - 1.6
      d = s < a ? on + (road - on) * smooth((s - from) / 48) + (fast - road) * smooth((s - (a - 42)) / 42) : s <= b ? fast : fast + (road - fast) * smooth((s - b) / 46) + (on - road) * smooth((s - (to - 52)) / 52)
      const k = bend(s) * side; if (k > 0.002) d = Math.min(d, Math.max(edge(s) + (s > to - 52 || s < from + 48 ? -1.6 : 1.9), 0.55 / k))
    }
    const sep = s >= a && s <= b
    list.push({ s, d, y, sep, wall: sep ? wall : 0, out: sep ? out : Math.max(near(s), d + 4), line: s > from + 26 && s < to - 26, right, inn: !sep && left ? d - left : 0 })
  }
  // La calle cambia de carril con suavidad: si una curva la obliga a cerrarse, el muro termina antes.
  if (!keys) { const most = 0.26 * ds; for (let i = 1; i < list.length; i++) list[i].d = Math.min(list[i].d, list[i - 1].d + most); for (let i = list.length - 2; i >= 0; i--) list[i].d = Math.min(list[i].d, list[i + 1].d + most); const tight = list.find((q) => q.sep && q.s > 0 && q.d < fast - 0.25); if (tight && b > a + 160) { b -= 12; continue build } }
  for (const q of list) q.out = q.sep ? out : q.right ? q.d + q.right : Math.max(near(q.s), q.d + 4)
  break
  }
  // El límite exterior baja de a poco al salir de la zona de garajes.
  for (let i = 0; i < list.length; i++) if (!list[i].sep && !list[i].right) { const s = list[i].s, f = s < a ? (s - (a - 30)) / 30 : (b + 30 - s) / 30; if (f > 0) list[i].out = Math.max(list[i].out, list[i].d + 2.5 + (out - fast - 2.5) * smooth(f)) }
  // Desde dónde conviene arrimarse: después de la última curva antes de la entrada.
  let near_ = from - 20; while (near_ > from - 330 && Math.abs(bend(near_)) < 0.008) near_ -= 6
  const room = b - a, gap = clamp((room - 70) / TEAMS, 11.5, 19), mid = o.mid ?? clamp(0, a + 35 + (gap * TEAMS) / 2, b - 35 - (gap * TEAMS) / 2)
  const boxes = Array.from({ length: TEAMS }, (_, i) => ({ s: mid + ((TEAMS - 1) / 2 - i) * gap, d: side * box }))
  // La línea de 80 km/h se pinta cerca del primer y del último garaje.
  const lo = Math.max(a, boxes.at(-1).s - 62), hi = Math.min(b, boxes[0].s + 62)
  const at = (s) => { let q = ((s % length) + length) % length; if (q > to + 1) q -= length; if (q < from || q > to) return null; const f = (q - from) / ds, i = Math.min(list.length - 1, Math.floor(f)), j = Math.min(list.length - 1, i + 1), t = f - i, A = list[i], B = list[j]; return { s: q, d: A.d + (B.d - A.d) * t, y: A.y + (B.y - A.y) * t, sep: A.sep, wall: A.wall, out: A.out + (B.out - A.out) * t, line: A.line, inn: A.inn && B.inn ? A.inn + (B.inn - A.inn) * t : 0 } }
  return { side, approach: near_, from, to, a, b, lo, hi, wall, fast, box, out, gap, boxes, limit: (o.limit || 80) / 3.6, kmh: o.limit || 80, at, local: (s) => { let q = ((s % length) + length) % length; if (q > length / 2) q -= length; return q } }
}
