import * as T from 'three'
import { FIELD, AUX, FINE, MOVER, SHADE } from './layers.js'
// Un sol con dos mapas de sombra: el cercano sigue al auto con mucho detalle y el lejano cubre
// la recta y se rehace cada varios cuadros. Los dos se mueven de a texeles enteros para no temblar.
export function createSunlight(scene, renderer, dir, mood) {
  const near = new T.DirectionalLight(new T.Color(...mood.tint), mood.key), far = new T.DirectionalLight(0xffffff, 0)
  const lights = [near, far], right = new T.Vector3(), up = new T.Vector3(), at = new T.Vector3(), look = new T.Vector3(), seen = new T.Vector3(1e9, 0, 0)
  near.name = 'sol'; far.name = 'sol lejano'
  right.crossVectors(T.Object3D.DEFAULT_UP, dir).normalize(); up.crossVectors(dir, right).normalize()
  let range = 70, wait = 0, size = 0
  for (const l of lights) { scene.add(l, l.target); l.castShadow = true; l.shadow.camera.near = 1; l.shadow.camera.far = 420; l.shadow.autoUpdate = false }
  // Las sombras usan las listas omnidireccionales: un árbol detrás de la cámara también tapa el sol.
  const sm = renderer.shadowMap, base = sm.render; let view = null, mask = 0
  lights.forEach((l, i) => { const f = l.shadow.updateMatrices; l.shadow.updateMatrices = function (x) { f.call(this, x); if (view) view.layers.mask = 1 | (1 << AUX) | (i ? 0 : (1 << SHADE) | (1 << MOVER)) } })
  sm.render = function (list, s, cam) { view = cam; mask = cam.layers.mask; try { base.call(sm, list, s, cam) } finally { cam.layers.mask = mask; view = null } }
  const snap = (l, half, p) => {
    const t = (2 * half) / size, x = Math.round(p.dot(right) / t) * t, y = Math.round(p.dot(up) / t) * t, z = p.dot(dir)
    l.target.position.copy(right).multiplyScalar(x).addScaledVector(up, y).addScaledVector(dir, z); l.position.copy(l.target.position).addScaledVector(dir, 190); l.target.updateMatrixWorld(); l.updateMatrixWorld(); l.shadow.needsUpdate = true
  }
  const NEAR = 21
  return {
    near, far, dir,
    configure(o) {
      const on = o.shadow > 0
      if (sm.enabled !== on) { sm.enabled = on; scene.traverse((m) => { for (const k of m.material ? [m.material].flat() : []) k.needsUpdate = true }) }
      near.castShadow = far.castShadow = on; if (!on) return
      range = o.range
      if (size !== o.shadow) { size = o.shadow; for (const l of lights) { l.shadow.mapSize.setScalar(size); l.shadow.map?.dispose(); l.shadow.map = null } }
      for (const [l, half] of [[near, NEAR], [far, range]]) { Object.assign(l.shadow.camera, { left: -half, right: half, bottom: -half, top: half }); l.shadow.camera.updateProjectionMatrix(); const t = (2 * half) / size; l.shadow.bias = -0.00008 - t * 0.0012; l.shadow.normalBias = 0.008 + t * 0.9 }
      near.shadow.radius = size >= 2048 ? 1.6 : 1; far.shadow.radius = 1; seen.set(1e9, 0, 0)
    },
    follow(cam, p) {
      if (!near.castShadow) return
      cam.getWorldDirection(look); look.y = 0; look.normalize()
      snap(near, NEAR, at.copy(p).addScaledVector(look, 12))
      at.copy(cam.position).addScaledVector(look, range * 0.72)
      // El borde del mapa tiene margen: alcanza con rehacerlo cuando el auto avanzó algunos metros.
      if (at.distanceToSquared(seen) > (range * 0.06) ** 2 || ++wait > 90) { seen.copy(at); wait = 0; snap(far, range, at) }
      sm.needsUpdate = true
    },
    main: (cam) => { for (const n of [FIELD, FINE, MOVER]) cam.layers.enable(n) },
  }
}
