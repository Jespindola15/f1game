import * as T from 'three'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import catalog from './catalog.json'
const COLS=catalog.people.length,FANS=10
// Público: tarjetas instanciadas con personas reales en cuatro poses. Cada bloque
// tiene su esfera de recorte, así una tribuna fuera de cámara no cuesta nada.
function cardMaterial(map,clock){
 const m=new T.MeshLambertMaterial({map,alphaTest:.5})
 m.onBeforeCompile=s=>{
  s.uniforms.now=clock.now;s.uniforms.cheer=clock.cheer
  s.vertexShader='attribute vec2 who; uniform float now,cheer;\n'+s.vertexShader
   .replace('#include <uv_vertex>',`#include <uv_vertex>
    float beat=now*(1.5+who.y*.9)+who.y*60.;
    float row=who.y>2.?0.:(fract(who.y*7.3)<cheer?1.+floor(mod(beat,3.)):(fract(beat*.13)<.14?3.:0.));
    vMapUv=vec2((who.x+vMapUv.x)/${COLS}.,1.-(row+1.-vMapUv.y)*.25);`)
   .replace('#include <beginnormal_vertex>','vec3 objectNormal=vec3(0.,1.,0.);')
   .replace('#include <project_vertex>',`
    vec3 base=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;float size=length(instanceMatrix[1].xyz);
    vec2 away=normalize(cameraPosition.xz-base.xz);base+=vec3(away.y*position.x,position.y,-away.x*position.x)*size;
    base.y+=size*.05*abs(sin(beat*3.))*step(.5,row);
    vec4 mvPosition=viewMatrix*vec4(base,1.);gl_Position=projectionMatrix*mvPosition;`)
 }
 return m
}
const tone=new T.Color(),pale=new T.Color('#fff')
export function createPeople(scene,assets,quality,map){
 const clock={now:{value:0},cheer:{value:.2}},material=cardMaterial(map,clock),quad=new T.PlaneGeometry(1.16,2.32).translate(0,1.1,0)
 const crowd=[],staff=[],o=new T.Object3D(),CAP=[6,14,22][quality],REACH=[26,42,58][quality]
 function cards(list,still){
  const g=quad.clone(),who=new Float32Array(list.length*2),mesh=new T.InstancedMesh(g,material,list.length)
  list.forEach((p,i)=>{o.position.set(p.x,p.y,p.z);o.rotation.set(0,0,0);o.scale.setScalar(p.k||1);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);if(p.tint)mesh.setColorAt(i,tone.set(p.tint).lerp(pale,.25+.5*((i*.618)%1)));who[i*2]=p.who;who[i*2+1]=still?3:p.seed})
  g.setAttribute('who',new T.InstancedBufferAttribute(who,2));mesh.computeBoundingSphere();scene.add(mesh);return mesh
 }
 const P={count:0,near:0,
  fans(list){const size=500;for(let i=0;i<list.length;i+=size)crowd.push(cards(list.slice(i,i+size)));P.count+=list.length},
  add(name,clip,x,y,z,yaw=0,walk=0){const who=catalog.people.indexOf(name);if(who<0)throw Error('Persona '+name);const p={name,clip,x,y,z,yaw,walk,who,seed:(staff.length*.137)%1,ox:x,oz:z,slot:null};staff.push(p);P.count++;return p},
  randomFan:r=>Math.floor(r*FANS),names:catalog.people,
 }
 let far=null,clips=null,timer=0;const pool=new Map(),active=new Set()
 function build(){far=cards(staff.length?staff:[{x:0,y:-999,z:0,who:0}],true);far.frustumCulled=false;far.instanceMatrix.setUsage(T.DynamicDrawUsage)}
 function take(p){
  const list=pool.get(p.name)||[];pool.set(p.name,list)
  let s=list.find(s=>!s.user)
  if(!s){
   if(list.loading)return null
   list.loading=true
   Promise.all([assets.person(p.name),assets.clips()]).then(([g,c])=>{list.loading=false;if(!g||!c)return;clips=c
    const root=clone(g.scene);root.visible=false;const slot={root,user:null,mixer:new T.AnimationMixer(root),lods:['lod0','lod1'].map(n=>root.getObjectByName(n)),skip:0}
    root.traverse(m=>{if(m.isMesh){m.frustumCulled=false;m.castShadow=true;m.material.envMapIntensity=.7}});scene.add(root);list.push(slot)})
   return null
  }
  s.user=p;s.mixer.stopAllAction();const clip=clips.find(c=>c.name===p.clip)||clips[0];const a=s.mixer.clipAction(clip);a.play();a.time=p.seed*clip.duration;s.root.visible=true;return s
 }
 const free=p=>{if(p.slot){p.slot.root.visible=false;p.slot.user=null;p.slot=null}active.delete(p)}
 P.update=(cam,now,dt,cheer)=>{
  clock.now.value=now*.001;clock.cheer.value+=(.18+.72*cheer-clock.cheer.value)*.03
  if(!far)build()
  for(const p of staff)if(p.walk){const t=now*.001*1.25+p.seed*80,L=p.walk,u=t%(2*L),f=u<L?u:2*L-u,back=u>=L;p.x=p.ox+Math.sin(p.yaw)*f;p.z=p.oz+Math.cos(p.yaw)*f;p.face=p.yaw+(back?Math.PI:0)}
  if((timer-=dt)<0){
   timer=.25;const c=cam.position
   const near=staff.map(p=>[(p.x-c.x)**2+(p.z-c.z)**2,p]).filter(([d])=>d<REACH*REACH).sort((a,b)=>a[0]-b[0]).slice(0,CAP).map(x=>x[1])
   for(const p of active)if(!near.includes(p))free(p)
   for(const p of near)if(!p.slot){const s=take(p);if(s){p.slot=s;active.add(p)}}
   P.near=active.size
  }
  const e=far.instanceMatrix.array
  staff.forEach((p,i)=>{const k=i*16,h=p.slot?0:1;e[k]=e[k+5]=e[k+10]=h;e[k+12]=p.x;e[k+13]=p.y;e[k+14]=p.z})
  far.instanceMatrix.needsUpdate=true
  for(const p of active){
   const {root,mixer,lods}=p.slot,d=Math.hypot(p.x-cam.position.x,p.z-cam.position.z)
   root.position.set(p.x,p.y,p.z);root.rotation.y=p.face??p.yaw
   const low=d>17&&lods[1];if(lods[0])lods[0].visible=!low;if(lods[1])lods[1].visible=!!low
   // Más lejos, menos cuadros de animación.
   p.slot.skip+=dt;if(p.slot.skip>(d<15?0:d<30?.045:.09)){mixer.update(p.slot.skip);p.slot.skip=0}
  }
 }
 return P
}
