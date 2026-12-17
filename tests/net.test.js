import test from 'node:test'
import assert from 'node:assert/strict'
import { memoryHub } from '../src/net/transport.js'
import { createRoom, browseRooms } from '../src/net/room.js'
import { linkRace } from '../src/net/sync.js'
import fs from 'node:fs'
import { createSession } from '../src/session.js'
import { createQuali } from '../src/season.js'
import { driver } from '../src/ai.js'
import { venues, roadOf } from '../src/calendar.js'
import { cleanConfig, validCar } from '../src/net/protocol.js'
const flat = { raw: 4000, sample: () => ({ k: 0, h: 0, wall: 12, width: 6, bank: 0, grade: 0, x: 0, y: 0, z: 0, surface: 'asphalt' }) }
const run = (hub, rooms, ms, step = 100) => { for (let t = 0; t < ms; t += step) { hub.advance(step); rooms.forEach((r) => r.update()) } }
function pair() {
  const hub = memoryHub(), a = createRoom(hub.create('a'), { host: true, code: 'ABCDE', config: { laps: 2, rivals: 2 }, player: { name: 'Ana', team: 1 } })
  const b = createRoom(hub.create('b'), { code: 'abcde', player: { name: 'Beto', team: 1 } })
  run(hub, [a, b], 400)
  return { hub, a, b }
}
test('join, distinct teams, ready gate, configuration resets ready', () => {
  const { hub, a, b } = pair()
  assert.deepEqual(b.state.players.map((p) => p.name), ['Ana', 'Beto'])
  assert.notEqual(b.state.players[0].team, b.state.players[1].team)
  assert.equal(a.start(), false)
  b.patch({ ready: true }); run(hub, [a, b], 200); assert.equal(a.canStart(), true)
  assert.notEqual(a.state.players[0].team, a.state.players[1].team)
  a.configure({ laps: 5 }); run(hub, [a, b], 200)
  assert.equal(b.state.config.laps, 5); assert.equal(a.canStart(), false)
  b.configure({ laps: 9 }); assert.equal(a.state.config.laps, 5)
})
test('rooms are discoverable and close when left', () => {
  const { hub, a, b } = pair(); let list = []
  const view = browseRooms(hub.create('c'), (l) => (list = l)); run(hub, [a, b], 300)
  assert.equal(list[0].code, 'ABCDE'); assert.equal(list[0].players, 2)
  b.leave(); run(hub, [a], 300); assert.equal(a.state.players.length, 1)
  a.leave(); hub.advance(100); hub.advance(5000); view.ask(); assert.equal(view.list().length, 0)
})
test('host migration keeps the room alive', () => {
  const { hub, a, b } = pair()
  run(hub, [b], 9000); assert.equal(b.isHost(), true); assert.equal(b.state.players.length, 1)
})
test('everyone loads before the shared start', () => {
  const { hub, a, b } = pair(); const go = []
  a.on((t, m) => t === 'go' && go.push(['a', m.at])); b.on((t, m) => t === 'go' && go.push(['b', m.at]))
  b.patch({ ready: true }); run(hub, [a, b], 200); assert.ok(a.start()); run(hub, [a, b], 200)
  assert.equal(b.state.phase, 'loading'); a.patch({ loaded: true }); run(hub, [a, b], 300); assert.equal(go.length, 0)
  b.patch({ loaded: true }); run(hub, [a, b], 300)
  assert.equal(go.length, 2); assert.equal(go[0][1], go[1][1])
})
test('qualifying starts together, then the times build the grid', () => {
  const { hub, a, b } = pair(), go = []; let over = false
  a.grid = () => over && a.state.players.map((p) => [p.id, p.qt]).sort((x, y) => x[1] - y[1]).map((x) => x[0])
  b.on((t, m) => t === 'go' && go.push(m)); b.patch({ ready: true }); run(hub, [a, b], 200); a.start(); run(hub, [a, b], 200)
  a.patch({ loaded: true }); run(hub, [a, b], 300); assert.equal(go.length, 0)
  b.patch({ loaded: true }); run(hub, [a, b], 300); assert.equal(go[0].quali, true); assert.equal(b.state.phase, 'quali'); assert.deepEqual(b.state.players.map((p) => p.qt), [null, null])
  a.patch({ qt: 91.5 }); run(hub, [a, b], 1500); assert.equal(go.length, 1)
  b.patch({ qt: 90.2 }); run(hub, [a, b], 1500); assert.equal(go.length, 1, 'espera a la IA')
  over = true; run(hub, [a, b], 1500); assert.deepEqual(go[1].order, ['b', 'a']); assert.equal(b.state.phase, 'race')
  a.lobby(); run(hub, [a, b], 200); assert.equal(b.state.players[1].qt, null)
})
test('in qualifying everyone sees the same cars and times, and a new host keeps the AI moving', () => {
  const v = venues.find((q) => q.id === 'spielberg'), road = roadOf(v, JSON.parse(fs.readFileSync(`public/layouts/${v.file}.geojson`)))
  const hub = memoryHub(), T = ['x', 'y'].map((id) => hub.create(id)), A = createRoom(T[0], { host: true, code: 'QUALY', player: { name: 'A' } }), B = createRoom(T[1], { code: 'QUALY', player: { name: 'B' } }); run(hub, [A, B], 1500)
  const make = (me, ai) => { const q = createQuali({ me, road, single: true, field: [...A.state.players.map((p) => ({ id: p.id, name: p.name, team: p.team, skill: 1, guest: p.id !== me })), { id: 'ai0', name: 'ai', team: 3, skill: 0.95 }] }); return createSession(road, { mode: 'quali', quali: q, simulateAI: ai, seed: 4 }) }
  const sa = make('x', true), sb = make('y', false), la = linkRace(A, sa, T[0]), lb = linkRace(B, sb, T[1]), ga = driver(sa.line, { skill: 0.94, seed: 5 }), gb = driver(sb.line, { skill: 0.93, seed: 6 })
  const go = (sec, both = true) => { for (let i = 0; i < 120 * sec; i++) { if (both) sa.tick(ga(sa.player.car, sa.entries.map((e) => e.car), road, 1 / 120)); sb.tick(gb(sb.player.car, sb.entries.map((e) => e.car), road, 1 / 120)); if (i % 6 === 0) { hub.advance(50); if (both) la.update(); lb.update() } } }
  go(180)
  for (const id of ['x', 'y', 'ai0']) { const p = sa.entries.find((e) => e.id === id), q = sb.entries.find((e) => e.id === id); assert.ok(Math.abs(p.car.s - q.car.s) < 30, id + ' ' + p.car.s + ' ' + q.car.s); assert.ok(sa.quali.times[id] > 65 && Math.abs(sa.quali.times[id] - sb.quali.times[id]) < 0.01, id) }
  la.stop(); sb.takeover(); const ai = sb.entries.find((e) => e.id === 'ai0'), s0 = ai.car.s; go(5, false); assert.ok(ai.car.s - s0 > 60)
})
test('season and race control travel from host to guests', () => {
  const { hub, a, b } = pair()
  a.season({ at: 1, rounds: ['monza'], races: [] }); run(hub, [a, b], 200); assert.equal(b.state.season.at, 1)
  b.season({ at: 9 }); assert.equal(a.state.season.at, 1)
  const A = hub.create('x'), B = hub.create('y'), ra = createRoom(A, { host: true, code: 'RACEC', player: { name: 'A' } }), rb = createRoom(B, { code: 'RACEC', player: { name: 'B' } }); run(hub, [ra, rb], 1500)
  const opt = { mode: 'race', laps: 3, rivals: 2, humans: ra.state.players, seed: 5, safety: true }, sa = createSession(flat, { ...opt, me: 0 }), sb = createSession(flat, { ...opt, me: 1, simulateAI: false }), la = linkRace(ra, sa, A), lb = linkRace(rb, sb, B)
  const go = (n) => { for (let i = 0; i < n; i++) { sa.tick({ gas: 1 }); sb.tick({ gas: 1 }); if (i % 6 === 0) { hub.advance(50); la.update(); lb.update() } } }
  go(120 * 12); sa.race.deploy(); go(240); assert.equal(sb.race.flag, 'sc'); assert.ok(Math.abs(sb.race.sc.s - sa.race.sc.s) < 40)
  const ai = sa.entries.find((e) => e.ai); ai.finish = 123.456; go(120); assert.equal(sb.entries.find((e) => e.id === ai.id).finish, 123.456)
})
test('a rear-end crash moves the other player too, once, even with lost packets', () => {
  const crash = (online, lossy) => {
    let n = 0; const hub = memoryHub({ drop: (m) => lossy && m.t === 'snap' && n++ % 3 === 0 }), T = ['x', 'y'].map((id) => hub.create(id))
    const A = createRoom(T[0], { host: true, code: 'CRASH', player: { name: 'A' } }), B = createRoom(T[1], { code: 'CRASH', player: { name: 'B' } }); run(hub, [A, B], 1500)
    const opt = { mode: 'race', laps: 3, rivals: 0, humans: A.state.players, seed: 5, rules: false }, sa = createSession(flat, { ...opt, me: 0 }), sb = createSession(flat, { ...opt, me: 1, simulateAI: false })
    const list = online ? [sa, sb] : [sa]; if (!online) sa.entries[1].remote = sa.entries[1].car.remote = false
    const la = linkRace(A, sa, T[0]), lb = linkRace(B, sb, T[1])
    for (const S of list) { S.phase = 'race'; S.start = S.t = 10; S.entries.forEach((e, i) => { Object.assign(e.car, { s: i ? 200 : 180, d: 0, e: 0, u: i ? 25 : 70, gear: i ? 4 : 7 }); Object.assign(e.old, { s: e.car.s, u: e.car.u }) }) }
    let top = 0; const me = (online ? sb : sa).entries[1], rear = sa.entries[0]
    for (let i = 0; i < 120 * 5; i++) {
      sa.tick({ gas: 0, brake: 0, turn: 0 }); if (online) { sb.tick({ gas: 0, brake: 0, turn: 0 }); if (i % 6 === 0) { hub.advance(50); la.update(); lb.update() } }
      top = Math.max(top, me.car.u)
    }
    return { top, rear: rear.car.u, damage: me.car.damage.rear }
  }
  const real = crash(false), net = crash(true), lost = crash(true, true); if (process.env.VER) console.log(real, net, lost)
  assert.ok(real.top > 40, 'referencia ' + real.top)
  for (const r of [net, lost]) { assert.ok(r.top > real.top - 8 && r.top < real.top + 8, `velocidad ${r.top} contra ${real.top}`); assert.ok(r.damage > real.damage * 0.5 && r.damage < real.damage * 1.6, `daño ${r.damage} contra ${real.damage}`) }
})
test('snapshots move remote cars and survive packet loss', () => {
  let n = 0
  const hub = memoryHub({ drop: (m) => m.t === 'snap' && n++ % 4 === 0 }), A = hub.create('a'), B = hub.create('b')
  const a = createRoom(A, { host: true, code: 'QWERT', player: { name: 'A' } }), b = createRoom(B, { code: 'QWERT', player: { name: 'B' } })
  run(hub, [a, b], 1500)
  const humans = a.state.players, opt = { mode: 'race', laps: 1, rivals: 2, humans, seed: 5 }
  const sa = createSession(flat, { ...opt, me: 0 }), sb = createSession(flat, { ...opt, me: 1, simulateAI: false })
  const la = linkRace(a, sa, A), lb = linkRace(b, sb, B)
  for (let i = 0; i < 120 * 14; i++) { sa.tick({ gas: 1 }); sb.tick({ gas: 0.4 }); if (i % 6 === 0) { hub.advance(50); la.update(); lb.update() } }
  for (const id of ['a', 'ai0', 'ai1']) {
    const x = sa.entries.find((e) => e.id === id), y = sb.entries.find((e) => e.id === id)
    assert.ok(x.car.s > 100 && Math.abs(x.car.s - y.car.s) < 30, id + ' ' + x.car.s + ' ' + y.car.s)
  }
})
test('hostile input is bounded', () => {
  assert.equal(cleanConfig({ laps: 1e9, rivals: 'x', track: 'nope' }, ['monza', 'suzuka']).laps, 78)
  assert.equal(cleanConfig({ track: 'nope' }, ['monza', 'suzuka']).track, 'suzuka')
  assert.equal(validCar([1, 2, 3]), false); assert.equal(validCar(Array(16).fill(NaN)), false)
})
