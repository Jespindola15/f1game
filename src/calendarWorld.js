import * as T from 'three'
import {canvas,random} from './art.js'
import {makeGround} from './world/surfaces.js'
import {tarmac,loose,slick} from './gfx/ground.js'
import {reflective} from './gfx/probe.js'
import {racingLine} from './ai.js'

export function calendarWorld(scene,road,venue,surfaces,theme,level=2){
 const n=road.pts.length
 const mat=(color,map=null)=>new T.MeshLambertMaterial({color,map,side:T.DoubleSide})
 const white=mat(0xf7f6ec),dark=mat(0x202638)
 const std=(m,o)=>{const t=new T.MeshStandardMaterial({color:m.color,map:m.map,side:T.DoubleSide,...o});return t}
 let steel=mat(0xffffff,canvas(512,128,c=>{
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
 steel.emissive.set(0xffffff);steel.emissiveMap=steel.map;steel.emissiveIntensity=.34
 steel.map.wrapS=T.RepeatWrapping;steel.map.anisotropy=8
 if(level>0){ // Chapa galvanizada: perfil en doble onda con normales y reflejo difuso del cielo.
  const face=canvas(256,128,c=>{const noise=random(43)
   for(let y=0;y<128;y++){const v=150+6*Math.sin(y*.4);c.fillStyle=`rgb(${v},${v+3},${v+6})`;c.fillRect(0,y,256,1)}
   for(let i=0;i<900;i++){c.fillStyle=noise()>.5?'rgba(255,255,255,.05)':'rgba(40,36,30,.07)';c.fillRect(noise()*256,noise()*128,2+noise()*26,1+noise()*2)}
   c.fillStyle='#4a4e55';c.fillRect(0,0,2,128);for(const y of [14,46,78,110])for(const x of [8,124]){c.fillStyle='#33363b';c.beginPath();c.arc(x,y,3,0,7);c.fill();c.fillStyle='#c9ccd0';c.beginPath();c.arc(x-.6,y-.8,2,0,7);c.fill()}})
  const fold=canvas(4,128,c=>{for(let y=0;y<128;y++){const t=Math.sin(y*Math.PI/16)*.62,n=Math.hypot(t,1);c.fillStyle=`rgb(128,${Math.round(127.5-127.5*t/n)},${Math.round(127.5+127.5/n)})`;c.fillRect(0,y,4,1)}})
  fold.colorSpace=T.NoColorSpace;for(const t of [face,fold]){t.wrapS=T.RepeatWrapping;t.anisotropy=8}
  steel=new T.MeshStandardMaterial({map:face,normalMap:fold,metalness:.55,roughness:.46,side:T.DoubleSide})
 }
 const pattern=theme.kerb
 // Piano: pintura nítida, dientes transversales, goma y descascarado.
 const kerb=mat(0xffffff,canvas(level>0?2048:512,level>0?256:64,(c,e)=>{const n=random(61),W=level>0?2048:512,H=level>0?256:64,k=W/2048
  pattern.forEach((color,i)=>{c.fillStyle=color;c.fillRect(Math.round(i*W/pattern.length),0,Math.ceil(W/pattern.length),H)})
  for(let x=0;x<W;x+=34*k){const g=c.createLinearGradient(x,0,x+34*k,0);g.addColorStop(0,'rgba(0,0,0,.17)');g.addColorStop(.22,'rgba(0,0,0,0)');g.addColorStop(.8,'rgba(255,255,255,.07)');g.addColorStop(1,'rgba(0,0,0,.10)');c.fillStyle=g;c.fillRect(x,0,34*k,H)}
  for(let i=0;i<1500;i++){const y=n()*H;c.fillStyle='rgba(24,22,22,'+(.02+.10*(1-y/H)*n())+')';c.fillRect(n()*W,y,(30+n()*260)*k,1+n()*2*k)}
  for(let i=0;i<420;i++){c.fillStyle='rgba(58,56,54,'+(.18+.4*n())+')';c.beginPath();c.ellipse(n()*W,n()*H,(1+n()*7)*k,(1+n()*3)*k,n()*3,0,7);c.fill()}
 }))
 kerb.map.wrapS=T.RepeatWrapping;kerb.map.anisotropy=16
 const gloss=level>0?slick(std(kerb,{roughness:.58})):kerb,line=level>0?slick(std(white,{roughness:.62,color:0xe9e8e0})):white
 if(level>1){const s=steel;s.onBeforeCompile=q=>reflective(q);s.customProgramCacheKey=()=>'chapa'}
 // Each strip samples the same station and lateral coordinates as physics.
 // left y right aceptan una función de s para seguir muros y bordes que cambian de distancia.
 function ribbon(material,left,right,h1=0,h2=h1,repeat=6,planar=false,runs=[[0,n]]){
  const vertices=[],uv=[],indices=[],L=typeof left==='function'?left:()=>left,R=typeof right==='function'?right:()=>right,same=h1!==h2&&Math.abs(L(0)-R(0))<1e-6,flip=same&&L(0)>0?-1:1
  for(const [start,count] of runs){const base=vertices.length/3
   for(let i=0;i<=count;i++){
    const s=(i+start)*road.ds;let q=0
    for(const [d,h] of [[L(s),h1],[R(s),h2]]){
     const p=road.sample(s,d)
     vertices.push(p.x,p.y+h,p.z)
     if(planar)uv.push(p.x/repeat,p.z/repeat);else uv.push(flip*(i+start)*road.ds/repeat,q++)
    }
    const k=base+i*2
    if(i<count)indices.push(k,k+1,k+2,k+2,k+1,k+3)
   }
  }
  if(!indices.length)return null
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals()
  const mesh=new T.Mesh(g,material)
  mesh.receiveShadow=true;scene.add(mesh);return mesh
 }
 // Tramos consecutivos donde se cumple una condición, por costado.
 const runs=(side,test,at=venue.width+3.2)=>{const out=[];for(let i=0;i<n;i++)if(test(road.sample((i+.5)*road.ds,side*at))){const l=out.at(-1);l&&l[0]+l[1]===i?l[1]++:out.push([i,1])}return out}
 const w=venue.width
 const way=ribbon(level>0?tarmac(new T.MeshStandardMaterial().copy(surfaces.asphalt),{lane:true,level}):surfaces.asphalt,-w,w,0,0,5.7,true)
 if(level>0){ // Cada vértice sabe dónde está respecto de la trazada y cuánto se frena ahí.
  const best=racingLine(road),lane=new Float32Array((n+1)*8)
  for(let i=0;i<=n;i++){const s=i*road.ds,brake=Math.min(1,Math.max(0,(best.v(s)-best.v(s+24))/9)),mid=best.d(s);for(let q=0;q<2;q++)lane.set([q?w:-w,s,mid,brake],i*8+q*4)}
  way.geometry.setAttribute('lane',new T.BufferAttribute(lane,4))
 }
 const ad=mat(0xffffff,canvas(1024,96,c=>{
  c.fillStyle='#141e30';c.fillRect(0,0,1024,96)
  c.fillStyle='white';c.font='italic 900 62px Arial';c.fillText('APEX',26,70)
  c.fillStyle='#ff6038';c.fillText(venue.name.toUpperCase(),360,70)
 }))
 ad.map.wrapS=T.RepeatWrapping
 // De noche la cartelería es de LED: emite luz y se ve reflejada en el auto.
 if(theme.night){ad.emissive.set(0xffffff);ad.emissiveMap=ad.map;ad.emissiveIntensity=theme.dusk?.5:1.1}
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
   if(road.pit&&road.pit.side===-Math.sign(p.k)&&road.pit.at(station-distance))continue // ahí pasa la calle de boxes
   const anchor=road.sample(station-distance,-Math.sign(p.k)*Math.min(w+2.8,road.sample(station-distance,-Math.sign(p.k)).wall-.6))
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
 if(!level)ribbon(groove,-2.1,2.1,.006,.006,32)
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
 const street=venue.verge==='street',sandy=/desert|dune/.test(theme.biome)
 const ground=(kind,tint='#fff')=>{const t=makeGround(kind);return [loose(new T.MeshStandardMaterial({map:t.map,normalMap:level>1?t.normal():null,color:tint,roughness:1,side:T.DoubleSide}),level),t.size]}
 const over=m=>{m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-2;return m}
 const [gravel,gsize]=ground('gravel',sandy?'#f0dfc0':'#fff'),paved=over(surfaces.asphalt.clone());over(gravel);paved.color.set(theme.night?'#c3c8d0':'#d9dcdd')
 const [verge,vsize]=street?[surfaces.asphalt.clone(),5.7]:sandy?ground('sand',theme.biome==='dune'?'#d6cf9d':'#fff'):[surfaces.grass,4.3]
 const [outer,osize]=theme.biome==='city'||street?ground('plaza','#c4c5bf'):[verge,vsize]
 if(street)verge.color.set('#cfd3d4')
 if(theme.biome==='green')verge.color.set('#cfdcbe')
 if(theme.biome==='dry'&&!street)verge.color.set('#dccb90')
 const paint=over(new T.MeshLambertMaterial({color:theme.paint||theme.colors[0],side:T.DoubleSide}))
 for(const side of [-1,1]){
  // La defensa pasa del borde exterior al muro de boxes en la entrada y en la salida. El tramo que
  // une los dos cruzaría la calle, así que se dibuja cada lado por separado y ese tramo se omite.
  const pit=road.pit,own=pit&&side===pit.side,sep=i=>!!pit.at(i*road.ds)?.sep,spans=test=>{const out=[];for(let i=0;i<n;i++)if(test(i)){const l=out.at(-1);l&&l[0]+l[1]===i?l[1]++:out.push([i,1])}return out}
  const clearOf=own?spans(i=>!sep(i)&&!sep(i+1)):[[0,n]],solid=own?spans(i=>sep(i)===sep(i+1)):[[0,n]]
  const W=s=>side*road.sample(s,side).wall,inset=k=>s=>side*(road.sample(s,side).wall-k),E=s=>{const p=road.sample(s,side);return side*(p.wall+p.reach)},K=side*(w+1.25)
  ribbon(line,side*(w-.18),side*w,.012)
  ribbon(gloss,side*w,K,.035,.015,6,false,runs(side,p=>p.surface==='kerb',w+.6))
  ribbon(verge,side*w,W,-.015,-.015,vsize,true)
  if(!street){
   ribbon(gravel,side*(w+2.9),inset(.3),.0,.02,gsize,true,runs(side,p=>p.surface==='gravel'))
   const R=runs(side,p=>p.surface==='runoff');ribbon(paved,K,inset(.15),.0,.0,5.7,true,R);if(venue.verge==='runoff')ribbon(paint,side*(w+1.3),s=>side*Math.min(w+2.9,road.sample(s,side).wall-.3),.012,.012,6,false,R)
  }
  ribbon(shade,inset(street?1.6:4),W,-.004,-.004,25.6,false,solid)
  ribbon(fencing,W,W,1.2,4.4,6.4,false,solid)
  {const r=ribbon(steel,W,W,0,1.15,6,false,clearOf);if(r)r.castShadow=true}
  ribbon(ad,inset(.04),inset(.04),.06,pit&&side===pit.side?.98:1.16,12,false,own?spans(i=>{const k=i>n/2?i-n:i;return k>=-55&&k<55&&sep(i)&&sep(i+1)}):[[-55,110]])
  ribbon(outer,W,E,-.04,street?-.34:-1.3,osize,true)
  ribbon(outer,E,E,street?-.34:-1.3,-9,osize)
  ribbon(dark,W,W,1.15,1.23,6,false,clearOf)
  // Detrás de la calle de boxes, fuera del edificio, sigue la baranda.
  if(pit&&side===pit.side){const O=s=>side*pit.out,b0=pit.boxes.at(-1).s-14,b1=pit.boxes[0].s+14;for(const [a,b] of [[pit.a,b0],[b1,pit.b]])if(b-a>6){const i0=Math.floor((a+road.raw)/road.ds),q=[[i0%n,Math.ceil((b+road.raw)/road.ds)-i0]];ribbon(steel,O,O,0,1.15,6,false,q);ribbon(fencing,O,O,1.2,4.4,6.4,false,q)}}
 }
 const stripe=mat(0xffffff,canvas(1024,128,c=>{
  for(let x=0;x<4;x++)for(let y=0;y<32;y++){
   c.fillStyle=(x+y)%2?'black':'white';c.fillRect(x*256,y*4,256,4)
  }
 }))
 ribbon(level>0?std(stripe,{roughness:.6}):stripe,-w,w,.016,.016,road.ds,false,[[0,1]])
}
