import * as T from 'three'
import {vec,mesh,box,rod,group,canvas,label,material} from './art.js'
// Local -Z is forward. Hubs stay in chassis space. Positive rack turns right.
export function createCar(scene){
 const root=group(scene,'Apex 02'),body=group(root,'Monocoque')
 const paint=new T.MeshPhysicalMaterial({color:0xd52313,roughness:.23,metalness:.46,clearcoat:1,clearcoatRoughness:.18})
 const black=material(0x141722,.37,.48),carbon=material(0x101216,.49,.26),gold=material(0xfbb536,.29,.38),rim=material(0x383942,.27,.76),rubber=material(0x1a1b20,.77),white=material(0xf4f4ef)
 const axle=[],arms=[]
 // Tapered, rounded superellipse sections [z, half width, centre height, half height].
 function shell(parent,mat,rows,x=0){
   const pts=[],idx=[],n=32,f=v=>Math.sign(v)*Math.pow(Math.abs(v),.68)
   rows.forEach(([z,w,h,r],j)=>{
    for(let i=0;i<n;i++){
     const a=i*2*Math.PI/n;pts.push(x+w*f(Math.cos(a)),h+r*f(Math.sin(a)),z)
     if(j){let k=j*n+i,b=j*n+(i+1)%n;idx.push(k-n,b-n,k,k,b-n,b)}
    }
   })
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setIndex(idx);g.computeVertexNormals();return mesh(parent,g,mat)
 }
 shell(body,paint,[[-2.73,.025,.234,.035],[-2.66,.104,.25,.074],[-2.2,.135,.346,.104],[-1.45,.192,.454,.151],[-.87,.265,.47,.226],[-.53,.35,.422,.319],[-.43,.345,.376,.31],[.9,.294,.343,.26],[1.83,.17,.257,.196],[2,.11,.24,.12]])
 shell(body,black,[[.38,.32,.61,.29],[.58,.34,.64,.38],[.9,.288,.64,.315],[1.66,.11,.51,.16],[1.99,.07,.49,.08]])
 shell(body,paint,[[.45,.112,1.043,.11],[.55,.143,1.04,.151],[.82,.102,1,.12],[1.72,.02,.78,.035]])
 box(body,carbon,0,.108,.56,1.62,.05,2.74)
 const brand=new T.MeshBasicMaterial({map:label('A P E X   /   02','#10121a','#ffffff')})
 const stripe=mesh(body,new T.PlaneGeometry(.23,.42),new T.MeshBasicMaterial({map:label('02','#d32417','#ffffff',256,256)}),0,.603,-1.38);stripe.rotation.x=-1.48
 for(const side of [-1,1]){
   shell(body,paint,[[-.57,.047,.475,.19],[-.4,.084,.459,.293],[.25,.09,.455,.315],[.63,.131,.45,.298],[1.15,.05,.36,.2]],side*.341)
   shell(body,paint,[[-.34,.23,.48,.09],[-.26,.297,.461,.168],[.15,.316,.439,.23],[.81,.247,.313,.164],[1.44,.103,.217,.103]],side*.558)
   box(body,carbon,side*.586,.464,-.346,.4,.114,.04)
   rod(body,carbon,[side*.3,.654,-.525],[side*.66,.715,-.64],.018)
   box(body,paint,side*.668,.728,-.65,.21,.089,.096)
   box(body,rim,side*.668,.728,-.6,.184,.066,.008)
   box(body,carbon,side*.916,.198,-2.43,.031,.253,.496)
   box(body,black,side*.565,.696,1.997,.032,.605,.504)
   rod(body,black,[side*.13,.252,1.73],[side*.13,.855,1.93],.035)
 }
 for(let i=0;i<4;i++){
   const o=box(body,i===3?paint:carbon,0,.114+i*.046,-2.66+i*.129,1.84,.037,.158);o.rotation.x=-.19
 }
 box(body,carbon,0,.795,1.95,1.14,.067,.373)
 const drs=group(body,'DRS',0,.944,2.116)
 box(drs,paint,0,0,-.076,1.11,.105,.171)
 mesh(drs,new T.PlaneGeometry(1.033,.1),brand,0,0,.012)
 const halo=group(body,'Halo')
 const arc=[[-.318,.723,.42],[-.345,.934,.2],[-.305,.979,-.274],[-.2,.969,-.53],[0,.957,-.61],[.2,.969,-.53],[.305,.979,-.274],[.345,.934,.2],[.318,.723,.42]]
 mesh(halo,new T.TubeGeometry(new T.CatmullRomCurve3(arc.map(a=>vec(...a))),64,.03,12),black)
 rod(halo,black,[0,.716,-.66],[0,.963,-.611],.018)
 const dashboard=group(body,'Steering',0,.771,-.326);dashboard.rotation.x=-.25
 box(dashboard,black,0,0,0,.274,.15,.052)
 for(const side of [-1,1]){
   rod(dashboard,carbon,[side*.146,-.075,0],[side*.146,.078,0],.028)
   for(let i=0;i<3;i++)mesh(dashboard,new T.SphereGeometry(.011,10,8),[gold,paint,white][i],side*.111,.046-i*.043,.028)
 }
 const display=canvas(384,256,()=>{});display.generateMipmaps=false;display.minFilter=T.LinearFilter
 mesh(dashboard,new T.PlaneGeometry(.182,.122),new T.MeshBasicMaterial({map:display,toneMapped:false}),0,0,.028)
 const ctx=display.image.getContext('2d')
 const sideMap=canvas(512,512,(c)=>{
  c.translate(256,256);c.fillStyle='#191a20';c.fillRect(-256,-256,512,512)
  for(const r of [181,224,233]){c.strokeStyle=r===224?'#fbbc30':'#34353a';c.lineWidth=r===224?7:3;c.beginPath();c.arc(0,0,r,0,7);c.stroke()}
  c.font='italic 900 27px Arial';c.textAlign='center';c.fillStyle='#ffce49'
  for(let i=0;i<2;i++){c.fillText('APEX   //   SOFT',0,-190);c.rotate(Math.PI)}
 })
 const wall=new T.MeshStandardMaterial({map:sideMap,roughness:.68,side:T.DoubleSide})
 const treadShape=[[-.5,.235],[-.5,.312],[-.475,.34],[-.417,.353],[-.35,.355],[.35,.355],[.417,.353],[.475,.34],[.5,.312],[.5,.235]]
 for(let i=0;i<4;i++){
  const side=i%2?1:-1,z=i<2?-1.86:1.66,width=i<2?.302:.398
  const hub=group(root,['FL','FR','RL','RR'][i],side*.81,.355,z)
  const rack=group(hub,'Rack'),spin=group(rack,'Axle')
  const tire=mesh(spin,new T.LatheGeometry(treadShape.map(([x,r])=>new T.Vector2(r,x*width)),64),rubber)
  tire.rotation.z=Math.PI/2
  const disc=mesh(spin,new T.CylinderGeometry(.24,.24,width+.002,48),rim);disc.rotation.z=Math.PI/2
  for(const face of [-1,1]){
   const sidewall=mesh(spin,new T.RingGeometry(.236,.321,64),wall,face*(width/2+.002),0,0)
   sidewall.rotation.y=face*Math.PI/2
   const uv=sidewall.geometry.attributes.uv
   for(let j=0;j<uv.count;j++)uv.setXY(j,(uv.getX(j)-.5)/.355+.5,(uv.getY(j)-.5)/.355+.5)
   const cover=mesh(spin,new T.CylinderGeometry(.219,.219,.01,48),carbon,face*(width/2+.005),0,0);cover.rotation.z=Math.PI/2
   const nut=mesh(spin,new T.CylinderGeometry(.057,.057,.022,8),gold,face*(width/2+.01),0,0);nut.rotation.z=Math.PI/2
  }
  for(const h of [.23,.472])for(const shift of [-.35,.49]){
    const a=vec(side*.17,h+.082,z+shift),b=vec(side*.735,h,z)
    const arm=rod(root,black,a.toArray(),b.toArray(),.021)
    arms.push({arm,a,b,i})
  }
  axle.push({hub,rack,spin})
 }
 const shadow=canvas(128,128,c=>{const g=c.createRadialGradient(64,64,8,64,64,63);g.addColorStop(0,'#000b');g.addColorStop(1,'#0000');c.fillStyle=g;c.fillRect(0,0,128,128)})
 const ao=mesh(root,new T.PlaneGeometry(2.65,5.9),new T.MeshBasicMaterial({map:shadow,transparent:true,depthWrite:false}),0,.024,0)
 ao.castShadow=false;ao.rotation.x=-Math.PI/2
 const axis=vec(0,1,0),end=vec(),dir=vec()
 let last=''
 function animate(c){
  dashboard.rotation.z=-Math.atan(c.steer*7)*1.4
  drs.rotation.x=c.drs?.63:0
  body.rotation.x=-c.ax*.00082;body.rotation.z=c.ay*.0009
  for(let i=0;i<4;i++){
   const w=c.wheels[i],{hub,rack,spin}=axle[i]
   hub.position.y=.355+w.travel
   rack.rotation.y=-w.angle
   spin.rotation.x=-w.spin
  }
  for(const {arm,a,b,i} of arms){
    end.copy(b);end.y+=c.wheels[i].travel;dir.subVectors(end,a)
    arm.position.lerpVectors(a,end,.5);arm.scale.y=dir.length()/a.distanceTo(b);arm.quaternion.setFromUnitVectors(axis,dir.normalize())
  }
  const km=Math.round(c.u*3.6),rpm=Math.round(c.rpm/100),key=[km,c.gear,rpm].join()
  if(key===last)return
  last=key;ctx.fillStyle='#050910';ctx.fillRect(0,0,384,256)
  for(let i=0;i<14;i++){ctx.fillStyle=i>rpm/10?'#262934':i<6?'#54ec92':i<11?'#ff3b21':'#58bdff';ctx.fillRect(9+26*i,9,21,18)}
  ctx.fillStyle='white';ctx.font='bold 168px Arial';ctx.fillText(c.gear,14,193);ctx.font='bold 82px Arial';ctx.fillText(km,143,145)
  ctx.fillStyle='#6ffad6';ctx.font='bold 32px Arial';ctx.fillText(rpm*100+' RPM',143,203);display.needsUpdate=true
 }
 return {root,axle,dashboard,animate}
}
