import test from 'node:test'
import assert from 'node:assert/strict'
import { vehicle, step, dt } from '../src/physics.js'
import { traits, PRESETS, summary, tidy } from '../src/setup.js'
import { createSession } from '../src/session.js'
import { roadOf, venues } from '../src/calendar.js'
import { driver } from '../src/ai.js'
import fs from 'node:fs'
const flat = { raw: 1e6, sample: () => ({ k: 0, h: 0, wall: 40, width: 30, bank: 0, grade: 0, x: 0, y: 0, z: 0, surface: 'asphalt' }) }
const warm = (c) => { for (const w of c.wheels) w.temp = w.core = 98; return c }
function top(setup) { const c = warm(vehicle()); c.set = setup && traits(setup); c.u = 60; for (let i = 0; i < 45 / dt; i++) { step(c, { gas: 1, brake: 0, turn: 0, drs: true }, flat); c.ers = 50; c.lapEnergy = 0; c.d = 0 } return c.u * 3.6 }
function corner(setup) { const c = warm(vehicle()); c.set = setup && traits(setup); c.u = 66; let best = 0; for (let i = 0; i < 5 / dt; i++) { step(c, { gas: 0.55, brake: 0, turn: 0.75 }, flat); c.d = 0; for (const w of c.wheels) w.temp = w.core = 98; if (i > 1 / dt) best = Math.max(best, Math.abs(c.ay)) } return best }
test('la puesta a punto cambia punta y agarre en sentidos opuestos', () => {
  const t = [PRESETS.recta, null, PRESETS.curva].map(top), g = [PRESETS.recta, null, PRESETS.curva].map(corner); console.log(t.map(Math.round), g.map((x) => x.toFixed(1)))
  assert.ok(t[0] > t[1] + 3 && t[1] > t[2] + 3, t.join()); assert.ok(g[0] < g[1] && g[1] < g[2], g.join())
})
test('el equilibrado es exactamente el auto de siempre', () => { const a = warm(vehicle()), b = warm(vehicle()); b.set = traits(PRESETS.base); a.u = b.u = 50; for (let i = 0; i < 600; i++) for (const c of [a, b]) step(c, { gas: 0.8, brake: 0, turn: 0.3 }, flat); assert.equal(a.u, b.u); assert.equal(a.s, b.s) })
test('valores fuera de rango se acotan y el resumen se entiende', () => { assert.deepEqual(tidy({ front: 99, rear: NaN, stiff: -8, bias: 10 }), { front: 5, rear: 0, stiff: -5, bias: 50 }); assert.match(summary(PRESETS.recta), /\+\d+ km\/h, carga en curva −/); assert.match(summary(PRESETS.base), /Balance neutro/) })
test('si el anfitrión se va en carrera, los autos de la IA siguen corriendo', () => {
  const v = venues.find((x) => x.id === 'monza'), road = roadOf(v, JSON.parse(fs.readFileSync('public/layouts/' + v.file + '.geojson')))
  const S = createSession(road, { mode: 'race', rivals: 4, laps: 4, simulateAI: false, humans: [{ id: 'a', name: 'A', team: 0 }], me: 0, seed: 4 }), mine = driver(S.line, { skill: 0.9, seed: 2 }), go = (t) => { for (let i = 0; i < t / dt; i++) S.tick(S.phase === 'grid' ? {} : mine(S.player.car, S.entries.map((e) => e.car), road, dt)) }; go(12); if (0) for (let i = 0; i < 12 / dt; i++) S.tick({})
  const ai = S.entries.filter((e) => e.ai), was = ai.map((e) => e.car.s); go(3); assert.deepEqual(ai.map((e) => e.car.s), was)
  S.takeover(); go(25); for (const [i, e] of ai.entries()) assert.ok(e.car.s > was[i] + 500, `${e.name} ${e.car.s - was[i]}`)
  S.race.deploy(); go(4); assert.equal(S.race.flag, 'sc')
})
