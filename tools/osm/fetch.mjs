// Baja de OpenStreetMap lo que rodea a cada circuito y lo guarda recortado en data/osm/<circuito>.json.gz.
// Datos: © colaboradores de OpenStreetMap, licencia ODbL 1.0. Una consulta por circuito, con pausa entre ellas.
import fs from 'node:fs'
import zlib from 'node:zlib'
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
function query(v) {
  const pts = line(v), ring = pts.map((p) => p.map((x) => x.toFixed(5)).join(',')).join(','), extra = v.file ? 0 : 1300, near = (m) => `(around:${m + extra},${ring})`
  const lat = pts.reduce((a, p) => a + p[0], 0) / pts.length, lon = pts.reduce((a, p) => a + p[1], 0) / pts.length, wide = (m) => `(around:${m},${lat.toFixed(5)},${lon.toFixed(5)})`
  return `[out:json][timeout:240][maxsize:700000000];(
wr["building"]${near(420)};wr["building:part"]${near(420)};
wr["building"]["height"]${wide(3200)}(if:number(t["height"])>=45);wr["building"]["building:levels"]${wide(3200)}(if:number(t["building:levels"])>=14);
way["highway"]${near(380)};way["railway"~"^(rail|subway|light_rail|tram|monorail)$"]${near(380)};way["aeroway"]${near(900)};
wr["natural"~"^(water|wood|scrub|sand|beach|wetland|grassland|heath|bare_rock)$"]${near(1100)};wr["landuse"]${near(700)};wr["leisure"]${near(600)};
wr["amenity"~"^(parking|marketplace|place_of_worship|theatre)$"]${near(420)};wr["tourism"]${near(700)};wr["golf"]${near(400)};
way["waterway"]${near(700)};way["natural"="coastline"]${wide(5200)};way["natural"="tree_row"]${near(260)};node["natural"="tree"]${near(170)};
nwr["man_made"~"^(tower|bridge|pier|breakwater|chimney|crane|mast|water_tower|lighthouse|storage_tank|observation)"]${near(1500)};node["power"="tower"]${near(700)};way["historic"]${near(500)};way["barrier"~"^(city_wall|retaining_wall|hedge)$"]${near(250)};
);out tags geom qt;`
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
for (const v of venues) {
  const file = `data/osm/${v.id}.json.gz`; if (only.length ? !only.includes(v.id) : fs.existsSync(file)) continue
  let done = false
  for (let k = 0; k < 9 && !done; k++) {
    const host = HOSTS[k % HOSTS.length]
    try {
      const r = await fetch(host, { method: 'POST', body: new URLSearchParams({ data: query(v) }), headers: { 'User-Agent': 'APEX-f1game/1.0 (+https://github.com/Jespindola15/f1game)' }, signal: AbortSignal.timeout(280000) })
      if (!r.ok) throw Error('HTTP ' + r.status); const j = await r.json(); if (j.remark) throw Error(j.remark); const e = trim(j); if (e.length < 20) throw Error('muy pocos datos: ' + e.length)
      fs.writeFileSync(file, zlib.gzipSync(JSON.stringify({ id: v.id, date: j.osm3s?.timestamp_osm_base, license: 'ODbL 1.0, © colaboradores de OpenStreetMap', elements: e }), { level: 9 }))
      console.log(v.id, e.length, 'elementos,', e.filter((x) => x.t.building).length, 'edificios,', Math.round(fs.statSync(file).size / 1024), 'KB'); done = true
    } catch (e) { console.log(v.id, new URL(host).host, e.message.slice(0, 160)); await wait(12000 + k * 9000) }
  }
  if (!done) failed++; await wait(7000)
}
if (failed) { console.log('Faltaron', failed); process.exitCode = 0 }
