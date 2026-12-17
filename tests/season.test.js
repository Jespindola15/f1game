import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createSeason, scoreRace, standings, teamStandings, createQuali, finished, loadSeason, saveSeason } from '../src/season.js'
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
test('Q1, Q2 y Q3 eliminan seis y seis y arman una parrilla completa', () => {
  const r = road('spielberg'), q = createQuali({ field: field(22), me: 'me', road: r, random: () => 0.5 }), S = createSession(r, { mode: 'quali', quali: q })
  assert.ok(q.base > 60 && q.base < 85, 'referencia ' + q.base)
  for (const left of [16, 10]) { S.player.clock.last = q.base * 0.98; S.player.clock.lastValid = true; q.lap(S.player); q.lap(S.player); assert.equal(q.alive.length, left); assert.ok(q.next()) }
  S.player.clock.last = q.base * 0.97; q.lap(S.player); q.lap(S.player)
  assert.ok(q.over); assert.equal(q.order[0], 'me'); assert.equal(new Set(q.order).size, 22)
})
test('quedar eliminado en Q1 completa igual la parrilla', () => {
  const r = road('spielberg'), q = createQuali({ field: field(22), me: 'me', road: r }), S = createSession(r, { mode: 'quali', quali: q })
  S.player.clock.lastValid = false; q.lap(S.player); q.lap(S.player); assert.ok(q.over); assert.equal(new Set(q.order).size, 22); assert.ok(q.order.indexOf('me') >= 16)
})
