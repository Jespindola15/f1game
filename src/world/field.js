import * as T from 'three'
import catalog from './catalog.json'
import {FIELD,AUX,SHADE} from '../gfx/layers.js'
const TREES=catalog.trees
// Celdas de 2 m por donde pasa la calle de boxes: ahí no crece ni se apoya nada.
export function laneMap(road){
 const P=road.pit,set=new Set(),key=(x,z)=>Math.floor(x/2)+','+Math.floor(z/2)
 for(let s=P.from;s<P.to;s+=1){const q=P.at(s);for(let d=q.d-3.6;d<=(q.sep?q.out:q.d+3.6);d+=1){const p=road.sample(s,P.side*d);set.add(key(p.x,p.z))}}
 return (x,z,r=0)=>{for(let a=-r;a<=r;a+=2)for(let b=-r;b<=r;b+=2)if(set.has(key(x+a,z+b)))return true;return false}
}
// Campo de instancias. Guarda todas las ubicaciones y cada pocos metros reparte las
// visibles entre LOD0, LOD1 e impostor. Los tipos lejanos ni siquiera se descargan.
export function createField(scene,assets,quality,treeSheet,dye=null,far=1,road=null){
 const types=new Map(),blocked=road?.pit?laneMap(road):null,o=new T.Object3D(),reach=[.62,1,1.3][quality]*[.75,1,1.35][far]
 const stats={instances:0,visible:0,models:0}
 function add(name,x,y,z,yaw=0,scale=1,color=null,pitch=0){
  if(TREES[name]&&blocked?.(x,z,4))return
  const info=catalog.models[name];if(!info)throw Error('Sin catálogo: '+name)
  let t=types.get(name)
  if(!t){
   const big=Math.max(...info.size),tree=TREES[name]
   types.set(name,t={name,tree,items:[],big,near:(tree?40:Math.min(90,10+big*6))*reach,far:(tree?(/spruce|fir|pine|cypress|bamboo|palm/.test(name)?75:41):Math.min(1300,45+big*42))*reach,asset:null,meshes:[],aux:[],asked:false})
  }
  o.position.set(x,y,z);o.rotation.set(pitch,yaw,0,'YXZ');o.scale.setScalar(scale);o.updateMatrix()
  t.items.push({x,y,z,r:t.big*scale*.6,m:o.matrix.clone(),c:color&&new T.Color(color),k:scale,yaw});stats.instances++
 }
 function ready(t,asset){
  t.asset=asset;if(!asset)return
  stats.models++;const mat=dye?dye(t.name,asset.material):asset.material
  asset.lods.forEach((g,l)=>{
   // Holgura: en el peor caso todas las instancias caen en el mismo nivel.
   const mesh=new T.InstancedMesh(g,mat,t.items.length)
   mesh.count=0;mesh.frustumCulled=false;mesh.visible=false;mesh.receiveShadow=l===0
   mesh.castShadow=false;mesh.layers.set(FIELD)
   if(t.items.some(i=>i.c))mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(t.items.length*3).fill(1),3)
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.name=t.name+l;scene.add(mesh);t.meshes.push(mesh)
  })
  // Copia omnidireccional para reflejos, espejos y sombras. Lo muy chico sólo da sombra.
  if(!/grass|dandelion|celandine|gazania|nettle|stone/.test(t.name))asset.lods.forEach((g,l)=>{
   const size=Math.min(t.items.length,l||asset.lods.length<2?260:24),m=new T.InstancedMesh(g,mat,size)
   m.count=0;m.visible=false;m.frustumCulled=false;m.castShadow=true;m.receiveShadow=false;m.layers.set(t.big<1.6?SHADE:AUX);m.name=t.name+'x'+l;m.userData.size=size
   if(t.items.some(i=>i.c))m.instanceColor=new T.InstancedBufferAttribute(new Float32Array(size*3).fill(1),3)
   scene.add(m);t.aux.push(m)
  })
  lastRound.set(1e9,0,0)
  last.set(1e9,0,0)
 }
 // Un único lote de tarjetas cruzadas para todos los árboles lejanos.
 let impostor=null,cells,ring=null,ringCells
 function sheet(total){
  const q=new T.PlaneGeometry(1,1).translate(0,.5,0),pos=[],uv=[],nor=[],idx=[]
  for(const a of [0,Math.PI/2]){const g=q.clone().rotateY(a),b=pos.length/3;pos.push(...g.attributes.position.array);uv.push(...g.attributes.uv.array);for(let i=0;i<4;i++)nor.push(0,1,0);for(const i of g.index.array)idx.push(b+i)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setIndex(idx)
  cells=new T.InstancedBufferAttribute(new Float32Array(total),1).setUsage(T.DynamicDrawUsage);g.setAttribute('cell',cells)
  const m=new T.MeshLambertMaterial({map:treeSheet,alphaTest:.36,side:T.DoubleSide})
  m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');s.vertexShader='attribute float cell;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvMapUv=vec2((mod(cell,5.)+vMapUv.x)*.2,1.-(floor(cell/5.)+1.-vMapUv.y)*.25);')}
  impostor=new T.InstancedMesh(g,m,total);impostor.frustumCulled=false;impostor.count=0;impostor.name='trees';impostor.layers.set(FIELD);scene.add(impostor)
  const h=g.clone();ringCells=new T.InstancedBufferAttribute(new Float32Array(420),1).setUsage(T.DynamicDrawUsage);h.setAttribute('cell',ringCells)
  ring=new T.InstancedMesh(h,m,420);ring.frustumCulled=false;ring.count=0;ring.name='treesx';ring.layers.set(AUX);ring.castShadow=true;scene.add(ring)
  ring.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:treeSheet,alphaTest:.36,side:T.DoubleSide});ring.customDepthMaterial.onBeforeCompile=s=>{s.vertexShader='attribute float cell;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvMapUv=vec2((mod(cell,5.)+vMapUv.x)*.2,1.-(floor(cell/5.)+1.-vMapUv.y)*.25);')}
 }
 const last=new T.Vector3(1e9,0,0),dir=new T.Vector3(),seen=new T.Vector3()
 function update(cam,force){
  cam.getWorldDirection(dir)
  if(!force&&last.distanceToSquared(cam.position)<16&&seen.dot(dir)>.994)return
  last.copy(cam.position);seen.copy(dir)
  const {x:cx,y:cy,z:cz}=cam.position;let far=0;stats.visible=0
  if(!impostor&&treeSheet){const total=[...types.values()].reduce((a,t)=>a+(t.tree?t.items.length:0),0);if(total)sheet(total)}
  for(const t of types.values()){
   const n=[0,0],load=t.asked?0:(t.far+260)**2,[a,b]=t.meshes,n2=t.near**2,f2=t.far**2
   for(const i of t.items){
    const dx=i.x-cx,dz=i.z-cz,d2=dx*dx+dz*dz+(i.y-cy)**2
    if(load&&d2<load&&!t.asked){t.asked=true;assets.model(t.name).then(v=>ready(t,v))}
    if(dx*dir.x+dz*dir.z<-i.r-12)continue
    const impost=t.tree&&(d2>f2||!t.asset)
    if(impost){
     if(d2>4e6*reach||!impostor)continue
     card(impostor.instanceMatrix.array,far*16,t,i);cells.array[far++]=t.tree.i;continue
    }
    if(!a||d2>f2)continue
    const l=d2<n2||!b?0:1,mesh=l?b:a
    if(mesh.instanceColor)(i.c||white).toArray(mesh.instanceColor.array,n[l]*3)
    mesh.instanceMatrix.array.set(i.m.elements,16*n[l]++)
   }
   t.meshes.forEach((m,l)=>{m.count=n[l];m.visible=n[l]>0;stats.visible+=n[l];if(n[l]){m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,n[l]*16);m.instanceMatrix.needsUpdate=true;if(m.instanceColor){m.instanceColor.needsUpdate=true}}})
  }
  if(impostor){impostor.count=far;impostor.visible=far>0;impostor.instanceMatrix.needsUpdate=cells.needsUpdate=true}
 }
 function card(e,k,t,i){const s=t.tree.size*i.k,c=Math.cos(i.yaw)*s,q=Math.sin(i.yaw)*s;e[k]=c;e[k+2]=-q;e[k+5]=s;e[k+8]=q;e[k+10]=c;e[k+12]=i.x;e[k+13]=i.y-.02*s;e[k+14]=i.z;e[k+15]=1;e[k+1]=e[k+3]=e[k+4]=e[k+6]=e[k+7]=e[k+9]=e[k+11]=0}
 // Listas sin recorte por dirección. Se rehacen cada doce metros.
 const lastRound=new T.Vector3(1e9,0,0)
 function round(cam){
  if(lastRound.distanceToSquared(cam.position)<144)return
  lastRound.copy(cam.position);const {x:cx,z:cz}=cam.position;let trees=0;stats.around=0
  for(const t of types.values()){
   const n=[0,0],R=t.tree?46:t.big<1.6?30:Math.min(330,34+t.big*13)*Math.min(1.15,reach),R2=R*R,N2=Math.min(R,t.tree?26:16)**2,[a,b]=t.aux
   for(const i of t.items){
    const dx=i.x-cx,dz=i.z-cz,d2=dx*dx+dz*dz
    if(t.tree&&(d2>R2||!a)){if(d2<9e4*reach&&ring&&trees<420){card(ring.instanceMatrix.array,trees*16,t,i);ringCells.array[trees++]=t.tree.i}continue}
    if(!a||d2>R2)continue
    const l=b&&(d2>N2||n[0]>=a.userData.size)?1:0,m=l?b:a;if(n[l]>=m.userData.size)continue
    if(m.instanceColor)(i.c||white).toArray(m.instanceColor.array,n[l]*3);m.instanceMatrix.array.set(i.m.elements,16*n[l]++)
   }
   t.aux.forEach((m,l)=>{m.count=n[l];m.visible=n[l]>0;stats.around+=n[l];if(n[l]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}})
  }
  if(ring){ring.count=trees;ring.visible=trees>0;ring.instanceMatrix.needsUpdate=ringCells.needsUpdate=true}
 }
 return {round,add,size:n=>catalog.models[n].size,update,stats,types,kick:()=>{last.set(1e9,0,0);lastRound.set(1e9,0,0)}}
}
const white=new T.Color(1,1,1)
