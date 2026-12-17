import * as T from 'three'
import catalog from './catalog.json'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {KTX2Loader} from 'three/addons/loaders/KTX2Loader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
const UP=new T.Vector3(0,1,0),FOLIAGE=new Set([...Object.keys(catalog.trees),'grass_a','grass_b','fern','nettle','dandelion','celandine','gazania'])
// Carga bajo demanda: cada modelo se descarga una vez, cuando algún sector lo necesita.
export function createAssets(renderer){
 const ktx=new KTX2Loader().setTranscoderPath('/basis/').detectSupport(renderer).setWorkerLimit(2)
 const gltf=new GLTFLoader().setKTX2Loader(ktx).setMeshoptDecoder(MeshoptDecoder),cache=new Map(),images=new T.TextureLoader()
 const A={pending:0,bytes:0,failed:[]}
 function flat(mesh,name){
  // Las posiciones cuantizadas se pasan a metros para poder instanciarlas sin el nodo.
  mesh.updateWorldMatrix(true,false)
  const g=mesh.geometry.clone(),p=g.attributes.position,out=new Float32Array(p.count*3),v=new T.Vector3()
  for(let i=0;i<p.count;i++)v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).toArray(out,i*3)
  g.setAttribute('position',new T.BufferAttribute(out,3))
  // Copas: normales hacia arriba y afuera para que las tarjetas no se vean negras a contraluz.
  if(mesh.material.alphaTest&&FOLIAGE.has(name)){
   const n=new Float32Array(p.count*3);g.computeBoundingBox();const c=g.boundingBox.getCenter(new T.Vector3())
   for(let i=0;i<p.count;i++)v.fromArray(out,i*3).sub(c).normalize().multiplyScalar(.55).add(UP).normalize().toArray(n,i*3)
   g.setAttribute('normal',new T.BufferAttribute(n,3))
  }
  g.computeBoundingSphere();g.computeBoundingBox()
  return g
 }
 const once=(key,make)=>{if(!cache.has(key)){A.pending++;cache.set(key,make().catch(e=>{A.failed.push(key);console.warn('Modelo no disponible:',key,e.message);return null}).finally(()=>A.pending--))}return cache.get(key)}
 A.model=name=>once(name,async()=>{
  const {scene}=await gltf.loadAsync('/world/'+name+'.glb')
  const lods=[];let material
  for(const key of ['lod0','lod1']){const o=scene.getObjectByName(key);if(o){material??=o.material;lods.push(flat(o,name))}}
  material.envMapIntensity=.9
  if(material.map)material.map.anisotropy=4
  if(material.alphaTest){material.side=T.DoubleSide;if(FOLIAGE.has(name)){const l=new T.MeshLambertMaterial({map:material.map,alphaTest:material.alphaTest,side:T.DoubleSide});l.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')};material=l}}
  return {name,lods,material}
 })
 A.person=name=>once('p_'+name,async()=>gltf.loadAsync('/world/p_'+name+'.glb'))
 A.clips=()=>once('clips',async()=>(await gltf.loadAsync('/world/people_clips.glb')).animations)
 A.sheet=name=>once('sheet_'+name,async()=>{
  const t=await images.loadAsync('/world/'+name+'.webp')
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
 })
 return A
}
