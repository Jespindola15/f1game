// Baja de OpenStreetMap lo que rodea a cada circuito y lo guarda recortado en data/osm/<circuito>.json.gz.
// Datos: © colaboradores de OpenStreetMap, licencia ODbL 1.0. Una consulta por circuito, con pausa entre ellas.
import fs from 'node:fs'
import zlib from 'node:zlib'
import { execSync } from 'node:child_process'
import { venues } from '../../src/calendar.js'
const HOSTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
const KEEP = /^(building|building:levels|building:min_level|building:material|building:colour|building:part|height|min_height|roof:shape|roof:colour|roof:height|roof:levels|name|name:es|name:en|highway|surface|lanes|width|bridge|tunnel|layer|oneway|sport|natural|water|waterway|landuse|leisure|leaf_type|amenity|tourism|man_made|aeroway|railway|power|place|barrier|historic|parking|golf|covered)$/
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), only = process.argv.slice(2)
// Suzuka no tiene trazado geográfico propio: se pide alrededor de su centro y se calza después con la pista del mapa.
function line(v) {
  if (!v.file) return [[34.8456, 136.5387]]
  const g = JSON.parse(fs.readFileSync(`public/layouts/${v.file}.geojson`)).features[0].geometry.coordinates, out = []; let last = null
  for (const [lon, lat] of g) { const d = last ? Math.hypot((lat - last[0]) * 111320, (lon - last[1]) * 111320 * Math.cos((lat * Math.PI) / 180)) : 1e9; if (d > 90) out.push((last = [lat, lon])) }
  return out
}
// Pedidos por recuadro, en tres partes livianas: el servidor es público y se satura con consultas pesadas.
function queries(v) {
  const pts = line(v), m = (k) => { const g = v.file ? k : k + 1500, la = pts.map((p) => p[0]), lo = pts.map((p) => p[1]), y = g / 111320, x = g / (111320 * Math.cos((la[0] * Math.PI) / 180)); return `[bbox:${[Math.min(...la) - y, Math.min(...lo) - x, Math.max(...la) + y, Math.max(...lo) + x].map((q) => q.toFixed(5)).join(',')}]` }
  const ask = (box, body, rel) => `[out:json][timeout:90]${box};(${body});out ${rel ? 'body' : 'tags'} geom qt;`
  return [
    ask(m(420), 'way["building"];way["building:part"];'),
    ask(m(420), 'way["highway"];way["railway"~"^(rail|subway|light_rail|tram|monorail)$"];node["natural"="tree"];way["natural"="tree_row"];way["barrier"~"^(city_wall|retaining_wall|hedge)$"];way["historic"];way["amenity"~"^(parking|marketplace|place_of_worship|theatre)$"];way["golf"];'),
    ask(m(1000), 'way["natural"~"^(water|wood|scrub|sand|beach|wetland|grassland|heath|bare_rock)$"];way["natural"="coastline"];way["landuse"];way["leisure"];way["tourism"];way["waterway"];way["aeroway"];nw["man_made"~"^(tower|bridge|pier|breakwater|chimney|crane|mast|water_tower|lighthouse|storage_tank|observation)"];node["power"="tower"];'),
    ask(m(2600), 'way["building"]["height"](if:number(t["height"])>=60);way["building"]["building:levels"](if:number(t["building:levels"])>=18);'),
    // Objetos compuestos: lagos, bosques y manzanas con patio. Necesitan la lista de tramos.
    ask(m(700), 'relation["building"];relation["natural"~"^(water|wood|scrub|sand|beach|wetland|grassland|heath|bare_rock)$"];relation["landuse"~"^(forest|grass|meadow|farmland|residential|commercial|industrial|retail|reservoir|basin|recreation_ground|cemetery|orchard|vineyard|construction|military)$"];relation["leisure"~"^(park|pitch|golf_course|garden|stadium|track|nature_reserve|swimming_pool)$"];relation["amenity"~"^(parking|place_of_worship)$"];relation["tourism"];relation["man_made"~"^(pier|breakwater|bridge)$"];relation["golf"];', true),
  ]
}
const r6 = (x) => Math.round(x * 1e6) / 1e6
function trim(json) {
  const out = [], seen = new Set()
  for (const e of json.elements) {
    const id = e.type[0] + e.id; if (seen.has(id)) continue; seen.add(id)
    const t = Object.fromEntries(Object.entries(e.tags || {}).filter(([k]) => KEEP.test(k))); if (!Object.keys(t).length) continue
    if (e.type === 'node') out.push({ i: id, t, p: [r6(e.lon), r6(e.lat)] })
    else if (e.type === 'way' && e.geometry) out.push({ i: id, t, g: e.geometry.filter(Boolean).map((p) => [r6(p.lon), r6(p.lat)]) })
    else if (e.type === 'relation') { const m = (e.members || []).filter((q) => q.geometry).map((q) => ({ r: q.role === 'inner' ? 1 : 0, g: q.geometry.filter(Boolean).map((p) => [r6(p.lon), r6(p.lat)]) })); if (m.length) out.push({ i: id, t, m }) }
  }
  return out
}
fs.mkdirSync('data/osm', { recursive: true }); let failed = 0
const save = (id) => { try { execSync(`git add -f data/osm/${id}.json.gz && git commit -qm "Mapa de ${id} (OpenStreetMap, ODbL)" && git pull -q --rebase && git push -q`, { stdio: 'inherit' }) } catch { console.log('no se pudo guardar', id) } }
async function ask(q, label) {
  for (let k = 0; k < 14; k++) {
    const host = HOSTS[k % 3 === 2 ? 1 + (Math.floor(k / 3) % 2) : 0]
    try {
      const r = await fetch(host, { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'User-Agent': 'APEX-f1game/1.0 (+https://github.com/Jespindola15/f1game)', Accept: 'application/json' }, signal: AbortSignal.timeout(120000) })
      const t = await r.text(); if (!r.ok) throw Error('HTTP ' + r.status); if (t[0] !== '{') throw Error(t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 200)); const j = JSON.parse(t); if (j.remark) throw Error(j.remark); return j
    } catch (e) { console.log(label, new URL(host).host, e.message.slice(0, 220)); await wait(Math.min(60000, 6000 + k * 6000)) }
  }
  return null
}
const PARTS = 5, at = (id) => `data/osm/${id}.json.gz`, had = (id) => { try { return JSON.parse(zlib.gunzipSync(fs.readFileSync(at(id)))) } catch { return null } }
const todo = venues.filter((v) => (!only.length || only.includes(v.id)) && !had(v.id)?.full), start = Date.now()
for (const v of todo) {
  if (Date.now() - start > 100 * 60000) break
  const old = had(v.id), parts = []; let date = old?.date, ok = true
  for (const [i, q] of queries(v).entries()) { if (old && i < PARTS - 1) continue; const j = await ask(q, v.id + ' ' + (i + 1)); if (!j) { ok = false; break } date = j.osm3s?.timestamp_osm_base; parts.push(...j.elements); await wait(2500) }
  if (!ok) { failed++; continue }
  const e = [...(old?.elements || []), ...trim({ elements: parts })]
  fs.writeFileSync(at(v.id), zlib.gzipSync(JSON.stringify({ id: v.id, full: 1, date, license: 'ODbL 1.0, © colaboradores de OpenStreetMap', elements: e }), { level: 9 }))
  console.log(v.id, e.length, 'elementos,', e.filter((x) => x.m).length, 'compuestos,', e.filter((x) => x.t.building).length, 'edificios,', Math.round(fs.statSync(at(v.id)).size / 1024), 'KB'); if (process.env.CI) save(v.id)
}
if (failed) { console.log('Faltaron', failed); process.exitCode = 0 }
// Segunda tanda: completa los circuitos que faltaron.
