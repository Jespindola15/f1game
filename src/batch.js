import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// A texel pair per solid PBR finish. Keep original maps for textured surfaces.
export function finishes(){
 const rgb=new Uint8Array(65536*4),orm=new Uint8Array(rgb.length)
 function texture(data){
  const tex=new T.DataTexture(data,256,256)
  tex.magFilter=tex.minFilter=T.NearestFilter;tex.needsUpdate=true
  return tex
 }
 const map=texture(rgb),metalnessMap=texture(orm)
 const material=new T.MeshStandardMaterial({map,metalnessMap,roughnessMap:metalnessMap,metalness:1,roughness:1,side:T.DoubleSide})
 const colors=new Map()
 function tile(m){
  const key=[m.color.getHex(),m.metalness,m.roughness].join('/')
  if(!colors.has(key)){
   const i=colors.size
   colors.set(key,[(i%256+.5)/256,(Math.floor(i/256)+.5)/256])
   const code=x=>Math.round(Math.min(1,Math.max(0,x))*255)
   rgb.set([code(m.color.r),code(m.color.g),code(m.color.b),255],4*i)
   orm.set([255,code(m.roughness),code(m.metalness),255],4*i)
   map.needsUpdate=metalnessMap.needsUpdate=true
  }
  return colors.get(key)
 }
 return {material,tile}
}

// Bake node transforms, including quantization scale, before joining rigid parts.
export function consolidate(model,atlas){
 const groups=new Map()
 model.traverse(o=>{
  if(!o.isMesh)return
  const m=o.material
  const solid=m.isMeshStandardMaterial&&!m.map&&!m.normalMap&&!m.roughnessMap&&!m.metalnessMap&&!m.emissiveMap&&!m.transparent&&!m.vertexColors&&!m.emissive.getHex()&&!m.transmission
  const key=solid?atlas.material:m
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(o)
 })
 const result=[]
 for(const [mat,parts] of groups){
  if(parts.length===1){
   const p=parts[0]
   result.push([p.geometry,p.material,p.matrixWorld,false])
   continue
  }
  const chunks=parts.map(o=>{
   const g=new T.BufferGeometry(),src=o.geometry,a=src.attributes
   const uv=mat===atlas.material?atlas.tile(o.material):null
   const count=a.position.count
   for(const [name,size] of [['position',3],['normal',3],['uv',2]]){
    const data=new Float32Array(count*size),attr=a[name]
    if(name==='uv'&&uv){
     for(let i=0;i<count;i++)data.set(uv,2*i)
    }else if(attr){
     for(let i=0;i<count;i++){
      data[i*size]=attr.getX(i);data[i*size+1]=attr.getY(i)
      if(size===3)data[i*size+2]=attr.getZ(i)
     }
    }
    g.setAttribute(name,new T.BufferAttribute(data,size))
   }
   g.setIndex(src.index||Array.from({length:count},(_,i)=>i))
   if(!a.normal)g.computeVertexNormals()
   g.applyMatrix4(o.matrixWorld)
   return g
  })
  result.push([mergeGeometries(chunks),mat,new T.Matrix4(),true])
 }
 return result
}
