import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Relay, allowed, LIMITS } from '../server/src/relay.js'
import { remoteCar } from '../src/net/sync.js'
import { memoryHub } from '../src/net/transport.js'
import { createRoom } from '../src/net/room.js'
import { vehicle } from '../src/physics.js'
import { packCar } from '../src/net/protocol.js'
const KEY = 'k'.repeat(24)
function server(channel = 'ABCDE') {
  let t = 1000
  const all = [], data = new Map()
  const relay = new Relay({ sockets: () => all, read: (w) => data.get(w), write: (w, a) => data.set(w, a), now: () => t })
  return {
    relay, wait: (ms) => (t += ms),
    join(id, key = KEY) {
      const w = { readyState: 1, got: [], send(s) { this.got.push(JSON.parse(s)) }, close(code) { this.readyState = 3; this.code = code } }
      all.push(w); data.set(w, { channel }); w.say = (m) => relay.message(w, typeof m === 'string' ? m : JSON.stringify(m)); w.say({ t: 'hello', id, key })
      w.types = () => w.got.map((m) => m.t); return w
    },
  }
}
test('server stamps the sender and never echoes', () => {
  const s = server(), a = s.join('aaaa'), b = s.join('bbbb')
  a.say({ t: 'chat', from: 'bbbb', text: 'hola' })
  assert.equal(b.got.at(-1).from, 'aaaa'); assert.deepEqual(a.types(), ['welcome'])
  a.say({ t: 'hack' }); assert.equal(b.got.at(-1).t, 'chat')
})
test('only the host rules, until it is really gone', () => {
  const s = server(), a = s.join('aaaa'), b = s.join('bbbb'), c = s.join('cccc')
  a.say({ t: 'state', state: {} }); const n = c.got.length
  b.say({ t: 'state', state: {} }); b.say({ t: 'go', at: 1 }); b.say({ t: 'refused', to: 'cccc' }); assert.equal(c.got.length, n)
  s.wait(LIMITS.silent + 1); b.say({ t: 'state', state: {} }); assert.equal(c.got.at(-1).from, 'bbbb')
  a.say({ t: 'go', at: 1 }); assert.notEqual(c.got.at(-1).t, 'go')
})
test('identity needs its key, a second window replaces the first, rooms fill up', () => {
  const s = server(), a = s.join('aaaa'); a.say({ t: 'state' })
  assert.equal(s.join('aaaa', 'x'.repeat(24)).code, 4003); assert.equal(a.readyState, 1)
  const again = s.join('aaaa'); assert.equal(a.code, 4001); const b = s.join('bbbb'); again.say({ t: 'go', at: 1 }); assert.equal(b.got.at(-1).t, 'go')
  for (let i = 0; i < 8; i++) s.join('p00' + i)
  assert.equal(s.join('late').code, 4004)
})
test('floods, junk and oversize are cut', () => {
  const s = server(), a = s.join('aaaa'), b = s.join('bbbb')
  for (let i = 0; i < 400; i++) a.say({ t: 'snap' })
  assert.ok(b.got.length <= LIMITS.burst + 1)
  for (let i = 0; i < 1000 && a.readyState === 1; i++) a.say({ t: 'snap' })
  assert.equal(a.code, 4029)
  b.say('{no'); assert.equal(b.code, 4400)
  const c = s.join('cccc'); c.say('x'.repeat(LIMITS.size + 1)); assert.equal(c.code, 4400)
  // Un jugador normal, 20 estados por segundo durante un minuto, no pierde ninguno.
  const d = s.join('dddd'), e = s.join('eeee'); let sent = 0
  for (let i = 0; i < 1200; i++) { s.wait(50); d.say({ t: 'snap' }); sent++ }
  assert.equal(e.got.filter((m) => m.t === 'snap').length, sent)
})
test('origins', () => {
  const list = 'https://f1-game-inibag.netlify.app,https://*--f1-game-inibag.netlify.app,http://localhost:*'
  for (const o of ['https://f1-game-inibag.netlify.app', 'https://deploy-preview-9--f1-game-inibag.netlify.app', 'http://localhost:4199']) assert.ok(allowed(o, list), o)
  for (const o of ['https://evil.com', 'https://f1-game-inibag.netlify.app.evil.com', 'https://evil.com/--f1-game-inibag.netlify.app', '', null]) assert.ok(!allowed(o, list), o)
})
test('a guest that loads before the host still starts', () => {
  const hub = memoryHub(), A = hub.create('a'), B = hub.create('b'), go = []
  const a = createRoom(A, { host: true, code: 'ABCDE', player: { name: 'A' } }), b = createRoom(B, { code: 'ABCDE', player: { name: 'B' } })
  const run = (ms, ...r) => { for (let t = 0; t < ms; t += 100) { hub.advance(100); r.forEach((x) => x.update()) } }
  run(1500, a, b); b.patch({ ready: true }); run(300, a, b); a.start(); run(300, a, b)
  // El anfitrión recarga la página y el invitado termina de cargar mientras tanto.
  const saved = structuredClone(a.state); A.close(); b.patch({ loaded: true }); run(20000, b)
  assert.equal(b.isHost(), false)
  const A2 = hub.create('a'), a2 = createRoom(A2, { host: true, code: 'ABCDE', resume: saved, player: saved.players[0] })
  a2.on((t, m) => t === 'go' && go.push(m.at)); b.on((t, m) => t === 'go' && go.push(m.at))
  a2.patch({ loaded: true }); run(3000, a2, b)
  assert.equal(go.length, 2); assert.equal(go[0], go[1])
})
test('remote cars stay smooth with 150 ms latency and jitter', () => {
  const car = vehicle(), r = remoteCar(car, 5000), src = vehicle(); src.u = 80
  const net = []; let last = null, worst = 0, seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let t = 0; t < 12000; t += 10) {
    if (t % 50 === 0) { src.s = t * 0.08; net.push({ at: t, due: t + 150 + rnd() * 90, a: packCar(src) }) }
    for (const p of net.filter((p) => p.due <= t)) { net.splice(net.indexOf(p), 1); r.push(p.at, p.a, t) }
    r.apply(t, 0.01)
    if (t > 4000) worst = Math.max(worst, Math.abs(car.s - last - 0.8))
    last = car.s
  }
  assert.ok(worst < 0.35, 'salto ' + worst); assert.ok(r.delay > 200 && r.delay < 330, 'retraso ' + r.delay)
})
test('a repeated join keeps the team the host assigned', () => {
  const hub = memoryHub(), a = createRoom(hub.create('a'), { host: true, code: 'ABCDE', player: { name: 'A', team: 0 } }), B = hub.create('b')
  createRoom(B, { code: 'ABCDE', player: { name: 'B', team: 0 } }); hub.advance(100); hub.advance(100)
  B.send('ABCDE', { t: 'join', v: 2, from: 'b', player: { name: 'B', team: 0 } }); hub.advance(100)
  assert.equal(a.state.players.length, 2); assert.notEqual(a.state.players[0].team, a.state.players[1].team)
})
