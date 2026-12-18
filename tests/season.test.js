import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { driver } from '../src/ai.js'
import { createSeason, scoreRace, standings, teamStandings, createQuali, finished, loadSeason, saveSeason, cleanRounds, spread } from '../src/season.js'
import { createSession } from '../src/session.js'
import { POINTS, fullLaps, cut } from '../src/rules.js'
import { venues, roadOf } from '../src/calendar.js'
const road = (id) => { const v = venues.find((x) => x.id === id); return roadOf(v, JSON.parse(fs.readFileSync(v.file ? 'public/layouts/' + v.file + '.geojson' : 'public/contact.json'))) }
const field = (n) => Array.from({ length: n }, (_, i) => ({ id: i ? 'ai' + i : 'me', name: 'P' + i, team: i % 11, skill: 0.98 - i * 0.002 }))
test('puntos oficiales, victorias y desempate por mejores puestos', () => {
  const s = createSeason({ rounds: ['monza', 'spa', 'monaco'], laps: 5 }), f = field(22)
  scoreRace(s, f, { pole: 'me' }); scoreRace(s, [f[1], f[0], ...f.slice(2)])
  let t = standings(s); assert.equal(t[0].pts, 43); assert.equal(t[1].pts, 43); assert.equal(t[0].wins + t[1].wins, 2)
  scoreRace(s, [f[2], { ...f[0], dnf: true }, f[1], ...f.slice(3)])
  t = standings(s); const me = t.find((d) => d.id === 'me'); assert.equal(me.pts, 43); assert.equal(me.dnf, 1); assert.equal(me.poles, 1); assert.equal(t[0].id, 'ai1'); assert.ok(finished(s))
  assert.equal(teamStandings(s).reduce((a, q) => a + q.pts, 0), standings(s).reduce((a, d) => a + d.pts, 0))
  const box = {}, store = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v }, removeItem: (k) => delete box[k] }
  saveSeason(s, store); assert.equal(standings(loadSeason(store))[0].id, 'ai1'); saveSeason(null, store); assert.equal(loadSeason(store), null)
})
test('una carrera acortada reparte menos puntos', () => { const s = createSeason({ rounds: ['spa'], laps: 5 }); scoreRace(s, field(22), { part: 0.2 }); assert.equal(standings(s)[0].pts, 6) })
test('distancia reglamentaria y cortes de clasificación', () => {
  assert.equal(POINTS.reduce((a, b) => a + b), 101); assert.equal(fullLaps('monza', 5793), 53); assert.equal(fullLaps('monaco', 3337), 78); assert.equal(fullLaps('spa', 7004), 44)
  assert.equal(cut(22), 6); assert.equal(cut(20), 5); assert.equal(cut(24), 7); assert.equal(cut(10), 0)
})
const start = (q, r, more = {}) => createSession(r, { mode: 'quali', quali: q, ...more })
const grid = (n) => [{ id: 'me', name: 'Vos', team: 0, skill: 1 }, ...Array.from({ length: n }, (_, i) => ({ id: 'ai' + i, name: 'ai' + i, team: (i + 1) % 11, skill: 0.955 * (1 - 0.0022 * i) }))]
// Completa a mano la vuelta de un auto.
const lap = (q, S, id, t, ok = true) => { const e = S.entries.find((x) => x.id === id); e.pit = null; e.clock.last = t; e.clock.lastValid = ok; return q.lap(e) }
test('todos salen de boxes en fila y marcan tiempos manejando en la misma pista', () => {
  const r = road('spielberg'), q = createQuali({ field: grid(5), me: 'me', road: r }), S = start(q, r), go = driver(S.line, { skill: 0.95, seed: 4 })
  const at = S.entries.map((e) => e.car.s).sort((a, b) => a - b); assert.equal(S.entries.length, 6)
  for (let i = 1; i < 6; i++) assert.ok(at[i] - at[i - 1] > 6 && at[i] - at[i - 1] < 9)
  for (const e of S.entries) assert.ok(Math.abs(e.car.d) > r.sample(e.car.s, e.car.d).width && e.car.s < 0)
  assert.equal(q.leave(), false, 'sin vueltas no se puede dejar el auto')
  for (let i = 0; i < 120 * 240 && !q.canLeave(); i++) S.tick(go(S.player.car, S.entries.map((e) => e.car), r, 1 / 120))
  assert.ok(q.times.me > 65 && q.times.me < 90, 'tiempo ' + q.times.me); assert.ok(q.leave()); assert.equal(q.phase, 'run'); S.park(S.player)
  for (let i = 0; i < 120 * 200 && q.phase === 'run'; i++) S.tick({})
  assert.equal(q.phase, 'done'); assert.ok(q.results.every((x) => x.time > 65 && x.time < 90)); assert.equal(q.order.length, 6)
})
test('Q1, Q2 y Q3 eliminan seis y seis y arman una parrilla completa', () => {
  const r = road('spielberg'), q = createQuali({ field: grid(21), me: 'me', road: r, random: () => 0.5 })
  assert.ok((start(q, r), q.base > 60 && q.base < 85), 'referencia ' + q.base)
  for (const left of [16, 10, 10]) {
    const S = start(q, r); assert.equal(S.entries.length, q.alive.length)
    q.alive.slice().forEach((id, i) => { lap(q, S, id, q.base * (id === 'me' ? 0.97 : 1 + i * 0.001)); lap(q, S, id, 99) }); q.tick(0.01)
    assert.equal(q.alive.length, left); assert.equal(q.next(), !q.over)
  }
  assert.ok(q.over); assert.equal(q.order[0], 'me'); assert.equal(new Set(q.order).size, 22)
})
test('quedar eliminado en Q1 completa igual la parrilla', () => {
  const r = road('spielberg'), q = createQuali({ field: grid(21), me: 'me', road: r }), S = start(q, r)
  q.alive.slice().forEach((id, i) => { lap(q, S, id, 70 + i / 10, id !== 'me'); lap(q, S, id, 80, id !== 'me') }); q.tick(0.01)
  assert.ok(q.over); assert.equal(new Set(q.order).size, 22); assert.ok(q.order.indexOf('me') >= 16)
})
test('con el reloj en cero no se empieza otra vuelta y la que pasa por boxes no cuenta', () => {
  const r = road('spielberg'), q = createQuali({ field: grid(2), me: 'me', road: r }), S = start(q, r), a = S.entries.find((e) => e.id === 'ai0')
  a.clock.last = 120; assert.equal(q.lap(a), false); assert.equal(q.laps.ai0 || 0, 0); a.pit = null; assert.equal(q.lap(a), false); assert.equal(lap(q, S, 'ai0', 71), true)
  a.car.s = 500; q.tick(q.limitTime + 1); assert.ok(q.done.me && q.done.ai1 && !q.done.ai0); lap(q, S, 'ai0', 70); assert.ok(q.done.ai0); q.tick(0.01); assert.equal(q.order[0], 'ai0')
})
test('las fechas se eligen: se respeta el orden, sin repetir ni inventar circuitos', () => {
  const ids = Array.from({ length: 24 }, (_, i) => 'c' + i)
  assert.deepEqual(cleanRounds(['c5', 'c1', 'c5', 'nada', 'c0'], ids), ['c5', 'c1', 'c0']); assert.deepEqual(cleanRounds(null, ids), [])
  for (const n of [3, 6, 12, 24, 99]) { const l = spread(n, ids); assert.equal(l.length, Math.min(n, 24)); assert.equal(new Set(l).size, l.length) }
  const s = createSeason({ rounds: ['c5', 'c1'], laps: 1 }); scoreRace(s, field(4)); assert.equal(s.races[0].track, 'c5'); assert.equal(s.rounds[s.at], 'c1')
})
test('el calendario incluye todos los circuitos una sola vez', async () => { const { venues, SEASON_ORDER } = await import('../src/calendar.js'); assert.deepEqual([...SEASON_ORDER].sort(), venues.map((v) => v.id).sort()) })
