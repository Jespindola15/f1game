import { createCanvas } from '@napi-rs/canvas'
import gles from 'node-gles-webgl2'
import fs from 'node:fs'
const W = 1280,
  H = 720,
  native = gles.createWebGLRenderingContext({ width: W, height: H, majorVersion: 3, minorVersion: 0 })
const gl = new Proxy(
  {},
  { get: (o, k) => o[k] ?? (typeof native[k] === 'function' ? native[k].bind(native) : native[k]) },
)
gl.createFramebuffer = () => ({ handle: native.createFramebuffer() })
for (let k of ['bindFramebuffer', 'deleteFramebuffer', 'isFramebuffer'])
  gl[k] = (...args) => native[k](...args.map((a) => a?.handle ?? a))
const tex = gl.texSubImage2D.bind(gl)
gl.texSubImage2D = (...args) => {
  let a = args.at(-1)
  if (a?.getContext) {
    const px = a.getContext('2d').getImageData(0, 0, a.width, a.height).data
    const bytes = new Uint8Array(px.buffer)
    return tex(...args.slice(0, 4), a.width, a.height, ...args.slice(-3, -1), bytes)
  }
  return tex(...args)
}
function flip(b, w, h) {
  const line = w * 4
  for (let i = 0; i < h / 2; i++) {
    let a = i * line,
      z = (h - i - 1) * line,
      row = b.slice(a, a + line)
    b.copyWithin(a, z, z + line)
    b.set(row, z)
  }
}
import { JSDOM } from 'jsdom'
import audio from 'web-audio-engine'
import { Path2D } from '@napi-rs/canvas'
import assert from 'node:assert/strict'
const { window } = new JSDOM(fs.readFileSync('../index.html', 'utf8'), { url: 'https://apex.test/' })
const callbacks = []
const $ = (id) => window.document.getElementById(id)
Object.assign(globalThis, {
  MutationObserver: window.MutationObserver,
  window,
  document: window.document,
  localStorage: window.localStorage,
  innerWidth: W,
  innerHeight: H,
  devicePixelRatio: 1,
  AudioContext: audio.RenderingAudioContext,
  Path2D,
  fetch: async () => new Response(fs.readFileSync('../public/suzuka.geojson')),
  addEventListener: window.addEventListener.bind(window),
  requestAnimationFrame: (f) => callbacks.push(f),
})
let pad = null
navigator.getGamepads = () => [pad]
window.HTMLCanvasElement.prototype.getContext = function (type) {
  if (type === 'webgl2') return gl
  this.native ??= createCanvas(this.width, this.height)
  return this.native.getContext('2d')
}
const key = (code, down = true) =>
  window.dispatchEvent(new window.KeyboardEvent(down ? 'keydown' : 'keyup', { code }))
let t = 0
async function frame() {
  await new Promise((resolve) => setImmediate(resolve))
  t = Math.max(t + 65, performance.now())
  for (const cb of callbacks.splice(0)) cb(t)
}
try {
  fs.mkdirSync('captures', { recursive: true })
  const capture = (name) => {
    const b = new Uint8Array(W * H * 4)
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b)
    flip(b, W, H)
    const out = createCanvas(W, H),
      ctx = out.getContext('2d'),
      im = ctx.createImageData(W, H)
    im.data.set(b)
    ctx.putImageData(im, 0, 0)
    fs.writeFileSync('./captures/' + name + '.jpg', out.toBuffer('image/jpeg', 94))
  }
  const path = fs.readdirSync('../dist/assets').find((x) => x.endsWith('.js'))
  await import('../dist/assets/' + path)
  for (let i = 0; i < 300 && $('menu').hidden; i++) {
    await frame()
    await new Promise((r) => setTimeout(r, 5))
  }
  assert.equal($('menu').hidden, false, $('stage').textContent)
  capture('menu-real')
  $('play').click()
  key('KeyW')
  key('F2')
  const costs = []
  for (let i = 0; i < 24; i++) {
    const start = performance.now()
    await frame()
    gl.finish()
    costs.push(performance.now() - start)
  }
  capture('tcam-real')
  console.log(
    'Frame ms incl gl.finish',
    costs.slice(4).map((x) => +x.toFixed(1)),
  )
  key('KeyW', false)
  console.log('HUD', $('speed').textContent, $('time').textContent, $('debug').textContent)
  assert.ok(Number($('speed').childNodes[1].textContent) > 5)
  for (let name of ['COCKPIT', 'HALO', 'CHASE', 'EXTERIOR', 'T-CAM']) {
    key('KeyC')
    await frame()
    assert.equal($('notice').textContent, name)
    capture(name + '-real')
  }
  pad = { axes: [0.6], buttons: Array.from({ length: 16 }, (_, i) => ({ value: i === 7 ? 1 : 0 })) }
  for (let i = 0; i < 12; i++) await frame()
  capture('turn-real')
  console.log('gamepad', $('speed').textContent, $('debug').textContent)
  pad = null
  key('KeyS')
  const brakingStart = t
  while (Number($('speed').childNodes[1].textContent) > 0 && t - brakingStart < 4000) await frame()
  console.log('brake', $('speed').textContent)
  assert.equal(Number($('speed').childNodes[1].textContent), 0)
  key('KeyR')
  await frame()
  assert.equal($('time').textContent, '0:00.000')
  key('Escape')
  await frame()
  assert.equal($('hud').hidden, true)
  const error=gl.getError()
  console.log('GL error:', error)
  assert.equal(error,0)
} finally {
  gl.destroy()
}
