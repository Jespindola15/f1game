import {coverage} from './airshow.js'
import * as T from 'three'
import {canvas,random,label} from './art.js'

const themes={
 monza:['#bd121c','#fbebdc','MONZA','ITALIA'],
 silverstone:['#092655','#ff7732','SILVERSTONE','GREAT BRITAIN'],
 spielberg:['#153576','#f43536','SPIELBERG','AUSTRIA'],
 suzuka:['#d21e37','#fff','SUZUKA','JAPAN']
}
function flag(id){
 return canvas(384,240,c=>{
  c.fillStyle='white';c.fillRect(0,0,384,240)
  if(id==='monza'){
   c.fillStyle='#008951';c.fillRect(0,0,128,240)
   c.fillStyle='#df2337';c.fillRect(256,0,128,240)
  }else if(id==='spielberg'){
   c.fillStyle='#ed1635';c.fillRect(0,0,384,80);c.fillRect(0,160,384,80)
  }else if(id==='silverstone'){
   c.fillStyle='#132d69';c.fillRect(0,0,384,240)
   for(const [color,w] of [['white',42],['#e22135',16]]){
    c.strokeStyle=color;c.lineWidth=w;c.beginPath()
    c.moveTo(0,0);c.lineTo(384,240);c.moveTo(384,0);c.lineTo(0,240);c.stroke()
   }
   for(const [color,w] of [['white',77],['#e22135',45]]){
    c.fillStyle=color;c.fillRect(192-w/2,0,w,240);c.fillRect(0,120-w/2,384,w)
   }
  }else{
   c.fillStyle='#c90b35';c.beginPath();c.arc(192,120,72,0,7);c.fill()
  }
 })
}
function spectators(rng,colors){
 return canvas(1024,256,c=>{
  const face=['#dea37c','#bc8257','#774834','#f3c4a4']
  const dot=(x,y,r,color)=>{c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,7);c.fill()}
  for(let row=0;row<7;row++){
   const y=35+row*32
   c.fillStyle='#23262d';c.fillRect(0,y+6,1024,36)
   for(let i=0;i<46;i++){
    const x=i*22+6+rng()*8,h=y+rng()*10
    if(rng()<.04)continue
    const skin=face[Math.floor(rng()*4)],shirt=colors[Math.floor(rng()*colors.length)]
    for(const side of [-1,1]){
     const hand=h+(rng()<.22?-19:20)
     c.lineWidth=4;c.strokeStyle=skin;c.beginPath();c.moveTo(x+side*7,h+11);c.lineTo(x+side*13,hand);c.stroke()
    }
    dot(x,h+11,10,shirt);c.fillRect(x-9,h+10,18,17)
    dot(x,h,6,skin);dot(x,h-4,6,rng()<.6?shirt:'#37251e')
    if(rng()<.55){c.fillStyle='#141923';c.fillRect(x-5,h-1,10,2)}
   }
  }
 })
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
export function raceDay(scene,road,v,quality){
 const rng=random(313+v.id.length),clock={value:0},theme=themes[v.id]
 const [primary,accent,title,country]=theme
 const cube=new T.BoxGeometry(),plane=new T.PlaneGeometry(),fabric=new T.PlaneGeometry(1,1,12,4)
 const solid=new T.MeshLambertMaterial(),basic=map=>new T.MeshBasicMaterial({map,side:T.DoubleSide})
 const national=cloth(flag(v.id),clock),fans=basic(spectators(rng,[primary,primary,accent,'#fff','#ed302a','#151d2b','#ece9db','#2074b3']))
 fans.alphaTest=.45
 const sign=basic(label('APEX   //   '+title,primary,'white',1536,144))
 const board=basic(label(country+'    /    APEX  02','#142038','#fafafa'))
 const bands=basic(label('APEX  //     '+title+'     •     APEX  //',primary,'white',1536,96))
 const batches=new Map(),obj=new T.Object3D()
 const steel='#75818a',coal='#192330',white='#eef0ea'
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
 function audience(s,side,d,base){
  for(let j=0;j<3;j++){
   const angle=side>0?-Math.PI/2:Math.PI/2
   put(plane,fans,s,side*(d+j*3),base+j*1.55,19.9,3.55,1,white,angle,-.67)
  }
 }
 const crowdZones=[]
 const flight=quality?coverage(scene,road):null
 // The existing grandstand is on the outside of the main straight.
 for(let s=-60;s<=100;s+=20){
  audience(s,-1,23,3.2)
  banner(s,-18,8.3+rng()*2,-1)
  if(v.file)banner(s,18,7.4,1)
 }
 crowdZones.push(0)
 if(!v.file){
  for(let s=125;s<440;s+=24){
   audience(s,-1,23,3.2);banner(s,-18,8,-1)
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
   for(let i=-2;i<=2;i++){
    const t=s+i*20
    box(t,side*26,1.25,12,3,20.1,coal)
    box(t,side*31,4.5,.32,10,20.2,steel)
    box(t,side*26,9.4,14,.4,20.2,white)
    box(t,side*19,9.24,.4,.62,20.2,primary)
    box(t,side*20,4.7,.14,9.4,.14,steel)
    audience(t,side,21,3.2)
    banner(t,side*30,12.2,side)
   }
  }
  // Main straight starting grid, boxes and pit-side equipment.
  for(let i=0;i<20;i++){
   const s=-7-7*i,d=i%2?3:-3
   box(s,d,.027,2.65,.018,.13,white)
   for(const side of [-1,1])box(s-.65,d+side*1.28,.026,.095,.016,1.3,white)
   box(s+.3,d,.027,1.2,.018,.07,'#ffd332')
  }
  for(let s=-84;s<104;s+=8){
   box(s,19,1.3,3,2.6,6,coal)
   box(s,19,2.75,3.7,.34,6.5,primary)
   box(s,17.45,1.9,.1,.83,5.9,'#537389')
   box(s,18,3.5,.08,2,.08,steel)
  }
  for(let s=58;s<road.raw-180;s+=720){
   let t=s
   while(Math.abs(road.sample(t).k)>.003&&t<s+180)t+=10
   if(t>=s+180)continue
   for(const side of [-1,1]){
    box(t,side*14.5,3.8,1.1,7.6,1.45,coal)
    box(t,side*14.5,1.3,1.3,2.6,1.7,primary)
   }
   box(t,0,7.55,30,2.4,1.6,coal)
   put(plane,s===58?sign:board,t-.83,0,7.55,30,2.35,1)
   if(s===58){
    box(t,0,5.72,4.6,1.35,.5,'#0c0d10')
    for(let j=-2;j<=2;j++)for(let i=0;i<2;i++)box(t-.32,j*.83,5.42+i*.6,.42,.42,.15,i?'#5d1515':'#22ee79')
   }
  }
  for(let s=12;s<road.raw;s+=104){
   const side=rng()>.5?1:-1
   if(Math.abs(road.sample(s).k)>.022)continue
   for(let i=-1;i<=1;i++)banner(s+6*i,side*16.6,6+rng(),side)
   if(s<150||s>road.raw-150)continue
   box(s,side*18,1,3,2,4.2,white)
   box(s,side*18,2.9,3,1.8,4.2,'#344959')
   box(s,side*18,3.95,3.8,.37,5,'#fd5224')
   for(let i=0;i<2;i++){
    const t=s-1+i*1.6
    box(t,side*16.3,1.56,.44,.84,.56,'#ff520b')
    box(t,side*16.3,1.69,.47,.12,.59,white)
    box(t,side*16.3,2.17,.32,.38,.34,white)
    box(t,side*16.1,2.15,.06,.14,.3,coal)
   }
  }
  for(let s=180;s<road.raw-100;s+=180){
   const side=s%360?1:-1
   if(Math.abs(road.sample(s).k)>.009)continue
   put(plane,bands,s,side*15.5,.65,15,1,1,white,-side*Math.PI/2)
  }
  horizon(scene,road,v,rng)
 }
 for(const [mat,{geo,items}] of batches){
  const batch=new T.InstancedMesh(geo,mat,items.length)
  items.forEach(([m,color],i)=>{
   batch.setMatrixAt(i,m)
   if(mat===solid)batch.setColorAt(i,new T.Color(color))
  })
  batch.receiveShadow=mat===solid
  batch.castShadow=quality===2&&mat===solid
  scene.add(batch)
 }
 return (now,s)=>{
  flight?.(now)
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

function horizon(scene,road,v,rng){
 const points=[],colors=[],idx=[]
 const tall=v.id==='spielberg',height=tall?530:v.id==='monza'?140:62
 for(let layer=0;layer<2;layer++){
  const r=2250+layer*440
  for(let i=0;i<=360;i++){
   const a=i*Math.PI/180
   const h=height*(.62+.22*Math.sin(5*a)+.1*Math.sin(13*a)+.06*Math.cos(39*a)+.065*rng())*(1+layer*.6)
   const k=points.length/3
   for(let j=0;j<4;j++){
    points.push(Math.sin(a)*r,j===0?-90:h*j/3,Math.cos(a)*r)
    const col=new T.Color(layer?'#8298aa':j<2?'#557049':'#384e44').multiplyScalar(.76+rng()*.32)
    colors.push(col.r,col.g,col.b)
    if(i&&j<3)idx.push(k+j-4,k+j,k+j+1,k+j-4,k+j+1,k+j-3)
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(points,3))
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(idx)
 scene.add(new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false})))
}
