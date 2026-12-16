import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js'

export async function loadModels(report){
 const loader=new GLTFLoader(), images=new T.TextureLoader()
 const sizes=new Map(), weights={suzuka:56,rb22:30,hardware:10}
 const model=async name=>{
   const gltf=await loader.loadAsync('/models/'+name+'.glb',e=>{
    if(e.total){sizes.set(name,weights[name]*e.loaded/e.total);report(Math.floor([...sizes.values()].reduce((a,b)=>a+b,0)))}
   })
   if(name==="suzuka")gltf.scene.traverse(o=>{if(o.isMesh)o.userData.materialIndex=gltf.parser.associations.get(o.material)?.materials})
   return gltf.scene
 }
 const maps={}
 const [rb,circuit,parts,sky]=await Promise.all([model('rb22'),model('suzuka'),model('hardware'),new RGBELoader().loadAsync('/models/sky.hdr'),
   ...['asphalt','grass','asphalt-n','grass-n','tree'].map(async key=>{
     const map=await images.loadAsync('/maps/'+key+'.webp')
     map.wrapS=map.wrapT=T.RepeatWrapping
     map.anisotropy=4
     if(!key.endsWith('-n'))map.colorSpace=T.SRGBColorSpace
     maps[key]=map
   })])
 return {rb,circuit,parts,sky,maps}
}
