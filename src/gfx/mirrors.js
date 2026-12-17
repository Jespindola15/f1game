import * as T from 'three'
import { AUX, MOVER } from './layers.js'
// Retrovisores: una cámara por espejo mirando hacia atrás, en una sola textura partida en dos.
// Se turnan: en cada cuadro se dibuja a lo sumo uno.
export function createMirrors(renderer, scene, root) {
  const glass = []
  root.updateMatrixWorld(true)
  const inv = root.matrixWorld.clone().invert(), v = new T.Vector3(), m = new T.Matrix4()
  root.traverse((o) => { if (!o.isMesh) return; if (/mirror/.test(o.material.name)) glass.push(o); else if (/^glass/.test(o.material.name)) o.visible = false })
  if (glass.length < 2) return null
  const rt = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter })
  const cams = [], shade = { value: 0 }
  let width = 0, turn = 0, wait = 0
  for (const o of glass) {
    // Coordenadas del vidrio en ejes del auto: u crece hacia la derecha, v hacia arriba.
    const P = o.geometry.attributes.position, box = new T.Box3(), list = []
    m.multiplyMatrices(inv, o.matrixWorld)
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); list.push(v.x, v.y); box.expandByPoint(v) }
    const side = box.min.x + box.max.x > 0 ? 1 : -1, uv = new Float32Array(P.count * 2), c = box.getCenter(new T.Vector3()), s = box.getSize(new T.Vector3())
    for (let i = 0; i < P.count; i++) {
      const x = (list[i * 2] - box.min.x) / s.x, y = (list[i * 2 + 1] - box.min.y) / s.y
      uv[i * 2] = 1 - x; uv[i * 2 + 1] = (y + (side > 0 ? 1 : 0)) / 2
    }
    const g = o.geometry.clone(); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); o.geometry = g
    const old = o.material
    o.material = new T.ShaderMaterial({
      name: old.name, uniforms: { view: { value: rt.texture }, on: shade, sky: { value: new T.Color(0.35, 0.4, 0.48) } },
      vertexShader: 'varying vec2 at;varying vec3 nor,eye;void main(){at=uv;vec4 p=modelViewMatrix*vec4(position,1.);nor=normalMatrix*normal;eye=-p.xyz;gl_Position=projectionMatrix*p;}',
      fragmentShader: `uniform sampler2D view;uniform float on;uniform vec3 sky;varying vec2 at;varying vec3 nor,eye;
      void main(){float f=pow(1.-abs(dot(normalize(nor),normalize(eye))),4.);vec3 c=on>.5?texture2D(view,at).rgb*vec3(.86,.89,.92):sky*(.4+.6*at.y);gl_FragColor=vec4(min(c*(1.-.35*f)+sky*f*.25,vec3(12.)),0.);}`,
    })
    const cam = new T.PerspectiveCamera(16, s.x / s.y, 0.5, 800); cam.layers.set(0); cam.layers.enable(AUX); cam.layers.enable(MOVER); cams.push({ cam, side, c })
  }
  cams.sort((a, b) => a.side - b.side)
  return {
    rt, cams,
    resize(w) { if (w === width) return; width = w; if (w) rt.setSize(w, Math.round((w / cams[0].cam.aspect) * 2)); shade.value = 0 },
    update(dt, hz, hide) {
      if (!width || !hz) { shade.value = 0; return false }
      wait += dt * hz * 2
      if (wait < 1) return false
      wait = Math.min(wait - 1, 1)
      const { cam, side, c } = cams[turn]; turn ^= 1
      // Espejo levemente convexo y abierto hacia afuera; toma su lugar real sobre el auto.
      cam.position.copy(c); cam.position.z += 0.3; cam.rotation.set(-0.02, Math.PI - side * 0.13, 0, 'YXZ'); cam.updateMatrix()
      cam.matrixAutoUpdate = false; cam.matrix.premultiply(root.matrixWorld); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.matrixWorldNeedsUpdate = false
      const half = rt.height / 2, y = side > 0 ? half : 0
      rt.viewport.set(0, y, rt.width, half); rt.scissor.set(0, y, rt.width, half); rt.scissorTest = true
      hide(true, side); renderer.setRenderTarget(rt); renderer.render(scene, cam); hide(false, side); renderer.setRenderTarget(null)
      if (turn === 0) shade.value = 1
      return true
    },
  }
}

// Espejo central siempre visible, dibujado sobre la imagen final arriba al medio.
export const REAR = { w: 460, h: 112, top: 16 }
export function createRear(renderer, scene, root) {
  const cam = new T.PerspectiveCamera(15, REAR.w / REAR.h, 0.5, 900), rt = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, samples: 2 })
  cam.layers.set(0); cam.layers.enable(AUX); cam.layers.enable(MOVER); cam.matrixAutoUpdate = false
  const pose = new T.Object3D(); pose.position.set(0, 1.28, 2.3); pose.rotation.set(-0.035, Math.PI, 0, 'YXZ'); pose.updateMatrix()
  const U = { view: { value: rt.texture }, exposure: { value: 1 }, white: { value: new T.Vector3(1, 1, 1) }, toneMappingExposure: { value: 1 }, size: { value: new T.Vector2(REAR.w, REAR.h) } }
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: U, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
    #include <common>
    #include <tonemapping_pars_fragment>
    varying vec2 st;uniform sampler2D view;uniform float exposure;uniform vec3 white;uniform vec2 size;
    void main(){vec2 p=abs(st-.5)*size-(size*.5-10.);float d=length(max(p,0.))-10.,in_=smoothstep(.5,-.5,d+3.),edge=smoothstep(.5,-.5,d);
      vec3 c=texture2D(view,vec2(1.-st.x,st.y)).rgb;c=ACESFilmicToneMapping(c*white*exposure);c=mix(pow(c,vec3(.41666))*1.055-.055,c*12.92,vec3(lessThanEqual(c,vec3(.0031308))));
      gl_FragColor=vec4(mix(vec3(.05,.06,.07),c,in_),edge);}` }))
  const stage = new T.Scene(), eye = new T.Camera(); quad.frustumCulled = false; stage.add(quad)
  let wait = 1, width = 0
  return {
    resize(w) { if (w === width) return; width = w; if (w) rt.setSize(w, Math.round((w * REAR.h) / REAR.w)) },
    update(dt, hz, hide) { wait += dt * hz; if (wait < 1 || !width) return; wait = Math.min(wait - 1, 1); cam.matrix.multiplyMatrices(root.matrixWorld, pose.matrix); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrix).invert(); cam.matrixWorldNeedsUpdate = false; hide(true); renderer.setRenderTarget(rt); renderer.render(scene, cam); hide(false); renderer.setRenderTarget(null) },
    draw(look, W, H, ratio) {
      const k = Math.min(1, W / 1280) * Math.min(1.35, Math.max(1, H / 900)), w = REAR.w * k, h = REAR.h * k, clear = renderer.autoClear
      U.exposure.value = look.exposure; U.white.value.copy(look.white); renderer.autoClear = false; renderer.setRenderTarget(null)
      renderer.setViewport((W - w) / 2, H - h - REAR.top, w, h); renderer.render(stage, eye); renderer.setViewport(0, 0, W, H); renderer.autoClear = clear
    },
  }
}
