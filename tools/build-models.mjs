import fs from 'node:fs'
import sharp from 'sharp'
sharp.cache(false)
sharp.concurrency(2)
fs.mkdirSync('public/models',{recursive:true})
for (const [file,name,limit] of [['assets/rb22.glb','rb22',2048],['assets/suzuka.glb','suzuka',512],['tools/modules.bin','hardware',1024]]){
 const src=fs.readFileSync(file),end=20+src.readUInt32LE(12),doc=JSON.parse(src.subarray(20,end)),bin=src.subarray(end+8)
 const pictures=new Map(doc.images.map(img=>[img.bufferView,img]))
 const buffers=[]
 let offset=0
 const alpha=new Set()
 for(const [id,v] of doc.bufferViews.entries()){
   let chunk=bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength)
   if(pictures.has(id)){
    const image=pictures.get(id)
    const pic=sharp(chunk,{limitInputPixels:false}),meta=await pic.metadata()
    if(meta.hasAlpha){
      const min=(await pic.clone().resize(96,96).extractChannel('alpha').raw().toBuffer()).some(x=>x<210)
      if(min)alpha.add(doc.images.indexOf(image))
    }
    const size=name==='suzuka'&&/nm|_n$/.test(image.name)?256:limit
    chunk=await pic.resize(size,size,{fit:'inside',withoutEnlargement:true}).webp({quality:name==='suzuka'?81:90,effort:2}).toBuffer()
    image.mimeType='image/webp'
   }
   v.byteOffset=offset;v.byteLength=chunk.length
   const pad=(4-chunk.length%4)%4
   buffers.push(chunk,Buffer.alloc(pad));offset+=chunk.length+pad
 }
 for(const m of doc.materials){
   const tx=m.pbrMetallicRoughness?.baseColorTexture
   if(tx&&alpha.has(doc.textures[tx.index].source)){
    console.log('mask',m.name)
    m.alphaMode='MASK';m.alphaCutoff=.4
   }
 }
 for(const tex of doc.textures){
   tex.extensions={...tex.extensions,EXT_texture_webp:{source:tex.source}};delete tex.source
 }
 doc.extensionsUsed=[...doc.extensionsUsed||[],'EXT_texture_webp']
 doc.extensionsRequired=['EXT_texture_webp']
 doc.buffers[0].byteLength=offset
 if(name==='rb22'){
   const mesh=doc.meshes[0]
   if(mesh.primitives.length!==27)throw Error('Revisar índices del RB22')
   // Se conservan discos, tapas y flancos originales (materiales 11 a 13): son las ruedas del jugador.
   mesh.primitives=mesh.primitives.filter((p,i)=>i<20&&![18,19].includes(p.material))
 }
 const str=JSON.stringify(doc),json=Buffer.from(str+' '.repeat((4-Buffer.byteLength(str)%4)%4))
 const header=Buffer.from(src.subarray(0,20)),body=Buffer.from(src.subarray(end,end+8))
 header.writeUInt32LE(28+json.length+offset,8);header.writeUInt32LE(json.length,12);body.writeUInt32LE(offset)
 fs.writeFileSync('public/models/'+name+'.glb',Buffer.concat([header,json,body,...buffers]))
 console.log(name,offset)
}
fs.copyFileSync('assets/sky.hdr','public/models/sky.hdr')
