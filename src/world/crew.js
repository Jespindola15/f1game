import * as T from 'three'
import { AUX } from '../gfx/layers.js'
// Cuadrilla de boxes: acompaña al auto que está por parar (primero el del jugador). Pistolas, gatos y
// ruedas nuevas se apoyan en el mismo reloj que usa la simulación para la detención.
const WHEEL = [[-0.78, 1.8, 'fl'], [0.78, 1.8, 'fr'], [-0.74, -1.6, 'rl'], [0.74, -1.6, 'rr']]
const CREW = [] // [lateral, adelante, animación, mira hacia el lateral, mira hacia adelante, tarea]
for (const [x, z] of WHEEL) { const k = Math.sign(x); CREW.push([x + k * 0.72, z, 'crouch', -k, 0], [x + k * 1.0, z + 0.72, 'work', -k, -0.5], [x + k * 1.0, z - 0.72, 'work', -k, 0.5]) }
CREW.push([0, 3.55, 'work', 0, -1], [0, -3.35, 'work', 0, 1], [-1.35, 0.15, 'look', 1, 0], [1.35, 0.15, 'look', -1, 0])
export function createCrew(scene, road, people, assets) {
  const P = road.pit; if (!P) return { update() {} }
  const names = ['fire_male_01'], staff = CREW.map(([, , clip], i) => people.add(names[0], clip, 1e6, -900, 1e6, 0)), gear = new T.Group(), fresh = [], old = [], jacks = []
  gear.visible = false; scene.add(gear)
  const load = (name, list, count) => assets.model(name).then((a) => { if (a) for (let i = 0; i < count; i++) { const m = new T.Mesh(a.lods[0], a.material); m.castShadow = m.receiveShadow = true; gear.add(m); list.push(m) } })
  let asked = false, who = null, until = 0
  const guns = []
  function ask() { asked = true; WHEEL.forEach(([, , n], i) => assets.model('rival_wheel_' + n).then((a) => { if (!a) return; for (const l of [fresh, old]) { const m = new T.Mesh(a.lods[0], a.material); m.castShadow = true; gear.add(m); l[i] = m } })); load('wheel_gun', guns, 4); load('trolley_jack', jacks, 2) }
  return {
    update(list, cam, now) {
      let best = null, score = 1e9
      for (const e of list || []) { if (!e.pit?.stop || e.out) continue; const B = P.boxes[(e.box ?? e.team) % P.boxes.length], g = B.s - P.local(e.car.s); if (g > 150 || g < -14) continue; const q = road.sample(B.s, B.d), r = Math.hypot(q.x - cam.position.x, q.z - cam.position.z) - (e.player ? 1e4 : 0); if (r < score) { score = r; best = e } }
      if (best) { who = best; until = now + 2500 } else if (now > until) who = null
      const on = !!who && score < 260; if (!who) { if (gear.visible) { gear.visible = false; for (const s of staff) { s.x = s.z = 1e6; s.y = -900 } } return }
      if (!on && best) return
      if (!asked) ask(); gear.visible = true
      const B = P.boxes[(who.box ?? who.team) % P.boxes.length], q = road.sample(B.s, B.d), sx = Math.cos(q.h), sz = Math.sin(q.h), p = who.pit, here = p?.stopped && !p.done, t = here ? p.t - p.hold : -1, half = here && p.worked ? p.need : 0, back = here ? 0 : 0.75
      const put = (x, z) => [q.x + sx * x + Math.sin(q.h) * z, q.z + sz * x - Math.cos(q.h) * z]
      staff.forEach((s, i) => { const [x, z, , lx, lz] = CREW[i], k = Math.sign(x) || 0, side = x ? k * back : 0, far = x ? 0 : Math.sign(z) * (here ? 0 : 1.6) + (x ? 0 : (z > 0 && !here ? 0 : 0)); const [X, Z] = put(x + side + (!x && !here ? 1.7 * P.side : 0), z + far); s.x = X; s.z = Z; s.y = q.y; s.yaw = Math.atan2(sx * lx + Math.sin(q.h) * lz, sz * lx - Math.cos(q.h) * lz) })
      gear.position.set(q.x, q.y, q.z); gear.rotation.set(0, -q.h, 0)
      // En ejes del auto: derecha = +x, adelante = −z.
      WHEEL.forEach(([x, z], i) => { const k = Math.sign(x), a = fresh[i], b = old[i], done = here && p.worked || !here && p?.done; if (a) { a.visible = !done; a.position.set(x + k * 1.25, here && t > 0.4 ? 0.36 : 0.75, -z + 0.75) } if (b) { b.visible = done; b.position.set(x + k * 1.3, 0.36, -z - 0.8) } const g = guns[i]; if (g) { g.position.set(x + k * (here ? 0.42 : 0.95), here ? 0.36 : 0.5, -z); g.rotation.set(0, k > 0 ? Math.PI / 2 : -Math.PI / 2, 0) } })
      jacks.forEach((j, i) => { const f = i ? -1 : 1; j.position.set(here ? 0 : 1.7 * P.side, 0, -f * (here ? 2.75 : 4.2)); j.rotation.set(0, f > 0 ? Math.PI : 0, 0) })
    },
  }
}
