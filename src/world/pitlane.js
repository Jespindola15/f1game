import * as T from 'three'
import { canvas } from '../art.js'
import { build, painted } from './icons.js'
import { slick } from '../gfx/ground.js'
// Dibuja la calle de boxes que usa la física: asfalto, hormigón de los puestos, líneas, muro,
// carteles de velocidad, semáforo de salida y las cajas pintadas de cada equipo.
export function pitLane(scene, road, theme, colors, { asphalt, steel, level = 2, native = false }) {
  const P = road.pit, side = P.side, B = build(), at = (s, d, y = 0) => { const p = road.sample(s, side * d); return [p.x, p.y + y, p.z] }
  const mesh = (g, m, shadow = false) => { const o = new T.Mesh(g, m); o.receiveShadow = true; o.castShadow = shadow; scene.add(o); return o }
  const over = (m, f = -2) => { m.polygonOffset = true; m.polygonOffsetFactor = f; m.polygonOffsetUnits = f * 2; return m }
  function ribbon(from, to, inner, outer, lift, step = 2, cross = 3) {
    const pos = [], uv = [], idx = [], n = Math.max(1, Math.ceil((to - from) / step)), lane = []
    for (let i = 0; i <= n; i++) { const s = from + ((to - from) * i) / n, a = inner(s), b = outer(s); for (let j = 0; j <= cross; j++) { const d = a + ((b - a) * j) / cross, p = at(s, d, lift); pos.push(...p); uv.push(p[0] / 5.7, p[2] / 5.7); lane.push(side * d, s, 99, 0); if (i && j) { const k = i * (cross + 1) + j, q = [k - cross - 2, k - 1, k - cross - 1, k - cross - 1, k - 1, k]; idx.push(...(side > 0 ? [q[0], q[2], q[1], q[3], q[5], q[4]] : q)) } } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('lane', new T.Float32BufferAttribute(lane, 4)); g.setIndex(idx); g.computeVertexNormals()
    if (g.attributes.normal.getY(0) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals() }
    return g
  }
  const L = (s) => P.at(Math.min(P.to - 0.5, Math.max(P.from + 0.5, s))), edge = (s) => road.sample(s, side * 0.1).width
  if (!native) {
    const m = over(asphalt.clone(), -1.5); m.color.set(theme.night ? '#c8ccd2' : '#d2d4d3'); m.side = T.DoubleSide
    mesh(ribbon(P.from, P.a, (s) => edge(s) - 0.05, (s) => Math.max(L(s).d + 3.1, edge(s)), 0.012), m)
    mesh(ribbon(P.a, P.b, () => P.wall + 0.2, () => P.out + 0.4, 0.012), m)
    mesh(ribbon(P.b, P.to, (s) => edge(s) - 0.05, (s) => Math.max(L(s).d + 3.1, edge(s)), 0.012), m)
  }
  // Losas de hormigón frente a los garajes: el asfalto no aguanta los arranques.
  const slab = over(new T.MeshStandardMaterial({ color: theme.night ? '#a8acb0' : '#b4b5b1', map: asphalt.map, roughness: 0.86, side: T.DoubleSide }), -2.5); if (level) slick(slab, { dry: 0.1, key: 'losa' }); const s0 = P.boxes.at(-1).s - P.gap * 0.55, s1 = P.boxes[0].s + P.gap * 0.55
  if (!native) mesh(ribbon(s0, s1, () => P.box - 2, () => P.out + 0.3, 0.022), slab)
  // ---------- Pintura ----------
  const paint = build(), y = 0.028, line = (a, b, d0, d1, c, dash = 0) => { for (let s = a; s < b - 0.01; s += 2) { if (dash && Math.floor((s - a) / dash) % 2) continue; const e = Math.min(b, s + 2), f = (q, k) => at(q, typeof k === 'function' ? k(q) : k, y); paint.quad(f(s, d0), f(e, d0), f(e, d1), f(s, d1), c) } }
  const white = '#f1f1ea', off = (k) => (s) => L(s).d + k, W = P.wall
  // Línea continua de entrada y de salida: no se cruza.
  line(P.from + 44, P.a, off(-2.6), off(-2.42), white); line(P.b, P.to - 46, off(-2.6), off(-2.42), white)
  line(P.from + 6, P.from + 44, off(-2.6), off(-2.42), white, 3); line(P.to - 46, P.to - 4, off(-2.6), off(-2.42), white, 3)
  line(P.from + 30, P.a, off(2.5), off(2.66), white); line(P.b, P.to - 30, off(2.5), off(2.66), white)
  // Separación entre el carril rápido y el de trabajo.
  line(P.lo, P.hi, P.box - 2.35, P.box - 2.2, white); line(P.lo, P.hi, P.out - 0.75, P.out - 0.62, '#c9252d')
  for (const s of [P.lo, P.hi]) for (let k = 0; k < 2; k++) paint.quad(at(s + k * 0.9, W + 0.4, y), at(s + 0.45 + k * 0.9, W + 0.4, y), at(s + 0.45 + k * 0.9, P.out - 0.2, y), at(s + k * 0.9, P.out - 0.2, y), k ? '#c9252d' : white)
  P.boxes.forEach((b, i) => {
    const c = colors[i % colors.length], r = (a, e, p, q, col) => paint.quad(at(a, p, y + 0.004), at(e, p, y + 0.004), at(e, q, y + 0.004), at(a, q, y + 0.004), col), D = P.box
    // Caja de 5,6 x 2 m, marcas de las cuatro ruedas y franja del equipo.
    for (const d of [D - 1.12, D + 1.02]) r(b.s - 2.9, b.s + 2.9, d, d + 0.1, c)
    for (const a of [b.s - 2.9, b.s + 2.8]) r(a, a + 0.1, D - 1.12, D + 1.12, c)
    for (const [z, w] of [[1.86, 0.81], [-1.66, 0.81]]) for (const x of [-w, w]) { r(b.s + z - 0.36, b.s + z + 0.36, D + x - 0.24, D + x - 0.2, '#f6d43a'); r(b.s + z - 0.36, b.s + z + 0.36, D + x + 0.2, D + x + 0.24, '#f6d43a') }
    r(b.s + 2.95, b.s + 3.2, D - 1.4, D + 1.4, '#f1f1ea'); r(b.s - P.gap * 0.45, b.s + P.gap * 0.45, P.out - 0.5, P.out - 0.2, c)
  })
  const flat = painted(); flat.roughness = 0.6; if (level) slick(flat, { key: 'pintura' }); mesh(paint.geometry(), over(flat, -4))
  // ---------- Muro de boxes, carteles y semáforo ----------
  if (!native) {
    const wall = build(); for (let s = P.a; s < P.b; s += 4) { const e = Math.min(P.b, s + 4), c = Math.floor((s - P.a) / 4) % 2 ? '#e3e5e4' : '#d7dad9', i = W + 0.02, o = W + 0.38, h = 1.02; wall.quad(at(s, i, -0.2), at(e, i, -0.2), at(e, i, h), at(s, i, h), c).quad(at(s, o, -0.2), at(e, o, -0.2), at(e, o, h), at(s, o, h), c).quad(at(s, i, h), at(e, i, h), at(e, o, h), at(s, o, h), '#eef0ee') }
    for (const s of [P.a, P.b]) { wall.quad(at(s, W, -0.2), at(s, W + 0.4, -0.2), at(s, W + 0.4, 1.1), at(s, W, 1.1), '#d92b2f') }
    mesh(wall.geometry(), painted(), true)
    // Amortiguador en la punta del muro de entrada.
    const pad = build(); for (let k = 0; k < 5; k++) { const p = at(P.a - 0.6 - k * 0.75, W + 0.2); pad.box(p[0], p[1], p[2], 0.95, 1.05, 0.7, k % 2 ? '#f4f4f1' : theme.accent) } mesh(pad.geometry(), painted(), true)
  }
  const disc = canvas(128, 128, (c) => { c.clearRect(0, 0, 128, 128); c.fillStyle = '#fff'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.strokeStyle = '#d3172e'; c.lineWidth = 15; c.beginPath(); c.arc(64, 64, 53, 0, 7); c.stroke(); c.fillStyle = '#111'; c.font = '900 62px Arial'; c.textAlign = 'center'; c.fillText(P.kmh, 64, 86) })
  const sign = new T.MeshBasicMaterial({ map: disc, alphaTest: 0.5, side: T.DoubleSide }), plate = new T.PlaneGeometry(1, 1)
  const post = (s, d, h, m, w = 1) => { const p = road.sample(s, side * d), o = new T.Mesh(plate, m); o.position.set(p.x, p.y + h, p.z); o.rotation.y = Math.PI - p.h + Math.PI; o.scale.setScalar(w); scene.add(o); B.beam([p.x, p.y, p.z], [p.x, p.y + h, p.z], 0.04, '#7c858c') }
  for (const d of [W + 0.3, P.out - 0.1]) post(P.lo - 1, d, 2.1, sign)
  const lampG = new T.MeshBasicMaterial({ color: '#17c964', toneMapped: false }), lampR = new T.MeshBasicMaterial({ color: '#3a1214', toneMapped: false })
  { const p = road.sample(P.hi + 8, side * (P.out - 0.2)), g = new T.SphereGeometry(0.16, 14, 10); B.beam([p.x, p.y, p.z], [p.x, p.y + 2.7, p.z], 0.07, '#39424a').box(p.x, p.y + 2.2, p.z, 0.5, 1.05, 0.3, '#14181c'); for (const [m, h] of [[lampG, 2.5], [lampR, 2.95]]) { const o = new T.Mesh(g, m); o.position.set(p.x - Math.sin(p.h) * 0.16, p.y + h, p.z + Math.cos(p.h) * 0.16); scene.add(o) } }
  mesh(B.geometry(), painted(), true)
  // Auto levantado y semáforo del lugar del jugador.
  return { light(closed) { lampG.color.set(closed ? '#0c3a20' : '#22ff7a').multiplyScalar(closed ? 1 : 6); lampR.color.set(closed ? '#ff2a1c' : '#3a1214').multiplyScalar(closed ? 6 : 1) } }
}
