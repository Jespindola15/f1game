import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { PROFILES, FIELDS, loadOptions, saveOptions } from '../src/gfx/options.js'
const store = (o = {}) => ({ getItem: (k) => o[k] ?? null, setItem: (k, v) => { o[k] = v }, o })
test('los perfiles definen todas las opciones con valores elegibles', () => {
  for (const [name, p] of Object.entries(PROFILES)) for (const [k, , list] of FIELDS) assert.ok(list.some((o) => o[0] === p[k]), name + ' ' + k)
})
test('la preferencia anterior se conserva al migrar', () => {
  assert.equal(loadOptions(store({ 'apex2.quality': 'Calidad' })).profile, 'Alto')
  assert.equal(loadOptions(store({ 'apex2.quality': 'Rendimiento' })).profile, 'Rendimiento')
  assert.equal(loadOptions(store()).profile, 'Equilibrado')
})
test('los cambios propios se guardan y los valores inválidos se descartan', () => {
  const s = store(), v = { ...PROFILES.Alto, mirrors: 60 }
  assert.deepEqual(saveOptions('Alto', v, s), { mirrors: 60 }); assert.equal(loadOptions(s).values.mirrors, 60)
  s.o['apex.gfx'] = JSON.stringify({ profile: 'Alto', custom: { shadow: 99999 } }); assert.equal(loadOptions(s).values.shadow, 2048)
  s.o['apex.gfx'] = 'roto'; assert.equal(loadOptions(s).profile, 'Equilibrado')
})
test('la oclusión horneada cubre cada vértice del auto', () => {
  const list = JSON.parse(fs.readFileSync('src/gfx/ao.json')), total = list.reduce((a, x) => a + x[1], 0)
  assert.equal(fs.statSync('public/ao.bin').size, total)
})
test('cada cielo tiene fondo, entorno y dirección del sol', () => {
  const skies = JSON.parse(fs.readFileSync('src/gfx/skies.json'))
  for (const [k, s] of Object.entries(skies)) { for (const e of ['webp', 'hdr']) assert.ok(fs.existsSync(`public/sky/${k}.${e}`)); assert.ok(Math.abs(Math.hypot(...s.sun) - 1) < 0.01) }
})
