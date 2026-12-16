import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {track} from '../src/track.js'
import {venues,layout} from '../src/calendar.js'
import {plan} from '../src/locations.js'
import {autopilot} from '../src/tour.js'
import {step,vehicle,timer} from '../src/physics.js'
const catalog=JSON.parse(readFileSync('tools/world/catalog.json'))
const used=new Set(['light-helicopter'])
for(const v of venues){
 const data=JSON.parse(readFileSync(v.file?'public/layouts/'+v.file+'.geojson':'public/contact.json'))
 const road=track(v.file?layout(v,data):data)
 const items=plan(v,road)
 for(const a of items)used.add(a.id)
 test(v.name+' scenery anchors and reference files',()=>{
  for(const a of items){
   assert.ok(catalog[a.id],a.id)
   const p=road.sample(a.s,a.d)
   if(!a.d){assert.equal(a.id,'track-footbridge');continue}
   assert.ok(!road.pts.some(q=>Math.abs(q.y-p.y)<7&&(q.x-p.x)**2+(q.z-p.z)**2<(v.width||8)**2),a.id)
  }
 })
 test(v.name+' benchmark controls, 2 continuous laps',()=>{
  const clock=timer(road.raw),c=vehicle(),input={}
  for(let tick=0;tick<66000&&clock.lap<3;tick++){
   autopilot(c,road,input);step(c,input,road);clock.tick(c)
   assert.ok(c.impact<.1)
  }
  assert.equal(clock.lap,3)
 })
}
test('Distinct assets, licenses and packed GLB integrity',()=>{
 const files=new Map(),hashes=new Set()
 for(const [name,[file,offset,size,hash,author,url,license]] of Object.entries(catalog)){
  if(!files.has(file))files.set(file,readFileSync('tools/world/'+file+'.bin'))
  const buf=files.get(file).subarray(offset,offset+size)
  assert.equal(buf.readUInt32LE(8),size)
  assert.equal(createHash('sha256').update(buf).digest('hex'),hash)
  assert.ok(author&&url.startsWith('https://'))
  assert.equal(license,'CC0-1.0')
  if(!name.endsWith('~far')){
   assert.ok(used.has(name),name)
   hashes.add(hash)
  }
 }
 assert.equal(hashes.size,122)
})
