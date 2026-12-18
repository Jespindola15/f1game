import * as T from 'three'
import { FINE } from './layers.js'
import { groundUniforms } from './planar.js'
import { waterUniforms } from './water.js'
// Lluvia. Cada gota es una cinta orientada a la cámara, tan larga como lo que recorre mientras el
// obturador está abierto: en recta las gotas vienen de frente, detenido caen casi verticales.
// Hay dos volúmenes: uno cercano con gotas nítidas y otro lejano que arma la cortina de agua.
export function createRain(scene, quality) {
  const N = [2600, 6500, 11000][quality], at = new Float32Array(N * 4)
  for (let i = 0; i < N * 4; i++) at[i] = Math.random()
  const g = new T.InstancedBufferGeometry(); g.instanceCount = N
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('seed', new T.InstancedBufferAttribute(at, 4))
  const U = { amount: { value: 0 }, clock: groundUniforms.rainTime, eye: { value: new T.Vector3() }, speed: { value: new T.Vector3() }, tone: { value: new T.Color() }, view_: { value: new T.Vector2(1280, 720) }, open: { value: 0.0125 } }
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: U,
    vertexShader: `attribute vec4 seed;uniform float amount,clock,open;uniform vec3 eye,speed;uniform vec2 view_;varying vec2 q;varying float fade,size;
    void main(){
      float far_=step(.42,seed.w),big=fract(seed.w*57.3);vec3 box=mix(vec3(15.,10.,15.),vec3(58.,24.,58.),far_);
      // Las gotas grandes caen más rápido y el viento las mueve menos.
      vec3 fall=vec3(1.5-.8*big,-6.2-3.6*big,.9-.5*big);
      vec3 p=seed.xyz*box+fall*clock;p=mod(p-eye,box)-box*.5;vec3 w=eye+p+vec3(0.,mix(1.2,4.,far_),0.);vec3 rel=fall-speed;
      float d=length(w-eye);vec4 a=viewMatrix*vec4(w,1.),b=viewMatrix*vec4(w+rel*open*(.8+.4*big),1.);
      // Se recorta contra la cámara para que ninguna cinta se dé vuelta.
      float near_=-.35;fade=(a.z>near_&&b.z>near_)?0.:1.;if(a.z>near_)a=mix(b,a,clamp((near_-b.z)/(a.z-b.z),0.,1.));if(b.z>near_)b=mix(a,b,clamp((near_-a.z)/(b.z-a.z),0.,1.));
      vec4 A=projectionMatrix*a,B=projectionMatrix*b;vec2 sa=A.xy/A.w*view_*.5,sb=B.xy/B.w*view_*.5,dir=sb-sa;float len=length(dir);dir=len>.01?dir/len:vec2(0.,1.);
      vec4 P=mix(A,B,position.y);float r=mix(.0009+.0014*big,.0032+.0030*big,far_),px=r*projectionMatrix[1][1]*view_.y*.5/max(.2,P.w),wide=max(px,.75);
      P.xy+=(vec2(-dir.y,dir.x)*position.x*wide+dir*(position.y*2.-1.)*wide)/view_*2.*P.w;gl_Position=P;q=vec2(position.x,position.y);size=wide;
      float gust=.72+.28*sin(w.x*.11+w.z*.07+clock*1.7);
      fade*=step(fract(seed.w*313.7+seed.x),amount)*gust*min(1.,px/wide)*smoothstep(.55,1.5,d)*mix(smoothstep(7.4,5.,d),smoothstep(28.,16.,d)*smoothstep(4.,7.,d)*.62,far_);
      // Cuanto más larga la cinta, más repartida la luz de la gota.
      fade*=mix(1.,.42,smoothstep(40.,520.,len));}`,
    fragmentShader: `uniform vec3 tone;varying vec2 q;varying float fade,size;
    void main(){if(fade<.004)discard;float x=q.x,body=1.-x*x;
      // La gota es una lente: da vuelta el cielo, con el borde oscuro y una línea de luz.
      float line=exp(-pow((x+.28)*4.2,2.)),edge=smoothstep(.45,1.,abs(x))*smoothstep(1.2,3.,size);
      vec3 c=tone*(1.05+1.5*line-.75*edge);float a=fade*body*smoothstep(0.,.14,q.y)*smoothstep(1.,.72,q.y);
      gl_FragColor=vec4(c,clamp(a*(.5+.35*line),0.,.85));}` })
  const drops = new T.Mesh(g, m); drops.frustumCulled = false; drops.renderOrder = 8; drops.layers.set(FINE); drops.visible = false; scene.add(drops)
  return { uniforms: U, update(sky, cam, velocity, size) { const a = sky.rain; drops.visible = a > 0.02; U.amount.value = Math.min(1, 0.1 + 0.95 * a); U.open.value = 0.024 - 0.0115 * Math.min(1, velocity.length() / 50); U.eye.value.copy(cam.position); U.speed.value.copy(velocity); U.tone.value.copy(groundUniforms.skyTone.value).multiplyScalar(1.15).addScalar(0.05); U.view_.value.copy(size) } }
}

// Salpicaduras: la corona que levanta cada gota al pegar. Unas van en la pista, alrededor de la
// cámara; otras, sobre la carrocería del jugador y se mueven con ella.
function crowns(parent, N, scale) {
  const g = new T.InstancedBufferGeometry(); g.instanceCount = N
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -0.28, 0, 1, -0.28, 0, -1, 1.2, 0, 1, 1.2, 0]), 3)); g.setIndex([0, 1, 2, 2, 1, 3])
  const spot = new T.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(T.DynamicDrawUsage), born = new T.InstancedBufferAttribute(new Float32Array(N * 2).fill(-9), 2).setUsage(T.DynamicDrawUsage)
  g.setAttribute('spot', spot); g.setAttribute('born', born)
  const U = { clock: waterUniforms.wetTime, tone: { value: new T.Color() }, power: { value: 1 } }
  const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, side: T.DoubleSide,
    vertexShader: `attribute vec4 spot;attribute vec2 born;uniform float clock;varying vec2 q;varying float t,seed;
      void main(){t=(clock-born.x)/born.y;seed=spot.w;q=position.xy;float r=${scale.toFixed(3)}*(.55+.9*fract(seed*7.7))*(t<0.||t>1.?0.:1.);r=max(r,0.);vec4 p=modelViewMatrix*vec4(spot.xyz,1.);
      vec3 up=normalize((modelViewMatrix*vec4(0.,1.,0.,0.)).xyz),side=normalize(cross(up,vec3(0.,0.,1.)));p.xyz+=side*position.x*r+up*position.y*r;gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform vec3 tone;uniform float power;varying vec2 q;varying float t,seed;float h(float n){return fract(sin(n*91.7+seed*47.1)*4375.5);}
      void main(){float a=0.,grow=sqrt(t);
        vec2 e=vec2(q.x,q.y*3.6)/(.22+.7*grow);float l=length(e);a+=smoothstep(.34,0.,abs(l-.82))*(1.-t)*(1.-t)*.45; // onda en la superficie
        float top=.5*sin(min(1.,t*1.4)*3.1416),wide=.14+.30*grow; // cortina fina, sin borde marcado
        a+=exp(-pow(q.x/wide,2.)*2.2)*step(0.,q.y)*smoothstep(top,0.,q.y)*.42*(1.-t);
        for(int i=0;i<7;i++){float k=float(i),v=(h(k)-.5)*1.7;vec2 c=vec2(v*grow,(1.1+.9*h(k+9.))*t*(1.-t)*1.9);a+=smoothstep(.055+.03*h(k+3.),0.,length(q-c))*(1.-t*t)*.9;}
        a*=power;if(a<.02)discard;gl_FragColor=vec4(tone,min(a,1.)*.42);}` })
  const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 7; o.layers.set(FINE); parent.add(o)
  return { o, U, spot, born, N, put(i, x, y, z, t, life) { spot.setXYZW(i, x, y, z, Math.random()); born.setXY(i, t, life) }, flush() { spot.needsUpdate = born.needsUpdate = true } }
}
export function createSplashes(scene, car, quality) {
  const ground = crowns(scene, [140, 340, 600][quality], 0.06), body = crowns(car.root, [60, 130, 210][quality], 0.013), skin = []
  // Puntos de la carrocería que miran hacia arriba y ven el cielo.
  car.root.updateMatrixWorld(true); const inv = car.root.matrixWorld.clone().invert(), M = new T.Matrix4(), R = new T.Matrix3(), p = new T.Vector3(), n = new T.Vector3()
  car.root.traverse((o) => {
    if (!o.isMesh || !/paint|carbon|generics|color/.test(o.material.name) || !o.geometry.attributes.normal) return
    M.multiplyMatrices(inv, o.matrixWorld); R.getNormalMatrix(M); const P = o.geometry.attributes.position, Q = o.geometry.attributes.normal, O = o.geometry.attributes.occ, step = Math.max(1, Math.floor(P.count / 1400))
    for (let i = 0; i < P.count; i += step) { if (O && O.getX(i) < 0.7) continue; n.fromBufferAttribute(Q, i).applyMatrix3(R).normalize(); if (n.y < 0.45) continue; p.fromBufferAttribute(P, i).applyMatrix4(M); if (p.y > 0.2) skin.push(p.x, p.y + 0.002, p.z) }
  })
  return { update(rain, road, me, speed) {
    const on = rain > 0.04, t = waterUniforms.wetTime.value; ground.o.visible = body.o.visible = on; if (!on) return
    for (const q of [ground, body]) q.U.tone.value.copy(groundUniforms.skyTone.value).multiplyScalar(1.35).addScalar(0.06)
    ground.U.power.value = Math.max(0.25, 1 - speed / 60); body.U.power.value = 0.7
    const busy = 0.25 + 0.75 * rain, lead = Math.min(26, speed * 0.22)
    for (let i = 0; i < ground.N * busy; i++) { if (t < ground.born.getX(i) + ground.born.getY(i)) continue; const near = Math.random() ** 1.6, w = road.sample(me.s + lead + (Math.random() < 0.85 ? near * 26 : -near * 9), me.d + (Math.random() - 0.5) * (5 + near * 15)); ground.put(i, w.x, w.y + 0.012, w.z, t + Math.random() * 0.12, 0.13 + Math.random() * 0.1) }
    if (skin.length) for (let i = 0; i < body.N * busy; i++) { if (t < body.born.getX(i) + body.born.getY(i)) continue; const k = Math.floor(Math.random() * (skin.length / 3)) * 3; body.put(i, skin[k], skin[k + 1], skin[k + 2], t + Math.random() * 0.2, 0.1 + Math.random() * 0.08) }
    ground.flush(); body.flush()
  } }
}
