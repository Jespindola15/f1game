import * as T from 'three'
import { teams, tint } from './teams.js'
import { helmetGeometry, helmetMaterial } from './bodies.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
// Podio: tres escalones, tres pilotos con los colores de su equipo, papelitos y champán.
// Buzo de carrera sobre el avatar: el color principal del equipo con las bandas en el secundario.
function suit(m, A, B) {
  const k = m.clone(); k.onBeforeCompile = (s) => { s.uniforms.sA = { value: A }; s.uniforms.sB = { value: B }; s.fragmentShader = 'uniform vec3 sA,sB;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    { vec3 q=diffuseColor.rgb;float l=dot(q,vec3(.3,.6,.1)),band=smoothstep(.10,.24,l)*(1.-smoothstep(.30,.34,q.r-q.b)*step(q.g,q.r*.8));diffuseColor.rgb=mix(sA,sB,band*.9)*(.62+min(l,.12)*3.2); }`) }; k.customProgramCacheKey = () => 'buzo'; k.roughness = 0.82; return k
}
const STEP = [[0, 0.96], [-1.75, 0.66], [1.75, 0.44]], CLIPS = ['cheer', 'cheer2', 'clap']
function panel(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }
export async function createPodium({ scene, road, assets, names, venue, kerb }) {
  const G = new T.Group(), at = road.sample(36, 0), solid = (w, h, d, color, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color, roughness: 0.55 })); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; G.add(m); return m }
  G.position.set(at.x, at.y, at.z); G.rotation.y = -at.h
  const font = (px, w = 700) => `${w} ${px}px "Barlow Condensed", "Arial Narrow", sans-serif`
  solid(13, 0.24, 5.4, '#1a222c', 0, 0.12, -0.6)
  const wall = panel(2048, 640, (x, w, h) => {
    x.fillStyle = '#111820'; x.fillRect(0, 0, w, h); const n = 32; for (let i = 0; i < n; i++) { x.fillStyle = kerb[i % kerb.length]; x.fillRect((i * w) / n, h - 46, w / n + 1, 46) }
    x.globalAlpha = 0.09; x.fillStyle = '#fff'; x.font = 'italic ' + font(150); for (let r = 0; r < 4; r++) for (let i = -1; i < 7; i++) x.fillText('APEX', i * 360 + (r % 2) * 180, 130 + r * 165); x.globalAlpha = 1
    x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = 'italic ' + font(170); x.fillText('APEX', w / 2, 190); x.font = font(96); x.fillText('Gran Premio de ' + venue, w / 2, 318)
  })
  const back = new T.Mesh(new T.PlaneGeometry(13, 4.06), new T.MeshStandardMaterial({ map: wall, roughness: 0.8, emissive: '#ffffff', emissiveMap: wall, emissiveIntensity: 0.28 })); back.position.set(0, 2.27, -3.1); G.add(back); solid(13.2, 4.3, 0.2, '#0d1218', 0, 2.15, -3.24)
  const floor = new T.Group(), actors = []; G.add(floor)
  names.forEach((p, i) => {
    const [x, h] = STEP[i]; const face = panel(512, Math.round((512 * h) / 1.6), (c, w, q) => { c.fillStyle = '#f3f5f6'; c.fillRect(0, 0, w, q); c.fillStyle = tint(p.team); c.fillRect(0, q - q * 0.1, w, q * 0.1); c.fillStyle = '#121820'; c.textAlign = 'center'; c.font = 'italic ' + font(q * 0.6); c.fillText(String(i + 1), w / 2, q * 0.54); c.font = font(Math.min(58, q * 0.28)); c.fillText(p.name, w / 2, q * 0.81, w - 40) })
    const b = solid(1.66, h, 1.5, '#e9edf0', x, 0.24 + h / 2, -0.6); const f = new T.Mesh(new T.PlaneGeometry(1.6, Math.min(h, 1)), new T.MeshStandardMaterial({ map: face, roughness: 0.6 })); f.position.set(x, 0.24 + h / 2, 0.156); G.add(f); b.name = 'escalon'
  })
  const [clips, ...people] = await Promise.all([assets.clips(), ...names.map(() => assets.person('fire_male_01'))])
  names.forEach((p, i) => {
    const g = people[i]; if (!g || !clips) return
    const root = clone(g.scene), [x, h] = STEP[i], [A, B] = teams[p.team % teams.length].colors.map((q) => new T.Color(q)); if (A.r + A.g + A.b < 0.05) A.set('#23282f')
    root.traverse((m) => { if (!m.isMesh) return; if (/lod1/.test(m.name) || /lod1/.test(m.parent?.name)) { m.visible = false; return } m.material = suit(m.material, A, B); m.frustumCulled = false; m.castShadow = true })
    const head = []; root.traverse((b) => { if (b.isBone && /head$/i.test(b.name)) head.push(b) }); if (head[0]) { const hg = helmetGeometry(); for (const [q, v] of [['tintA', A], ['tintB', B]]) { const a = new Float32Array(hg.attributes.position.count * 3); for (let j = 0; j < a.length; j += 3) v.toArray(a, j); hg.setAttribute(q, new T.BufferAttribute(a, 3)) } const casco = new T.Mesh(hg, helmetMaterial(1)); casco.castShadow = true; casco.frustumCulled = false; G.add(casco); root.userData.casco = [casco, head[0]] }
    root.position.set(x, 0.24 + h, -0.6); root.rotation.y = 0; G.add(root); const mixer = new T.AnimationMixer(root), play = (n, off) => { const a = mixer.clipAction(clips.find((c) => c.name === n) || clips[0]); a.play(); a.time = off; return a }
    actors.push({ root, mixer, a: play('idle', i * 0.7), b: play(CLIPS[i], 0.3 + i * 0.5) }); actors.at(-1).b.setEffectiveWeight(0)
  })
  // Papelitos: caen girando dentro de una caja y vuelven a subir.
  const N = 700, seed = new Float32Array(N * 4).map(() => Math.random()), g = new T.InstancedBufferGeometry(); g.instanceCount = N; g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -0.6, 0, 1, -0.6, 0, -1, 0.6, 0, 1, 0.6, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('seed', new T.InstancedBufferAttribute(seed, 4))
  const U = { t: { value: 0 }, A: { value: new T.Color(tint(names[0].team)) }, B: { value: new T.Color(teams[names[0].team % teams.length].colors[1]) } }
  const paper = new T.Mesh(g, new T.ShaderMaterial({ uniforms: U, side: T.DoubleSide, vertexShader: `attribute vec4 seed;uniform float t;varying vec3 c;varying float l;uniform vec3 A,B;void main(){float fall=.55+.5*seed.w,y=mod(seed.y*8.-t*fall,8.);vec3 p=vec3((seed.x-.5)*13.+sin(t*1.3+seed.w*20.)*.35,y+.2,(seed.z-.5)*6.+cos(t*1.1+seed.x*17.)*.3);float a=t*(2.+5.*seed.w)+seed.x*9.,b=t*(1.5+3.*seed.z)+seed.y*7.;vec3 q=position*.028;q=vec3(q.x*cos(a),q.y,q.x*sin(a));q=vec3(q.x,q.y*cos(b)-q.z*sin(b),q.y*sin(b)+q.z*cos(b));c=seed.w<.4?A:seed.w<.7?B:seed.w<.85?vec3(1.,.8,.1):vec3(.95);l=.55+.45*abs(cos(a));gl_Position=projectionMatrix*modelViewMatrix*vec4(p+q,1.);gl_Position.w+=step(t,seed.y*3.)*1e4;}`, fragmentShader: 'varying vec3 c;varying float l;void main(){gl_FragColor=vec4(c*l,1.);}' })); paper.frustumCulled = false; G.add(paper)
  const lamp = new T.PointLight('#fff3e0', 26, 16, 1.6); lamp.position.set(0, 4.6, 4.2); G.add(lamp); scene.add(G)
  const eye = new T.Vector3(), aim = new T.Vector3(), mouth = new T.Vector3(), lean = new T.Vector3(), turn_ = new T.Quaternion(), base_ = new T.Quaternion()
  return {
    group: G,
    // t en segundos. La cámara arranca lejos, sube por los pilotos y termina de frente.
    update(t, dt, cam, emit) {
      U.t.value = t; const joy = T.MathUtils.smoothstep(t, 3.2, 4.4); for (const a of actors) { a.a.setEffectiveWeight(1 - joy); a.b.setEffectiveWeight(joy); a.mixer.update(dt) }
      // El casco sigue al hueso de la cabeza.
      G.updateMatrixWorld(true); for (const a of actors) { const c = a.root.userData.casco; if (!c) continue; c[1].getWorldPosition(mouth); c[0].position.copy(G.worldToLocal(mouth)); c[0].position.y += 0.085; c[0].position.z += 0.015; c[1].getWorldQuaternion(turn_); lean.set(0, 0, 1).applyQuaternion(a.root.getWorldQuaternion(base_).invert().multiply(turn_).multiply(a.rest ??= turn_.clone().invert())); c[0].rotation.set(Math.asin(Math.max(-0.6, Math.min(0.6, -lean.y))), Math.PI + Math.atan2(lean.x, lean.z), 0); c[0].scale.setScalar(1.42) }
      const k = T.MathUtils.smootherstep(t, 0, 7), sway = Math.sin(t * 0.25) * 0.9; eye.set(4.6 * (1 - k) + sway * k, 1.2 + 0.75 * k, 3.6 + 2.2 * k); aim.set(0.5 * (1 - k), 1.72, -0.6); cam.position.copy(G.localToWorld(eye)); cam.lookAt(G.localToWorld(aim)); cam.fov = 44
      if (t > 4.6 && t < 16) for (const [i, a] of actors.entries()) { if (Math.random() > 0.8) continue; const side = i === 0 ? (Math.sin(t * 1.7) > 0 ? 1 : -1) : i === 1 ? 1 : -1; mouth.set(a.root.position.x + side * 0.28, a.root.position.y + 1.5, -0.3); G.localToWorld(mouth); const v = new T.Vector3(side * (1.6 + Math.random() * 2), 2.4 + Math.random() * 1.8, 1.4 + Math.random() * 1.4).applyQuaternion(G.quaternion); for (let q = 0; q < 9; q++) emit(7, mouth.x, mouth.y, mouth.z, v.x + (Math.random() - 0.5) * 0.9, v.y + (Math.random() - 0.5) * 0.7, v.z + (Math.random() - 0.5) * 0.9, 0.8 + Math.random() * 0.4); if (Math.random() < 0.3) emit(8, mouth.x, mouth.y, mouth.z, v.x, v.y, v.z, 0.5) }
    },
    dispose() { scene.remove(G); G.traverse((o) => { if (o.isMesh && o.name !== 'x') { o.geometry.type !== 'BufferGeometry' && o.geometry.dispose?.(); o.material.map?.isCanvasTexture && o.material.map.dispose() } }); paper.geometry.dispose() },
  }
}
