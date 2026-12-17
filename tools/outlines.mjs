// Genera src/outlines.json: el dibujo de cada circuito para el menú, sin bajar los 24 trazados.
import fs from 'node:fs'
import { venues, layout } from '../src/calendar.js'
import { track } from '../src/track.js'
import { outlinePath } from '../src/outline.js'
const out = {}
for (const v of venues) { const d = JSON.parse(fs.readFileSync('public/' + (v.file ? 'layouts/' + v.file + '.geojson' : 'contact.json'))); const pts = track(v.file ? layout(v, d) : d).pts; out[v.id] = outlinePath(pts, 430, 215, 15, 110).d }
fs.writeFileSync('src/outlines.json', JSON.stringify(out) + '\n')
console.log(Object.keys(out).length, 'trazados')
