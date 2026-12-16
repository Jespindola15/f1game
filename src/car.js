import * as T from 'three'
import {vec,mesh,group,canvas} from './art.js'
function baked(o){
 const g=o.geometry.clone().applyMatrix4(o.matrixWorld)
 g.computeBoundingBox()
 return g
}
export function createCar(scene,{rb,parts}){
 const root=group(scene,'RB22'),chassis=group(root,'Chassis')
 chassis.add(rb);rb.rotation.y=Math.PI;rb.position.set(0,.027,-.10)
 // Apply the yaw above the original GLB's X conversion, not on its mesh.
 rb.traverse(o=>{
  if(!o.isMesh)return
  o.castShadow=o.receiveShadow=true
  const m=o.material
  if(/carbon/.test(m.name))m.alphaTest=0
  if(/paint/.test(m.name)){m.roughness=.315;m.metalness=.39}
  if(/decals|number/.test(m.name)){m.alphaTest=.29;m.polygonOffset=true;m.polygonOffsetFactor=-1}
  if(m.map)m.map.anisotropy=8
 })
 parts.updateMatrixWorld(true)
 const wheels=[],axle=[]
 let steering,tyre
 parts.traverse(o=>{
  if(!o.isMesh)return
  const geometry=baked(o)
  if(o.material.name==='DefaultMaterial'){steering={geometry,mat:o.material};return}
  const data={geometry,mat:o.material}
  if(o.material.name.startsWith('MEDIUM_TYRE'))tyre=data
  wheels.push(data)
 })
 if(!tyre||!steering)throw Error('Faltan los componentes del W11 o del pack de neumáticos')
 const center=tyre.geometry.boundingBox.getCenter(vec())
 const dimensions=tyre.geometry.boundingBox.getSize(vec())
 for(const {geometry,mat} of wheels){
  geometry.translate(-center.x,-center.y,-center.z)
  mat.roughness=Math.max(.43,mat.roughness)
 }
 wheels.sort((a,b)=>Number(b===tyre)-Number(a===tyre))
 for(let i=0;i<4;i++){
  const side=i%2?1:-1
  const hub=group(root,['FL','FR','RL','RR'][i],side*.804,.355,i<2?-1.86:1.66)
  const rack=group(hub,'Steer'),spin=group(rack,'Spin')
  for(const {geometry,mat} of wheels){
   const o=mesh(mat.name==='BRAKES'?rack:spin,geometry,mat)
   o.rotation.y=side<0?Math.PI:0
   o.scale.set((i<2?.309:.388)/dimensions.x,.71/dimensions.y,.71/dimensions.z)
  }
  axle.push({hub,rack,spin})
 }
 const dashboard=group(chassis,'W11',0,.591,-.773)
 const wheel=steering.geometry
 wheel.rotateX(Math.PI/2);wheel.computeBoundingBox()
 const mid=wheel.boundingBox.getCenter(vec()),scale=.284/wheel.boundingBox.getSize(vec()).x
 wheel.translate(-mid.x,-mid.y,-mid.z);wheel.scale(scale,scale,scale)
 mesh(dashboard,wheel,steering.mat)
 const screen=canvas(384,196,()=>{});screen.generateMipmaps=false;screen.minFilter=T.LinearFilter
 const ctx=screen.image.getContext('2d')
 mesh(dashboard,new T.PlaneGeometry(.102,.052),new T.MeshBasicMaterial({map:screen,toneMapped:false}),0,.034,.044)
 const shade=canvas(128,128,c=>{const g=c.createRadialGradient(64,64,4,64,64,64);g.addColorStop(0,'#000c');g.addColorStop(1,'#0000');c.fillStyle=g;c.fillRect(0,0,128,128)})
 const ao=mesh(root,new T.PlaneGeometry(2.65,5.9),new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false}),0,.019,0)
 ao.castShadow=false;ao.rotation.x=-Math.PI/2
 let last=''
 function animate(c){
  dashboard.rotation.z=-Math.atan(c.steer*7)*1.4
  chassis.rotation.x=-c.ax*.00076;chassis.rotation.z=c.ay*.0007
  chassis.position.y=-Math.min(.02,c.u*c.u*.000003)
  for(let i=0;i<4;i++){
   const w=c.wheels[i],{hub,rack,spin}=axle[i]
   hub.position.y=.355+Math.max(0,w.travel-w.load/110000)
   rack.rotation.y=-w.angle
   spin.rotation.x=-w.spin
  }
  const km=Math.round(c.u*3.6),rpm=Math.round(c.rpm/100),key=[km,c.gear,rpm].join()
  if(key===last)return
  last=key;ctx.fillStyle='#040911';ctx.fillRect(0,0,384,196)
  for(let i=0;i<14;i++){ctx.fillStyle=i>rpm/10?'#232b39':i<6?'#33ef80':i<11?'#ff3232':'#66bfff';ctx.fillRect(9+26*i,6,21,16)}
  ctx.fillStyle='white';ctx.font='bold 146px Arial';ctx.fillText(c.gear,14,155);ctx.font='bold 84px Arial';ctx.fillText(km,130,112)
  ctx.fillStyle='#60ffdf';ctx.font='bold 32px Arial';ctx.fillText(rpm*100+' RPM',134,167);screen.needsUpdate=true
 }
 return {root,axle,dashboard,animate}
}
