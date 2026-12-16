import * as T from 'three'
import {canvas} from './art.js'

// Fit the named display surface of the imported screen, which has no UVs.
export function bindDisplay(model,texture){
 model.traverse(o=>{
  if(!o.isMesh||o.material.name!=='screen')return
  const g=o.geometry,positions=g.attributes.position,uv=[]
  g.computeBoundingBox()
  const box=g.boundingBox,size=box.getSize(new T.Vector3())
  for(let i=0;i<positions.count;i++)uv.push((positions.getX(i)-box.min.x)/size.x,(positions.getY(i)-box.min.y)/size.y)
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  o.material.dispose()
  o.material=new T.MeshBasicMaterial({map:texture,toneMapped:false,side:T.DoubleSide})
 })
}
export function scoreboard(v){
 const texture=canvas(512,256,()=>{})
 let prev=-1
 function paint(s,speed,time){
  if(time-prev<.25)return
  prev=time
  const c=texture.image.getContext('2d')
  c.fillStyle='#070e25';c.fillRect(0,0,512,256)
  c.fillStyle='#db1724';c.fillRect(0,0,512,62)
  c.fillStyle='white';c.font='italic 900 39px Arial';c.fillText('APEX   /   '+v.name.toUpperCase(),16,45,480)
  c.font='900 118px Arial';c.fillText(Math.round(speed*3.6),20,179)
  c.font='bold 45px Arial';c.fillText('KM/H',290,171)
  c.fillStyle='#8beedc';c.font='bold 30px Arial';c.fillText('RB22     •     '+Math.round(s)+' M',24,234)
  texture.needsUpdate=true
 }
 return {texture,paint}
}
export function landmarks(scene,road,v){
 // Folded roof spanning the pit bays between Club and Abbey, on the second straight.
 if(v.id==='silverstone'){
  const vertices=[],index=[]
  const knots=[[3014,10.6],[3040,14],[3064,11],[3100,15.6],[3120,12],[3158,22]]
  for(const [s,y] of knots){
   for(const [d,h] of [[23,y],[38,y+.48],[45,10.5],[45,10.1],[38,y-.24],[23,y-.82]]){
    const p=road.sample(s,d)
    vertices.push(p.x,p.y+h,p.z)
   }
   const start=vertices.length/3-6
   if(start)for(let i=0;i<6;i++){
    const a=start+i,b=start+(i+1)%6
    index.push(a-6,b-6,b,a-6,b,a)
   }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(index)
  const surface=g.toNonIndexed();surface.computeVertexNormals()
  const roof=new T.Mesh(surface,new T.MeshStandardMaterial({color:0x9ba6af,roughness:.43,metalness:.54,side:T.DoubleSide}))
  scene.add(roof)
 }
 if(v.id==='spielberg'){
  // Original cut steel profile, inspired by the sculpture on the infield hill.
  const bull=new T.Shape()
  const outline=[[-7,0],[-6,1],[-4,1.2],[-2,3],[1,3.4],[3,3],[5,4.2],[6.5,5],[6,4],[4,2.3],[4.5,.1],[6,-2],[5.3,-2.2],[3,0],[2.7,1.1],[1,.3],[-1,.2],[-2,-.8],[-3,-2.5],[-3.7,-2.4],[-3.6,-.6],[-5,-1.4],[-5.5,-1.1],[-5,.3],[-6,-.4],[-7.2,-.9],[-8,.5]]
  bull.moveTo(...outline[0]);for(const xy of outline.slice(1))bull.lineTo(...xy)
  bull.closePath()
  const geo=new T.ExtrudeGeometry(bull,{depth:1.1,bevelSize:.18,bevelThickness:.14,bevelSegments:2})
  const statue=new T.Mesh(geo,new T.MeshStandardMaterial({color:0x655449,metalness:.71,roughness:.5}))
  const p=road.sample(600,54)
  const bank=[],triangles=[]
  for(let i=0;i<=44;i++)for(let j=0;j<=18;j++){
   const station=490+i*5,d=16+5*j,pt=road.sample(station,d)
   const lift=Math.sin(j*Math.PI/18)**1.1
   const ridge=6*Math.sin(i*Math.PI/44)*lift
   bank.push(pt.x,pt.y-.3+ridge-(j>11?(j-11)**2*1.7:0),pt.z)
   const k=i*19+j
   if(i&&j)triangles.push(k-20,k-19,k,k-20,k,k-1)
  }
  const slope=new T.BufferGeometry()
  slope.setAttribute('position',new T.Float32BufferAttribute(bank,3));slope.setIndex(triangles);slope.computeVertexNormals()
  scene.add(new T.Mesh(slope,new T.MeshLambertMaterial({color:0x70a342,side:T.DoubleSide})))
  statue.position.set(p.x,p.y+12,p.z);statue.rotation.y=-p.h-.56;statue.scale.setScalar(3.7)
  scene.add(statue)
  const arch=new T.Shape()
  arch.absarc(0,0,13.1,0,Math.PI*2)
  const hole=new T.Path();hole.absarc(0,0,11.9,0,Math.PI*2,true);arch.holes.push(hole)
  const ring=new T.Mesh(new T.ExtrudeGeometry(arch,{depth:.65,bevelEnabled:false,curveSegments:56}),new T.MeshStandardMaterial({color:0xb5bfc2,metalness:.56}))
  ring.position.copy(statue.position);ring.rotation.copy(statue.rotation);scene.add(ring)
 }
}
