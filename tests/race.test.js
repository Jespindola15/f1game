import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { venues, layout ,roadOf} from '../src/calendar.js'
import { track } from '../src/track.js'
import { vehicle, step, dt } from '../src/physics.js'
import { collide, body, hitWall } from '../src/collision.js'
import { createSession } from '../src/session.js'
import { driver } from '../src/ai.js'
const load = (v) => roadOf(v, JSON.parse(fs.readFileSync(v.file ? 'public/layouts/' + v.file + '.geojson' : 'public/contact.json')))
const flat = { raw: 5000, sample: (s) => ({ k: 0, h: 0, wall: 12, width: 6, bank: 0, grade: 0, x: s, y: 0, z: 0, surface: 'asphalt' }) }
const energy = (c) => 0.5 * body.mass * (c.u ** 2 + c.v ** 2) + 0.5 * body.inertia * c.r ** 2
const momentum = (c) => [c.u * Math.cos(c.e) - c.v * Math.sin(c.e), c.u * Math.sin(c.e) + c.v * Math.cos(c.e)]

test('car contact conserves momentum and dissipates energy', () => {
  for (const [ds, dd, e, u, v] of [[4.9, 0.3, 0, 30, 0], [1, 1.75, 0.1, 5, -4], [4.2, 1.5, -0.2, 22, 1], [-4.9, -0.6, 0.05, -18, 0]]) {
    const a = vehicle(100), b = vehicle(100 + ds)
    a.u = 40; b.u = 40 - u; b.v = v; b.d = dd; b.e = e
    const p = momentum(a).map((x, i) => x + momentum(b)[i]), E = energy(a) + energy(b)
    assert.ok(collide(a, b, flat) > 0)
    momentum(a).map((x, i) => x + momentum(b)[i]).forEach((x, i) => assert.ok(Math.abs(x - p[i]) < 1e-9))
    assert.ok(energy(a) + energy(b) <= E + 1e-6)
  }
})
test('off-centre hits spin the car, separated cars do not touch', () => {
  const a = vehicle(100), b = vehicle(104.8)
  a.u = 40; b.u = 10; b.d = 1.2
  collide(a, b, flat)
  assert.ok(a.u < 40 && b.u > 10 && Math.abs(a.r) > 0.1 && a.damage.front > 0 && b.damage.rear > 0)
  assert.equal(collide(vehicle(0), vehicle(7), flat), 0)
  const c = vehicle(1), d = vehicle(4996.4); d.u = 20
  assert.ok(collide(c, d, flat) > 0, 'contact across the finish line')
})
test('glancing wall hit keeps speed, head-on hit stops the car', () => {
  const a = vehicle(); a.d = 10.9; a.e = 0.08; a.u = 60
  hitWall(a, flat.sample(0)); assert.ok(a.u > 52 && a.d < 11.1)
  const b = vehicle(); b.d = 9.6; b.e = 1.4; b.u = 50
  hitWall(b, flat.sample(0)); assert.ok(b.u < 25 && b.damage.front > 0.3)
})
test('reverse gear frees a car from a wall', () => {
  const c = vehicle(); c.d = 9.2; c.e = 1.2
  for (let i = 0; i < 240; i++) step(c, { reverse: true }, flat)
  assert.ok(c.u < -2 && c.d < 8)
})
for (const v of venues) test(v.name + ' full race with AI', () => {
  const road = load(v), S = createSession(road, { mode: 'race', rivals: 9, laps: 1, level: 'Élite', start: 9 })
  let worst = 0, off = 0, n = 0
  const t0 = performance.now()
  for (let i = 0; i < 120 * 200 && S.entries.some((e) => e.ai && !e.finish && !e.retired); i++) {
    S.tick({ gas: 0, brake: 0 })
    for (const e of S.entries) if (e.ai && !e.retired) { n++; worst = Math.max(worst, e.car.impact); if (Math.abs(e.car.d) > road.sample(e.car.s, e.car.d).width + 1.3) off++ }
    for (const e of S.entries) assert.ok(Number.isFinite(e.car.s + e.car.d + e.car.u + e.car.e))
  }
  const done = S.order.filter((e) => e.finish)
  console.log(v.name, done.map((e) => e.finish.toFixed(1)).join(' '), 'impact', worst.toFixed(2), 'off%', ((100 * off) / n).toFixed(2), 'ms/tick', ((performance.now() - t0) / (S.t / dt)).toFixed(3), 'top', Math.max(...S.entries.map((e) => e.car.u)) * 3.6 | 0)
  // Puede haber abandonos por choque, pero pocos, y nadie queda dando vueltas sin terminar.
  const out = S.entries.filter((e) => e.retired).length
  assert.ok(out <= 2, 'abandonos: ' + out); assert.equal(done.length + out, 9)
  // En Suzuka el ancho medido de la malla baja a 3 m en tramos sueltos: se admite algo más. Un despiste en la grava cuesta unos 20 s.
  assert.ok(off / n < (v.file ? 0.05 : 0.1))
})
test('adaptive level eases off for a slow player and pushes a fast one', () => {
  const pace = (skill) => {
    const S = createSession(load(venues.find((v) => v.id === 'monza')), { mode: 'race', rivals: 5, laps: 3, level: 'Adaptable', start: 2, seed: 5 }), p = S.player
    p.think = driver(S.line, { skill, seed: 50 }); p.ai = true; p.skill = skill; p.player = false
    const own = p.think; own.keep = skill
    for (let i = 0; i < 120 * 150; i++) { own.skill = skill; S.tick({}) }
    return S.entries.filter((e) => e !== p).reduce((q, e) => q + e.think.skill, 0) / 5
  }
  const slow = pace(0.8), fast = pace(1)
  assert.ok(slow < 0.93 && fast > slow + 0.03, slow + ' ' + fast)
})
test('la goma de lluvia elegida en el garaje se respeta y los rivales usan la que pide el clima', () => {
  const road = load(venues.find((v) => v.id === 'monza'))
  const dry = createSession(road, { mode: 'race', rivals: 3, compound: 'inter', weather: 'dry' })
  assert.equal(dry.player.car.compound, 'inter'); assert.ok(dry.entries.filter((e) => e.ai).every((e) => ['soft', 'medium', 'hard'].includes(e.car.compound)))
  const storm = createSession(road, { mode: 'race', rivals: 3, compound: 'inter', weather: 'heavy' })
  assert.equal(storm.player.car.compound, 'inter'); assert.ok(storm.entries.filter((e) => e.ai).every((e) => e.car.compound === 'wet'))
  assert.equal(createSession(road, { mode: 'race', rivals: 1, compound: 'soft', weather: 'heavy' }).player.car.compound, 'wet')
})
test('cuando llega la lluvia la IA baja el ritmo y cambia gomas: no abandona media parrilla', () => {
  const v = venues.find((x) => x.id === 'monza'), road = roadOf(v, JSON.parse(fs.readFileSync('public/layouts/' + v.file + '.geojson')))
  const S = createSession(road, { mode: 'race', laps: 6, rivals: 21, venue: v, weather: 'dynamic', seed: 22 }); S.park(S.player)
  let wet = 0; for (let i = 0; i < 120 * 480; i++) { S.tick({}); S.events.length = 0; wet = Math.max(wet, S.sky.wet) }
  const left = S.entries.filter((e) => e.ai && !e.retired); assert.ok(wet > 0.9); assert.ok(left.length >= 17, 'siguen ' + left.length); assert.ok(left.filter((e) => e.car.compound === 'wet' || e.car.compound === 'inter').length >= left.length - 2)
})
