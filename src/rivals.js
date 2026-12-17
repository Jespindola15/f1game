import * as T from 'three'
import {teams} from './session.js'
import {compounds} from './physics.js'
import {CAMBER} from './car.js'
import {MOVER} from './gfx/layers.js'
import {reflective} from './gfx/probe.js'
const MAX=21,WHEELS=['fl','fr','rl','rr']
// Rivales instanciados: carrocería y ruedas derivadas del mismo auto, con la librea
// resuelta en el shader a partir de dos colores por instancia.
export async function createRivals(scene,assets,quality,level=2){
 const [body,...wheels]=await Promise.all(['rival_body',...WHEELS.map(w=>'rival_wheel_'+w)].map(assets.model))
 if(!body||wheels.some(w=>!w))return null
 const c1=new T.InstancedBufferAttribute(new Float32Array(MAX*3),3),c2=new T.InstancedBufferAttribute(new Float32Array(MAX*3),3)
 const paint=body.material.clone();paint.roughness=.95;paint.envMapIntensity=1
 paint.onBeforeCompile=s=>{
  if(level>1)reflective(s)
  s.vertexShader='attribute float _paint; attribute vec3 tintA,tintB; attribute vec4 harm; varying vec4 vHarm; varying float vPaint; varying vec3 vA,vB,vAt;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPaint=_paint;vA=tintA;vB=tintB;vAt=position;vHarm=harm;float nz=smoothstep(-2.0,-2.8,position.z)*(position.x<0.?harm.x:harm.y);transformed.y-=nz*(.08+.3*abs(position.x));transformed.z+=nz*.28*abs(position.x);')
  s.fragmentShader='varying float vPaint; varying vec4 vHarm; varying vec3 vA,vB,vAt; float hh(vec3 p){return fract(sin(dot(floor(p),vec3(12.9,78.2,37.7)))*43758.5);}\n'+s.fragmentShader
   .replace('#include <map_fragment>',`#include <map_fragment>
    if(vAt.z<-2.32&&vAt.y<.42&&abs(vAt.x)>.13&&(vAt.x<0.?vHarm.x:vHarm.y)>=.6)discard;
    if(vAt.z>1.98&&vAt.y>.5&&vHarm.z>=.62)discard;
    float edge=vAt.z*.34+vAt.y*1.1-.35;
    float stripe=smoothstep(.0,.015,edge-.42)+smoothstep(.0,.02,-2.05-vAt.z)+smoothstep(.0,.01,.035-abs(edge-.2));
    stripe=max(stripe,smoothstep(.0,.01,.06-abs(vAt.x))*step(vAt.z,-.9));
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(vA,vB,clamp(stripe,0.,1.)),step(.5,vPaint));
    float sc=max(vHarm.w*smoothstep(.2,.5,abs(vAt.x)),max(vHarm.x,vHarm.y)*smoothstep(-1.2,-2.4,vAt.z));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035),step(1.02-sc*.6,hh(vec3(vAt.x*26.,vAt.y*60.,vAt.z*7.))*.6+hh(vAt*11.)*.4)*step(.03,sc));`)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nif(vPaint>.5)roughnessFactor=.2;')
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nif(vPaint>.5)metalnessFactor=.1;')+' '
  s.fragmentShader=s.fragmentShader.replace(/}\s*$/,'gl_FragColor.a=0.;}')
 }
 const make=(g,m,n,shadow)=>{const o=new T.InstancedMesh(g,m,n);o.count=0;o.frustumCulled=false;o.castShadow=shadow;o.layers.set(MOVER);o.receiveShadow=true;o.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(o);return o}
 const shells=body.lods.map((g,l)=>{const h=g.clone();const a=new T.InstancedBufferAttribute(new Float32Array(MAX*3),3),b=new T.InstancedBufferAttribute(new Float32Array(MAX*3),3);h.setAttribute('tintA',a);h.setAttribute('tintB',b);const harm=new T.InstancedBufferAttribute(new Float32Array(MAX*4),4);h.setAttribute('harm',harm);const m=make(h,paint,MAX,l===0);m.userData={a,b,harm};return m})
 // La banda roja del neumático toma el color del compuesto de cada auto.
 const still=m=>{const k=m.clone();k.onBeforeCompile=s=>{s.vertexShader='attribute vec3 ring;varying vec3 vRing;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRing=ring;');s.fragmentShader='varying vec3 vRing;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat red=diffuseColor.r-max(diffuseColor.g,diffuseColor.b);diffuseColor.rgb=mix(diffuseColor.rgb,vRing*diffuseColor.r,smoothstep(.015,.06,red));').replace(/}\s*$/,'gl_FragColor.a=0.;}')};k.customProgramCacheKey=()=>'nitido';return k}
 const banded=g=>{const h=new T.BufferGeometry();h.index=g.index;Object.assign(h.attributes,g.attributes);h.setAttribute('ring',new T.InstancedBufferAttribute(new Float32Array(MAX*3),3).setUsage(T.DynamicDrawUsage));return h},tones=Object.fromEntries(Object.entries(compounds).map(([k,c])=>[k,new T.Color(c.color)]))
 const rims=wheels.map(w=>w.lods.slice(0,2).map((g,l)=>make(banded(g),still(w.material),MAX,l===0)))
 // Rueda a alta velocidad: perfil de revolución sin letras ni radios que parpadeen.
 const spun=wheels.map((wh,j)=>{const g=wh.lods[0],p=g.attributes.position,side=j%2?1:-1,N=14,prof=new Float32Array(N).fill(-9);g.computeBoundingBox();const R=g.boundingBox.max.y;for(let i=0;i<p.count;i++){const k=Math.min(N-1,Math.floor(Math.hypot(p.getY(i),p.getZ(i))/R*N));prof[k]=Math.max(prof[k],p.getX(i)*side)}for(let k=1;k<N;k++)if(prof[k]<-1)prof[k]=prof[k-1]
  const ring=[],tone=[];for(let k=0;k<N;k++){const f=(k+.5)/N;ring.push([side*prof[k],f*R]);tone.push(f<.13?[.32,.34,.2]:f<.66?[.016,.017,.02]:f<.71?[.02,.025,.07]:f<.9?[.11,.014,.014]:[.013,.013,.014])}ring.push([side*(prof[N-1]-.03),R],[-side*(prof[N-1]-.06),R],[-side*(prof[N-2]),R*.9]);tone.push([.014,.014,.015],[.014,.014,.015],[.01,.01,.01])
  const pos=[],col=[],idx=[],S=26;ring.forEach(([x,r],k)=>{for(let q=0;q<=S;q++){const a=q/S*6.28319;pos.push(x,Math.cos(a)*r,Math.sin(a)*r);col.push(...tone[k]);if(k&&q){const i=k*(S+1)+q;idx.push(i-S-2,i-1,i-S-1,i-S-1,i-1,i)}}})
  const b=new T.BufferGeometry();b.setAttribute('position',new T.Float32BufferAttribute(pos,3));b.setAttribute('color',new T.Float32BufferAttribute(col,3));b.setIndex(idx);b.computeVertexNormals();return make(banded(b),still(new T.MeshStandardMaterial({vertexColors:true,roughness:.85,side:T.DoubleSide})),MAX,false)})
 const dark=new T.MeshBasicMaterial({color:0,transparent:true,opacity:.42,depthWrite:false}),blob=make(new T.PlaneGeometry(1.9,5.2).rotateX(-Math.PI/2),dark,MAX,false);blob.receiveShadow=false;blob.renderOrder=1
 const root=new T.Object3D(),part=new T.Object3D(),M=new T.Matrix4(),colors=teams.map(t=>t.colors.map(c=>new T.Color(c))),hubs=[[-.775,.349,-1.801],[.775,.349,-1.801],[-.736,.351,1.601],[.736,.351,1.601]]
 return {
  body,
  update(list,road,cam,alpha){
   const n=[0,0],nb=[0,0,0,0]
   let k=0
   for(const e of list){
    if(e.player||e.out||e.car.out||k>=MAX)continue
    const a=e.old,b=e.car,mix=f=>a[f]+(b[f]-a[f])*alpha,s=mix('s'),p=road.sample(s,mix('d')),e1=mix('e')
    root.position.set(p.x,p.y+.009+(b.jack||0)*.1,p.z);root.rotation.set(Math.atan(p.grade),-p.h-e1,Math.atan(p.bank),'YXZ');root.updateMatrix()
    const d=cam.position.distanceTo(root.position),l=d<(quality?38:16)?0:1
    if(d>1400)continue
    const shell=shells[l],i=n[l]++
    shell.setMatrixAt(i,root.matrix);const tone=tones[b.compound]||tones.medium;const [ca,cb]=colors[e.team%colors.length];ca.toArray(shell.userData.a.array,i*3);cb.toArray(shell.userData.b.array,i*3);const q=b.damage;shell.userData.harm.array.set([q.wl,q.wr,q.rear,Math.max(q.left,q.right)],i*4)
    blob.setMatrixAt(k,M.copy(root.matrix).multiply(part.matrix.makeTranslation(0,.02,0)))
    hubs.forEach(([x,y,z],j)=>{part.position.set(x,y,z);const q=b.wheels[j],r=a.wheels[j];const fast=Math.abs(q.omega)>105,off=b.damage['w'+j]>=1;part.rotation.set(fast?0:-(r.spin+(q.spin-r.spin)*alpha),-q.angle,j<2?(j%2?CAMBER:-CAMBER):0,'YZX');part.scale.setScalar(off?0:1);part.updateMatrix();M.multiplyMatrices(root.matrix,part.matrix);if(fast){tone.toArray(spun[j].geometry.attributes.ring.array,nb[j]*3);spun[j].setMatrixAt(nb[j]++,M);M.makeScale(0,0,0)}{const w=rims[j][Math.min(l,rims[j].length-1)];tone.toArray(w.geometry.attributes.ring.array,i*3);w.setMatrixAt(i,M)}})
    k++
   }
   shells.forEach((m,l)=>{m.count=n[l];m.visible=n[l]>0;m.instanceMatrix.needsUpdate=m.userData.a.needsUpdate=m.userData.b.needsUpdate=m.userData.harm.needsUpdate=true})
   rims.forEach(r=>r.forEach((m,l)=>{m.geometry.attributes.ring.needsUpdate=true;m.count=n[l];m.visible=n[l]>0;m.instanceMatrix.needsUpdate=true}))
   spun.forEach((m,j)=>{m.geometry.attributes.ring.needsUpdate=true;m.count=nb[j];m.visible=nb[j]>0;m.instanceMatrix.needsUpdate=true})
   blob.count=k;blob.visible=k>0;blob.instanceMatrix.needsUpdate=true
  },
 }
}
// Auto fantasma de la mejor vuelta.
export async function createGhost(scene,assets){
 const body=await assets.model('rival_body');if(!body)return null
 const mesh=new T.Mesh(body.lods[1]||body.lods[0],new T.MeshBasicMaterial({color:'#7fe9ff',transparent:true,opacity:.26,depthWrite:false}));mesh.visible=false;scene.add(mesh)
 return {
  show(samples,time,road){
   const i=Math.floor(time*10);if(!samples||i+1>=samples.length){mesh.visible=false;return null}
   const f=time*10-i,[a,b]=[samples[i],samples[i+1]],m=k=>a[k]+(b[k]-a[k])*f,p=road.sample(m(0),m(1))
   mesh.visible=time>.4;mesh.position.set(p.x,p.y,p.z);mesh.rotation.set(Math.atan(p.grade),-p.h-m(2),Math.atan(p.bank),'YXZ');return m(0)
  },
  hide(){mesh.visible=false},
 }
}
