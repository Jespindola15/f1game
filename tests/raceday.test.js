import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {raceDay} from '../src/raceday.js'
import {venues,layout} from '../src/calendar.js'
import {track} from '../src/track.js'
import fs from 'node:fs'

for(const v of venues)test(v.name+' scenery, finite transforms and looped ambience',()=>{
 const data=JSON.parse(fs.readFileSync(v.file?'public/layouts/'+v.file+'.geojson':'public/contact.json'))
 const road=track(v.file?layout(v,data):data)
 const scene=new T.Scene()
 globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:()=>()=>{}})})}
 const tick=raceDay(scene,road,v,1)
 assert.equal(tick(0,0),1)
 assert.equal(tick(32000,road.raw),1)
 const batches=scene.children.filter(o=>o.isInstancedMesh)
 assert.ok(batches.length<=8)
 for(const b of batches){
  assert.ok(b.instanceMatrix.array.every(Number.isFinite))
  const m=new T.Matrix4()
  for(let i=0;i<b.count;i++){
   b.getMatrixAt(i,m)
   const point=new T.Vector3().setFromMatrixPosition(m)
   const size=new T.Vector3().setFromMatrixScale(m)
   if(size.y<.1)continue // grid paint
   assert.ok(!road.pts.some(p=>(p.x-point.x)**2+(p.z-point.z)**2<Math.min(8,(v.width||8)+1.9)**2&&Math.abs(p.y-point.y)<4))
  }
 }
})
