import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {venues,layout,roadOf} from '../src/calendar.js'
import {track} from '../src/track.js'
import {lap} from './run.js'
for(const v of venues.slice(1))test(v.name+' closed loop and timed lap',()=>{
 const road=roadOf(v,JSON.parse(fs.readFileSync('public/layouts/'+v.file+'.geojson')))
 assert.deepEqual(road.sample(0),road.sample(v.length))
 const result=lap(road)
 console.log(v.name,result)
 assert.ok(result.time>0&&result.sectors.length===3&&result.impacts===0)
})
