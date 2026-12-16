import {places} from './locations.js'
import * as T from 'three'
import {canvas,random} from './art.js'

// Reuse the original pit garages and grandstand. Convert their baked Suzuka
// elevation into a local height before projecting onto the new straight.
function buildings(scene,circuit,road){
 const garages=[1,18,44,60,61,62,63,64,145,211,255,273,274,275,276]
 const stands=[76,77,78,112,113,114,115,116,119,121,122,123,124,283,285,286,287,300,302,303]
 circuit.updateMatrixWorld(true)
 circuit.traverse(o=>{
  if(!o.isMesh)return
  const m=o.material.userData.sourceIndex,stand=stands.includes(m)
  if(!stand)return
  const g=o.geometry.clone().applyMatrix4(o.matrixWorld),pos=g.attributes.position
  for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),z=pos.getZ(i)
   const p=road.sample((z-460)*(stand?.34:.85),501.127-x)
   pos.setXYZ(i,p.x,p.y+pos.getY(i)+2.69+(z-400)*.033,p.z)
  }
  g.computeVertexNormals();g.computeBoundingSphere()
  const part=new T.Mesh(g,o.material)
  part.material.side=T.DoubleSide
  part.receiveShadow=true
  scene.add(part)
 })
}

export function calendarWorld(scene,road,venue,circuit,surfaces,canopy){
 buildings(scene,circuit,road)
 const n=road.pts.length
 const mat=(color,map=null)=>new T.MeshLambertMaterial({color,map,side:T.DoubleSide})
 const white=mat(0xf7f6ec),dark=mat(0x202638)
 const steel=mat(0xffffff,canvas(512,128,c=>{
  const noise=random(42)
  for(let y=0;y<128;y++){
   const tone=137+46*Math.sin(y*Math.PI/16)+19*Math.sin(y*Math.PI/8)-35*(y/128)**4
   c.fillStyle='rgb('+tone+','+(tone+6)+','+(tone+11)+')';c.fillRect(0,y,512,1)
  }
  for(let i=0;i<3000;i++){
   c.fillStyle='rgba(26,24,21,.09)';c.fillRect(noise()*512,noise()*128,noise()*8,1)
  }
  c.fillStyle='#444952';c.fillRect(0,0,2,128)
  for(const x of [6,20,260,504])for(let y=10;y<128;y+=32){
   c.fillStyle='#383b40';c.fillRect(x,y,4,5)
   c.fillStyle='#d8dadc';c.fillRect(x,y,4,2)
  }
 }))
 steel.map.wrapS=T.RepeatWrapping;steel.map.anisotropy=4
 const colors={monza:['#00864b','#fff','#df2333'],spielberg:['#db1d31','#fff'],silverstone:['#15171e','#fff']}
 const pattern=colors[venue.id]
 const kerb=mat(0xffffff,canvas(256,32,c=>pattern.forEach((color,i)=>{
  c.fillStyle=color;c.fillRect(i*256/pattern.length,0,Math.ceil(256/pattern.length),32)
 })))
 kerb.map.wrapS=T.RepeatWrapping
 // Each strip samples the same station and lateral coordinates as physics.
 function ribbon(material,left,right,h1=0,h2=h1,repeat=6,planar=false,start=0,count=n){
  const vertices=[],uv=[],indices=[]
  for(let i=0;i<=count;i++){
   const s=(i+start)*road.ds
   for(const [d,h] of [[left,h1],[right,h2]]){
    const p=road.sample(s,d)
    vertices.push(p.x,p.y+h,p.z)
    if(planar)uv.push(p.x/repeat,p.z/repeat)
    else uv.push((left===right&&left>0?-1:1)*i*road.ds/repeat,d===left&&h===h1?0:1)
   }
   const k=i*2
   if(i<count)indices.push(k,k+1,k+2,k+2,k+1,k+3)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals()
  const mesh=new T.Mesh(g,material)
  mesh.receiveShadow=true;scene.add(mesh)
 }
 const w=venue.width
 ribbon(surfaces.asphalt,-w,w,0,0,5.7,true)
 const ad=mat(0xffffff,canvas(1024,96,c=>{
  c.fillStyle='#141e30';c.fillRect(0,0,1024,96)
  c.fillStyle='white';c.font='italic 900 62px Arial';c.fillText('APEX  //',26,70)
  c.fillStyle='#ff6038';c.fillText(venue.name.toUpperCase(),360,70)
 }))
 ad.map.wrapS=T.RepeatWrapping
 // Distance boards mark the approach to a bend after a fast section.
 const boards=[150,100,50].map(distance=>[distance,mat(0xffffff,canvas(256,128,c=>{
  c.fillStyle='#fafafa';c.fillRect(0,0,256,128)
  c.fillStyle='#111724';c.font='900 104px Arial';c.textAlign='center';c.fillText(distance,128,101)
 }))])
 const panel=new T.PlaneGeometry(2.3,1.15)
 for(let i=0;i<n;i++){
  const p=road.pts[i]
  if(Math.abs(p.k)<.006||Math.abs(road.pts[(i+n-1)%n].k)>=.006)continue
  const station=i*road.ds
  if(Array.from({length:15},(_,j)=>Math.abs(road.sample(station-25-j*10).k)).some(k=>k>.005))continue
  for(const [distance,material] of boards){
   const anchor=road.sample(station-distance,-Math.sign(p.k)*(w+2.8))
   const board=new T.Mesh(panel,material)
   board.position.set(anchor.x,anchor.y+.58,anchor.z)
   board.rotation.y=-anchor.h
   scene.add(board)
  }
 }
 const rng=random(400)
 const fencing=mat(0xffffff,canvas(256,128,c=>{
  c.strokeStyle='#4c535b';c.lineWidth=.85
  for(let i=-128;i<384;i+=9){
   c.beginPath();c.moveTo(i,0);c.lineTo(i+128,128);c.moveTo(i,0);c.lineTo(i-128,128);c.stroke()
  }
  c.fillStyle='#50545a';c.fillRect(0,0,4,128)
  for(const y of [0,48,124])c.fillRect(0,y,256,2)
 }))
 fencing.map.wrapS=T.RepeatWrapping;fencing.transparent=true;fencing.depthWrite=false
 const groove=mat(0xffffff,canvas(1024,256,c=>{
  for(let i=0;i<3800;i++){
   const y=rng()*256,x=rng()*1024
   const alpha=.025+.13*Math.exp(-(((y-77)/24)**2))+.13*Math.exp(-(((y-179)/24)**2))
   c.fillStyle='rgba(20,17,18,'+alpha*Math.sin(y*Math.PI/256)+')'
   c.fillRect(x,y,rng()*220,1)
  }
 }))
 groove.map.wrapS=T.RepeatWrapping;groove.transparent=true;groove.depthWrite=false;groove.opacity=.48
 ribbon(groove,-2.1,2.1,.006,.006,32)
 const shade=mat(0xffffff,canvas(1024,128,c=>{
  const shadow=c.createLinearGradient(0,0,0,128)
  shadow.addColorStop(0,'rgba(10,18,22,.72)');shadow.addColorStop(1,'rgba(10,18,22,0)')
  c.fillStyle=shadow;c.fillRect(0,0,1024,128)
  c.fillStyle='rgba(8,15,19,.22)'
  for(let x=0;x<=1024;x+=256){
   c.beginPath();c.moveTo(x,0);c.lineTo(x+60,105);c.lineTo(x+68,105);c.lineTo(x+8,0);c.fill()
  }
 }))
 shade.transparent=true;shade.depthWrite=false;shade.map.wrapS=T.RepeatWrapping
 const treeSpots=[]
 // Test the whole route, including the return leg of tight switchbacks.
 function plant(p,h){
  const radius=w+.46*h+1
  if(!road.pts.some(q=>(p.x-q.x)**2+(p.z-q.z)**2<radius*radius))treeSpots.push([p,h])
 }
 for(const side of [-1,1]){
  ribbon(white,side*(w-.18),side*w,.012)
  ribbon(kerb,side*w,side*(w+1.25),.035,.015)
  ribbon(surfaces.grass,side*(w+1.25),side*16,-.015,-.015,4.3,true)
  ribbon(shade,side*12,side*16,-.006,-.006,25.6)
  if(side<0)ribbon(fencing,-16,-16,1.2,4.4,6.4)
  else{
   ribbon(fencing,16,16,1.2,4.4,6.4,false,61,n-122)
   ribbon(surfaces.asphalt,16,25,.006,.006,5.7,true,-60,120)
   ribbon(surfaces.asphalt,16,24,.006,.006,5.7,true,60,48)
   if(venue.id==='silverstone')ribbon(surfaces.asphalt,16,29,.006,.006,5.7,true,1488,108)
  }
  ribbon(steel,side*16,side*16,0,1.15)
  ribbon(ad,side*15.96,side*15.96,.06,1.16,12,false,-55,110)
  ribbon(surfaces.grass,side*16,side*34,-.04,-1.3,4.3,true)
  ribbon(dark,side*16,side*16,1.15,1.23)
  for(let i=65;i<n-79;i+=2){
   const s=i*road.ds,zones=places[venue.id]
   if(zones.stands.some(t=>Math.abs(t-s)<50)||zones.screens.some(t=>Math.abs(t-s)<30)||
      zones.posts.some(t=>Math.abs(t-s)<32)||zones.bridge.some(t=>Math.abs(t-s)<15))continue
   if(side>0&&(s<223||venue.id==='spielberg'&&s<725||venue.id==='silverstone'&&((s>2910&&s<3240)||(s>1550&&s<1900))))continue
   const rand=Math.abs(Math.sin(i*43.42+side)*100)%1
   if(rand>venue.trees+.19)continue
   const p=road.sample(i*road.ds,side*(20+rand*9))
   if(Math.abs(p.k)>.035)continue
   plant(p,8+rng()*10)
   if(venue.id==="monza"||rng()<venue.trees)plant(road.sample(i*road.ds+2,side*(32+rng()*6)),14+rng()*10)
  }
 }
 const trees=new T.InstancedMesh(new T.PlaneGeometry(1,1),canopy,treeSpots.length*2)
 const tmp=new T.Object3D()
 treeSpots.forEach(([p,h],i)=>{
  tmp.position.set(p.x,p.y+h/2-1.5,p.z);tmp.scale.set(h,h,1)
  for(let j=0;j<2;j++){
   tmp.rotation.y=-p.h+j*Math.PI/2+.6;tmp.updateMatrix();trees.setMatrixAt(2*i+j,tmp.matrix)
  }
 })
 scene.add(trees)
 const floor=new T.Mesh(new T.PlaneGeometry(8000,8000),mat(0x60803c))
 floor.rotation.x=-Math.PI/2;floor.position.y=Math.min(...road.pts.map(p=>p.y))-3;scene.add(floor)
 const stripe=mat(0xffffff,canvas(1024,128,c=>{
  for(let x=0;x<4;x++)for(let y=0;y<32;y++){
   c.fillStyle=(x+y)%2?'black':'white';c.fillRect(x*256,y*4,256,4)
  }
 }))
 ribbon(stripe,-w,w,.016,.016,road.ds,false,0,1)
}
