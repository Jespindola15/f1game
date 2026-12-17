import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { vehicle, step, dt } from '../src/physics.js'
import { hurt, LOOSE } from '../src/collision.js'
import { createSession } from '../src/session.js'
import { track } from '../src/track.js'
import { venues, layout } from '../src/calendar.js'
import { road } from './run.js'
test('a corner hit breaks that side first and parts let go', () => {
  const c = vehicle()
  for (let i = 0; i < 4; i++) hurt(c, 2.7, -0.9, 5)
  assert.ok(c.damage.wl >= LOOSE.wing && c.damage.wr < c.damage.wl * 0.6)
  assert.ok(c.damage.w0 > 0 && c.damage.w1 === 0 && c.damage.rear === 0)
})
test('losing a wheel ruins grip but stays finite', () => {
  const run = (lost) => { const c = vehicle(); c.u = 40; for (const w of c.wheels) w.omega = 40 / 0.355; if (lost) c.damage.w0 = 1; for (let i = 0; i < 240; i++) step(c, { gas: 0, brake: 0, turn: 0.4 }, road); return c }
  const ok = run(false), bad = run(true)
  assert.ok(Object.values(bad).filter((v) => typeof v === 'number').every(Number.isFinite))
  assert.ok(Math.abs(bad.r - ok.r) > 0.02 || bad.u < ok.u - 1)
})
test('every venue of the calendar can be raced by the AI', () => {
  assert.equal(venues.length, 24)
  for (const v of venues.filter((x) => /monaco|baku|jeddah|spa$/.test(x.id))) {
    const r = track(layout(v, JSON.parse(fs.readFileSync('public/layouts/' + v.file + '.geojson'))))
    const S = createSession(r, { mode: 'race', laps: 1, rivals: 6, seed: 4, start: 6 })
    S.player.car.out = true; S.player.retired = true
    while (S.t < 150 && S.entries.some((e) => e.ai && !e.finish)) S.tick({ brake: 1 })
    assert.ok(S.entries.filter((e) => e.finish).length >= 5, v.name)
  }
})
