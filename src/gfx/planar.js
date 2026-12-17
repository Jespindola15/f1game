import * as T from 'three'
import { AUX, MOVER } from './layers.js'
// Reflejo del asfalto: la escena vista desde una cámara espejada bajo la pista, recortada por el plano
// del piso. Incluye autos, muros, tribunas y cielo. El material la mezcla según agua, rugosidad y ángulo.
export const groundUniforms = {
  planar: { value: null }, planarMatrix: { value: new T.Matrix4() }, planarOn: { value: 0 }, planarTop: { value: 6 },
  wetness: { value: 0 }, dryline: { value: 0 }, rainNow: { value: 0 }, rainTime: { value: 0 }, skyTone: { value: new T.Color(0.6, 0.65, 0.75) },
}
export function createPlanar(renderer, scene) {
  const U = groundUniforms, cam = new T.PerspectiveCamera(), rt = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })
  cam.layers.set(0); cam.layers.enable(AUX); cam.layers.enable(MOVER); cam.matrixAutoUpdate = false
  const N = new T.Vector3(), O = new T.Vector3(), R = new T.Matrix4(), plane = new T.Plane(), clip = new T.Vector4(), q = new T.Vector4(), flip = new T.Matrix4().makeScale(-1, 1, 1)
  let w = 0, h = 0
  return {
    rt,
    resize(nw, nh) { nw = Math.max(0, Math.round(nw)); nh = Math.max(0, Math.round(nh)); if (nw === w && nh === h) return; w = nw; h = nh; if (w) { rt.setSize(w, h); U.planarTop.value = Math.log2(Math.min(w, h)) - 1 } U.planarOn.value = 0 },
    update(view, at, normal) {
      if (!w) { U.planarOn.value = 0; return }
      N.copy(normal).normalize(); O.copy(at)
      const d = -N.dot(O)
      // Matriz de reflexión sobre el plano, con el eje X invertido para conservar el sentido de los triángulos.
      R.set(1 - 2 * N.x * N.x, -2 * N.x * N.y, -2 * N.x * N.z, -2 * N.x * d, -2 * N.y * N.x, 1 - 2 * N.y * N.y, -2 * N.y * N.z, -2 * N.y * d, -2 * N.z * N.x, -2 * N.z * N.y, 1 - 2 * N.z * N.z, -2 * N.z * d, 0, 0, 0, 1)
      cam.matrix.multiplyMatrices(R, view.matrixWorld).multiply(flip); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrix).invert(); cam.matrixWorldNeedsUpdate = false
      cam.position.setFromMatrixPosition(cam.matrix); cam.near = view.near; cam.far = 2600; cam.fov = view.fov; cam.aspect = view.aspect; cam.view = null; cam.updateProjectionMatrix()
      // Recorte oblicuo: nada que esté bajo el piso entra en el reflejo.
      plane.setFromNormalAndCoplanarPoint(N, O.addScaledVector(N, 0.03)).applyMatrix4(cam.matrixWorldInverse)
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = cam.projectionMatrix.elements
      q.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); clip.multiplyScalar(2 / clip.dot(q)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
      U.planarMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
      U.planarOn.value = 0; U.planar.value = null; const was = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(was)
      U.planar.value = rt.texture; U.planarOn.value = 1
    },
  }
}
