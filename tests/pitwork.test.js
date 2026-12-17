import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { venues, roadOf } from '../src/calendar.js'
import { createSession } from '../src/session.js'
import { driver, racingLine } from '../src/ai.js'
import { repairs, estimate } from '../src/pitstop.js'
import { urgency } from '../src/gfx/guide.js'
import { laneMap } from '../src/world/lane.js'
import { teams } from '../src/teams.js'
import { BODIES, bodyOf } from '../src/bodies.js'
const load = (id) => { const v = venues.find((q) => q.id === id); return [v, roadOf(v, JSON.parse(fs.readFileSync(v.file ? `public/layouts/${v.file}.geojson` : 'public/contact.json')))] }
const none = { wl: 0, wr: 0, front: 0, rear: 0, w0: 0, w1: 0, w2: 0, w3: 0, left: 0, right: 0, engine: 0, steer: 0 }

test('repair time grows with damage and with the number of broken parts', () => {
  const t = (d) => estimate({ ...none, ...d })
  assert.equal(repairs(none).length, 0)
  assert.ok(t({}) < t({ wl: 0.2 }) && t({ wl: 0.2 }) < t({ wl: 1 }) && t({ wl: 1 }) < t({ wl: 1, rear: 1 }))
  assert.ok(t({ wl: 1, rear: 1, w0: 1, left: 1, engine: 1 }) < 45)
})
test('a requested stop in the assisted lane repairs the whole car and fits the chosen tyre', () => {
  const [venue, road] = load('monza'), S = createSession(road, { mode: 'race', laps: 4, rivals: 0, venue, seed: 2 })
  const p = S.player, c = p.car, go = driver(racingLine(road, 1), { skill: 0.82, seed: 3 })
  for (let i = 0; i < 120 * 12; i++) S.tick(go(c, [c], road, 1 / 120))
  Object.assign(c, { s: c.s + road.raw - 1500 - (c.s % road.raw), d: 0, e: 0, u: 40 }); Object.assign(p.old, { s: c.s, d: 0, e: 0 })
  Object.assign(c.damage, { wl: 0.8, wr: 0.4, rear: 0.5, left: 0.6, engine: 0.2 })
  S.pickTyre('hard'); S.callBox()
  for (let i = 0; i < 120 * 150 && !(p.stops && !p.pit); i++) S.tick(go(c, [c], road, 1 / 120))
  assert.equal(p.stops, 1)
  for (const k of ['wl', 'wr', 'front', 'rear', 'left', 'right', 'engine']) assert.ok(c.damage[k] < 0.05, k + ' ' + c.damage[k])
  assert.equal(c.tyre?.kind ?? c.compound, 'hard')
})
test('the braking guide goes from green to red as speed exceeds what the corner allows', () => {
  assert.equal(urgency(50, 70), 0); assert.equal(urgency(80, 60), 2)
  assert.ok(urgency(60, 60) > 0 && urgency(60, 60) < 2)
})
test('the pit lane is marked as occupied along its whole length on every circuit', () => {
  for (const v of venues) {
    const [, road] = load(v.id), on = laneMap(road), P = road.pit
    for (let s = P.from + 5; s < P.to - 5; s += 20) { const q = road.sample(s, P.side * P.at(s).d); assert.ok(on(q.x, q.z, 1), v.id + ' ' + s) }
  }
})
test('every team has its own name, number, colours and a valid body', () => {
  assert.equal(new Set(teams.map((t) => t.number)).size, teams.length)
  assert.equal(new Set(teams.map((t) => t.colors.join())).size, teams.length)
  for (const [i, t] of teams.entries()) { assert.ok(BODIES[t.body]); assert.equal(bodyOf('team', i), t.body); assert.equal(bodyOf('base', i), 'base') }
  assert.ok(new Set(teams.map((t) => t.body)).size > 1)
})
