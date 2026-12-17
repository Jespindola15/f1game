import { createProbe, probeUniforms } from './probe.js'
import { createMirrors } from './mirrors.js'
import { createPost } from './post.js'
import { createPlanar, groundUniforms } from './planar.js'
import { createRear } from './mirrors.js'
import { Vector3 } from 'three'
import { MOODS } from './atmosphere.js'
// Orden de cada cuadro: sombras y escena en HDR, composición, y al final los trabajos que se
// usan en el cuadro siguiente (una cara del reflejo, un espejo). Así el costo queda repartido.
export function createPipeline({ renderer, scene, cam, car, road, options, mood, sunlight, field, dome }) {
  const post = createPost(renderer), probe = createProbe(renderer, scene), mirrors = createMirrors(renderer, scene, car.root), planar = createPlanar(renderer, scene), top = createRear(renderer, scene, car.root), up = new Vector3(0, 1, 0)
  const gl = renderer.getContext(), timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const passes = new Map(), pending = [], free = [], hero = { position: car.root.position, velocity: car.root.position.clone().set(0, 0, 0), s: 0 }
  let profiling = false, o = options, width = 0, height = 0, ratio = 1, open = false
  const total = { calls: 0, triangles: 0 }
  renderer.info.autoReset = false; renderer.shadowMap.autoUpdate = false
  sunlight.main(cam)
  // Mide cada pase: CPU siempre, GPU con consultas asíncronas cuando el navegador las ofrece.
  function timed(name, fn) {
    const p = passes.get(name) || { cpu: 0, gpu: 0, n: 0, g: 0, calls: 0, triangles: 0 }; passes.set(name, p)
    const t = performance.now(), c = renderer.info.render.calls, k = renderer.info.render.triangles
    let q = null
    if (profiling && timer && !open) { q = free.pop() || gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, q); open = true }
    fn()
    if (q) { gl.endQuery(timer.TIME_ELAPSED_EXT); open = false; pending.push([q, p]) }
    p.cpu += performance.now() - t; p.n++; p.calls += renderer.info.render.calls - c; p.triangles += renderer.info.render.triangles - k
  }
  function collect() {
    if (!pending.length) return
    if (gl.getParameter(timer.GPU_DISJOINT_EXT)) { for (const [q] of pending.splice(0)) free.push(q); return }
    while (pending.length && gl.getQueryParameter(pending[0][0], gl.QUERY_RESULT_AVAILABLE)) { const [q, p] = pending.shift(); p.gpu += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; p.g++; free.push(q) }
  }
  // Reflejos: el auto propio no aparece. Espejos: se ven sólo las ruedas traseras, como en el real.
  let floor = 0
  const quiet = (on) => { dome.material.uniforms.disc.value = on ? 0 : 1; if (on) { floor = groundUniforms.planarOn.value; groundUniforms.planarOn.value = 0 } else groundUniforms.planarOn.value = floor }
  const hide = (on) => { car.root.visible = !on; quiet(on) }
  const front = car.root.children.filter((x) => !['RL', 'RR'].includes(x.name))
  const wheel = Object.fromEntries(car.root.children.map((x) => [x.name, x]))
  const rear = (on, side) => { if (o.mirrors < 30) return hide(on); for (const x of front) x.visible = !on; wheel[side > 0 ? 'RL' : 'RR'].visible = !on; quiet(on) }
  function resize(w, h, dpr) {
    width = w; height = h; ratio = dpr
    renderer.setPixelRatio(dpr); renderer.setSize(w, h)
    post.resize(Math.max(1, Math.floor(w * dpr)), Math.max(1, Math.floor(h * dpr)), o.aa)
    planar.resize(w * dpr * o.road, h * dpr * o.road); top.resize(o.rear ? 640 : 0)
  }
  function apply(next) {
    o = next; probe.resize(o.reflect); mirrors?.resize(o.mirrors ? (o.shadow >= 2048 ? 640 : 384) : 0); sunlight.configure(o)
    post.setExposure(MOODS[mood].exposure * o.exposure, MOODS[mood].white); if (width) resize(width, height, ratio)
  }
  apply(o)
  return {
    post, probe, mirrors, planar, velocity: hero.velocity, rearOn: false,
    light(k) { post.setExposure(MOODS[mood].exposure * o.exposure * k, MOODS[mood].white) }, passes, total, timer: !!timer, apply, resize, timed,
    get options() { return o }, profile(on) { profiling = on; passes.clear() },
    jump() { probe.reset(); post.cut() },
    render(dt, car_, moving) {
      collect(); renderer.info.reset()
      const c = Math.cos(car_.e), k = Math.sin(car_.e), p = road.sample(car_.s, 0), along = car_.u * c - car_.v * k, across = car_.u * k + car_.v * c
      hero.s = car_.s; hero.velocity.set(Math.sin(p.h) * along + Math.cos(p.h) * across, 0, -Math.cos(p.h) * along + Math.sin(p.h) * across)
      if (!moving) hero.velocity.set(0, 0, 0)
      field?.round(cam)
      sunlight.follow(cam, car.root.position, dt)
      // Con la pista seca el reflejo es tenue: alcanza con rehacerlo cada dos cuadros.
      const water = groundUniforms.wetness.value > 0.05
      if (o.road && (water || o.road >= 0.5) && (water || (this.beat = ((this.beat || 0) + 1) % 2))) timed('pista', () => { const g = car.root; up.set(0, 1, 0).applyQuaternion(g.quaternion); planar.update(cam, g.position, up) })
      else if (!o.road) groundUniforms.planarOn.value = 0
      timed('escena', () => { renderer.setRenderTarget(post.target); renderer.render(scene, cam) })
      post.run(cam, o, dt, timed)
      if (this.rearOn && o.rear) { timed('retrovisor', () => top.update(dt, o.rear, hide)); top.draw(post.look(), width, height, ratio) }
      if (o.reflect && (moving || !(this.skip = ((this.skip || 0) + 1) % 4))) timed('reflejos', () => probe.update(hero, road, moving ? o.faces : 1, hide))
      if (mirrors && o.mirrors) timed('retrovisores', () => mirrors.update(dt, o.mirrors, rear))
      total.calls = renderer.info.render.calls; total.triangles = renderer.info.render.triangles
    },
    // Promedios por cuadro desde la última lectura.
    report(frames) { const out = {}; for (const [k, p] of passes) out[k] = { cpu: p.cpu / frames, gpu: p.g ? (p.gpu / p.g) * (p.n / frames) : null, calls: p.calls / frames, triangles: p.triangles / frames }; passes.clear(); return out },
    memory() { const s = o.reflect, px = width * height * ratio * ratio, n = { msaa2: 2, msaa4: 4 }[o.aa] || 0; return (s * s * 6 * 8 * 1.33 * (s ? 3 : 0) + px * (12 + n * 12) + px * 8 * 0.34 + px * 4 * 1.5 + (o.shadow ** 2) * 4 * 2) / 1048576 },
    uniforms: probeUniforms,
    // Para capturas: completa reflejos y espejos en el acto.
    settle(car_) { probe.reset(); this.render(0.016, car_, true); for (let i = 0; i < 4; i++) mirrors?.update(1, o.mirrors, rear) },
  }
}
