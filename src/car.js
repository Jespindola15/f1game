import * as T from 'three'
import {vec,mesh,group,canvas} from './art.js'
function baked(o){
 const g=o.geometry.clone().applyMatrix4(o.matrixWorld)
 g.computeBoundingBox()
 return g
}
// Recorta una rueda del modelo original: triángulos cuyo centro cae en un cuadrante.
function corner(o,side,front){
 const g=o.geometry,p=g.attributes.position,I=g.index,v=vec(),pos=[],nor=[],uv=[],idx=[],map=new Map(),normal=new T.Matrix3().getNormalMatrix(o.matrixWorld),n=vec()
 const X=new Float32Array(p.count),Z=new Float32Array(p.count)
 for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);X[i]=v.x;Z[i]=v.z}
 for(let i=0;i<I.count;i+=3){
  const t=[I.getX(i),I.getX(i+1),I.getX(i+2)],x=X[t[0]]+X[t[1]]+X[t[2]],z=Z[t[0]]+Z[t[1]]+Z[t[2]]
  if(x*side<=0||(z<0)!==front)continue
  for(const k of t){
   let j=map.get(k)
   if(j===undefined){j=map.size;map.set(k,j);v.fromBufferAttribute(p,k).applyMatrix4(o.matrixWorld);pos.push(v.x,v.y,v.z);n.fromBufferAttribute(g.attributes.normal,k).applyMatrix3(normal).normalize();nor.push(n.x,n.y,n.z);uv.push(g.attributes.uv.getX(k),g.attributes.uv.getY(k))}
   idx.push(j)
  }
 }
 const out=new T.BufferGeometry()
 out.setAttribute('position',new T.Float32BufferAttribute(pos,3));out.setAttribute('normal',new T.Float32BufferAttribute(nor,3));out.setAttribute('uv',new T.Float32BufferAttribute(uv,2));out.setIndex(idx);out.computeBoundingBox()
 return out
}
const bands={soft:[255,48,48],medium:[255,208,40],hard:[240,244,248]}
// El flanco original es rojo: se recolorea la banda según el compuesto.
function bandTexture(map,rgb){
 const src=map.image,c=document.createElement('canvas');c.width=c.height=1024
 const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0,1024,1024)
 const im=x.getImageData(0,0,1024,1024),d=im.data
 for(let i=0;i<d.length;i+=4){const k=d[i]-Math.max(d[i+1],d[i+2]);if(k>28){const f=d[i]/255,t=Math.min(1,k/90);for(let j=0;j<3;j++)d[i+j]=d[i+j]*(1-t)+rgb[j]*f*t}}
 x.putImageData(im,0,0)
 const t=new T.CanvasTexture(c);t.flipY=map.flipY;t.wrapS=map.wrapS;t.wrapT=map.wrapT;t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t
}
export function createCar(scene,{rb,parts}){
 const wreck={value:new T.Vector3()}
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
  if(/glass|mirror/.test(m.name)){m.roughness=.06;m.metalness=.6}
  if(/carbon/.test(m.name)){m.roughness=Math.min(m.roughness,.5);m.envMapIntensity=1.15}
  // Los alerones se doblan según el daño (ejes locales del GLB: y adelante, -z arriba).
  m.onBeforeCompile=s=>{
   s.uniforms.wreck=wreck
   s.vertexShader='uniform vec3 wreck;\n'+s.vertexShader.replace('#include <begin_vertex>',`vec3 transformed=position;
    float nose=smoothstep(1.95,2.75,position.y)*wreck.x;
    transformed.z+=nose*(.09+.09*sin(position.x*4.3+.8));transformed.y-=nose*.2*abs(position.x);transformed.x+=nose*.05*sin(position.y*9.);
    float tail=smoothstep(-1.75,-2.35,position.y)*smoothstep(-.62,-.85,position.z)*wreck.y;
    transformed.z+=tail*(.1+.17*position.x);transformed.y-=tail*.07;`)
  }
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
 root.updateMatrixWorld(true)
 const own=[];rb.traverse(o=>{if(o.isMesh&&/discs|wheel_hub|sidewall/.test(o.material.name))own.push(o)})
 const native=own.some(o=>/sidewall/.test(o.material.name)),heat=[],rubber=[]
 for(let i=0;i<4;i++){
  const side=i%2?1:-1,front=i<2
  if(native){
   const cut=own.map(o=>[o.material,corner(o,side,front)]).filter(([,g])=>g.index.count)
   const size=new T.Box3();for(const [m,g] of cut)if(/sidewall/.test(m.name))size.union(g.boundingBox)
   const mid=size.getCenter(vec()),radius=(size.max.y-size.min.y)/2
   const hub=group(root,['FL','FR','RL','RR'][i],mid.x,radius,mid.z),rack=group(hub,'Steer'),spin=group(rack,'Spin')
   cut.sort(([a])=>/sidewall/.test(a.name)?-1:1)
   for(const [m,g] of cut){
    g.translate(-mid.x,-mid.y,-mid.z);let mat=m
    if(/discs/.test(m.name)){mat=m.clone();mat.emissive=new T.Color('#ff5a14');mat.emissiveIntensity=0;heat[i]=mat}
    if(/sidewall/.test(m.name)){mat=m;mat.roughness=.86;mat.metalness=0;mat.envMapIntensity=.55;if(!rubber.includes(mat))rubber.push(mat)}
    mesh(spin,g,mat)
   }
   axle.push({hub,rack,spin,radius})
   continue
  }
  const hub=group(root,['FL','FR','RL','RR'][i],side*.804,.355,front?-1.86:1.66)
  const rack=group(hub,'Steer'),spin=group(rack,'Spin')
  for(const {geometry,mat} of wheels){
   const o=mesh(mat.name==='BRAKES'?rack:spin,geometry,mat)
   o.rotation.y=side<0?Math.PI:0
   o.scale.set((front?.309:.388)/dimensions.x,.71/dimensions.y,.71/dimensions.z)
  }
  axle.push({hub,rack,spin,radius:.355})
 }
 if(native)for(const o of own)o.removeFromParent()
 const art=rubber[0]?.map,bandCache={}
 function setCompound(name){if(!art?.image)return;bandCache[name]??=name==='soft'?art:bandTexture(art,bands[name]);for(const m of rubber)m.map=bandCache[name]}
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
  if(c.damage)wreck.value.set(c.damage.front,c.damage.rear,0)
  dashboard.rotation.z=-Math.atan(c.steer*7)*1.4
  chassis.rotation.x=-c.ax*.00076;chassis.rotation.z=c.ay*.0007
  chassis.position.y=-Math.min(.02,c.u*c.u*.000003)
  for(let i=0;i<4;i++){
   const w=c.wheels[i],{hub,rack,spin}=axle[i]
   hub.position.y=axle[i].radius+Math.max(0,w.travel-w.load/110000)
   if(heat[i])heat[i].emissiveIntensity=Math.max(0,(w.brake-480)/260)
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
 return {root,axle,dashboard,animate,setCompound}
}
