import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { venues, roadOf } from '../src/calendar.js'
const dir = 'public/surround/', files = fs.existsSync(dir) ? fs.readdirSync(dir) : []
const open = (a, i) => { const out = []; let x = 0, z = 0; for (; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; out.push([x / 10, z / 10]) } return out }
test('cada circuito tiene sus alrededores de OpenStreetMap con su licencia', () => {
  for (const v of venues) { assert.ok(files.includes(v.id + '.json'), 'falta ' + v.id); const d = JSON.parse(fs.readFileSync(dir + v.id + '.json')); assert.equal(d.v, 1); assert.equal(d.id, v.id); assert.match(d.license, /ODbL.*OpenStreetMap/); assert.ok(d.w.length > 20, v.id + ' sin calles') }
})
test('ningún edificio real pisa la pista ni los boxes', () => {
  for (const f of files) {
    const d = JSON.parse(fs.readFileSync(dir + f)), v = venues.find((x) => x.id === d.id), road = roadOf(v, JSON.parse(fs.readFileSync(v.file ? 'public/layouts/' + v.file + '.geojson' : 'public/contact.json'))), min = (v.width || 6) + 1.5, grid = new Map()
    for (const p of road.pts) { const k = Math.floor(p.x / 20) + ',' + Math.floor(p.z / 20); (grid.get(k) || grid.set(k, []).get(k)).push(p) }
    for (const b of d.b) { assert.ok(b[0] > 0 && b[1] < b[0]); const p = open(b, 5); assert.ok(p.length >= 3 && p.flat().every(Number.isFinite))
      for (const [x, z] of p) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of grid.get(Math.floor(x / 20) + i + ',' + (Math.floor(z / 20) + j)) || []) assert.ok(Math.hypot(q.x - x, q.z - z) > min, `${d.id}: edificio a ${Math.hypot(q.x - x, q.z - z).toFixed(1)} m del eje`) }
  }
})
