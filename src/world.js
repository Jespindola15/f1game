import {ferris} from './ferris.js'
import {raceDay} from './raceday.js'
import {calendarWorld} from "./calendarWorld.js"
import {terrain} from './world/terrain.js'
import * as T from 'three'
import {THEMES} from './world/themes.js'
import {vec} from './art.js'
import {MOODS,moodOf,solar,patchShaders,createSky,horizonTone} from './gfx/atmosphere.js'
import {createSunlight} from './gfx/sunlight.js'
import {tarmac,turf} from './gfx/ground.js'
export function world(scene,renderer,road,options,{circuit,sky,skyMap,env2,skyMap2,maps},venue,town=null){
 const theme=THEMES[venue.id],quality=options.vegetation,level=options.materials,kind=moodOf(theme),mood=MOODS[kind],{dir,turn}=solar(kind),tone=horizonTone(kind)
 patchShaders(dir,mood.glow,mood.basic)
 sky.mapping=T.EquirectangularReflectionMapping
 scene.environment=sky;scene.environmentIntensity=kind==='night'?.36:kind==='dusk'?.62:1;scene.environmentRotation.y=turn
 scene.fog=new T.FogExp2(tone,(theme.haze?.0009+theme.haze*.25:.00105)*mood.density)
 const dome=createSky(scene,kind,skyMap,dir,turn,tone.clone(),skyMap2)
 // El cielo ilumina desde arriba y el suelo devuelve parte del sol: las dos mitades salen del HDRI.
 const hemi=new T.HemisphereLight(new T.Color(...mood.fill),new T.Color(...mood.bounce),1);scene.add(hemi)
 const sunlight=createSunlight(scene,renderer,dir,mood),sun=sunlight.near
 maps.tree.flipY=false;maps.tree.needsUpdate=true // UV de glTF: v crece hacia abajo
 const canopy=new T.MeshLambertMaterial({map:maps.tree,alphaTest:.46,side:T.DoubleSide});canopy.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')}
 const surfaces={}
 for(const key of ['asphalt','grass']){
  surfaces[key]=new T.MeshStandardMaterial({map:maps[key],normalMap:maps[key+'-n'],roughness:key==='grass'?.98:.83,side:T.DoubleSide})
  surfaces[key].normalScale.setScalar(key==='grass'?.6:.55)
 }
 tarmac(surfaces.asphalt,{level});turf(surfaces.grass,{level})
 if(venue?.file)calendarWorld(scene,road,venue,surfaces,theme,level)
 else {
 circuit.updateMatrixWorld(true)
 circuit.traverse(o=>{
  if(!o.isMesh)return
  const m=o.material,name=m.name
  m.userData.apexName=name
  o.receiveShadow=true
  o.castShadow=!/^(GRASS|ROAD|GRVL|RMBL|RDCP|RDLT|SKID|CONC|groove|grid|aa-)|LINE|TIESI|DIANTA|GAOYA|groove|skidmark|shadow/i.test(name)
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
   const rail=/GRDR/i.test(name);m.roughness=rail?.5:Math.max(.52,m.roughness);m.metalness=rail?.45:0
   if(m.map)m.map.anisotropy=4
   if(m.alphaTest)m.alphaTest=.32
  }
 })
 scene.add(circuit)
 }
 const spin=venue.file?null:ferris(scene,circuit)
 const ambience=raceDay(scene,road,venue,quality,tone,mood.basic)
 const land=venue?.file?terrain(scene,road,venue,surfaces.grass,level,town):null
 const tick=(position,now,s)=>{land?.tick(now*.001);spin?.(now);return ambience(now,s)}
 return {tick,land,sun,surfaces,sunlight,dome,kind,hemi,env2}
}
