import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { venues, roadOf } from '../src/calendar.js'
import { createSession } from '../src/session.js'
import { driver } from '../src/ai.js'
import { dt, vehicle } from '../src/physics.js'
import { createEngineer, spoken } from '../src/engineer.js'
import { createRadio } from '../src/radio.js'
import { assign, doppler } from '../src/sound/mix.js'
import { feel } from '../src/haptics.js'
const monza = venues.find((v) => v.id === 'monza'), road = roadOf(monza, JSON.parse(fs.readFileSync('public/layouts/' + monza.file + '.geojson')))

test('el ingeniero acompaña una carrera sin hablar de más', () => {
  const S = createSession(road, { mode: 'race', rivals: 6, laps: 3, weather: 'dry', seed: 5 }), said = [], E = createEngineer((t, l) => said.push([S.t, t, l])), me = driver(S.line, { skill: 0.97, seed: 9 })
  for (let i = 0; i < 400 / dt && !S.player.finish; i++) { S.tick(S.phase === 'grid' ? { gas: 1, brake: 0, turn: 0 } : me(S.player.car, S.entries.map((e) => e.car), road, dt)); for (const e of S.events.splice(0)) if (e.type === 'finish') E.finish(); E.update(S) }
  const text = said.map((s) => s[1]).join(' | ')
  assert.ok(S.player.finish, 'termina'); assert.match(text, /largada|Perdimos/); assert.match(text, /Última vuelta/); assert.match(text, /Ganaste|Terminaste|descalificaron/)
  assert.ok(said.length <= 26, `habló ${said.length} veces: ${text}`); assert.doesNotMatch(text, /undefined|NaN|null/)
})
test('avisa goma equivocada y penalización con urgencia', () => {
  const S = createSession(road, { mode: 'race', rivals: 2, laps: 5, compound: 'inter', weather: 'dry', seed: 2 }), said = [], E = createEngineer((t, l) => said.push([t, l]))
  S.phase = 'race'; S.start = 0; S.t = 30; for (let i = 0; i < 80; i++) { S.t += 0.3; E.update(S) } assert.ok(said.some(([t]) => /lisas/.test(t)))
  S.player.pens.push({ kind: 'time5', why: 'límites de pista' }); S.t += 0.3; E.update(S); assert.deepEqual(said.at(-1), ['Nos dieron cinco segundos por límites de pista.', 3])
})
test('los tiempos se escriben como en la pantalla', () => { assert.equal(spoken(83.47), '1:23.4'); assert.equal(spoken(125.02), '2:05.0'); assert.equal(spoken(59.9), '59.9') })
test('los carteles de radio respetan prioridades y se pueden apagar', () => {
  const shown = [], R = createRadio({ show: (t) => shown.push(t) })
  R.say('charla', 0); assert.equal(shown.at(-1), 'charla'); R.say('otra charla', 0); assert.equal(shown.length, 1); R.say('¡Bandera amarilla!', 3); assert.equal(shown.at(-1), '¡Bandera amarilla!'); R.clear(); assert.equal(shown.at(-1), '')
  const off = []; createRadio({ show: (t) => off.push(t), on: () => false }).say('hola', 3); assert.equal(off.length, 0)
})
test('rivales: las voces no saltan de auto y el Doppler sube al acercarse', () => {
  const s = [null, null]; assign(s, [{ id: 'a' }, { id: 'b' }]); assert.deepEqual(s, ['a', 'b']); assign(s, [{ id: 'b' }, { id: 'c' }]); assert.deepEqual(s, ['c', 'b'])
  assert.ok(doppler(60) > 1.15 && doppler(-60) < 0.88 && doppler(0) === 1)
})
test('el mando vibra con pianos, bloqueos y choques, y no en reposo', () => {
  const c = vehicle(), idle = feel(c, { gas: 0, brake: 0 }); assert.equal(idle.strong, 0); assert.ok(idle.weak < 0.01)
  c.u = 60; c.wheels[0].surface = c.wheels[2].surface = 'kerb'; const k = feel(c, { gas: 1, brake: 0 }); assert.ok(k.weak > 0.25); c.impact = 1; assert.ok(feel(c, { gas: 0, brake: 0 }).strong > 0.9)
  c.impact = 0; c.wheels.forEach((w) => { w.surface = 'asphalt'; w.slip = -1.6 }); assert.ok(feel(c, { gas: 0, brake: 1 }).weak > 0.3)
})
