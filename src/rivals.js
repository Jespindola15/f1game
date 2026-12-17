import * as T from 'three'
import {teams} from './session.js'
const MAX=19,WHEELS=['fl','fr','rl','rr']
// Rivales instanciados: carrocería y ruedas derivadas del mismo auto, con la librea
// resuelta en el shader a partir de dos colores por instancia.
export async function createRivals(scene,assets,quality){
 const [body,...wheels]=await Promise.all(['rival_body',...WHEELS.map(w=>'rival_wheel_'+w)].map(assets.model))
 if(!body||wheels.some(w=>!w))return null
 const c1=new T.InstancedBufferAttribute(new Float32Array(MAX*3),3),c2=new T.InstancedBufferAttribute(new Float32Array(MAX*3),3)
 const paint=body.material.clone();paint.roughness=.95;paint.envMapIntensity=1
 paint.onBeforeCompile=s=>{
  s.vertexShader='attribute float _paint; attribute vec3 tintA,tintB; varying float vPaint; varying vec3 vA,vB,vAt;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPaint=_paint;vA=tintA;vB=tintB;vAt=position;')
  s.fragmentShader='varying float vPaint; varying vec3 vA,vB,vAt;\n'+s.fragmentShader
   .replace('#include <map_fragment>',`#include <map_fragment>
    float edge=vAt.z*.34+vAt.y*1.1-.35;
    float stripe=smoothstep(.0,.015,edge-.42)+smoothstep(.0,.02,-2.05-vAt.z)+smoothstep(.0,.01,.035-abs(edge-.2));
    stripe=max(stripe,smoothstep(.0,.01,.06-abs(vAt.x))*step(vAt.z,-.9));
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(vA,vB,clamp(stripe,0.,1.)),step(.5,vPaint));`)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nif(vPaint>.5)roughnessFactor=.27;')
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nif(vPaint>.5)metalnessFactor=.3;')
 }
 const make=(g,m,n,shadow)=>{const o=new T.InstancedMesh(g,m,n);o.count=0;o.frustumCulled=false;o.castShadow=shadow&&quality>0;o.receiveShadow=true;o.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(o);return o}
 const shells=body.lods.map((g,l)=>{const h=g.clone();const a=new T.InstancedBufferAttribute(new Float32Array(MAX*3),3),b=new T.InstancedBufferAttribute(new Float32Array(MAX*3),3);h.setAttribute('tintA',a);h.setAttribute('tintB',b);const m=make(h,paint,MAX,l===0);m.userData={a,b};return m})
 const rims=wheels.map(w=>w.lods.slice(0,2).map((g,l)=>make(g,w.material,MAX,l===0)))
 const dark=new T.MeshBasicMaterial({color:0,transparent:true,opacity:.42,depthWrite:false}),blob=make(new T.PlaneGeometry(1.9,5.2).rotateX(-Math.PI/2),dark,MAX,false);blob.receiveShadow=false;blob.renderOrder=1
 const root=new T.Object3D(),part=new T.Object3D(),M=new T.Matrix4(),colors=teams.map(t=>t.colors.map(c=>new T.Color(c))),hubs=[[-.775,.349,-1.801],[.775,.349,-1.801],[-.736,.351,1.601],[.736,.351,1.601]]
 return {
  update(list,road,cam,alpha){
   const n=[0,0],w=[0,0]
   let k=0
   for(const e of list){
    if(e.player||e.out||k>=MAX)continue
    const a=e.old,b=e.car,mix=f=>a[f]+(b[f]-a[f])*alpha,s=mix('s'),p=road.sample(s,mix('d')),e1=mix('e')
    root.position.set(p.x,p.y+.009,p.z);root.rotation.set(Math.atan(p.grade),-p.h-e1,Math.atan(p.bank),'YXZ');root.updateMatrix()
    const d=cam.position.distanceTo(root.position),l=d<(quality?38:16)?0:1
    if(d>1400)continue
    const shell=shells[l],i=n[l]++
    shell.setMatrixAt(i,root.matrix);const [ca,cb]=colors[e.team%colors.length];ca.toArray(shell.userData.a.array,i*3);cb.toArray(shell.userData.b.array,i*3)
    blob.setMatrixAt(k,M.copy(root.matrix).multiply(part.matrix.makeTranslation(0,.02,0)))
    hubs.forEach(([x,y,z],j)=>{part.position.set(x,y,z);const q=b.wheels[j],r=a.wheels[j];part.rotation.set(-(r.spin+(q.spin-r.spin)*alpha),-q.angle,0,'YXZ');part.updateMatrix();rims[j][Math.min(l,rims[j].length-1)].setMatrixAt(i,M.multiplyMatrices(root.matrix,part.matrix))})
    k++
   }
   shells.forEach((m,l)=>{m.count=n[l];m.visible=n[l]>0;m.instanceMatrix.needsUpdate=m.userData.a.needsUpdate=m.userData.b.needsUpdate=true})
   rims.forEach(r=>r.forEach((m,l)=>{m.count=n[l];m.visible=n[l]>0;m.instanceMatrix.needsUpdate=true}))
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
