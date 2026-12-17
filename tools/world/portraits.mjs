// Retratos de perfil de cada escudería para el menú, sacados del propio juego con fondo transparente.
// Uso: node tools/world/portraits.mjs http://localhost:4197 public/cars [equipos...]
import { chromium } from '@playwright/test'
import sharp from 'sharp'
const [, , url, out, ...only] = process.argv
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] })
const p = await b.newPage({ viewport: { width: 960, height: 540 } }); p.setDefaultTimeout(180000); p.on('pageerror', (e) => console.log(e.message))
await p.addInitScript(() => localStorage.setItem('apex2.quality', 'Equilibrado')); await p.goto(url + '/?test=1&still=1&track=monza'); await p.waitForFunction('window.apex')
for (let t = 0; t < 11; t++) {
  if (only.length && !only.includes(String(t))) continue
  const data = await p.evaluate(async (t) => {
    const A = apex, T = A.T, R = A.renderer, W = 1400, H = 440
    document.querySelector('#team').value = t; document.querySelector('#body').value = 'team'
    A.setSession({ mode: 'trial', compound: 'medium', team: t }); await A.car.dress(t, 'team', A.assets); A.views(3)
    for (let k = 0; k < 4; k++) { A.frame(5000); await new Promise((r) => setTimeout(r, 40)) }
    A.car.view(false)
    const s = new T.Scene(), root = A.car.root, back = root.parent, at = root.position.clone(), q = root.quaternion.clone()
    s.environment = A.scene.environment; s.environmentIntensity = 1.15; s.add(root); root.position.set(0, 0, 0); root.quaternion.identity(); root.traverse((o) => o.layers.enable(0))
    const sun = new T.DirectionalLight('#fff4e4', 3.2); sun.position.set(-5, 7, -3); const fill = new T.DirectionalLight('#dfeaff', 1.1); fill.position.set(-6, 1.5, 4); s.add(sun, fill)
    // El cielo y la pista se reflejan con un cielo claro arriba y asfalto abajo.
    const cam = new T.PerspectiveCamera(13, W / H, 0.1, 60); cam.position.set(-19.5, 1.9, -6.4); cam.lookAt(0, 0.47, -0.26); cam.layers.enableAll()
    const rt = new T.WebGLRenderTarget(W, H, { samples: 4, type: T.HalfFloatType }), hidden = []; root.traverse((o) => { if (o.isMesh && (o.material.transparent && o.geometry.type === 'PlaneGeometry')) { hidden.push(o); o.visible = false } })
    const shot = (c) => { s.background = new T.Color(c); R.setRenderTarget(rt); R.clear(); R.render(s, cam); const a = new Uint16Array(W * H * 4); R.readRenderTargetPixels(rt, 0, 0, W, H, a); R.setRenderTarget(null); return a }
    const k = shot('#000'), w = shot('#fff'), o = new Uint8ClampedArray(W * H * 4), f = T.DataUtils.fromHalfFloat, tone = (x) => { x *= 0.95; x = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); x = Math.min(1, Math.max(0, x)); return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055) }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, j = ((H - 1 - y) * W + x) * 4; let a = 0; for (let c = 0; c < 3; c++) a += f(w[i + c]) - f(k[i + c]); a = Math.min(1, Math.max(0, 1 - a / 3)); for (let c = 0; c < 3; c++) o[j + c] = a > 0.004 ? tone(f(k[i + c]) / a) : 0; o[j + 3] = a * 255 }
    back.add(root); root.position.copy(at); root.quaternion.copy(q); hidden.forEach((m) => (m.visible = true)); rt.dispose(); let z = ''; for (let i = 0; i < o.length; i += 32768) z += String.fromCharCode(...o.subarray(i, i + 32768)); return btoa(z)
  }, t)
  await sharp(Buffer.from(data, 'base64'), { raw: { width: 1400, height: 440, channels: 4 } }).trim({ threshold: 4 }).resize({ width: 900 }).webp({ quality: 88, alphaQuality: 92 }).toFile(`${out}/${t}.webp`); console.log(t)
}
await b.close()
