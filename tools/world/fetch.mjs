// Descarga las fuentes de manifest.json. Uso: node fetch.mjs carpetaFuente
import fs from 'node:fs'
import path from 'node:path'
const dir=process.argv[2]||'sources',man=JSON.parse(fs.readFileSync(new URL('./manifest.json',import.meta.url)))
const save=async(url,file)=>{if(fs.existsSync(file))return;const r=await fetch(url);if(!r.ok)throw Error(r.status+' '+url);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,Buffer.from(await r.arrayBuffer()))}
for(const m of man){
 if(!m.download)continue
 const file=path.join(dir,m.src)
 if(m.download.includes('polyhaven')){
  const g=(await (await fetch(m.download)).json()).gltf['1k'].gltf;await save(g.url,file)
  for(const [k,v] of Object.entries(g.include)){if(k.includes('..')||path.isAbsolute(k))throw Error('Ruta inválida '+k);await save(v.url,path.join(path.dirname(file),k))}
 }else await save(m.download,file)
 console.log(m.name)
}
