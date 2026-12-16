import fs from 'node:fs'
import {createHash} from 'node:crypto'
const out='public/models/world/'
fs.mkdirSync(out,{recursive:true})
const catalog=JSON.parse(fs.readFileSync('tools/world/catalog.json'))
const packs=new Map()
let list='# APEX · World Detail Update\n\nLicensed under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The tevy library is published by [iruizsalinas](https://github.com/iruizsalinas/tevy). LOD variants are not counted twice. Poly Haven glTF sources were simplified, quantized and compressed with Meshopt and WebP. tevy GLBs retain their Meshopt and KTX2 data. Units, orientation and pivots are adapted at runtime.\n\n| Asset | Credit | License |\n|---|---|---|\n'
for(const [key,[file,start,size,sha,author,url,license]] of Object.entries(catalog)){
 if(!packs.has(file))packs.set(file,fs.readFileSync('tools/world/'+file+'.bin'))
 const bytes=packs.get(file).subarray(start,start+size)
 if(bytes.toString('ascii',0,4)!=='glTF'||createHash('sha256').update(bytes).digest('hex')!==sha)throw Error(key)
 fs.writeFileSync(out+key+'.glb',bytes)
 if(!key.includes('~'))list+='| ['+key+']('+url+') | '+author+' | '+license+' |\n'
}
fs.writeFileSync(out+'credits.md',list)
for(const name of ['basis_transcoder.js','basis_transcoder.wasm','README.md'])
 fs.copyFileSync('node_modules/three/examples/jsm/libs/basis/'+name,out+name)
