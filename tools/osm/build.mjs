// Convierte los datos de OpenStreetMap (© colaboradores de OpenStreetMap, ODbL 1.0) a public/surround/<circuito>.json:
// mismas coordenadas que la pista, en decímetros, sólo lo que se llega a ver desde ella.
// Uso: node tools/osm/build.mjs <carpeta con los .json.gz> [circuitos…]
import fs from 'node:fs'
import zlib from 'node:zlib'
import { venues, roadOf, layout } from '../../src/calendar.js'
const [, , dir, ...only] = process.argv, OUT = 'public/surround'
fs.mkdirSync(OUT, { recursive: true })
const num = (s) => { const n = parseFloat(String(s ?? '').replace(',', '.')); return Number.isFinite(n) ? (/ft|'/.test(s) ? n * 0.3048 : n) : 0 }
const areaOf = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2 }
const centre = (p) => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1] } return [x / p.length, z / p.length] }
const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c }
// Douglas-Peucker sobre una línea abierta.
function thin(p, tol) {
  if (p.length < 3) return p
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const todo = [[0, p.length - 1]]
  while (todo.length) { const [a, b] = todo.pop(), dx = p[b][0] - p[a][0], dz = p[b][1] - p[a][1], l = Math.hypot(dx, dz); let m = tol, at = 0; for (let i = a + 1; i < b; i++) { const d = l > 1e-6 ? Math.abs((p[i][0] - p[a][0]) * dz - (p[i][1] - p[a][1]) * dx) / l : Math.hypot(p[i][0] - p[a][0], p[i][1] - p[a][1]); if (d > m) { m = d; at = i } } if (at) { keep[at] = 1; todo.push([a, at], [at, b]) } }
  return p.filter((_, i) => keep[i])
}
// Recorta un anillo contra un recuadro (Sutherland-Hodgman).
function clip(p, [x0, z0, x1, z1]) { for (const [k, v, s] of [[0, x0, 1], [0, x1, -1], [1, z0, 1], [1, z1, -1]]) { const out = []; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[j], b = p[i], ia = (a[k] - v) * s >= 0, ib = (b[k] - v) * s >= 0; if (ia !== ib) { const t = (v - a[k]) / (b[k] - a[k]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) } if (ib) out.push(b) } p = out; if (!p.length) return p } return p }
const open = (p) => (p.length > 1 && Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 0.05 ? p.slice(0, -1) : p)
const ring = (p, tol) => { p = open(p); if (p.length < 3) return null; let far = 0, m = 0; p.forEach((q, i) => { const d = Math.hypot(q[0] - p[0][0], q[1] - p[0][1]); if (d > m) { m = d; far = i } }); const r = [...thin(p.slice(0, far + 1), tol), ...thin([...p.slice(far), p[0]], tol).slice(1, -1)]; return r.length > 2 ? r : null }
// Une los tramos de una relación hasta cerrar anillos.
function join(parts, every = false) {
  const left = parts.map((p) => [...p]), out = [], same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.3
  while (left.length) { let r = left.pop(), go = true; while (go && !same(r[0], r.at(-1))) { go = false; for (let i = 0; i < left.length; i++) { const q = left[i]; if (same(r.at(-1), q[0])) r = [...r, ...q.slice(1)]; else if (same(q.at(-1), r[0])) r = [...q, ...r.slice(1)]; else if (!every && same(r.at(-1), q.at(-1))) r = [...r, ...q.reverse().slice(1)]; else if (!every && same(r[0], q[0])) r = [...q.reverse(), ...r.slice(1)]; else continue; left.splice(i, 1); go = true; break } } out.push(r) }
  return out
}
// Mar: la costa deja la tierra a su izquierda. Se cierra contra un recuadro, caminando por el borde.
function sea(lines, B) {
  const [x0, z0, x1, z1] = B, W = x1 - x0, H = z1 - z0, P = 2 * (W + H), inn = ([x, z]) => x > x0 && x < x1 && z > z0 && z < z1, out = [], chains = []
  // Con z hacia el sur, el agua queda a la derecha del avance también en este plano.
  const cut = (a, b) => { let best = 2; for (const [k, v] of [[0, x0], [0, x1], [1, z0], [1, z1]]) { const d = b[k] - a[k]; if (Math.abs(d) < 1e-9) continue; const t = (v - a[k]) / d; if (t > 0 && t < best) { const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; if (q[0] >= x0 - 1e-6 && q[0] <= x1 + 1e-6 && q[1] >= z0 - 1e-6 && q[1] <= z1 + 1e-6) best = t } } return best <= 1 ? [a[0] + (b[0] - a[0]) * best, a[1] + (b[1] - a[1]) * best] : null }
  for (const l of join(lines, true)) {
    if (Math.hypot(l[0][0] - l.at(-1)[0], l[0][1] - l.at(-1)[1]) < 0.3 && l.every(inn)) { chains.push({ closed: true, p: l }); continue }
    let cur = null; for (let i = 0; i < l.length; i++) { const a = l[i - 1], b = l[i]; if (inn(b)) { if (!cur) cur = a ? [cut(a, b) || b] : []; cur.push(b) } else if (cur) { cur.push(cut(a, b) || a); chains.push({ p: cur }); cur = null } } if (cur) chains.push({ p: cur, loose: true })
  }
  // Recorrido del borde: arriba → derecha → abajo → izquierda (sentido horario en pantalla).
  const edge = ([x, z]) => { const d = [Math.abs(z - z0), Math.abs(x - x1), Math.abs(z - z1), Math.abs(x - x0)], k = d.indexOf(Math.min(...d)); return k === 0 ? x - x0 : k === 1 ? W + z - z0 : k === 2 ? W + H + (x1 - x) : 2 * W + H + (z1 - z) }
  const corner = [[W, [x1, z0]], [W + H, [x1, z1]], [2 * W + H, [x0, z1]], [P, [x0, z0]]], ends = chains.filter((c) => !c.closed && c.p.length > 1).map((c) => ({ p: c.p, a: edge(c.p[0]), b: edge(c.p.at(-1)) })), used = new Set()
  for (const c of ends) {
    if (used.has(c)) continue; let r = [], q = c
    for (let guard = 0; guard < 99 && !used.has(q); guard++) { used.add(q); r.push(...q.p); let best = null, m = 1e12; for (const o of ends) { const d = (o.a - q.b + P) % P; if (d < m && (!used.has(o) || o === c)) { m = d; best = o } } for (const [at, k] of [...corner.map(([e, k]) => [(e - q.b + P) % P, k])].sort((a, b) => a[0] - b[0])) if (at < m) r.push(k); if (!best) break; q = best }
    if (r.length > 2) out.push(r)
  }
  // Islas: anillos con la tierra adentro; si el agua está adentro es un mar cerrado.
  const rings = chains.filter((c) => c.closed).map((c) => c.p), isles = rings.filter((p) => areaOf(p) < 0)
  out.push(...rings.filter((p) => areaOf(p) > 0)); return { out, isles }
}
// Lugares icónicos que el juego dibuja con su propia forma: se ubican donde están y su planta no se levanta como un edificio más.
const PLACES = { baku: { baku: /flame tower|alov qüll/i }, singapore: { singapore: /marina bay sands/i, rueda: /singapore flyer/i }, austin: { austin: (e) => /^(w847781224|n7911006730)$/.test(e.i) }, lasvegas: { lasvegas: /^(msg )?sphere|the sphere/i, rueda: /high roller/i, eiffel: /^eiffel tower$/i }, montreal: { montreal: /biosph/i }, miami: { miami: /hard rock stadium/i }, lusail: { lusail: /katara towers|crescent tower|fairmont|raffles/i }, mexico: { mexico: /foro sol|estadio gnp|autódromo.*estadio/i }, yasmarina: { yasmarina: /w abu dhabi|yas viceroy|yas hotel|w hotel/i }, jeddah: {}, monaco: { iglesia: /sainte[- ]d[ée]vote/i, casino: /^casino/i } }
// El modelo de Suzuka tiene su propio sistema de coordenadas: giro, escala y posición que lo calzan con la pista del mapa (error medio 2,5 m).
const SUZUKA = { at: [136.5387, 34.8456], c: 0.7697961987549818, s: -0.6301469366297799, tx: -536.1960971724378, tz: 208.00538651451782 }
const LEVEL = { monaco: 21, singapore: 14, baku: 13, jeddah: 9, lasvegas: 8, saopaulo: 8, mexico: 7, shanghai: 12, madrid: 12 }
const HIGH = { house: 6.2, detached: 6.2, terrace: 6.6, semidetached_house: 6.4, bungalow: 4.4, garage: 2.9, garages: 2.9, shed: 2.7, hut: 2.9, greenhouse: 3.2, kiosk: 3, roof: 4.6, carport: 2.7, apartments: 17, residential: 13, hotel: 24, office: 18, commercial: 11, retail: 7, industrial: 8.5, warehouse: 9, hangar: 11, school: 8.5, church: 13, cathedral: 22, mosque: 12, stadium: 22, hospital: 18, university: 13, parking: 11, farm_auxiliary: 5, barn: 6.5, service: 3.2, toilets: 3, grandstand: 9, train_station: 9, pavilion: 5 }
const GLASS = /shanghai|singapore|miami|austin|lasvegas|melbourne|montreal|baku|jeddah|sakhir|lusail|yasmarina/
const KIND = (t, h, area, id) => { const b = t.building || t['building:part']; if (/^(roof|carport|canopy)$/.test(b)) return 6; if (/church|cathedral|chapel|mosque|temple|shrine/.test(b) || t.amenity === 'place_of_worship') return 4; if (/industrial|warehouse|hangar|garage|shed|farm|barn|service|greenhouse|storage/.test(b)) return 3; if (/house|detached|terrace|bungalow|villa|cabin|hut/.test(b) || (b === 'yes' && area < 260 && h < 10.5)) return 0; if ((h > 48 && GLASS.test(id) && !/apartments|residential/.test(b)) || (/office/.test(b) && h > 16) || /glass/.test(t['building:material'] || '')) return 2; if (/commercial|retail|supermarket|hospital|school|university|public|civic|stadium|train_station|sports/.test(b)) return 5; return 1 }
const HOLD = { pier: 'z', breakwater: 'r' }
const COVER = (t) => {
  if (t.natural === 'water' || /^(reservoir|basin)$/.test(t.landuse) || t.waterway === 'riverbank' || t.waterway === 'dock' || t.leisure === 'marina' && 0) return 'a'
  if (t.leisure === 'swimming_pool') return 'o'
  if (t.natural === 'wood' || t.landuse === 'forest') return 'w'
  if (/^(sand|beach)$/.test(t.natural) || t.golf === 'bunker') return 's'
  if (/^(scrub|heath|wetland)$/.test(t.natural)) return 'b'
  if (t.natural === 'bare_rock') return 'r'
  if (t.amenity === 'parking' && !/underground|multi-storey|rooftop/.test(t.parking || '')) return 'p'
  if (t.leisure === 'pitch' || t.leisure === 'track') return /tennis|basketball|multi|netball/.test(t.sport || '') || /tartan|acrylic|asphalt|concrete/.test(t.surface || '') ? 'c' : 't'
  if (t.golf === 'fairway' || t.golf === 'green') return 't'
  if (/^(farmland|farmyard|vineyard|orchard)$/.test(t.landuse)) return t.landuse === 'farmyard' ? 'd' : 'f'
  if (/^(grass|meadow|village_green|recreation_ground|cemetery|flowerbed|greenfield)$/.test(t.landuse) || /^(park|garden|golf_course|playground|nature_reserve|dog_park|common)$/.test(t.leisure) || t.natural === 'grassland') return 'g'
  if (/^(brownfield|construction|quarry|landfill)$/.test(t.landuse)) return 'd'
  if (/^(residential|commercial|industrial|retail|railway|education|religious)$/.test(t.landuse)) return 'u'
  if (/^(apron|helipad)$/.test(t.aeroway)) return 'p'
  return null
}
const WIDE = { motorway: 15, trunk: 14, primary: 12, secondary: 10, tertiary: 8.5, unclassified: 7, residential: 7, living_street: 6, service: 4.4, pedestrian: 6, track: 3, footway: 2.2, cycleway: 2.6, path: 1.8, steps: 2.4, busway: 7 }
for (const v of venues.filter((v) => (!only.length || only.includes(v.id)) && fs.existsSync(`${dir}/${v.id}.json.gz`))) {
  const geo = JSON.parse(fs.readFileSync(v.file ? `public/layouts/${v.file}.geojson` : 'public/contact.json')), road = roadOf(v, geo), scale = v.file ? layout(v, geo).scale : 1, [lon, lat] = v.file ? geo.features[0].geometry.coordinates[0] : SUZUKA.at, kx = 111320 * Math.cos((lat * Math.PI) / 180) * scale, kz = 111320 * scale
  const src = JSON.parse(zlib.gunzipSync(fs.readFileSync(`${dir}/${v.id}.json.gz`))), flat = ([x, y]) => [(x - lon) * kx, (lat - y) * kz], P = v.file ? flat : (q) => { const [X, Z] = flat(q), a = X - SUZUKA.tx, b = Z - SUZUKA.tz, n = SUZUKA.c ** 2 + SUZUKA.s ** 2; return [(SUZUKA.c * a + SUZUKA.s * b) / n, (SUZUKA.c * b - SUZUKA.s * a) / n] }, raw = road.raw
  const E = src.elements.map((e) => ({ t: e.t, i: e.i, p: e.p && P(e.p), g: e.g?.map(P), m: e.m?.map((q) => ({ r: q.r, g: q.g.map(P) })) }))
  const xs = road.pts.map((p) => p.x), zs = road.pts.map((p) => p.z), B = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)], grid = new Map(), C = 60
  road.pts.forEach((p, i) => { const k = Math.floor(p.x / C) + ',' + Math.floor(p.z / C); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i) })
  const near = (x, z, max = 600) => { let b = max * max, at = -1; const n = Math.ceil(max / C), cx = Math.floor(x / C), cz = Math.floor(z / C); for (let r = 0; r <= n; r++) { if (at >= 0 && (r - 1) * C > Math.sqrt(b)) break; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r) for (const k of grid.get(cx + i + ',' + (cz + j)) || []) { const d = (road.pts[k].x - x) ** 2 + (road.pts[k].z - z) ** 2; if (d < b) { b = d; at = k } } } return { d: Math.sqrt(b), i: at } }
  const local = (x, z, i) => { const p = road.pts[i]; return (x - p.x) * Math.cos(p.h) + (z - p.z) * Math.sin(p.h) }
  // Lugar que ocupan la pista, los boxes y sus defensas: ahí no puede haber edificios.
  const PL = road.pit, taken = (x, z, gap) => { const q = near(x, z, 70); if (q.i < 0) return false; const s = q.i * road.ds, d = local(x, z, q.i), side = Math.sign(d) || 1, w = road.sample(s, d).wall; if (q.d < Math.max(w, (v.width || 6) + 1) + gap) return true; if (PL && side === PL.side) { const at = PL.local(s); if (at > PL.boxes.at(-1).s - 30 && at < PL.boxes[0].s + 30) return q.d < PL.out + (v.id === 'silverstone' ? 42 : 14); if (at > PL.from - 10 && at < PL.to + 10) return q.d < PL.out + 2 } return false }
  const edge = (p) => { const out = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3); for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]) } return out }
  const rings = (e) => (e.g ? [{ o: e.g, h: [] }] : (() => { const o = join(e.m.filter((q) => !q.r).map((q) => q.g)), h = join(e.m.filter((q) => q.r).map((q) => q.g)); return o.filter((p) => p.length > 3).map((p) => ({ o: p, h: h.filter((q) => q.length > 3 && inside(p, ...q[0])) })) })())
  const I = (p) => { const out = []; let a = 0, b = 0; for (const q of p) { const x = Math.round(q[0] * 10), z = Math.round(q[1] * 10); out.push(x - a, z - b); a = x; b = z } return out }
  // ---------- Edificios ----------
  const all = [], stands = [], marks = []
  for (const e of E) {
    const b = e.t.building || e.t['building:part']; if (!b || /^(no|ruins|entrance|bridge)$/.test(b) || e.t.layer < 0 || e.p) continue
    for (const { o } of rings(e)) {
      const p = ring(o, 0.5); if (!p) continue; const area = Math.abs(areaOf(p)); if (area < 9 || area > 160000) continue
      const c = centre(p), part = !e.t.building, lv = num(e.t['building:levels']), h = num(e.t.height) || (lv ? lv * 3.15 + (num(e.t['roof:levels']) ? 2.4 : 0.8) : 0) || HIGH[b] || (area < 45 ? 3.2 : area < 120 ? 5 : area < 300 ? (LEVEL[v.id] ? LEVEL[v.id] * 0.8 : 6.4) : LEVEL[v.id] || 8.5)
      const low = num(e.t.min_height) || num(e.t['building:min_level']) * 3.15 || 0
      all.push({ p: areaOf(p) < 0 ? p.reverse() : p, area, c, h: Math.min(h, 900), low: low < h ? low : 0, part, t: e.t, b, kind: KIND(e.t, h, area, v.id) })
    }
  }
  // Murallas antiguas: cada tramo es un cuerpo de piedra de 2,6 m de espesor.
  for (const e of E) if (e.g && (e.t.barrier === 'city_wall' || /^(citywalls|city_wall)$/.test(e.t.historic || ''))) { const g = thin(e.g, 0.6); for (let i = 1; i < g.length; i++) { const a = g[i - 1], b = g[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1.5) continue; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], o = [-u[1] * 1.3, u[0] * 1.3], p = [[a[0] + o[0], a[1] + o[1]], [a[0] - o[0], a[1] - o[1]], [b[0] - o[0], b[1] - o[1]], [b[0] + o[0], b[1] + o[1]]]; all.push({ p: areaOf(p) < 0 ? p.reverse() : p, area: Math.max(130, l * 2.6), c: centre(p), h: num(e.t.height) || 9, low: 0, part: false, t: {}, b: 'wall', kind: 7 }) } }
  // Si el edificio está dividido en partes con su propia altura, se usan las partes.
  const parts = all.filter((q) => q.part); for (const q of all) if (!q.part) { let s = 0; for (const r of parts) if (Math.abs(r.c[0] - q.c[0]) < 250 && Math.abs(r.c[1] - q.c[1]) < 250 && inside(q.p, ...r.c) && !r.low) s += r.area; q.split = s > q.area * 0.55 }
  // Cada lugar: centro, rumbo del lado más largo y medidas.
  const places = {}, plots = []; for (const [id, re] of Object.entries(PLACES[v.id] || {})) { const hits = E.filter((e) => (re.test ? re.test(e.t.name || '') || re.test(e.t['name:en'] || '') : re(e))).filter((e) => e.t.building || e.t.tourism || e.t.leisure || e.t.man_made || e.t['building:part'] || e.t.amenity); const tall = hits.filter((e) => num(e.t.height) > 80 || num(e.t['building:levels']) > 30); if (tall.length) hits.splice(0, hits.length, ...tall); const pts = hits.flatMap((e) => e.p ? [e.p] : rings(e).flatMap((r) => open(r.o))); if (!pts.length) continue; for (const e of hits) if (!e.p) for (const r of rings(e)) plots.push(r.o); const c = centre(pts); let a = 0, w = 0, l = 0; for (let k = 0; k < 36; k++) { const u = [Math.cos((k * Math.PI) / 36), Math.sin((k * Math.PI) / 36)], s = pts.map((p) => p[0] * u[0] + p[1] * u[1]), q = Math.max(...s) - Math.min(...s); if (q > l) { l = q; a = (k * Math.PI) / 36 } if (!w || q < w) w = q } places[id] = [Math.round(c[0]), Math.round(c[1]), Math.round(a * 1000) / 1000, Math.round(l), Math.round(w), Math.round(near(...c, 900).d)] }
  if (Object.keys(places).length) console.log('  lugares', JSON.stringify(places))
  const list = []
  for (const q of all) {
    if (q.split || plots.some((o) => inside(o, ...q.c))) continue
    const pts = edge(q.p); let d = 1e9, hit = false; for (const [x, z] of pts) { const n = near(x, z, 900); d = Math.min(d, n.i < 0 ? 900 : n.d); if (!hit && taken(x, z, 1.2)) hit = true } if (d < 70 && road.pts.some((p, i) => i % 3 === 0 && inside(q.p, p.x, p.z))) hit = true
    const stand = q.b === 'grandstand' || /tribune|tribüne|grandstand|tribuna/i.test(q.t.name || '')
    if (stand && d < 90) { const n = near(...q.c, 200); if (n.i >= 0) { let a = 1e9, b = -1e9; for (const [x, z] of q.p) { const p = road.pts[n.i], s = (x - p.x) * Math.sin(p.h) - (z - p.z) * Math.cos(p.h); a = Math.min(a, s); b = Math.max(b, s) } stands.push([Math.round(n.i * road.ds + (a + b) / 2), Math.sign(local(...q.c, n.i)), Math.round(b - a)]) } continue }
    if (q.t.name && (q.h > 35 || q.t.tourism || q.t.historic || q.area > 6000)) marks.push({ n: q.t['name:en'] || q.t.name, x: Math.round(q.c[0]), z: Math.round(q.c[1]), h: Math.round(q.h), d: Math.round(d), area: Math.round(q.area) })
    if (hit || !(d < (q.area < 40 ? 90 : q.area < 120 ? 280 : 520) || q.h > d / 15)) continue
    list.push({ ...q, d })
  }
  list.sort((a, b) => a.d / (6 + a.h) - b.d / (6 + b.h)); list.length = Math.min(list.length, 3200)
  const color = (t) => (/^#[0-9a-f]{6}$/i.test(t['building:colour'] || '') ? parseInt(t['building:colour'].slice(1), 16) : 0), roof = (t, q) => (/gabled|hipped|pyramidal|half-hipped|gambrel|mansard/.test(t['roof:shape']) ? 1 : t['roof:shape'] === 'flat' ? 0 : t['roof:shape'] === 'dome' ? 2 : q.kind === 0 && !/sakhir|jeddah|lusail|yasmarina/.test(v.id) ? 1 : 0)
  // ---------- Suelo ----------
  const M = 1000, box = [B[0] - M, B[1] - M, B[2] + M, B[3] + M], seen = (p) => p.some(([x, z]) => x > box[0] && x < box[2] && z > box[1] && z < box[3]), cover = []
  for (const e of E) { if (e.p) continue; const k = COVER(e.t) || HOLD[e.t.man_made] || (e.t.highway === 'pedestrian' && e.g && Math.hypot(e.g[0][0] - e.g.at(-1)[0], e.g[0][1] - e.g.at(-1)[1]) < 0.3 ? 'z' : null); if (!k || (e.g && k !== 'a' && Math.hypot(e.g[0][0] - e.g.at(-1)[0], e.g[0][1] - e.g.at(-1)[1]) > 0.5)) continue
    for (const { o, h } of rings(e)) { const q = clip(open(o), box); if (q.length < 3) continue; const p = ring(q, k === 'a' ? 1 : 1.5); if (!p) continue; const area = Math.abs(areaOf(p)); if (area < (k === 'o' ? 15 : 60)) continue; cover.push({ k, area, p, h: h.map((q) => ring(q, 1.5)).filter((q) => q && Math.abs(areaOf(q)) > 60) }) } }
  cover.sort((a, b) => b.area - a.area)
  const coast = E.filter((e) => e.t.natural === 'coastline' && e.g).map((e) => e.g), S = coast.length ? sea(coast, [B[0] - 1400, B[1] - 1400, B[2] + 1400, B[3] + 1400]) : { out: [], isles: [] }
  // ---------- Calles ----------
  const ways = [], rails = []
  for (const e of E) { if (!e.g || (e.t.tunnel && e.t.tunnel !== 'no') || e.t.layer < 0) continue
    if (e.t.railway && !e.t.highway) { if (seen(e.g)) rails.push(I(thin(e.g, 0.8))); continue }
    const hw = e.t.highway || (e.t.waterway && /river|canal|stream/.test(e.t.waterway) ? 'water' : e.t.aeroway === 'runway' ? 'runway' : e.t.aeroway === 'taxiway' ? 'taxi' : null); if (!hw || /raceway|proposed|construction|corridor|elevator|platform/.test(hw)) continue
    const base = hw.replace('_link', ''), lanes = num(e.t.lanes), w = num(e.t.width) || (hw === 'water' ? { river: 14, canal: 8, stream: 2 }[e.t.waterway] : hw === 'runway' ? 45 : hw === 'taxi' ? 18 : /_link$/.test(hw) ? 5.5 : lanes > 1 && WIDE[base] > 5 ? lanes * 3.2 + 1 : (WIDE[base] || 4) * (e.t.oneway === 'yes' && WIDE[base] > 8 ? 0.72 : 1))
    const p = thin(e.g, 0.7); if (!seen(p)) continue; const d = Math.min(...p.filter((_, i) => i % 3 === 0).map(([x, z]) => near(x, z, 900).d)); if (d > (w < 3 ? 160 : 900)) continue
    ways.push([hw === 'water' ? 2 : w < 3 ? 1 : e.t.bridge && e.t.bridge !== 'no' ? 3 : 0, Math.round(w * 10), ...I(p)]) }
  // ---------- Árboles ----------
  let trees = E.filter((e) => e.p && e.t.natural === 'tree').map((e) => e.p); for (const e of E) if (e.t.natural === 'tree_row' && e.g) for (const q of edge(e.g).filter((_, i) => i % 3 === 0)) trees.push(q)
  trees = trees.map((p) => [...p, near(...p, 260).d]).filter((p) => p[2] < 250 && !taken(p[0], p[1], 2.2)).sort((a, b) => a[2] - b[2]).slice(0, 2600).map((p) => [p[0], p[1]])
  const towers = E.filter((e) => /^(tower|water_tower|chimney|lighthouse|storage_tank|crane|observation)/.test(e.t.man_made || '') && (num(e.t.height) > 12 || /water_tower|storage_tank|lighthouse/.test(e.t.man_made))).map((e) => [...(e.p || centre(e.g || e.m[0].g)), num(e.t.height)]).filter((q) => near(q[0], q[1], 1200).i >= 0).slice(0, 30)
  const out = { v: 1, id: v.id, date: src.date, license: 'ODbL 1.0, © colaboradores de OpenStreetMap', b: list.map((q) => [Math.round(q.h * 10), Math.round(q.low * 10), q.kind, roof(q.t, q), color(q.t), ...I(q.p)]), c: cover.map((q) => [q.k, I(q.p), ...q.h.map(I)]), sea: S.out.map((p) => I(thin(p, 2.5))), isles: S.isles.map((p) => I(ring(p, 1.5) || p)), w: ways, r: rails, t: I(trees), s: stands, k: places, o: towers.map((q) => q.map(Math.round)) }
  fs.writeFileSync(`${OUT}/${v.id}.json`, JSON.stringify(out)); marks.sort((a, b) => a.d - b.d); fs.writeFileSync(`${dir}/${v.id}.marks.json`, JSON.stringify(marks))
  const size = fs.statSync(`${OUT}/${v.id}.json`).size
  console.log(v.id, 'edificios', list.length, 'de', all.length, '| vértices', list.reduce((a, q) => a + q.p.length, 0), '| suelo', cover.length, '| mar', S.out.length, S.isles.length, '| calles', ways.length, '| árboles', trees.length, '| tribunas', stands.length, '|', Math.round(size / 1024), 'KB, comprimido', Math.round(zlib.brotliCompressSync(fs.readFileSync(`${OUT}/${v.id}.json`)).length / 1024), 'KB')
}
