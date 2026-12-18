import * as T from 'three'
import {canvas,random,label} from './art.js'
import {THEMES} from './world/themes.js'

// Banderas SVG de flag-icons (MIT). Sin navegador, en las pruebas, queda la tela lisa.
function flag(code){
 const map=canvas(384,240,c=>{c.fillStyle='white';c.fillRect(0,0,384,240)})
 if(typeof Image!=='undefined'){const im=new Image();im.onload=()=>{map.image.getContext('2d').drawImage(im,0,0,384,240);map.needsUpdate=true};im.src='/flags/'+code+'.svg'}
 return map
}
function cloth(map,clock){
 const mat=new T.MeshBasicMaterial({map,side:T.DoubleSide})
 mat.onBeforeCompile=shader=>{
  shader.uniforms.raceTime=clock
  shader.vertexShader='uniform float raceTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   vec3 transformed=position;
   float phase=instanceMatrix[3].x*.61+instanceMatrix[3].z*.7+uv.x*7.-raceTime*5.;
   transformed.z+=uv.x*(sin(phase)*.22+sin(phase*1.6+uv.y*3.)*.08);
   transformed.y+=uv.x*(sin(phase+.7)*.055-.06);`)
 }
 return mat
}
export function raceDay(scene,road,v,quality,air,day=1){
 const rng=random(313+v.id.length),clock={value:0},theme=THEMES[v.id]
 const [primary,accent]=theme.colors,[title,country]=theme.words,W=(s,side)=>v.file?road.outer(s,side):16,P=road.pit,G=(s,side)=>P&&side===P.side&&P.at(s)?.sep?P.wall-.8:W(s,side)
 const cube=new T.BoxGeometry(),plane=new T.PlaneGeometry(),fabric=new T.PlaneGeometry(1,1,12,4)
 const solid=new T.MeshLambertMaterial(),basic=map=>new T.MeshBasicMaterial({map,side:T.DoubleSide})
 const national=cloth(flag(theme.flag),clock)
 const sign=basic(label('APEX   '+title,primary,'white',1536,144))
 const board=basic(label(country+'   APEX','#142038','#fafafa'))
 const bands=basic(label('APEX      '+title+'      APEX',primary,'white',1536,96))
 const batches=new Map(),obj=new T.Object3D()
 const lamp=new T.MeshBasicMaterial({color:new T.Color('#fff8e6').multiplyScalar(16),toneMapped:false}),steel='#75818a',coal='#192330',white='#eef0ea'
 // Matrices are baked once. Only the flag shader clock changes each frame.
 function put(geo,mat,s,d,y,w,h,l,color=white,angle=0,xTilt=0){
  const p=road.sample(s,d)
  obj.position.set(p.x,p.y+y,p.z)
  obj.rotation.set(xTilt,angle-p.h,0,'YXZ')
  obj.scale.set(w,h,l);obj.updateMatrix()
  if(!batches.has(mat))batches.set(mat,{geo,items:[]})
  batches.get(mat).items.push([obj.matrix.clone(),color])
 }
 const box=(...args)=>put(cube,solid,...args)
 function banner(s,d,y,side=1){
  box(s,d,y/2,.075,y,.075,steel)
  put(fabric,national,s,d+side*1.42,y-.9,2.85,1.76,1,white,side>0?0:Math.PI)
 }
 const crowdZones=[]
 // The existing grandstand is on the outside of the main straight.
 for(let s=-60;s<=100;s+=20){
  banner(s,-W(s,-1)-2,8.3+rng()*2,-1)
  if(v.file)banner(s,W(s,1)+2,7.4,1)
 }
 crowdZones.push(0)
 if(!v.file){
  for(let s=125;s<440;s+=24){
   banner(s,-18,8,-1)
  }
  crowdZones.push(160,320,420)
  for(let s=640;s<road.raw-250;s+=220){
   const side=road.sample(s).k>0?-1:1
   const wall=road.sample(s,side).wall
   const d=side*(wall+.45),p=road.sample(s,d)
   if(wall<25&&wall>10&&!road.pts.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<10))banner(s,d,6.6,side)
  }
 }
 if(v.file){
  const grid=new Map()
  const cell=(x,z)=>Math.floor(x/24)+','+Math.floor(z/24)
  for(const p of road.pts){
   const k=cell(p.x,p.z)
   if(!grid.has(k))grid.set(k,[])
   grid.get(k).push(p)
  }
  function clear(s,d,r){
   const p=road.sample(s,d)
   for(let x=-24;x<=24;x+=24)for(let z=-24;z<=24;z+=24)
    for(const q of grid.get(cell(p.x+x,p.z+z))||[])
     if(Math.hypot(q.x-p.x,q.z-p.z)<r)return false
   return true
  }
  for(let s=310;s<road.raw-220;s+=340){
   const side=road.sample(s+55).k>0?-1:1
   if(![-40,-20,0,20,40].every(delta=>Math.abs(road.sample(s+delta).k)<.009&&clear(s+delta,side*30,23)))continue
   crowdZones.push(s)
  }
  // Main straight starting grid, boxes and pit-side equipment.
  for(let i=0;i<20;i++){
   const s=-7-7*i,d=i%2?3:-3
   box(s,d,.027,2.65,.018,.13,white)
   for(const side of [-1,1])box(s-.65,d+side*1.28,.026,.095,.016,1.3,white)
   box(s+.3,d,.027,1.2,.018,.07,'#ffd332')
  }
  for(let s=58;s<road.raw-180;s+=720){
   let t=s
   while(Math.abs(road.sample(t).k)>.003&&t<s+180)t+=10
   if(t>=s+180)continue
   for(const side of [-1,1]){
    box(t,side*(G(t,side)+1),3.8,1.1,7.6,1.45,coal)
    box(t,side*(G(t,side)+1),1.3,1.3,2.6,1.7,primary)
   }
   const wl=G(t,-1)+1,wr=G(t,1)+1,mid=(wr-wl)/2,span=wl+wr+1
   box(t,mid,7.55,span,2.4,1.6,coal)
   put(plane,s===58?sign:board,t-.83,mid,7.55,span,2.35,1)
   if(s===58){
    box(t,0,5.72,4.6,1.35,.5,'#0c0d10')
    for(let j=-2;j<=2;j++)for(let i=0;i<2;i++)box(t-.32,j*.83,5.42+i*.6,.42,.42,.15,i?'#5d1515':'#22ee79')
   }
  }
  for(let s=12;s<road.raw;s+=104){
   const side=rng()>.5?1:-1
   if(Math.abs(road.sample(s).k)>.022)continue
   for(let i=-1;i<=1;i++)banner(s+6*i,side*(W(s+6*i,side)+.6),6+rng(),side)
  }
  for(let s=180;s<road.raw-100;s+=180){
   const side=s%360?1:-1
   if(Math.abs(road.sample(s).k)>.009)continue
   put(plane,bands,s,side*(W(s,side)-.1),.65,12,1,1,white,-side*Math.PI/2)
  }
  if(theme.night)for(let s=20;s<road.raw;s+=29){const side=Math.round(s/29)%2?1:-1,d=side*(W(s,side)+2.4);box(s,d,8.5,.34,17,.34,'#59636c');box(s,d-side*.5,16.6,.5,1.5,5,'#2b3138');put(cube,lamp,s,d-side*.85,16.5,.12,1.2,4.6)}
  horizon(scene,road,theme,rng,air,day)
 }
 for(const [mat,{geo,items}] of batches){
  const batch=new T.InstancedMesh(geo,mat,items.length)
  items.forEach(([m,color],i)=>{
   batch.setMatrixAt(i,m)
   if(mat===solid)batch.setColorAt(i,new T.Color(color))
  })
  batch.receiveShadow=mat===solid
  batch.castShadow=mat===solid
  scene.add(batch)
 }
 return (now,s)=>{
  clock.value=now*.001
  const station=((s%road.raw)+road.raw)%road.raw
  let distance=Infinity
  for(const zone of crowdZones){
   const delta=Math.abs(zone-station)
   distance=Math.min(distance,delta,road.raw-delta)
  }
  return Math.max(0,1-distance/135)
 }
}

function horizon(scene,road,theme,rng,air,day){
 const points=[],colors=[],idx=[],xs=road.pts.map(p=>p.x),zs=road.pts.map(p=>p.z),mx=(Math.min(...xs)+Math.max(...xs))/2,mz=(Math.min(...zs)+Math.max(...zs))/2
 // Alrededor del centro del circuito y por detrás de todo lo que se ve de la ciudad.
 const R=Math.min(3800,Math.max(2250,Math.hypot(Math.max(...xs)-mx,Math.max(...zs)-mz)+1900))
 const [height,low,high]=theme.horizon,dim=theme.night?(theme.dusk?.3:.09):1
 for(let layer=0;layer<2;layer++){
  const r=R+layer*440
  for(let i=0;i<=360;i++){
   const a=i*Math.PI/180
   const h=height*R/2250*(.62+.22*Math.sin(5*a)+.1*Math.sin(13*a)+.06*Math.cos(39*a)+.065*rng())*(1+layer*.6)
   const k=points.length/3
   for(let j=0;j<4;j++){
    points.push(Math.sin(a)*r,j===0?-90:h*j/3,Math.cos(a)*r)
    const col=new T.Color(layer?'#8298aa':j<2?low:high).multiplyScalar(dim*.76+rng()*.32)
    // Perspectiva aérea: cada capa se acerca al color del aire, más cuanto más lejos y más abajo.
    if(air)col.multiplyScalar(day*.5).lerp(air,(layer?.62:.34)+(j===0?.3:j===1?.16:0)).multiplyScalar(1/day)
    colors.push(col.r,col.g,col.b)
    if(i&&j<3)idx.push(k+j-4,k+j,k+j+1,k+j-4,k+j+1,k+j-3)
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(idx)
 const m=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false})
 // Bosque y quebradas a lo lejos: manchas a tres escalas para que no sea un recorte liso.
 m.onBeforeCompile=s=>{s.vertexShader='varying vec3 vFar;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFar=position;')
  s.fragmentShader='varying vec3 vFar;float fh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}float fn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(fh(i),fh(i+vec2(1.,0.)),f.x),mix(fh(i+vec2(0.,1.)),fh(i+vec2(1.,1.)),f.x),f.y);}\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec2 q=vec2(atan(vFar.x,vFar.z)*2250.,vFar.y*1.7);float n=fn(q*.006)*.5+fn(q*.021+4.)*.3+fn(q*.085+9.)*.2;diffuseColor.rgb*=.74+.52*n;`)}
 const ring=new T.Mesh(g,m);ring.name='horizonte';ring.position.set(mx,0,mz);scene.add(ring)
}
