import {ferris} from './ferris.js'
import {raceDay} from './raceday.js'
import {calendarWorld} from "./calendarWorld.js"
import {terrain} from './world/terrain.js'
import * as T from 'three'
import {vec} from './art.js'
export function world(scene,renderer,road,quality,{circuit,sky,maps},venue){
 sky.mapping=T.EquirectangularReflectionMapping
 scene.environment=scene.background=sky
 scene.backgroundBlurriness=.035
 scene.backgroundIntensity=.93
 scene.environmentIntensity=.64
 scene.fog=new T.FogExp2(0xc4d4df,.00155)
 const sun=new T.DirectionalLight(0xfff1de,2.18)
 scene.add(sun,sun.target,new T.HemisphereLight(0xe8f3ff,0xc2aa91,.79))
 sun.castShadow=quality>0;sun.shadow.mapSize.setScalar(quality===2?2048:1024)
 Object.assign(sun.shadow.camera,{left:-22,right:22,bottom:-22,top:22,near:1,far:170})
 sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.019;sun.shadow.bias=-.00018
 maps.tree.flipY=false;maps.tree.needsUpdate=true // UV de glTF: v crece hacia abajo
 const canopy=new T.MeshLambertMaterial({map:maps.tree,alphaTest:.46,side:T.DoubleSide});canopy.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')}
 const surfaces={}
 for(const key of ['asphalt','grass']){
  surfaces[key]=new T.MeshStandardMaterial({map:maps[key],normalMap:maps[key+'-n'],roughness:key==='grass'?.98:.83,side:T.DoubleSide})
  surfaces[key].normalScale.setScalar(key==='grass'?.48:.29)
 }
 if(venue?.file)calendarWorld(scene,road,venue,surfaces)
 else {
 circuit.updateMatrixWorld(true)
 circuit.traverse(o=>{
  if(!o.isMesh)return
  const m=o.material,name=m.name
  m.userData.apexName=name
  o.receiveShadow=true
  o.castShadow=quality>0&&/WALL|GRDR|START|GARA|BRDG|TOWER|POLE|ZHUAN/i.test(name)
  if(/^TREE|^SHRUB/.test(name)){
   const up=new Float32Array(o.geometry.attributes.position.count*3);for(let i=2;i<up.length;i+=3)up[i]=-1
   o.geometry.setAttribute('normal',new T.BufferAttribute(up,3));o.material=canopy;canopy.userData.apexName='TREE'
   if(name==='TREE_SHADOW')o.visible=false
   return
  }
  const type=/^ROAD0[12]$/.test(name)?'asphalt':/^GRASS/.test(name)?'grass':null
  if(type){
   const pos=o.geometry.attributes.position,uv=o.geometry.attributes.uv
   const pt=vec()
   for(let i=0;i<pos.count;i++){
    pt.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld)
    const size=type==='grass'?4.3:5.7
    uv.setXY(i,pt.x/size,pt.z/size)
   }
   o.material=surfaces[type].clone();o.material.userData={apexName:name}
  }else if(/groove|skidmark/i.test(name)){
   m.alphaTest=0;m.transparent=true;m.depthWrite=false;m.polygonOffset=true;m.polygonOffsetFactor=-1
   m.opacity=name==='groove'?.32:.6
  }else{
   m.roughness=Math.max(.52,m.roughness);m.metalness=0
   if(m.map)m.map.anisotropy=4
   if(m.alphaTest)m.alphaTest=.32
  }
 })
 scene.add(circuit)
 }
 const spin=venue.file?null:ferris(scene,circuit)
 const ambience=raceDay(scene,road,venue,quality)
 const offset=vec(39,67,-32)
 const land=venue?.file?terrain(scene,road,venue,surfaces.grass):null
 const tick=(position,now,s)=>{spin?.(now);sun.target.position.copy(position);sun.position.copy(position).add(offset);return ambience(now,s)}
 return {tick,land,sun,surfaces}
}
