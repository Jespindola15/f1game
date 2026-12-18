import * as T from 'three'
import {teams} from './session.js'
import {compounds} from './physics.js'
import {CAMBER} from './car.js'
import {MOVER} from './gfx/layers.js'
import {reflective} from './gfx/probe.js'
import {treaded} from './gfx/tread.js'
import {wetBody} from './gfx/water.js'
import {LIVERY_RB as LIVERY,liveryText} from './livery.js'
import {BODIES,shellMaterial,helmetGeometry,helmetMaterial} from './bodies.js'
const MAX=21,WHEELS=['fl','fr','rl','rr']
// Rivales instanciados: carrocería y ruedas derivadas del mismo auto, con la librea
// resuelta en el shader a partir de dos colores por instancia.
export async function createRivals(scene,assets,quality,level=2){
 const kinds=[...new Set(teams.map(t=>t.body))].filter(b=>b!=='rb22'),got=await Promise.all(['rival_body',...WHEELS.map(w=>'rival_wheel_'+w),...kinds.map(b=>BODIES[b].model)].map(assets.model)),body=got[0],wheels=got.slice(1,5)
 if(!body||wheels.some(w=>!w))return null
 const c1=new T.InstancedBufferAttribute(new Float32Array(MAX*3),3),c2=new T.InstancedBufferAttribute(new Float32Array(MAX*3),3)
 const own=body.material,paint=new T.MeshPhysicalMaterial({map:own.map,normalMap:own.normalMap,roughnessMap:own.roughnessMap,metalnessMap:own.metalnessMap,metalness:1,roughness:.95,side:T.DoubleSide,clearcoat:level?1:0,clearcoatRoughness:.05})
 paint.onBeforeCompile=s=>{
  if(level>1)reflective(s);s.uniforms.liveryText={value:liveryText()}
  s.vertexShader='attribute float _paint,crew;varying float vCrew;varying vec3 vNo; attribute vec3 tintA,tintB; attribute vec4 harm; varying vec4 vHarm; varying float vPaint; varying vec3 vA,vB,vAt;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPaint=_paint;vCrew=crew;vNo=normal;vA=tintA;vB=tintB;vAt=position;vHarm=harm;float nz=smoothstep(-2.0,-2.8,position.z)*(position.x<0.?harm.x:harm.y);transformed.y-=nz*(.08+.3*abs(position.x));transformed.z+=nz*.28*abs(position.x);')
  s.fragmentShader=LIVERY+'varying float vPaint,vCrew;varying vec3 vNo; varying vec4 vHarm; varying vec3 vA,vB,vAt; float hh(vec3 p){return fract(sin(dot(floor(p),vec3(12.9,78.2,37.7)))*43758.5);}\n'+s.fragmentShader
   .replace('#include <map_fragment>',`#include <map_fragment>
    if(vAt.z<-2.32&&vAt.y<.42&&abs(vAt.x)>.13&&(vAt.x<0.?vHarm.x:vHarm.y)>=.6)discard;
    if(vAt.z>1.98&&vAt.y>.5&&vHarm.z>=.62)discard;
    if(vPaint>.5)diffuseColor.rgb=livery(vAt,normalize(vNo),vCrew,vA,vB);
    float sc=max(vHarm.w*smoothstep(.2,.5,abs(vAt.x)),max(vHarm.x,vHarm.y)*smoothstep(-1.2,-2.4,vAt.z));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035),step(1.02-sc*.6,hh(vec3(vAt.x*26.,vAt.y*60.,vAt.z*7.))*.6+hh(vAt*11.)*.4)*step(.03,sc));`)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nif(vPaint>.5)roughnessFactor=.33;')
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nif(vPaint>.5)metalnessFactor=.1;')+' '
  s.fragmentShader=s.fragmentShader.replace(/}\s*$/,'gl_FragColor.a=0.;}');wetBody(s,{at:'vAt'})
 }
 const make=(g,m,n,shadow)=>{const o=new T.InstancedMesh(g,m,n);o.count=0;o.frustumCulled=false;o.castShadow=shadow;o.layers.set(MOVER);o.receiveShadow=true;o.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(o);return o}
 // Una carrocería por tipo según la escudería; las nuevas tienen un nivel extra para verlas de cerca.
 const shape=(asset,mat,lods)=>lods.map((g,l)=>{const h=g.clone(),at=(n,k)=>{const q=new T.InstancedBufferAttribute(new Float32Array(MAX*k),k).setUsage(T.DynamicDrawUsage);h.setAttribute(n,q);return q},a=at('tintA',3),b=at('tintB',3),harm=at('harm',4),crew=at('crew',1),m=make(h,mat,MAX,l<lods.length-1);m.userData={a,b,harm,crew};return m})
 const shapes=[{shells:shape(body,paint,body.lods),near:[quality?38:16]}];const kindOf={rb22:0};kinds.forEach((b,i)=>{const q=got[5+i];if(q){kindOf[b]=shapes.length;shapes.push({shells:shape(q,shellMaterial(q,{instanced:true,level,cut:true,own:BODIES[b].own}),quality?q.lods:q.lods.slice(1)),near:quality?[quality>1?10:5,quality>1?38:28]:[16]})}})
 const heads=make(helmetGeometry(),helmetMaterial(level),MAX,false);heads.userData={a:new T.InstancedBufferAttribute(new Float32Array(MAX*3),3),b:new T.InstancedBufferAttribute(new Float32Array(MAX*3),3)};heads.geometry.setAttribute('tintA',heads.userData.a);heads.geometry.setAttribute('tintB',heads.userData.b)
 // La banda roja del neumático toma el color del compuesto de cada auto.
 const still=m=>{const k=m.clone();k.onBeforeCompile=s=>{s.vertexShader='attribute vec3 ring;varying vec3 vRing;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRing=ring;');s.fragmentShader='varying vec3 vRing;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat red=diffuseColor.r-max(diffuseColor.g,diffuseColor.b);diffuseColor.rgb=mix(diffuseColor.rgb,vRing*diffuseColor.r,smoothstep(.015,.06,red));');treaded(s,'(vRing.b>vRing.r*2.&&vRing.b>vRing.g*1.4?2.:vRing.g>vRing.r*2.?1.:0.)','.6');s.fragmentShader=s.fragmentShader.replace(/}\s*$/,'gl_FragColor.a=0.;}')};k.customProgramCacheKey=()=>'nitido';return k}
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
   const n=[0,0],nb=[0,0,0,0],ns=shapes.map(q=>q.shells.map(()=>0));let nh=0
   let k=0
   for(const e of list){
    if(e.player||e.out||e.car.out||k>=MAX)continue
    const a=e.old,b=e.car,mix=f=>a[f]+(b[f]-a[f])*alpha,s=mix('s'),p=road.sample(s,mix('d')),e1=mix('e')
    root.position.set(p.x,p.y+.009+(b.jack||0)*.1,p.z);root.rotation.set(Math.atan(p.grade),-p.h-e1,Math.atan(p.bank),'YXZ');root.updateMatrix()
    const d=cam.position.distanceTo(root.position),l=d<(quality?38:16)?0:1
    if(d>1400)continue
    const crew=e.team%teams.length,kind=kindOf[teams[crew].body]??0,S=shapes[kind];let v=S.near.findIndex(q=>d<q);if(v<0)v=S.shells.length-1;const shell=S.shells[v],j0=ns[kind][v]++,i=n[l]++
    shell.setMatrixAt(j0,root.matrix);const tone=tones[b.compound]||tones.medium;const [ca,cb]=colors[e.team%colors.length];ca.toArray(shell.userData.a.array,j0*3);cb.toArray(shell.userData.b.array,j0*3);shell.userData.crew.array[j0]=crew;if(d<90){ca.toArray(heads.userData.a.array,nh*3);cb.toArray(heads.userData.b.array,nh*3);heads.setMatrixAt(nh++,M.copy(root.matrix).multiply(part.matrix.makeTranslation(0,.775,-.25)))}const q=b.damage;shell.userData.harm.array.set([q.wl,q.wr,q.rear,Math.max(q.left,q.right)],j0*4)
    blob.setMatrixAt(k,M.copy(root.matrix).multiply(part.matrix.makeTranslation(0,.02,0)))
    hubs.forEach(([x,y,z],j)=>{part.position.set(x,y,z);const q=b.wheels[j],r=a.wheels[j];const fast=Math.abs(q.omega)>105,off=b.damage['w'+j]>=1;part.rotation.set(fast?0:-(r.spin+(q.spin-r.spin)*alpha),-q.angle,j<2?(j%2?CAMBER:-CAMBER):0,'YZX');part.scale.setScalar(off?0:1);part.updateMatrix();M.multiplyMatrices(root.matrix,part.matrix);if(fast){tone.toArray(spun[j].geometry.attributes.ring.array,nb[j]*3);spun[j].setMatrixAt(nb[j]++,M);M.makeScale(0,0,0)}{const w=rims[j][Math.min(l,rims[j].length-1)];tone.toArray(w.geometry.attributes.ring.array,i*3);w.setMatrixAt(i,M)}})
    k++
   }
   shapes.forEach((S,k)=>S.shells.forEach((m,l)=>{m.count=ns[k][l];m.visible=m.count>0;m.instanceMatrix.needsUpdate=true;for(const q of Object.values(m.userData))q.needsUpdate=true}))
   heads.count=nh;heads.visible=nh>0;heads.instanceMatrix.needsUpdate=heads.userData.a.needsUpdate=heads.userData.b.needsUpdate=true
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
