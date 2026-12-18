import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { venues, roadOf } from '../src/calendar.js'
import { createSession } from '../src/session.js'
import { driver } from '../src/ai.js'
import { dt } from '../src/physics.js'
import { createTape, cameraSpots, pickSpot } from '../src/replay.js'
const v = venues.find((x) => x.id === 'monza'), road = roadOf(v, JSON.parse(fs.readFileSync('public/layouts/' + v.file + '.geojson')))
test('la repetición devuelve a cada auto a su lugar y resume la carrera', () => {
  const S = createSession(road, { mode: 'race', rivals: 5, laps: 3, seed: 8, weather: 'light' }), tape = createTape(S), me = driver(S.line, { skill: 0.96, seed: 1 }), truth = []
  for (let i = 0; i < 130 / dt; i++) { S.tick(S.phase === 'grid' ? {} : me(S.player.car, S.entries.map((e) => e.car), road, dt)); for (const e of S.events.splice(0)) if (e.type === 'go') tape.mark('go', 'Largada', ['me'], 6); tape.tick(); if (i % 977 === 0) truth.push([S.t, S.entries.map((e) => [e.car.s, e.car.d, e.car.u]), S.sky.wet]) }
  let worst = 0; for (const [t, cars, wet] of truth.slice(1)) { tape.read(t); S.entries.forEach((e, i) => { worst = Math.max(worst, Math.abs(e.car.s - cars[i][0]), Math.abs(e.car.d - cars[i][1])); assert.ok(Math.abs(e.car.u - cars[i][2]) < 2.5) }); assert.ok(Math.abs(S.sky.wet - wet) < 0.01) }
  assert.ok(worst < 0.35, 'error ' + worst); assert.ok(tape.bytes < 1.2e6, String(tape.bytes))
  const H = tape.highlights(); assert.ok(H.some((h) => h.m.type === 'go')); for (let i = 1; i < H.length; i++) assert.ok(H[i].a >= H[i - 1].b)
})
test('las cámaras de TV cubren la vuelta y no quedan sobre el asfalto', () => {
  for (const id of ['monza', 'monaco', 'spa']) { const w = venues.find((x) => x.id === id), r = roadOf(w, JSON.parse(fs.readFileSync('public/layouts/' + w.file + '.geojson'))), spots = cameraSpots(r)
    for (let s = 0; s < r.raw; s += 25) { const p = pickSpot(spots, s, r.raw), q = r.sample(s, 0); assert.ok(p && Math.hypot(p.x - q.x, p.z - q.z) < 260) }
    for (const p of spots) { let near = 1e9, width = 0; for (let k = -30; k <= 30; k += 2) { const q = r.sample(p.s + k, 0), d = Math.hypot(p.x - q.x, p.z - q.z); if (d < near) { near = d; width = q.width } } assert.ok(near > width, `${id} ${near} ${width}`) } }
})
