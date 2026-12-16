import {scoreboard,bindDisplay,landmarks} from './landmarks.js'
import {finishes,consolidate} from './batch.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {plan} from './locations.js'

const root='/models/world/'
const dual=new Set('pit-crew race-marshal casual-walker road-worker pit-garage grandstand team-truck ambulance light-helicopter track-footbridge big-screen'.split(' '))
const vector=new T.Vector3()
function animatePerson(model,clips,item){
 const mixer=new T.AnimationMixer(model)
 const clip=clips.find(a=>a.name===item.action)||clips.find(a=>a.name==='idle')
 if(!clip)throw Error('Missing character animation '+item.id)
 mixer.clipAction(clip).play()
 const arm=['upperarm_L','upperarm_R','forearm_L','forearm_R','head'].map(n=>model.getObjectByName(n))
 let last=-1
 return (time,distance)=>{
  if(time-last<(distance>60?.15:distance>25?.066:.025))return
  last=time
  const t=time+item.s*.73
  mixer.setTime(t)
  const [l,r,el,er,head]=arm
  if(!head||!l||!r||!el||!er)return
  if(item.action==='walk'){
   const stride=Math.sin(t*.65)
   model.position.z=stride*2
   model.rotation.y=Math.cos(t*.65)<0?Math.PI:0
  }
  if(item.action==='talk'){
   head.rotateX(.12*Math.sin(t*4))
   er.rotateX(.48+.27*Math.sin(t*3))
  }
  if(item.action==='observe')head.rotateY(.46*Math.sin(t*.6))
  if(item.action==='work'){
   model.rotation.x=.45+.12*Math.sin(t*3)
   l.rotateX(.8);r.rotateX(.8)
   er.rotateX(.32*Math.sin(t*6))
  }
  if(item.action==='clap'){
   const swing=.38+.26*Math.sin(t*14)
   l.rotateX(1.05);r.rotateX(1.05)
   el.rotateY(-swing);er.rotateY(swing)
  }
 }
}
export function detail(scene,renderer,road,v,quality){
 const ktx=new KTX2Loader().setTranscoderPath(root).setWorkerLimit(2).detectSupport(renderer)
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx)
 const atlas=finishes(),display=scoreboard(v)
 landmarks(scene,road,v)
 const groups=new Map(),cache=new Map(),waiting=new Set(),failed=new Set()
 let active=0,station=0,previous=-1,seconds=0
 const metrics={loaded:0,visible:0,errors:0,pending:0}
 const distance=s=>{const x=Math.abs(s-station);return Math.min(x,road.raw-x)}
 const placements=plan(v,road)
 for(const item of placements){
  const {s,d,y,angle,id}=item,p=road.sample(s,d)
  const yaw=angle-p.h
  item.position=new T.Vector3(p.x,p.y+y,p.z)
  item.quat=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw)
  if(!groups.has(id))groups.set(id,[])
  groups.get(id).push(item)
 }
 function request(key,priority){
  if(cache.has(key)||failed.has(key)||waiting.has(key))return
  queue.set(key,Math.min(priority,queue.get(key)??Infinity))
 }
 const queue=new Map()
 function pump(){
  while(active<4&&queue.size){
   const key=[...queue].sort((a,b)=>a[1]-b[1])[0][0]
   queue.delete(key);waiting.add(key);active++
   loader.loadAsync(root+key+'.glb').then(({scene:model,animations})=>{
    if(key.startsWith('pit-garage')||key==='pit-crew'||key==='pit-wall')model.traverse(o=>{
     if(!o.isMesh||!o.material.map)return
     o.material.emissiveMap=o.material.map
     o.material.emissive.setRGB(.48,.48,.48)
     o.material.envMapIntensity=1.3
    })
    // Even one transmissive window forces an extra full scene pass in Three.
    // Reserve physical refraction for the high profile.
    if(quality<2)model.traverse(o=>{
     const m=o.material
     if(!m?.transmission)return
     m.transmission=0
     m.transparent=true;m.opacity=.59;m.depthWrite=false
     if(/glass/i.test(m.name))m.color.set(0x263943)
    })
    if(key.startsWith('big-screen'))bindDisplay(model,display.texture)
    if(key==='electric-gt'||key==='estate-car')model.traverse(o=>{
     if(o.material?.name==='paint')o.material.color.set(key==='electric-gt'?0xdb1d26:0xf5f6f8)
    })
    model.updateMatrixWorld(true)
    const bounds=new T.Box3().setFromObject(model),center=bounds.getCenter(new T.Vector3())
    const size=bounds.getSize(new T.Vector3())
    const base=new T.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z)
    if(key.includes('crew')||key.includes('walker')||key.includes('marshal')||key.includes('worker'))base.identity()
    const entry={model,animations,base,size,last:seconds,batches:[],actors:new Map()}
    cache.set(key,entry)
    metrics.loaded++
    previous=-1
   }).catch(e=>{failed.add(key);metrics.errors++;console.error('World asset',key,e)}).finally(()=>{
    waiting.delete(key);active--;pump()
   })
  }
  metrics.pending=active+queue.size
 }
 function staticBatch(entry,items,capacity){
  if(!entry.batches.length)for(const [geometry,material,transform,owned] of consolidate(entry.model,atlas)){
   const batch=new T.InstancedMesh(geometry,material,capacity)
   batch.frustumCulled=true
   batch.receiveShadow=true
   batch.castShadow=quality===2&&entry.size.y>1&&entry.size.y<5&&capacity<6
   batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
   scene.add(batch)
   entry.batches.push([batch,new T.Matrix4().multiplyMatrices(entry.base,transform),owned])
  }
  const transform=new T.Matrix4()
  for(const [b,local] of entry.batches){
   b.visible=true;b.count=items.length
   items.forEach((item,i)=>{
    const scale=item.height?Math.min(3,item.height/Math.max(.01,entry.size.y)):1
    transform.compose(item.position,item.quat,vector.set(scale*(item.stretch||1),scale,scale)).multiply(local)
    b.setMatrixAt(i,transform)
   })
   b.instanceMatrix.needsUpdate=true;b.computeBoundingSphere()
  }
 }
 function actor(entry,item){
  if(!entry.actors.has(item)){
   const model=clone(entry.model),anchor=new T.Group()
   anchor.position.copy(item.position);anchor.quaternion.copy(item.quat)
   anchor.add(model);scene.add(anchor)
   model.traverse(o=>{if(o.isMesh){o.frustumCulled=false;o.castShadow=quality>0}})
   const update=animatePerson(model,entry.animations,item)
   entry.actors.set(item,{anchor,update})
  }
  entry.actors.get(item).anchor.visible=true
 }
 function release(key,entry){
  for(const [b,,owned] of entry.batches){scene.remove(b);b.dispose();if(owned)b.geometry.dispose()}
  for(const {anchor} of entry.actors.values()){
   scene.remove(anchor);anchor.traverse(o=>o.skeleton?.dispose())
  }
  const textures=new Set()
  entry.model.traverse(o=>{
   if(!o.isMesh)return
   o.geometry.dispose()
   for(const t of Object.values(o.material))if(t?.isTexture)textures.add(t)
   o.material.dispose()
  })
  for(const t of textures){if(t===display.texture)continue;t.dispose();t.image?.close?.()}
  cache.delete(key)
 }
 let heli
 function select(){
  metrics.visible=0
  queue.clear()
  for(const entry of cache.values()){
   for(const [b] of entry.batches)b.visible=false
   for(const {anchor} of entry.actors.values())anchor.visible=false
  }
  if(quality&&!heli)request('light-helicopter~far',120)
  for(const [id,all] of groups){
   const visible=new Map()
   for(const item of all){
    const delta=(item.s-station+road.raw)%road.raw
    const dist=distance(item.s),range=item.range*(quality===0?.75:1)
    if(dist>range+250||delta>road.raw/2&&dist>Math.min(100,range))continue
    const key=dual.has(id)&&dist>75?id+'~far':id
    request(key,dist+(range<90?100:0))
    if(dist>range)continue
    const entry=cache.get(key)||(dual.has(id)?cache.get(key===id?id+'~far':id):null)
    if(!entry)continue
    if(!visible.has(entry))visible.set(entry,[])
    visible.get(entry).push(item)
   }
   for(const [entry,items] of visible){
    entry.last=seconds;metrics.visible+=items.length
    if(items[0].action)for(const item of items)actor(entry,item)
    else staticBatch(entry,items,all.length)
   }
  }
  if(!heli&&cache.has('light-helicopter~far')){
   heli=cache.get('light-helicopter~far').model
   scene.add(heli)
  }
  for(const [key,entry] of cache)if(seconds-entry.last>85&&cache.size>95&&entry.model!==heli)release(key,entry)
  pump()
 }
 function update(now,s,speed){
  seconds=now*.001;station=((s%road.raw)+road.raw)%road.raw
  display.paint(station,speed,seconds)
  if(previous<0||Math.abs(station-previous)>5){previous=station;select()}
  for(const e of cache.values())for(const [item,a] of e.actors)if(a.anchor.visible)a.update(seconds,distance(item.s))
  if(heli){
   const p=road.sample(175+seconds*31)
   heli.position.set(p.x+52*Math.sin(seconds*.17),p.y+53+7*Math.cos(seconds*.15),p.z+51*Math.cos(seconds*.17))
   heli.rotation.set(.12,Math.PI-p.h,.09*Math.sin(seconds),'YXZ')
   const rotor=heli.getObjectByName('main_rotor'),tail=heli.getObjectByName('tail_rotor')
   if(rotor)rotor.rotation.y=seconds*29
   if(tail)tail.rotation.x=seconds*46
  }
 }
 return {update,metrics}
}
