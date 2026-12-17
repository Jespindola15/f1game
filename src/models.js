import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js'

export async function loadModels(report,shared=false,sky='fair',wet=false){
 const loader=new GLTFLoader(), images=new T.TextureLoader()
 const sizes=new Map(), weights=shared?{rb22:74,hardware:22}:{suzuka:56,rb22:30,hardware:10}
 const model=async name=>{
   const gltf=await loader.loadAsync('/models/'+name+'.glb',e=>{
    if(e.total){sizes.set(name,weights[name]*e.loaded/e.total);report(Math.floor([...sizes.values()].reduce((a,b)=>a+b,0)))}
   })
   return gltf.scene
 }
 const maps={}
 const night=sky==='night',[rb,circuit,parts,env,skyMap,env2,skyMap2]=await Promise.all([model('rb22'),shared?null:model('suzuka'),model('hardware'),new RGBELoader().loadAsync('/sky/'+(night?'dusk':sky)+'.hdr'),night?null:images.loadAsync('/sky/'+sky+'.webp').then(t=>{t.wrapS=T.RepeatWrapping;t.generateMipmaps=false;t.minFilter=T.LinearFilter;return t}),!wet||night||sky==='overcast'?null:new RGBELoader().loadAsync('/sky/overcast.hdr').then(t=>{t.mapping=T.EquirectangularReflectionMapping;return t}),!wet||night?null:images.loadAsync('/sky/overcast.webp').then(t=>{t.wrapS=T.RepeatWrapping;t.generateMipmaps=false;t.minFilter=T.LinearFilter;return t}),
   ...['asphalt','grass','asphalt-n','grass-n','tree'].map(async key=>{
     const map=await images.loadAsync('/maps/'+key+'.webp')
     map.wrapS=map.wrapT=T.RepeatWrapping
     map.anisotropy=8
     if(!key.endsWith('-n'))map.colorSpace=T.SRGBColorSpace
     maps[key]=map
   })])
 return {rb,circuit,parts,sky:env,skyMap,env2,skyMap2,maps}
}
