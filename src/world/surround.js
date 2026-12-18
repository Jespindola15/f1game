import * as T from 'three'
import { random } from '../art.js'
// Alrededores reales a partir de OpenStreetMap (© colaboradores de OpenStreetMap, ODbL). Los archivos de
// public/surround los arma tools/osm/build.mjs, en las mismas coordenadas que la pista y en decímetros.
export async function loadSurround(id) {
  try { const r = await fetch(`/surround/${id}.json`); if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) return null; const d = await r.json(); return d?.v === 1 && d.id === id ? d : null } catch { return null }
}
const open = (a, from = 0) => { const out = []; let x = 0, z = 0; for (let i = from; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; out.push([x / 10, z / 10]) } return out }
// Materiales de construcción de cada lugar: revoques, techos inclinados y techos planos.
const PALETTE = {
  med: [['#f0dcb8', '#f4e6cd', '#eccfa5', '#f6eee0', '#e8c3a0', '#f1d3bf', '#e5d9c3'], ['#b4623e', '#a9583a', '#bd7350'], ['#c9bda8', '#b9b0a0', '#d6ccb9']],
  europe: [['#e8e0d0', '#d9cfbc', '#c9b9a0', '#efe9dc', '#b98e72', '#d6d2c8'], ['#8d4d3a', '#7b4636', '#6b4a41', '#5b5551'], ['#a9a69f', '#8f8f8c', '#bdb9b0']],
  uk: [['#a8674c', '#b57a5c', '#c9a98a', '#d9d0bf', '#9a5c46', '#cbb79c'], ['#6a4a40', '#5a4a46', '#74533f'], ['#a3a19b', '#8c8d8c', '#b7b4ac']],
  alpine: [['#f2ede2', '#efe4cd', '#e2d3b8', '#c8a67c', '#f5f1ea'], ['#7a4636', '#5d4a42', '#6e5a50'], ['#a5a39c', '#8f8f8b']],
  asia: [['#dfe3e3', '#cfd6d8', '#efeee8', '#bcc7cc', '#e6ded0', '#d2cbc0'], ['#59636a', '#74665c', '#4d5a64'], ['#b4b7b6', '#9fa4a5', '#c8c9c5']],
  arab: [['#e6d7b8', '#dccaa4', '#efe6d2', '#d2bd94', '#f3eddf', '#cbb891'], ['#b98f67', '#a67c57'], ['#d8cbae', '#c9bb9c', '#e4dac3']],
  us: [['#e2ddd2', '#cfc6b6', '#b9a68e', '#efece4', '#c2b7a6', '#d8d9d6'], ['#6b625b', '#7d6c5e', '#565a5d'], ['#c6c5c0', '#aeb0af', '#dcdad4']],
  latam: [['#e9dcc4', '#e2c29b', '#d99f78', '#efe7d8', '#cdb79a', '#c98b68', '#dfe0da'], ['#b3613f', '#a05335', '#c07a55'], ['#b5aea2', '#a39d93', '#c8c0b2']],
}
const REGION = { monaco: 'med', barcelona: 'med', madrid: 'med', monza: 'med', spa: 'europe', zandvoort: 'uk', budapest: 'europe', silverstone: 'uk', spielberg: 'alpine', suzuka: 'asia', shanghai: 'asia', singapore: 'asia', sakhir: 'arab', jeddah: 'arab', lusail: 'arab', yasmarina: 'arab', baku: 'arab', miami: 'us', austin: 'us', lasvegas: 'us', montreal: 'us', melbourne: 'us', mexico: 'latam', interlagos: 'latam' }
const GROUND = { g: ['#7c9a4e', 0.12], t: ['#6f9a45', 0.62], w: ['#3f5230', 0.55], b: ['#7d8452', 0.5], f: ['#b09c5c', 0.6], s: ['#dcc797', 0.97], r: ['#8d877b', 0.9], p: ['#6a6c6d', 0.97], z: ['#b5ada0', 0.97], c: ['#4f7f6c', 0.97], d: ['#a08c6b', 0.92], o: ['#3fb4cf', 1], a: ['#2c5a68', 1] }
const URBAN = { city: ['#9c9a92', 0.94], desert: ['#c9b896', 0.5], dune: ['#a5a38c', 0.5], dry: ['#a79f86', 0.5], green: ['#98998a', 0.45] }
export function createSurround(data, road, theme, venue, quality) {
  const rnd = random(venue.id.length * 131 + 17), M = 620, xs = road.pts.map((p) => p.x), zs = road.pts.map((p) => p.z), x0 = Math.min(...xs) - M, z0 = Math.min(...zs) - M, W = Math.max(...xs) + M - x0, H = Math.max(...zs) + M - z0
  const desert = /desert|dune/.test(theme.biome), polys = data.c.map(([k, o, ...h]) => ({ k, o: open(o), h: h.map((q) => open(q)) })), sea = data.sea.map((p) => open(p)), isles = data.isles.map((p) => open(p)), ways = data.w.map(([kind, w, ...p]) => ({ kind, w: w / 10, p: open(p) })), rails = data.r.map((p) => open(p)), houses = data.b.map(([h, low, kind, roof, color, ...p]) => ({ h: h / 10, low: low / 10, kind, roof, color, p: open(p) }))
  const paint = (px) => { const c = document.createElement('canvas'); c.width = Math.round(W / px); c.height = Math.round(H / px); const g = c.getContext('2d', { willReadFrequently: px > 1.9 }); g.setTransform(1 / px, 0, 0, 1 / px, -x0 / px, -z0 / px); g.lineJoin = 'round'; return [c, g] }
  const trace = (g, rings) => { g.beginPath(); for (const p of rings) { g.moveTo(...p[0]); for (let i = 1; i < p.length; i++) g.lineTo(...p[i]); g.closePath() } }
  const line = (g, p, w, color) => { g.beginPath(); g.moveTo(...p[0]); for (let i = 1; i < p.length; i++) g.lineTo(...p[i]); g.lineWidth = w; g.strokeStyle = color; g.stroke() }
  // Máscara liviana: rojo edificios, verde calles y playones, azul agua. Sirve para no plantar nada encima.
  const px = 2.5, [mc, m] = paint(px); m.globalCompositeOperation = 'lighter'
  const water = (g) => { if (sea.length) { const [c, q] = paint(g === m ? px : fine); q.fillStyle = '#00f'; for (const p of sea) { trace(q, [p]); q.fill() } q.globalCompositeOperation = 'destination-out'; for (const p of isles) { trace(q, [p]); q.fill() } return c } return null }
  const fine = Math.max(W, H) / [2048, 3072, 4096][quality], seaMask = water(m); if (seaMask) { m.save(); m.setTransform(1, 0, 0, 1, 0, 0); m.drawImage(seaMask, 0, 0); m.restore() }
  for (const q of polys) if (/[apzco]/.test(q.k)) { trace(m, [q.o, ...q.h]); m.fillStyle = q.k === 'a' ? '#00f' : '#0f0'; m.fill('evenodd') }
  for (const q of ways) line(m, q.p, Math.max(q.w, 2.5), q.kind === 2 ? '#00f' : '#0f0'); m.fillStyle = '#f00'; for (const b of houses) if (b.low < 4 || b.kind !== 6) { trace(m, [b.p]); m.fill() }
  const seaData = seaMask?.getContext('2d').getImageData(0, 0, seaMask.width, seaMask.height).data
  const mask = m.getImageData(0, 0, mc.width, mc.height).data, mw = mc.width, mh = mc.height
  const probe = (x, z, k) => { const i = Math.floor((x - x0) / px), j = Math.floor((z - z0) / px); return i < 0 || j < 0 || i >= mw || j >= mh ? 0 : mask[(j * mw + i) * 4 + k] }
  // Fuera del mapa vale el borde: el mar sigue hasta el horizonte.
  const edgeProbe = (a, x, z, k) => a[(Math.max(0, Math.min(mh - 1, Math.floor((z - z0) / px))) * mw + Math.max(0, Math.min(mw - 1, Math.floor((x - x0) / px)))) * 4 + k]
  const ringed = (x, z, r, k) => probe(x, z, k) > 110 || (r > 0.5 && [0, 1, 2, 3, 4, 5, 6, 7].some((a) => probe(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r, k) > 110)) || (r > 8 && ringed(x, z, r / 2, k))
  // ---------- Suelo pintado con calles, plazas, parques y playas ----------
  const [gc, g] = paint(fine), urban = URBAN[theme.biome] || URBAN.green, fill = (rings, [color, a]) => { trace(g, rings); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.fill('evenodd'); g.globalCompositeOperation = 'source-over'; g.globalAlpha = a; g.fillStyle = color; g.fill('evenodd'); g.globalAlpha = 1 }
  if (theme.biome === 'city') { g.globalAlpha = urban[1]; g.fillStyle = urban[0]; g.fillRect(x0, z0, W, H); g.globalAlpha = 1 }
  for (const q of polys) if (q.k === 'u') fill([q.o, ...q.h], urban)
  for (const q of polys) if (q.k !== 'u') fill([q.o, ...q.h], desert && q.k === 'g' ? ['#8f9a5a', 0.75] : GROUND[q.k])
  if (seaMask) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); const [c, q] = paint(fine); q.setTransform(1, 0, 0, 1, 0, 0); q.drawImage(water(g), 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = GROUND.a[0]; q.fillRect(0, 0, c.width, c.height); g.drawImage(c, 0, 0); g.restore() }
  g.lineCap = 'round'; const city = theme.biome === 'city'
  for (const q of ways) if (q.kind === 2) line(g, q.p, q.w, GROUND.a[0])
  for (const q of ways) if ((q.kind === 0 || q.kind === 3) && q.w > 4.8) line(g, q.p, q.w + (city ? 5.5 : 2), city ? '#b3aea3' : desert ? '#b9a988' : '#8f8d78')
  for (const q of ways) if (q.kind === 1) line(g, q.p, q.w, desert ? '#cfc0a0' : '#b7ae9c')
  for (const q of ways) if (q.kind === 0 || q.kind === 3) line(g, q.p, q.w, q.w < 3.4 ? '#8a8272' : '#55575a')
  if (fine < 1.6) { g.lineCap = 'butt'; g.setLineDash([3, 6]); for (const q of ways) if (q.kind !== 1 && q.kind !== 2 && q.w >= 7) line(g, q.p, 0.35, '#d9d9d2'); g.setLineDash([]) }
  for (const p of rails) { line(g, p, 3.4, '#7b7268'); line(g, p, 1.5, '#57524c') }
  g.lineWidth = 0.5; g.strokeStyle = '#ffffffb0'; for (const q of polys) if (q.k === 't' || q.k === 'c') { trace(g, [q.o.map(([x, z]) => [x, z])]); g.stroke() }
  const map = new T.CanvasTexture(gc); map.colorSpace = T.SRGBColorSpace; map.flipY = false; map.anisotropy = 8; map.generateMipmaps = true; map.minFilter = T.LinearMipmapLinearFilter
  // Índice de zonas para saber qué hay en un punto.
  const cell = 90, index = new Map(); polys.forEach((q, i) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, z] of q.o) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z) } q.box = [a, b, c, d]; for (let u = Math.floor(Math.max(a, x0) / cell); u <= Math.floor(Math.min(c, x0 + W) / cell); u++) for (let v = Math.floor(Math.max(b, z0) / cell); v <= Math.floor(Math.min(d, z0 + H) / cell); v++) { const k = u + ',' + v; if (!index.has(k)) index.set(k, []); index.get(k).push(i) } })
  const within = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c }
  // La zona más chica que contiene el punto es la que manda: vienen ordenadas de mayor a menor.
  const zone = (x, z) => { const l = index.get(Math.floor(x / cell) + ',' + Math.floor(z / cell)); if (l) for (let i = l.length - 1; i >= 0; i--) { const q = polys[l[i]]; if (q.k !== 'u' && x >= q.box[0] && x <= q.box[2] && z >= q.box[1] && z <= q.box[3] && within(q.o, x, z) && !q.h.some((h) => within(h, x, z))) return q.k } return null }
  // Agua donde entra un barco: el mar, un río o un lago grande; no una laguna.
  const sails = (x, z) => (!!seaData && edgeProbe(seaData, x, z, 2) > 127) || polys.some((q) => q.k === 'a' && Math.min(q.box[2] - q.box[0], q.box[3] - q.box[1]) > 170 && x > q.box[0] && x < q.box[2] && z > q.box[1] && z < q.box[3] && within(q.o, x, z))
  const box = [x0, z0, W, H]
  return { data, map, box, sails, polys, houses, trees: open(data.t), stands: data.s, towers: data.o, zone, rnd, ways,
    busy: (x, z, r = 0) => ringed(x, z, r, 0) || ringed(x, z, r * 0.6, 1), built: (x, z, r = 0) => ringed(x, z, r, 0), wet: (x, z) => edgeProbe(mask, x, z, 2) > 127, sea: (x, z) => !!seaData && edgeProbe(seaData, x, z, 2) > 127, lakes: polys.some((q) => q.k === 'a') || !!seaData,
    // Capa sobre el césped o la arena del terreno: color real de cada superficie, con grano para que no se vea plana.
    cover(m, tint) {
      const own = m.onBeforeCompile, key = m.customProgramCacheKey?.()
      m.onBeforeCompile = (s, r) => { own?.call(m, s, r); s.uniforms.coverMap = { value: map }; s.uniforms.coverBox = { value: new T.Vector4(x0, z0, W, H) }
        s.vertexShader = 'varying vec3 vCov;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvCov=(modelMatrix*vec4(transformed,1.)).xyz;')
        s.fragmentShader = 'uniform sampler2D coverMap;uniform vec4 coverBox;varying vec3 vCov;float ch(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}float cn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ch(i),ch(i+vec2(1.,0.)),f.x),mix(ch(i+vec2(0.,1.)),ch(i+vec2(1.,1.)),f.x),f.y);}\n' + s.fragmentShader.replace('#include <color_fragment>', `{vec2 q=(vCov.xz-coverBox.xy)/coverBox.zw;vec4 k=texture2D(coverMap,q);k.a*=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.);vec3 rgb=k.rgb*(.82+.26*cn(vCov.xz*.35)+.16*cn(vCov.xz*2.7)*(1.-smoothstep(20.,90.,length(vViewPosition))));diffuseColor.rgb=mix(diffuseColor.rgb*vec3(${tint.map((x) => x.toFixed(2))}),rgb,k.a);}\n#include <color_fragment>`) }
      m.customProgramCacheKey = () => (key || '') + 'cover' + tint; return m
    } }
}
// ---------- Edificios ----------
// Se funden por manzanas de 260 m: pocas llamadas de dibujo y se descartan las que no se ven.
export function buildings(scene, town, land, theme, venue, quality) {
  const [walls, tiles, flats] = PALETTE[REGION[venue.id] || 'europe'], night = theme.night, dim = night ? (theme.dusk ? 0.5 : 0.26) : 0.82, blocks = new Map(), rnd = town.rnd, col = (c) => { const q = new T.Color(c).multiplyScalar(dim); return [q.r, q.g, q.b] }, pick = (a) => a[Math.floor(rnd() * a.length)], cache = {}, tone = (c) => (cache[c] ??= col(c))
  const block = (x, z) => { const k = Math.floor(x / 260) + ',' + Math.floor(z / 260); if (!blocks.has(k)) blocks.set(k, { pos: [], nor: [], col: [], face: [], idx: [] }); return blocks.get(k) }
  const quad = (B, pts, n, c, face) => { const b = B.pos.length / 3; pts.forEach((p, i) => { B.pos.push(...p); B.nor.push(...n); B.col.push(...c); B.face.push(...face[i]) }); for (let i = 2; i < pts.length; i++) B.idx.push(b, b + i - 1, b + i) }
  for (const q of town.houses) {
    const p = q.p, n = p.length; let cx = 0, cz = 0, low = 1e9, sum = 0; for (const [x, z] of p) { cx += x / n; cz += z / n; const y = land.height(x, z); low = Math.min(low, y); sum += y / n }
    const B = block(cx, cz), id = rnd(), glass = q.kind === 2, shed = q.kind === 3, c = tone(q.kind === 7 ? pick(['#c3a57a', '#b99a70', '#cbae84']) : q.color ? '#' + q.color.toString(16).padStart(6, '0') : glass ? pick(['#8fa0ab', '#aeb9c0', '#7d8e9a', '#9fb0b8', '#c1c8ca']) : shed ? pick(['#b9bcbb', '#a8adae', '#c9c6bd', '#8f989c']) : pick(walls)), style = q.kind > 5 || (shed && q.h < 5) ? 0 : shed ? 3 : glass ? 2 : 1
    const bottom = q.low ? sum + q.low : low - 1.2, top = sum + q.h; let rise = 0, obb = null
    // Techo a dos aguas sobre el rectángulo que mejor cubre la planta.
    if (q.roof === 1 && q.h < 26) { let best = 0; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > best) { best = l; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], v = [-u[1], u[0]], s = p.map((r) => r[0] * u[0] + r[1] * u[1]), t = p.map((r) => r[0] * v[0] + r[1] * v[1]); obb = { u, v, s0: Math.min(...s), s1: Math.max(...s), t0: Math.min(...t), t1: Math.max(...t) } } }
      let area = 0; for (let i = 0, j = n - 1; i < n; j = i++) area += p[j][0] * p[i][1] - p[i][0] * p[j][1]; const ds = obb.s1 - obb.s0, dt = obb.t1 - obb.t0; if (Math.abs(area / 2) < ds * dt * 0.78 || Math.min(ds, dt) > 22) obb = null; else rise = Math.min(Math.min(ds, dt) * 0.36, q.h * 0.5, 6) }
    const eave = top - rise; let run = 0
    for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.05) continue; const N = [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l], y0 = bottom - sum, y1 = eave - sum
      quad(B, [[b[0], bottom, b[1]], [a[0], bottom, a[1]], [a[0], eave, a[1]], [b[0], eave, b[1]]], N, c, [[run + l, y0, id, style], [run, y0, id, style], [run, y1, id, style], [run + l, y1, id, style]]); run += l }
    const rc = tone(q.kind === 7 ? '#a98d66' : obb ? pick(tiles) : shed ? pick(['#9aa1a3', '#b7bab8', '#7f888c']) : pick(flats)), no = [0, 0, id, 0]
    if (obb) { const { u, v, s0, s1, t0, t1 } = obb, o = 0.45, long = s1 - s0 >= t1 - t0, at = (s, t, y) => [u[0] * s + v[0] * t, y, u[1] * s + v[1] * t], m = long ? (t0 + t1) / 2 : (s0 + s1) / 2, run_ = long ? (t1 - t0) / 2 : (s1 - s0) / 2, k = 1 / Math.hypot(rise, run_), ny = run_ * k, nh = rise * k
      const ya = eave - 0.12, yb = top, sides = long ? [[at(s0 - o, t0 - o, ya), at(s1 + o, t0 - o, ya), at(s1 + o, m, yb), at(s0 - o, m, yb), [-v[0] * nh, ny, -v[1] * nh]], [at(s1 + o, t1 + o, ya), at(s0 - o, t1 + o, ya), at(s0 - o, m, yb), at(s1 + o, m, yb), [v[0] * nh, ny, v[1] * nh]]] : [[at(s0 - o, t1 + o, ya), at(s0 - o, t0 - o, ya), at(m, t0 - o, yb), at(m, t1 + o, yb), [-u[0] * nh, ny, -u[1] * nh]], [at(s1 + o, t0 - o, ya), at(s1 + o, t1 + o, ya), at(m, t1 + o, yb), at(m, t0 - o, yb), [u[0] * nh, ny, u[1] * nh]]]
      for (const s of sides) quad(B, s.slice(0, 4), s[4], rc, [no, no, no, no])
      const ends = long ? [[at(s0, t0, eave), at(s0, t1, eave), at(s0, m, top), [-u[0], 0, -u[1]]], [at(s1, t1, eave), at(s1, t0, eave), at(s1, m, top), [u[0], 0, u[1]]]] : [[at(s0, t0, eave), at(s1, t0, eave), at(m, t0, top), [-v[0], 0, -v[1]]], [at(s1, t1, eave), at(s0, t1, eave), at(m, t1, top), [v[0], 0, v[1]]]]
      for (const e of ends) quad(B, e.slice(0, 3), e[3], c, [no, no, no]) }
    else { const b = B.pos.length / 3, tri = T.ShapeUtils.triangulateShape(p.map((r) => new T.Vector2(r[0], r[1])), []); for (const [x, z] of p) { B.pos.push(x, top, z); B.nor.push(0, 1, 0); B.col.push(...rc); B.face.push(...no) } for (const t of tri) { const [i, j, k] = t, s = (p[j][0] - p[i][0]) * (p[k][1] - p[i][1]) - (p[k][0] - p[i][0]) * (p[j][1] - p[i][1]); s > 0 ? B.idx.push(b + i, b + k, b + j) : B.idx.push(b + i, b + j, b + k) }
      // Pretil bajo y sala de máquinas en los edificios de cubierta plana.
      if (q.h > 9 && n < 40 && style !== 3 && style) { const l = Math.min(5, 1.5 + q.h * 0.05), y = top + 1.4 + rnd() * 1.8; const s = [[cx - l, cz - l], [cx + l, cz - l], [cx + l, cz + l], [cx - l, cz + l]]; for (let i = 0; i < 4; i++) { const a = s[i], e = s[(i + 1) % 4]; quad(B, [[e[0], top, e[1]], [a[0], top, a[1]], [a[0], y, a[1]], [e[0], y, e[1]]], [(e[1] - a[1]) / (2 * l), 0, -(e[0] - a[0]) / (2 * l)], c, [no, no, no, no]) } quad(B, [[s[0][0], y, s[0][1]], [s[3][0], y, s[3][1]], [s[2][0], y, s[2][1]], [s[1][0], y, s[1][1]]], [0, 1, 0], rc, [no, no, no, no]) } }
    // Iglesias: campanario cuadrado con aguja en un extremo.
    if (q.kind === 4 && q.h > 5 && REGION[venue.id] !== 'arab' && REGION[venue.id] !== 'asia' && n < 60) { let k = 0, m = 0; p.forEach(([x, z], i) => { const d = Math.hypot(x - cx, z - cz); if (d > m) { m = d; k = i } }); if (m > 7) { const l = Math.min(3.4, m * 0.2), tx = cx + (p[k][0] - cx) * 0.72, tz = cz + (p[k][1] - cz) * 0.72, y = top + Math.min(14, 3 + m * 0.35), s = [[tx - l, tz - l], [tx + l, tz - l], [tx + l, tz + l], [tx - l, tz + l]], ap = [tx, y + l * 3.2, tz]
      for (let i = 0; i < 4; i++) { const a = s[i], e = s[(i + 1) % 4], N = [(e[1] - a[1]) / (2 * l), 0, -(e[0] - a[0]) / (2 * l)]; quad(B, [[e[0], bottom, e[1]], [a[0], bottom, a[1]], [a[0], y, a[1]], [e[0], y, e[1]]], N, c, [no, no, no, no]); quad(B, [[e[0], y, e[1]], [a[0], y, a[1]], ap], [N[0] * 0.95, 0.3, N[2] * 0.95], tone(tiles[1]), [no, no, no]) } } }
    if (q.roof === 2) { const R = Math.min(...p.map(([x, z]) => Math.hypot(x - cx, z - cz))) * 0.9, b = B.pos.length / 3, dome = tone('#c9b26a'); for (let j = 0; j <= 6; j++) for (let i = 0; i <= 14; i++) { const a = (i / 14) * 6.2832, e = (j / 6) * 1.5708, N = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; B.pos.push(cx + N[0] * R, top + N[1] * R, cz + N[2] * R); B.nor.push(...N); B.col.push(...dome); B.face.push(...no); if (i && j) { const k = b + j * 15 + i; B.idx.push(k - 16, k - 1, k - 15, k - 15, k - 1, k) } } }
  }
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: night ? 0.5 : 1, side: T.DoubleSide })
  mat.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec4 face;varying vec4 vFace;flat varying vec2 vKind;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace=face;vKind=face.zw;')
    s.fragmentShader = 'varying vec4 vFace;flat varying vec2 vKind;float hs(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}\n' + s.fragmentShader.replace('#include <map_fragment>', `
      float st=floor(vKind.y+.5),id=vKind.x,isG=step(1.5,st)*step(st,2.5),isS=step(2.5,st),isW=step(.5,st);
      vec2 g=vec2(vFace.x/mix(2.7+id*1.5,1.7+id*.9,isG),vFace.y/(3.15+id*.25)),c=floor(g),f=fract(g);
      // De lejos las ventanas son más chicas que un píxel: se funden en su promedio.
      float fade=clamp(1.5-max(fwidth(g.y),fwidth(g.x))*2.2,0.,1.),sw=mix(.27,.06,isG),sh=mix(.28,.1,isG);
      // Uno de cada dos edificios de viviendas tiene balcones corridos: ventanal ancho, losa clara y baranda.
      float balc=step(.5,fract(id*7.3))*isW*(1.-isG)*(1.-isS)*step(9.,vFace.y+6.);sw=mix(sw,.07,balc);sh=mix(sh,.34,balc);
      float pane=step(sw,f.x)*step(f.x,1.-sw)*step(sh,f.y)*step(f.y,1.-sh*.7)*step(0.,vFace.y);pane=mix(mix(.24,.76,isG),pane,fade)*isW*(1.-isS);
      // Los galpones llevan chapa acanalada en vez de ventanas; los pisos, una línea de losa.
      float ribs=mix(1.,.9+.1*step(.5,fract(vFace.x*1.4)),isS*clamp(1.4-fwidth(vFace.x)*3.,0.,1.)),slab=1.-.1*isW*(1.-isS)*step(.93,f.y)*fade+balc*fade*(.16*step(f.y,.07)-.2*step(.07,f.y)*step(f.y,.1)-.06*step(.1,f.y)*step(f.y,.34)*step(.5,fract(vFace.x*4.))*clamp(1.4-fwidth(vFace.x)*8.,0.,1.));
      diffuseColor.rgb*=ribs*slab*(.93+.12*hs(vec2(id,floor(vFace.y/7.))));vec3 pan=mix(vec3(.10,.12,.135),vec3(.12,.19,.24),isG)*${night ? '.35' : '1.'};
      vec3 wall_=diffuseColor.rgb;float glassy=pane;`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,pan*(.75+.5*hs(c+id*37.)),glassy);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.92,.12+.12*id,glassy);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mix(0.,.3+.2*isG,glassy);')
      .replace('#include <emissivemap_fragment>', night ? `float lit=step(.58+id*.2,hs(c+id*91.));lit=mix(.3,lit,fade)*glassy;vec3 warm=mix(vec3(1.,.78,.48),vec3(.78,.9,1.),step(.66,hs(c*1.7+3.)));totalEmissiveRadiance+=warm*lit*(.6+.5*id);${theme.neon ? 'float edge=step(.965,fract(vFace.y/(9.+id*22.)))*isG;totalEmissiveRadiance+=edge*(.5+.5*cos(6.283*(id*3.+vec3(0.,.33,.67))))*1.4;' : ''}` : '#include <emissivemap_fragment>')
  }
  const out = []; let verts = 0
  for (const B of blocks.values()) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(B.pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(B.nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(B.col, 3)); g.setAttribute('face', new T.Float32BufferAttribute(B.face, 4)); g.setIndex(B.idx); g.computeBoundingSphere(); const m = new T.Mesh(g, mat); m.name = 'town'; m.receiveShadow = true; m.castShadow = quality > 0; m.matrixAutoUpdate = false; scene.add(m); out.push(m); verts += B.pos.length / 3 }
  return { meshes: out, verts, count: town.houses.length }
}
// Puentes: tablero y barandas sobre el agua o sobre otra calle.
export function bridges(scene, town, land, road, theme) {
  const pos = [], idx = [], clear = (x, z, r) => road.pts.every((p, i) => i % 2 || (p.x - x) ** 2 + (p.z - z) ** 2 > r * r)
  for (const q of town.ways) { if (q.kind !== 3 || q.w < 2.4) continue; const p = q.p; let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (len < 14 || !p.some(([x, z]) => town.wet(x, z)) || !p.every(([x, z]) => clear(x, z, 20 + q.w / 2))) continue
    const a = land.height(...p[0]), b = land.height(...p.at(-1)), top = Math.max(a, b, land.level + 4.5); let run = 0
    for (let i = 1; i < p.length; i++) { const u = p[i - 1], v = p[i], l = Math.hypot(v[0] - u[0], v[1] - u[1]); if (l < 0.2) continue; const nx = (-(v[1] - u[1]) / l) * q.w * 0.5, nz = ((v[0] - u[0]) / l) * q.w * 0.5, h = (r) => top + Math.sin(Math.min(1, r / len) * Math.PI) * Math.min(2.5, len * 0.012), y0 = h(run), y1 = h((run += l)), c = pos.length / 3
      for (const [x, z, y] of [[u[0] - nx, u[1] - nz, y0], [u[0] + nx, u[1] + nz, y0], [v[0] + nx, v[1] + nz, y1], [v[0] - nx, v[1] - nz, y1]]) pos.push(x, y, z, x, y - 1.3, z, x, y + 1, z)
      const e = (k, m) => c + k * 3 + m; for (const [A, C, D, E_] of [[e(0, 0), e(1, 0), e(2, 0), e(3, 0)], [e(0, 1), e(0, 2), e(3, 2), e(3, 1)], [e(1, 1), e(1, 2), e(2, 2), e(2, 1)], [e(0, 1), e(1, 1), e(2, 1), e(3, 1)]]) idx.push(A, C, D, A, D, E_) } }
  if (!idx.length) return null
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const flat = g.toNonIndexed(); flat.computeVertexNormals(); const m = new T.Mesh(flat, new T.MeshStandardMaterial({ color: new T.Color('#a9a8a2').multiplyScalar(theme.night ? 0.4 : 1), roughness: 0.9, side: T.DoubleSide })); m.name = 'bridges'; m.receiveShadow = true; scene.add(m); return m
}
