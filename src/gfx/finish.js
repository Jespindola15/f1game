import { reflective } from './probe.js'
import { wetBody } from './water.js'
import * as T from 'three'
// Acabados del RB22. Se conservan texturas, normales, calcos y geometría; cambian sólo las
// propiedades físicas de cada superficie. El GLB original trae specularFactor 0,2, que
// apagaba cinco veces cualquier reflejo.
const M = (o) => ({ specular: 1, coat: 0, coatRough: 0.1, env: 1, weave: 0, ...o })
const FINISH = [
  [/paint/, M({ rough: 0.36, metal: 0.12, coat: 1, coatRough: 0.045 })],
  [/decals|number/, M({ rough: 0.4, metal: 0, coat: 1, coatRough: 0.06 })],
  [/carbon/, M({ rough: 0.46, metal: 0, coat: 0.4, coatRough: 0.18, weave: 1 })],
  [/detail/, M({ rough: 0.5, metal: 0, coat: 0.3, coatRough: 0.2 })],
  [/generics|black_s/, M({ rough: 0.55, metal: 0.05 })],
  [/color/, M({ rough: 0.4, metal: 0, coat: 0.6, coatRough: 0.12 })],
  [/wheel_hub/, M({ rough: 0.36, metal: 0.45 })],
  [/discs/, M({ rough: 0.5, metal: 0.35 })],
  [/sidewall|MEDIUM_TYRE/, M({ rough: 0.74, metal: 0, env: 0.85 })],
  [/chrome/, M({ rough: 0.2, metal: 0.9 })],
  [/cinture/, M({ rough: 0.86, metal: 0, specular: 0.5 })],
  [/rear_light/, M({ rough: 0.18, metal: 0, coat: 1, coatRough: 0.05 })],
  [/DefaultMaterial/, M({ env: 1 })], // volante W11: usa sus propios mapas de rugosidad y metal
]
const WEAVE = `
// Sarga 2x2 de fibra de carbono sobre la superficie, proyectada según la cara dominante.
vec3 twill(vec3 p,vec3 n,out float fade){
  vec3 a=abs(n);vec2 q=a.z>a.x&&a.z>a.y?p.xy:a.x>a.y?p.yz:p.xz;q=mat2(.7071,-.7071,.7071,.7071)*q*260.;
  vec2 w=fwidth(q);fade=clamp(1.25-max(w.x,w.y)*1.6,0.,1.);
  vec2 i=floor(q),f=fract(q)-.5;float over=step(2.,mod(i.x+i.y,4.));
  // Cada hebra es un lomo: se inclina hacia los costados y se hunde donde pasa por debajo.
  return vec3(mix(vec2(f.x*1.5,f.y*.35),vec2(f.x*.35,f.y*1.5),over),over);
}`
// level: 0 simples, 1 selectivos, 2 altos, 3 máximos.
export function finishCar(root, level, probe = true) {
  const done = new Set()
  root.traverse((o) => {
    if (!o.isMesh) return
    const m = o.material, name = m.name
    if (done.has(m)) return
    done.add(m)
    const own = m.onBeforeCompile, rule = FINISH.find(([r]) => r.test(name))?.[1]
    if (rule && m.isMeshStandardMaterial) {
      if (!/DefaultMaterial/.test(name)) { m.roughness = rule.rough; m.metalness = rule.metal }
      m.envMapIntensity = rule.env
      if (m.isMeshPhysicalMaterial) { m.specularIntensity = rule.specular; m.specularColor.set(0xffffff); if (level > 0 || /paint/.test(name)) { m.clearcoat = rule.coat; m.clearcoatRoughness = rule.coatRough } }
      if (/sidewall|paint|carbon/.test(name) && m.normalMap && !m.normalScale.x) m.normalScale.setScalar(/sidewall/.test(name) ? 0.8 : 0.5)
    }
    const lit = m.isMeshStandardMaterial && !m.transparent, weave = lit && rule?.weave && level > 1, seeThrough = m.transparent, soaked = lit && /paint|decals|number|carbon|detail|generics|color|rear_light/.test(name)
    if (weave) m.defines = { ...m.defines, WEAVE: 1 }
    m.onBeforeCompile = (s, r) => {
      own?.call(m, s, r)
      if (lit) {
        if (probe) reflective(s)
        s.vertexShader = 'attribute float occ;varying float vOcc;varying vec3 vRest;\n' + s.vertexShader.replace('#include <project_vertex>', 'vOcc=occ;vRest=position;\n#include <project_vertex>')
        // Las ruedas giran: ahí el agua no se queda. El volante y los guantes van bajo techo.
        if (soaked) wetBody(s, { at: 'vec3(-vRest.x,-vRest.z+.027,-vRest.y-.10)', axisX: 'vec3(-1.,0.,0.)', axisY: 'vec3(0.,0.,-1.)', open: 'smoothstep(.22,.75,vOcc)' })
        s.fragmentShader = 'varying float vOcc;varying vec3 vRest;\n' + (weave ? WEAVE : '') + s.fragmentShader
          .replace('#include <aomap_fragment>', `
          float occ_=clamp(vOcc,0.,1.);reflectedLight.indirectDiffuse*=occ_;
          float nv=clamp(dot(geometryNormal,geometryViewDir),0.,1.);
          float so=clamp(pow(nv+occ_,exp2(-16.*material.roughness-1.))-1.+occ_,0.,1.);
          reflectedLight.indirectSpecular*=mix(so,1.,.12);
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect*=mix(smoothstep(.02,.45,occ_),1.,.15);
          #endif`)
        if (weave) s.fragmentShader = s.fragmentShader
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float wf;vec3 tw=twill(vRest,normalize(cross(dFdx(vRest),dFdy(vRest))),wf);
          vec3 tu=normalize(dFdx(vViewPosition)),tv=normalize(cross(normal,tu));
          normal=normalize(normal+(tu*tw.x+tv*tw.y)*.34*wf);`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,roughnessFactor*1.12,.5);')
          .replace('#include <lights_physical_fragment>', 'diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*(.72+.6*tw.z)+vec3(.004)*tw.z,wf);\n#include <lights_physical_fragment>')
      }
      // Alfa 0: marca el auto para el postprocesado (no se desenfoca con el movimiento).
      if (!seeThrough) s.fragmentShader = s.fragmentShader.replace(/}\s*$/, 'gl_FragColor.a=0.;}')
    }
    m.customProgramCacheKey = () => name + level + probe + (own ? own.toString().length : 0)
    m.needsUpdate = true
  })
}
// Oclusión horneada con rayos (tools/ao.c): un valor por vértice, en el orden del modelo.
export async function occlude(root) {
  const seen = new Map(), list = []
  root.traverse((o) => { const p = o.geometry?.attributes.position; if (o.isMesh && p) { if (!seen.has(p)) { seen.set(p, null); if (o.material.name !== 'casco' && !o.material.transparent && !o.material.isMeshBasicMaterial && !o.material.isShaderMaterial) list.push(p) } } })
  let data = null
  try { const r = await fetch('/ao.bin'); if (r.ok) data = new Uint8Array(await r.arrayBuffer()) } catch {}
  const total = list.reduce((n, p) => n + p.count, 0); let at = 0
  if (data && data.length !== total) { console.warn('La oclusión horneada no coincide con el modelo', data.length, total); data = null }
  for (const p of list) { const a = new Float32Array(p.count); for (let i = 0; i < p.count; i++) a[i] = data ? Math.min(1, (data[at + i] / 255) ** 0.5 * 0.84 + 0.2) : 1; at += p.count; seen.set(p, new T.BufferAttribute(a, 1)) }
  root.traverse((o) => { const g = o.geometry, p = g?.attributes.position; if (!o.isMesh || !p) return; g.setAttribute('occ', seen.get(p) || new T.BufferAttribute(new Float32Array(p.count).fill(1), 1)) })
}
