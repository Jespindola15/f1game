import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { startCareer, starters, closeRace, upgrade, price, perf, paces, suitors, sign, ranking, strength, raceGoal, loadCareer, saveCareer, needs } from '../src/career.js'
import { scoreRace, finished } from '../src/season.js'
import { createSession, seats } from '../src/session.js'
import { venues, roadOf } from '../src/calendar.js'
const fresh = (n = 6, o = {}) => startCareer({ team: starters()[0], rounds: ['monza', 'spa', 'monaco', 'suzuka', 'baku', 'singapore', 'austin', 'mexico', 'lusail', 'miami', 'sakhir', 'shanghai'].slice(0, n), laps: 0.1, level: 'Profesional', seed: 5, ...o })
// Carrera simulada: el jugador termina en el puesto pedido y la IA según su ritmo.
function run(c, pos, o) {
  const p = paces(c), t = seats([{ team: c.team }], 21), list = p.map((s, i) => ({ id: 'ai' + i, name: 'R' + i, team: t[i], s })).sort((a, b) => b.s - a.s)
  list.splice(pos - 1, 0, { id: 'me', name: 'Vos', team: c.team, ...o }); scoreRace(c.season, list); return closeRace(c, list, { grid: pos })
}
test('se empieza en uno de los tres equipos más débiles', () => { const c = fresh(); assert.equal(starters().length, 3); assert.ok(c.rank >= 9); assert.ok(c.target < c.rank); assert.equal(suitors(c).length, 0) })
test('cumplir da plata y reputación; abandonar resta', () => {
  const a = fresh(), b = fresh(); const good = run(a, 5), bad = run(b, 22, { dnf: true })
  assert.ok(good.goals[0].done && !bad.goals[0].done); assert.ok(good.cash > bad.cash); assert.ok(a.rep > 6 && b.rep < 6); assert.equal(bad.pos, 0)
})
test('las mejoras cuestan, tienen tope y hacen más rápido al auto', () => {
  const c = fresh(); c.money = 100; const before = perf(c), r = ranking(c).indexOf(c.team); let n = 0; while (upgrade(c, 'motor')) n++
  assert.equal(n, 5); assert.equal(price(c, 'motor'), null); assert.equal(c.money, 60); const now = perf(c); assert.ok(now.power > before.power && now.drag < before.drag && now.load === before.load)
  while (upgrade(c, 'aero')); assert.ok(ranking(c).indexOf(c.team) < r); c.money = 0; assert.equal(upgrade(c, 'chasis'), false)
})
test('al terminar el año llegan ofertas y se firma otra temporada', () => {
  const c = fresh(); while (!finished(c.season)) run(c, 4)
  assert.equal(c.past.length, 1); assert.ok(c.past[0].met); assert.ok(c.offers.length >= 2); assert.ok(c.offers.some((o) => o.stay)); assert.ok(c.offers.some((o) => o.rank < ranking(c).indexOf(c.team) + 1))
  assert.equal(upgrade(c, 'aero'), false); assert.equal(sign(c, 99), false); const to = c.offers[0].team; assert.ok(sign(c, to)); assert.equal(c.team, to); assert.equal(c.year, 2027); assert.equal(c.season.at, 0); assert.equal(c.offers, null); assert.deepEqual(c.parts, { aero: 0, motor: 0, chasis: 0 })
})
test('aun con un año malo siempre queda un equipo', () => { for (let seed = 1; seed < 30; seed++) { const c = fresh(6, { seed }); for (let y = 0; y < 4; y++) { while (!finished(c.season)) run(c, 22, { dnf: true }); assert.ok(c.offers.length >= 1, 'sin ofertas'); assert.ok(sign(c, c.offers.at(-1).team)) } } })
test('con buenos resultados se llega a un equipo de punta en pocas temporadas', () => {
  const c = fresh(12); let y = 0; for (; y < 10 && c.rank > 2; y++) { while (!finished(c.season)) { run(c, Math.max(1, c.goal.pos - 2)); for (const k of ['aero', 'motor', 'chasis']) upgrade(c, k) } sign(c, c.offers[0].team); assert.ok(c.power.every((p) => p >= -1 && p <= 1)) }
  assert.ok(y >= 2 && y <= 7, 'temporadas: ' + y); assert.equal(needs(1), 82)
})
test('el largo del calendario no cambia mucho lo que se gana', () => { const total = (n) => { const c = fresh(n); while (!finished(c.season)) run(c, c.goal.pos); return c.money }; assert.ok(Math.abs(total(6) - total(12)) < 14, total(6) + ' ' + total(12)) })
test('se guarda y se recupera', () => { const box = {}, store = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v }, removeItem: (k) => delete box[k] }; const c = fresh(); run(c, 8); saveCareer(c, store); assert.deepEqual(loadCareer(store), JSON.parse(JSON.stringify(c))); store.setItem('apex.career', '{"v":1}'); assert.equal(loadCareer(store), null); saveCareer(null, store); assert.equal(loadCareer(store), null) })
test('la sesión usa el ritmo de cada equipo y el auto del jugador', () => {
  const v = venues.find((x) => x.id === 'monza'), road = roadOf(v, JSON.parse(fs.readFileSync('public/layouts/' + v.file + '.geojson'))), c = fresh(), p = paces(c)
  const S = createSession(road, { mode: 'race', laps: 3, rivals: 21, venue: v, weather: 'dry', level: c.level, paces: p, car: perf(c), team: c.team })
  assert.deepEqual(S.entries.filter((e) => e.ai).map((e) => e.skill), p); assert.equal(S.player.team, c.team); assert.ok(S.player.car.set.power < 1)
  const best = S.entries.filter((e) => e.ai).sort((a, b) => b.skill - a.skill)[0]; assert.equal(best.team, ranking(c)[0]); assert.equal(S.entries.filter((e) => e.team === c.team).length, 2); assert.ok(strength(c, c.team) < 0)
})
