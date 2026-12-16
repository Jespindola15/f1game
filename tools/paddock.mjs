import fs from 'node:fs'
// Keep just the original garage and grandstand primitives and dependencies.
const src=fs.readFileSync('public/models/suzuka.glb')
const end=20+src.readUInt32LE(12),doc=JSON.parse(src.subarray(20,end))
const binary=src.subarray(end+8),chunks=[]
let offset=0
function compact(key,convert){
 const orig=doc[key],seen=new Map()
 doc[key]=[]
 return i=>{
  if(!seen.has(i)){
   seen.set(i,doc[key].length)
   doc[key].push(convert(orig[i],i))
  }
  return seen.get(i)
 }
}
const view=compact('bufferViews',v=>{
 const from=v.byteOffset||0
 chunks.push(binary.subarray(from,from+v.byteLength),Buffer.alloc((-v.byteLength)&3))
 v.byteOffset=offset
 offset+=(v.byteLength+3)&~3
 return v
})
const accessor=compact('accessors',a=>({...a,bufferView:view(a.bufferView)}))
const image=compact('images',i=>({...i,bufferView:view(i.bufferView)}))
const texture=compact('textures',t=>{
 const webp=t.extensions.EXT_texture_webp
 webp.source=image(webp.source)
 return t
})
const material=compact('materials',(m,index)=>{
 for(const t of [m.normalTexture,m.pbrMetallicRoughness.baseColorTexture,m.pbrMetallicRoughness.metallicRoughnessTexture,m.emissiveTexture,m.occlusionTexture]){
  if(t)t.index=texture(t.index)
 }
 m.extras={sourceIndex:index}
 return m
})
doc.nodes.length=doc.meshes.length=doc.scenes[0].nodes.length=1
const keep=[1,18,44,60,61,62,63,64,145,211,255,273,274,275,276,76,77,78,112,113,114,115,116,119,121,122,123,124,283,285,286,287,300,302,303]
const mesh=doc.meshes[0]
mesh.primitives=mesh.primitives.filter(p=>keep.includes(p.material))
if(mesh.primitives.length!==keep.length)throw Error('Cambió el modelo de Suzuka')
for(const p of mesh.primitives){
 p.material=material(p.material)
 p.indices=accessor(p.indices)
 for(const k in p.attributes)p.attributes[k]=accessor(p.attributes[k])
}
doc.buffers[0].byteLength=offset
const data=Buffer.from(JSON.stringify(doc))
const json=Buffer.concat([data,Buffer.alloc((-data.length)&3,32)])
const head=src.subarray(0,20),body=src.subarray(end,end+8)
head.writeUInt32LE(28+json.length+offset,8)
head.writeUInt32LE(json.length,12)
body.writeUInt32LE(offset)
fs.writeFileSync('public/models/paddock.glb',Buffer.concat([head,json,body,...chunks]))
