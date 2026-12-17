import * as T from 'three'
import { FINE } from './layers.js'
// Trazada de ayuda pintada sobre el asfalto. El color compara la velocidad actual con la que admite
// cada punto más adelante: verde para acelerar, amarillo (unas cuatro décimas antes) para soltar y rojo para frenar.
// Con boxes pedidos, la cinta se desvía y marca la entrada hasta el puesto del equipo.
const N = 84, STEP = 3.4, FROM = 5
const GO = [0.08, 1.1, 0.3], EASE = [1.5, 0.95, 0.02], STOP = [1.7, 0.05, 0.03], PIT = [0.1, 0.6, 1.6]
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t)
// Grado de frenada en un punto: 0 acelerar, 1 soltar, 2 frenar.
export const urgency = (u, allowed) => Math.max(0, Math.min(2, (u - allowed + 1.5) / 3))
export function createGuide(scene, road, best, lift = 0.035) {
  const pos = new Float32Array(N * 6), col = new Float32Array(N * 8), uv = new Float32Array(N * 4), idx = []
  for (let i = 1; i < N; i++) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1) }
  const g = new T.BufferGeometry(), P = new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage), C = new T.BufferAttribute(col, 4).setUsage(T.DynamicDrawUsage), U = new T.BufferAttribute(uv, 2).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position', P); g.setAttribute('tint', C); g.setAttribute('uv', U); g.setIndex(idx)
  const m = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12, uniforms: { glow: { value: 1 } },
    vertexShader: 'attribute vec4 tint;varying vec4 c_;varying vec2 u_;void main(){c_=tint;u_=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    // Flechas que apuntan hacia adelante, con borde suavizado a cualquier distancia.
    fragmentShader: 'uniform float glow;varying vec4 c_;varying vec2 u_;void main(){float x=abs(u_.x*2.-1.),v=fract(u_.y/2.6+x*.3),w=fwidth(u_.y/2.6+x*.3)+.015;float a=smoothstep(0.,w,v)*(1.-smoothstep(.6,.6+w,v));a=mix(a,.6,smoothstep(.25,.8,w));a*=1.-smoothstep(.86,1.,x);gl_FragColor=vec4(c_.rgb*glow,c_.a*a);}',
  })
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.layers.set(FINE); mesh.renderOrder = 3; mesh.visible = false; mesh.name = 'trazada'; scene.add(mesh)
  return {
    mesh,
    // mode: 'full' todo, 'brake' sólo donde hay que soltar o frenar, 'off'.
    update(e, mode, glow = 1) {
      const c = e.car, pit = road.pit, box = pit && (e.boxIn || (e.pit && !e.pit.done)), on = mode !== 'off' || box
      mesh.visible = on && !e.dead && !e.retired; if (!mesh.visible) return
      m.uniforms.glow.value = glow
      const u = Math.max(0, c.u), hold = Math.sqrt(Math.max(0.2, c.hold ?? 1)) * 0.985, start = Math.ceil((c.s + FROM) / STEP) * STEP, B = box && pit.boxes[(e.box ?? e.team) % pit.boxes.length], gap = u > 45 ? 1.25 : 1
      for (let i = 0; i < N; i++) {
        const s = start + i * STEP * gap, at = pit ? pit.local(s) : 0, q = box && at > pit.from - 70 && at < pit.to ? pit.at(Math.max(at, pit.from + 0.5)) : null
        let d = best.d(s), allowed = best.v(s) * hold, lane = 0
        if (q) {
          const f = Math.max(0, Math.min(1, (at - pit.from + 70) / 80)), w = f * f * (3 - 2 * f), into = Math.max(0, Math.min(1, (at - B.s + 21) / 14)), t = into * into * (3 - 2 * into)
          d += (pit.side * (q.d + (at <= B.s + 3 ? (pit.box - q.d) * t : 0)) - d) * w; lane = w
          // Para el límite de boxes se frena con una desaceleración normal.
          allowed = Math.min(allowed, at < pit.lo ? Math.sqrt(pit.limit ** 2 + 2 * 22 * (pit.lo - at)) : pit.limit)
        }
        const past = B && q && at > B.s + 2.5, k = Math.max(urgency(u, allowed), Math.min(1, urgency(u, best.v(s + u * 0.4) * hold))), tone = k < 1 ? mix(lane > 0.5 ? PIT : GO, EASE, k) : mix(EASE, STOP, k - 1), far = i / N
        const a = (past ? 0 : 1) * Math.min(1, i / 3) * (1 - far ** 3) * (mode === 'full' || lane > 0 ? 0.95 : mode === 'brake' ? 0.95 * Math.min(1, k * 1.4) : 0)
        for (let j = 0; j < 2; j++) { const p = road.sample(s, d + (j ? 0.6 : -0.6)), v = i * 2 + j; pos[v * 3] = p.x; pos[v * 3 + 1] = p.y + lift; pos[v * 3 + 2] = p.z; col.set(tone, v * 4); col[v * 4 + 3] = a; uv[v * 2] = j; uv[v * 2 + 1] = s % (2.6 * 4096) }
      }
      P.needsUpdate = C.needsUpdate = U.needsUpdate = true
    },
  }
}
