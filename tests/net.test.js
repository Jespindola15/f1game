import test from 'node:test'
import assert from 'node:assert/strict'
import { memoryHub } from '../src/net/transport.js'
import { createRoom, browseRooms } from '../src/net/room.js'
import { linkRace } from '../src/net/sync.js'
import { createSession } from '../src/session.js'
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
test('qualifying times build the shared grid', () => {
  const { hub, a, b } = pair(), go = []
  a.grid = () => a.state.players.map((p) => [p.id, p.qt]).sort((x, y) => x[1] - y[1]).map((x) => x[0])
  b.on((t, m) => t === 'go' && go.push(m.order)); b.patch({ ready: true }); run(hub, [a, b], 200); a.start(); run(hub, [a, b], 200)
  assert.deepEqual(b.state.players.map((p) => p.qt), [null, null])
  a.patch({ qt: 91.5, loaded: true }); run(hub, [a, b], 300); assert.equal(go.length, 0)
  b.patch({ qt: 90.2, loaded: true }); run(hub, [a, b], 400); assert.deepEqual(go[0], ['b', 'a'])
  a.lobby(); run(hub, [a, b], 200); assert.equal(b.state.players[1].qt, null)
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
