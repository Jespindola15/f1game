import * as T from 'three'
import { FINE, AUX } from './layers.js'
import { groundUniforms } from './planar.js'
// Lluvia: estelas en un volumen que acompaña a la cámara, inclinadas por la velocidad del auto.
export function createRain(scene, quality) {
  const N = [1400, 3200, 6000][quality], pos = new Float32Array(N * 6), side = new Float32Array(N * 2), idx = []
  for (let i = 0; i < N; i++) { const p = [Math.random(), Math.random(), Math.random()]; for (let k = 0; k < 2; k++) { pos.set(p, (i * 2 + k) * 3); side[i * 2 + k] = k } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('end', new T.BufferAttribute(side, 1))
  const U = { amount: { value: 0 }, clock: groundUniforms.rainTime, eye: { value: new T.Vector3() }, speed: { value: new T.Vector3() }, tone: { value: new T.Color(0.7, 0.75, 0.82) } }
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U,
    vertexShader: `attribute float end;uniform float amount,clock;uniform vec3 eye,speed;varying float fade;
    void main(){vec3 box=vec3(30.,17.,30.);float seed=fract(position.x*91.7+position.z*13.1);vec3 fall=vec3(.8,-19.-5.*seed,.5);
      vec3 p=position*box+fall*clock;p=mod(p-eye,box)-box*.5;vec3 w=eye+p+vec3(0.,2.,0.);vec3 rel=fall-speed;
      w+=rel*end*.022;fade=step(seed,amount)*(1.-.75*end)*smoothstep(17.,5.,length(p))*smoothstep(.5,1.6,length(p));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader: 'uniform vec3 tone;varying float fade;void main(){if(fade<.01)discard;gl_FragColor=vec4(tone,fade*.36);}' })
  const lines = new T.LineSegments(g, m); lines.frustumCulled = false; lines.renderOrder = 8; lines.layers.set(FINE); lines.visible = false; scene.add(lines)
  return { update(sky, cam, velocity, light) { const a = sky.rain; lines.visible = a > 0.02; U.amount.value = 0.12 + 0.88 * a; U.eye.value.copy(cam.position); U.speed.value.copy(velocity); U.tone.value.setScalar(light) } }
}
