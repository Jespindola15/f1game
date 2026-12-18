import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import { Board, LENGTH, checkGhost, MAX } from '../server/src/board.js'
import { venues, roadOf } from '../src/calendar.js'
import { createRecords } from '../src/net/records.js'
const base = () => { const db = new DatabaseSync(':memory:'); return { exec(q, ...a) { const s = db.prepare(q); if (/^\s*SELECT/i.test(q)) { const rows = s.all(...a); return { toArray: () => rows } } s.run(...a); return { toArray: () => [] } } } }
const lap = (track, time) => { const L = LENGTH[track], n = Math.round(time * 10); return Array.from({ length: n }, (_, i) => [+(((i + 0.5) / n) * L).toFixed(1), 0.5, 0]) }
const who = (n) => ({ id: 'piloto' + n + 'xx', key: 'clave-secreta-larga-' + n, name: 'Piloto ' + n, team: 1 })
test('las distancias del servidor son las del juego', () => { for (const v of venues) assert.ok(Math.abs(roadOf(v, JSON.parse(fs.readFileSync(v.file ? 'public/layouts/' + v.file + '.geojson' : 'public/contact.json'))).raw - LENGTH[v.id]) < 1, v.id) })
test('guarda la mejor vuelta, ordena y devuelve el fantasma', () => {
  let t = 1e6; const B = new Board(base(), () => (t += 5000)), put = (n, time) => B.put('monza', { ...who(n), time, ghost: lap('monza', time), splits: [20, 50, time] })
  assert.equal(put(1, 84).better, true); assert.equal(put(2, 82.5).mine.pos, 1); assert.equal(put(1, 85).better, false); const r = put(1, 81.2); assert.equal(r.mine.pos, 1); assert.deepEqual(r.rows.map((x) => x.time), [81.2, 82.5]); assert.ok(!JSON.stringify(r).includes('clave'))
  assert.equal(B.ghost('monza', who(1).id).ghost.length, 812); assert.equal(B.ghost('monza', 'nadie'), null); assert.equal(B.list('inventado'), null)
})
test('rechaza tiempos imposibles, fantasmas falsos, apuros e identidades ajenas', () => {
  let t = 1e6; const B = new Board(base(), () => t), put = (m) => B.put('monza', { ...who(1), time: 84, ghost: lap('monza', 84), ...m }).status
  assert.equal(put({ time: 30, ghost: lap('monza', 30) }), 422); t += 5000; assert.equal(put({ ghost: lap('monza', 84).slice(0, 400) }), 422); t += 5000; assert.equal(put({ ghost: lap('monza', 84).map((g, i) => (i > 300 ? [g[0] + 200, 0, 0] : g)) }), 422); t += 5000
  assert.equal(put({}), 200); assert.equal(put({}), 429); t += 5000; assert.equal(put({ key: 'otra-clave-muy-larga-x', time: 80, ghost: lap('monza', 80) }), 403); t += 5000; assert.equal(put({ id: "x'; DROP" }), 400)
  t += 5000; assert.equal(put({ name: '<b>Ana</b>\u0007', time: 83, ghost: lap('monza', 83) }), 200); assert.equal(B.list('monza').rows[0].name, 'bAna/b'); assert.equal(B.drop(who(1).id, 'mala').gone, 0); assert.equal(B.drop(who(1).id, who(1).key).gone, 1)
  assert.equal(checkGhost('x', 84, 5793), 'El fantasma no coincide con el tiempo'); assert.ok(JSON.stringify({ ghost: lap('spa', 150) }).length < MAX.body)
})
test('el cliente guarda su identidad y explica los errores', async () => {
  const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }, calls = [], R = createRecords({ url: 'https://x.dev/', store, get: async (u, o) => { calls.push([u, o]); return { ok: !/mal/.test(u), json: async () => (/mal/.test(u) ? { error: 'Circuito desconocido' } : { rows: [] }) } } })
  await R.list('monza'); await R.send('monza', { time: 1 }); assert.ok(calls[0][0].endsWith('/records/monza?id=' + R.id)); assert.equal(JSON.parse(calls[1][1].body).id, R.id); await assert.rejects(R.list('mal'), /Circuito desconocido/)
  assert.equal(createRecords({ url: '', store }).on, false); await assert.rejects(createRecords({ url: 'https://x', store, get: async () => { throw new TypeError('x') } }).list('monza'), /No se pudo conectar/)
})
