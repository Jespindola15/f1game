import * as T from 'three'
import {canvas,random,label} from '../art.js'
import {createField} from './field.js'
import {createPeople} from './people.js'
import {meshGround} from './terrain.js'
import {stand,seat,ROWS,tecpro,banking,wing,steelArch,helipad,painted,pits,PITS,strip} from './icons.js'

const THEMES={
 monza:{trees:['plane_tree','oak_tall','broadleaf','oak'],under:['hazelnut','shrub_b'],density:1,flowers:['dandelion'],seats:['#b9121b','#d9dde0'],accent:'#c01722',tecpro:'#c8161d',tents:'#f4f4f1'},
 spielberg:{trees:['spruce','fir','pine','scots_pine'],under:['hazelnut','fern'],density:.8,flowers:['dandelion','celandine'],seats:['#18306b','#d9dde0'],accent:'#16264f',tecpro:'#1b3a86',tents:'#eef1f5'},
 silverstone:{trees:['oak','broadleaf','oak_tall'],under:['hazelnut','nettle'],density:.22,flowers:['dandelion','celandine'],seats:['#1d3f7c','#e9ebee'],accent:'#12264f',tecpro:'#14428e',tents:'#ffffff'},
 suzuka:{trees:['sakura','sakura_weeping','japanese_maple','pine','bamboo'],under:['hazelnut','fern'],density:.5,flowers:['gazania','celandine'],seats:['#c9182b','#eceff1'],accent:'#c9182b',tecpro:'#c9182b',tents:'#fbfbf8'},
}
const TEAMS=['#15306f','#c41420','#0c8d80','#e9760f','#0c5b48','#1c68c8','#12357d','#23272c','#d8dce0','#74b9e2']

export async function dressWorld({scene,road,venue,circuit,quality,assets,land,surfaces}){
 const theme=THEMES[venue.id],rnd=random(venue.id.length*977+5),[trees,crowd]=await Promise.all([assets.sheet('trees'),assets.sheet('crowd')])
 const field=createField(scene,assets,quality,trees),people=createPeople(scene,assets,quality,crowd),mesh=land?null:meshGround(circuit,road),taken=[],fans=[],raw=road.raw
 const thin=[.45,.8,1][quality],pick=a=>a[Math.floor(rnd()*a.length)],between=(a,b)=>a+(b-a)*rnd()
 // Distancia real a cualquier tramo del circuito, no sólo al más cercano en s.
 const grid=new Map(),cell=(x,z)=>Math.floor(x/30)+','+Math.floor(z/30)
 for(const p of road.pts){const k=cell(p.x,p.z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p)}
 const clear=(x,z,r)=>{const n=Math.ceil(r/30);for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)for(const q of grid.get(cell(x+i*30,z+j*30))||[])if((q.x-x)**2+(q.z-z)**2<r*r)return false;return true}
 const room=(x,z,r)=>!taken.some(t=>(t[0]-x)**2+(t[1]-z)**2<(t[2]+r)**2)
 function at(s,d){
  const p=road.sample(s,d),a=Math.abs(d),base=road.sample(s).y
  let y=p.y
  if(land)y=a<=16?p.y-.01:a<34?p.y-.04-(a-16)*.07:land.height(p.x,p.z)
  else{const h=mesh.height(p.x,p.z,p.y);y=h??(a<24.5?p.y:null)}
  return {x:p.x,z:p.z,y,h:p.h,k:p.k,base,wall:p.wall}
 }
 const facing=(p,side,f)=>f==='in'?Math.atan2(-Math.cos(p.h)*side,-Math.sin(p.h)*side):f==='out'?Math.atan2(Math.cos(p.h)*side,Math.sin(p.h)*side):f==='fwd'?Math.PI-p.h:f==='back'?-p.h:f
 function put(name,s,d,f='in',{k=1,c=null,r=0,lift=0,jitter=0,force=false}={}){
  const p=at(s,d);if(p.y===null)return null
  if(r&&!force&&(!clear(p.x,p.z,r+13)||!room(p.x,p.z,r)||(mesh&&!mesh.free(p.x,p.z,r))))return null
  if(r)taken.push([p.x,p.z,r])
  field.add(name,p.x,p.y+lift,p.z,facing(p,Math.sign(d)||1,f)+(rnd()-.5)*jitter,k,c);return p
 }
 function man(name,clip,s,d,f='in',walk=0){const p=at(s,d);if(p.y===null)return;people.add(name,clip,p.x,p.y,p.z,facing(p,Math.sign(d)||1,f),walk)}
 const wallOf=(s,side)=>land?16:Math.min(30,road.sample(s,side).wall)
 const bends=[];for(let i=0,n=road.pts.length;i<n;i++){const p=road.pts[i],q=road.pts[(i+n-1)%n];if(Math.abs(p.k)>=.0075&&Math.abs(q.k)<.0075&&(!bends.length||i*road.ds-bends.at(-1).s>150))bends.push({s:i*road.ds,side:-Math.sign(p.k),k:p.k})}

 // ---------- Edificio de boxes, calle y explanada ----------
 const solid=(g,x=0,y=0,z=0,yaw=0,mat=painted())=>{const m=new T.Mesh(g,mat);m.position.set(x,y,z);m.rotation.y=yaw;m.receiveShadow=true;scene.add(m);return m}
 if(land){
  const apron=surfaces.asphalt.clone();apron.color.set('#b9bdbf');apron.polygonOffset=true;apron.polygonOffsetFactor=-1
  solid(strip(at,-150,165,16.3,23.4),0,0,0,0,apron);solid(strip(at,-150,150,36,92,.12),0,0,0,0,apron)
  const line=new T.MeshBasicMaterial({color:'#f2f2ea'});solid(strip(at,-140,150,19.95,20.08,.05),0,0,0,0,line)
  if(venue.id==='silverstone')solid(wing(at,-205,185,23.4,24));else solid(pits(at,-118,97,23.4,PITS[venue.id],TEAMS))
 }
 // ---------- Calle de boxes: un puesto por equipo, con mecánicos y herramientas ----------
 const lane=land?18:14.6,garage=land?22.4:22.6,tools=['tool_chest','tool_cart','tool_trolley','red_tool_chest','ph_tool_cart']
 for(let i=0;i<10;i++){
  const s=-108+i*19,c=TEAMS[i]
  put(tools[i%5],s-4,garage,'in',{force:true});put(tools[(i+2)%5],s+5.2,garage,'in',{force:true})
  put(i%2?'compressor':'compressor_small',s+3.4,garage-.2,'in',{force:true});put('tyre_rack',s-6.6,garage,'in',{force:true})
  for(let j=0;j<3;j++){put('rival_wheel_'+['fl','rl','fr'][j],s-1.8+j*.95,garage-.5,'in',{lift:.35,force:true});put('rival_wheel_rr',s+1.4+(j%2)*.9,garage-.9,'in',{lift:.35,force:true})}
  put('trolley_jack',s+.4,garage-2.3,'out',{force:true});put('extinguisher',s+6.6,garage-.2,'in',{force:true})
  if(i%3===0)put('generator_small',s+7.8,garage,'in',{force:true});if(i%4===1)put('jerrycan',s+7.4,garage-.1,'in',{force:true});if(i%3===1)put('lpg_tank',s-8,garage,'in',{force:true});if(i%3===2)put('hand_truck',s-8.2,garage-.1,'in',{force:true})
  man('fire_male_01',i%2?'work':'talk',s-1.2,garage-1.6,'out');man(pick(['construction_male_05','construction_male_03']),'crouch',s+1.5,garage-2,'out');man('fire_male_01','idle',s+2.9,garage-1.4,'in');man('construction_male_05',i%2?'look':'note',s-3.3,garage-1.3,'in')
  // Muro de boxes: ingenieros frente a los monitores.
  if(land){put('office_desk',s,lane-1.2,'out',{force:true});put('laptop',s-.5,lane-1.2,'out',{lift:.79,force:true});put('laptop',s+.45,lane-1.2,'out',{lift:.79,force:true});put('office_chair',s-.4,lane+.1,'in',{force:true,jitter:.5})}
  man(i%2?'business_female_01':'male_adult_02',i%3?'note':'phone',s+.8,lane+.2,'in')
 }
 for(let s=-118;s<110;s+=26)put('cone',s,lane+1.6,'in',{force:true})
 man('security_male_01','look',-122,garage-3,'in');man('security_female_01','idle',100,garage-3,'in')
 // Salida de boxes: coches de seguridad y médico listos, con luces hacia la pista.
 put('safety_car',124,19.6,'fwd',{r:2});put('medical_car',132,19.8,'fwd',{r:2,c:'#e3e6e8'});put('ambulance',142,20.3,'fwd',{r:3})
 man('medical_male_01','talk',137,18.4,'out');man('medical_female_01','idle',138.5,18.6,'out');man('fire_male_04','look',126.5,18,'in')

 // ---------- Paddock: camiones en fila, motorhomes, generadores y circulación ----------
 const depth=venue.id==='silverstone'?62:50
 for(let i=0;i<9;i++){const s=-112+i*25
  put('semi',s,depth+9,'out',{r:4.2,c:['#ffffff','#ffc9c2','#c4d6ff','#ffd9b0','#c9efd9'][i%5]});put(i%2?'box_truck':'scania',s+8,depth+6,'out',{r:3.2,c:i%2?TEAMS[(i+3)%10]:null})
  put('generator_big',s+14,depth+2,'in',{r:2});put('shelving',s+16,depth-1,'in',{r:1.6});put('pallet_truck',s+12,depth-2,'in',{r:1});put('plastic_crate',s+10.6,depth-2.4,.4,{});put('cardboard_box',s+11.2,depth-2.2,1,{})
  put('table_set',s+3,depth-2,'in',{r:1.3});put('plastic_chair',s+5,depth-2.6,'out',{jitter:2});put('planter',s-2,depth-3.6,'in');put('planter_b',s+1,depth-3.6,'in');put('trash_can',s+18,depth-3,'in')
  put('street_lamp',s-5,depth-5,'in')
  man(pick(people.names.slice(0,11)),'talk',s+3.4,depth-4.4,'fwd');man(pick(people.names.slice(0,11)),'phone',s+4.4,depth-4.4,'back');man(pick(people.names.slice(0,15)),'walk',s-3,depth-6.5,'fwd',between(10,20))
  if(i%3===1){put('kiosk',s+20,depth-9,'in',{r:2.6});put('golf_cart',s+16,depth-7,'fwd',{r:1.4})}
 }
 put('forklift',-124,depth+1,'fwd',{r:2});put('satellite',116,depth+6,'in',{r:2});put('broadcast_tower',128,depth+16,'in',{r:5});put('motorbike',-120,depth-6,'fwd',{r:1.2});put('quad',-117,depth-6,'fwd',{r:1.2});put('aircon',92,depth-3,'in');put('ladder',96,depth-1,'in')
 for(const [i,n] of ['office_a','office_c','office_b'].entries())if(venue.id!=='spielberg')put(n,-95+i*95,depth+62,'in',{r:13})

 for(let s=-160;s<=170;s+=18)for(const d of [depth-14,depth+4,depth+20]){const p=at(s,d);taken.push([p.x,p.z,12])}

 // ---------- Comisarios, recuperación y cámaras en cada frenada ----------
 const solidS=[]
 bends.forEach(({s,side,k},i)=>{
  const w=wallOf(s,side),o=side*(w+2.2)
  for(const [n,clip,ds] of [['construction_female_01','look',-3],['construction_male_07',i%2?'wave':'idle',-1.4],['fire_male_04','idle',1.6]])man(n,clip,s+ds,o,'in')
  put('extinguisher',s+.4,o,'in');put('extinguisher',s+.9,o,'in');put('megaphone',s-2.2,o+side*.6,'in');put('life_tools',s+2.6,o+side*.5,'in')
  put('kiosk',s-8,side*(w+5),'in',{r:2.4});put('utility_box',s+5,side*(w+3),'in');put('cone',s+4,side*(w+1.4),'in')
  // Grúa o tractor según la curva; ambulancia en una de cada tres.
  put(i%3===0?'crane':i%3===1?'tractor':'forklift',s+24,side*(w+8),'in',{r:4});if(i%3===2)put(i%2?'ambulance_eu':'ambulance',s-22,side*(w+7.5),'fwd',{r:3.4})
  // Plataforma de televisión con operador del lado externo de la curva.
  const p=at(s+46,side*(w+4.2));if(p.y!==null&&clear(p.x,p.z,14)&&(!mesh||mesh.free(p.x,p.z,2))){field.add('scissor_lift',p.x,p.y,p.z,facing(p,side,'fwd'),1,null);field.add('tripod',p.x,p.y+3.62,p.z,0,.8);field.add('video_camera',p.x,p.y+4.75,p.z,facing(p,side,'in'),3.2);people.add('male_adult_12','work',p.x-.5*Math.sin(p.h),p.y+3.62,p.z+.5*Math.cos(p.h),facing(p,side,'in'));taken.push([p.x,p.z,2.5])}
  for(let t=-20;t<=58;t+=1.52)solidS.push([s+t,side*(w-.55)])
  put('street_lamp',s+12,side*(w+4),'in');put('security_camera',s+12,side*(w+1.1),'in',{lift:3.3})
  if(i%2)put('van',s-34,side*(w+7),'fwd',{r:3})
 })
 if(land){ // Suzuka conserva sus defensas originales
  const g=tecpro(theme.tecpro),inst=new T.InstancedMesh(g,painted(),solidS.length),o=new T.Object3D();let n=0
  for(const [s,d] of solidS){const p=at(s,d);if(!clear(p.x,p.z,venue.width+3))continue;o.position.set(p.x,p.y,p.z);o.rotation.y=facing(p,Math.sign(d),'in');o.updateMatrix();inst.setMatrixAt(n++,o.matrix)}
  inst.count=n;inst.receiveShadow=true;inst.computeBoundingSphere();scene.add(inst)
 }

 // ---------- Tribunas ----------
 const blocks=[];let standGeo=null
 function grandstand(s,side,n,roof=true,main=false){
  const w=wallOf(s,side)+6.5
  for(let i=0;i<n;i++){const t=s+(i-(n-1)/2)*20.1,p=at(t,side*w),q=at(t,side*(w+14));if(p.y===null||q.y===null||Math.abs(p.k)>.0035||!clear(p.x,p.z,w-3)||!clear(q.x,q.z,w+6)||(!main&&!room(q.x,q.z,9))||(mesh&&(!mesh.free(p.x,p.z,4)||!mesh.free(q.x,q.z,5))))continue
   taken.push([q.x,q.z,10]);const y=Math.min(p.y,q.y),yaw=facing(p,side,'out'),c=Math.cos(yaw),v=Math.sin(yaw);blocks.push({x:p.x,y,z:p.z,yaw,s:t,roof})
   for(let r=0;r<ROWS;r++)for(let j=0;j<31;j++){const X=-9.7+j*.63;if(Math.abs(X)<.8||rnd()>.86*thin)continue;const k=seat(r);fans.push({x:p.x+X*c+k.z*v,y:y+k.y,z:p.z-X*v+k.z*c,who:people.randomFan(rnd()),seed:rnd()*.98,k:.94+rnd()*.1})}
   // Circulación detrás de la tribuna.
   if(i%2===0){const b=side*(w+19);put('food_truck',t,b,'in',{r:3});put('trash_can',t+6,b,'in');put('street_lamp',t+9,b,'in');for(let m=0;m<2;m++)man(pick(people.names.slice(0,10)),pick(['talk','phone','idle']),t-5+m*1.3,b-side*1.2,m?'fwd':'back');man(pick(people.names.slice(0,10)),'walk',t-8,b+side*2,'fwd',14)}
  }
 }
 if(land)grandstand(10,-1,13,true,true)
 const straight=[];for(let s=300;s<raw-220;s+=20)if([-50,-25,0,25,50].every(d=>Math.abs(road.sample(s+d).k)<.0028))straight.push(s)
 const picked=[];for(const b of bends){const c=straight.filter(s=>Math.abs(b.s-s)<190&&b.s>s).at(-1);if(c&&!picked.some(p=>Math.abs(p-c)<240)){picked.push(c);grandstand(c,b.side,venue.id==='silverstone'?5:4,venue.id!=='spielberg'||picked.length%2===0)}}
 if(blocks.length){for(const roof of [true,false]){const list=blocks.filter(b=>b.roof===roof);if(!list.length)continue;standGeo=stand(theme.seats[0],theme.accent,roof);const o=new T.Object3D(),mat=painted();for(let i=0;i<list.length;i+=5){const part=list.slice(i,i+5),m=new T.InstancedMesh(standGeo,mat,part.length);part.forEach((b,j)=>{o.position.set(b.x,b.y,b.z);o.rotation.y=b.yaw;o.updateMatrix();m.setMatrixAt(j,o.matrix)});m.receiveShadow=true;m.castShadow=quality===2;m.computeBoundingSphere();scene.add(m)}}}
 // Suzuka conserva su gran tribuna original.
 if(!land)for(let s=-118;s<142;s+=.72)for(let r=0;r<13;r++){if(rnd()>.62*thin)continue;const d=-(21.4+r*1.18),p=road.sample(s+rnd()*.3,d);fans.push({x:p.x,y:p.y+2.55+(-d-21.4)*.46,z:p.z,who:people.randomFan(rnd()),seed:rnd()*.98,k:.96})}
 // Resto de las gradas de Suzuka: se reconocen en la malla por su pendiente escalonada.
 if(!land)for(let s=155;s<raw-130;s+=1.3)for(const side of [-1,1]){const w=wallOf(s,side);for(let d=w+4;d<w+95;d+=1.45){
  const a=road.sample(s,side*d),b=road.sample(s,side*(d+4)),c=road.sample(s,side*(d+8)),h=[a,b,c].map(p=>mesh.roof(p.x,p.z)),t=(h[0]??-1e6)-road.sample(s).y;if(h.some(v=>v===null||v<-1e5)||t<1||t>26)continue
  const u=(h[1]-h[0])/4,v=(h[2]-h[1])/4;if(u<.24||u>.95||v<.24||v>.95||Math.abs(u-v)>.42||rnd()>.88*thin||!clear(a.x,a.z,14))continue
  fans.push({x:a.x,y:h[0]-.55,z:a.z,who:people.randomFan(rnd()),seed:rnd()*.98,k:.96})}}
 people.fans(fans)
 // Aficionados sobre el alambrado en pendientes de césped.
 for(let s=250;s<raw-160;s+=70){const side=rnd()>.5?1:-1,w=wallOf(s,side);for(let j=0;j<4;j++){const d=side*(w+between(4,9)),p=at(s+j*between(1.5,4),d);if(p.y!==null&&clear(p.x,p.z,w+2)&&room(p.x,p.z,1)&&(!mesh||mesh.free(p.x,p.z,1)))people.add(pick(people.names.slice(0,10)),pick(['clap','cheer','wave','look','phone','idle']),p.x,p.y,p.z,facing(p,side,'in'))}
  if(rnd()<.5)put('crowd_fence',s,side*(w+2.6),'in');if(rnd()<.5)put('crowd_fence_b',s+2.4,side*(w+2.6),'in');if(rnd()<.4)put('bench',s+8,side*(w+8),'in');if(rnd()<.3)put('portable_generator',s+12,side*(w+6),'in')}

 // ---------- Estacionamientos y campings ----------
 const cars=['coupe','suv','wagon','supercar','pickup','medical_car','van','covered_car'],paint=['#ffffff','#d6dade','#8c949c','#b33a36','#4c6a96','#e9e3d2','#5d7a62']
 function lot(s,d,nx,nz,kind){
  const o=at(s,d);if(o.y===null)return;const c=Math.cos(o.h),v=Math.sin(o.h)
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const a=(i-nx/2)*(kind?9:3.1),b=(j-nz/2)*(kind?11:8.2),x=o.x+v*a+c*b,z=o.z-c*a+v*b;if(rnd()>.84||!clear(x,z,38)||!room(x,z,1.3))continue
   const y=land?land.height(x,z):mesh.height(x,z,o.y);if(y===null||(mesh&&!mesh.free(x,z,2)))continue;taken.push([x,z,1.2])
   const name=kind?pick(['caravan','camper','caravan','van','motorbike','table_set']):pick(cars);field.add(name,x,y,z,(kind?rnd()*6:(j%2?-o.h:Math.PI-o.h)),1,/wagon|covered|supercar|motorbike|table|pickup|medical/.test(name)?null:pick(paint))}
 }
 for(const f of [.16,.45,.72])for(const side of [1,-1])lot(raw*f,side*92,16,4,false)
 for(const f of venue.id==='silverstone'?[.12,.3,.55,.8]:[.33,.62])lot(raw*f,(rnd()>.5?1:-1)*150,8,5,true)
 lot(30,-118,24,5,false)

 // ---------- Pantallas gigantes con la clasificación en vivo ----------
 const screen=canvas(512,288,()=>{}),sctx=screen.image.getContext('2d'),smat=new T.MeshBasicMaterial({map:screen,toneMapped:false}),spots=[...picked.slice(0,5).map((s,i)=>[s+55,-1]),[70,-1]]
 for(const [s] of spots)for(const side of [1,-1]){const w=wallOf(s,side),p=at(s,side*(w+13));if(p.y===null||!clear(p.x,p.z,w+6)||!room(p.x,p.z,3)||(mesh&&!mesh.free(p.x,p.z,3)))continue
  taken.push([p.x,p.z,3.5]);const yaw=facing(p,side,'in')+side*.5;field.add('billboard',p.x,p.y,p.z,yaw,1.35);const q=new T.Mesh(new T.PlaneGeometry(8.5,4.8),smat);q.position.set(p.x+Math.sin(yaw)*.5,p.y+9.35,p.z+Math.cos(yaw)*.5);q.rotation.y=yaw;scene.add(q);break}
 if(!land||venue.id==='monza')for(const s of [raw*.28,raw*.58]){put('billboard_big',s,(rnd()>.5?1:-1)*46,'in',{r:7})}

 // ---------- Elementos icónicos ----------
 const icons=[]
 if(venue.id==='monza'){
  let s=3230;for(let t=3050;t<3450;t+=10)if([-30,0,30].every(d=>Math.abs(road.sample(t+d).k)<.0015)){s=t;break}
  solid(banking(at,s,land.height));icons.push({name:'Peralte',s})
  for(const d of [-1,1])for(let j=0;j<26;j++){const p=at(s+between(-30,30),d*between(24,200));taken.push([p.x,p.z,1])}
  for(let s=-110;s<120;s+=11)put('cypress',s,depth+36,'in',{k:.8+rnd()*.3})
 }
 if(venue.id==='spielberg'){
  const zone=[];for(let s=raw*.5;s<raw*.8;s+=10)zone.push(road.sample(s));let x=zone.reduce((a,p)=>a+p.x,0)/zone.length,z=zone.reduce((a,p)=>a+p.z,0)/zone.length,best=[0,x,z]
  for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++){const a=x+i*14,b=z+j*14,d=Math.min(land.distance(a,b),75)-Math.hypot(i,j)*.8;if(d>best[0])best=[d,a,b]}
  [,x,z]=best;const main=road.sample(0),y=land.height(x,z),yaw=Math.atan2(main.x-x,main.z-z);taken.push([x,z,30])
  field.add('bull',x,y+2.2,z,yaw,1.72)
  const rust=new T.MeshStandardMaterial({color:'#8a4a2c',roughness:.75,metalness:.4}),arch=solid(steelArch(15.6,1),x,y+.4,z,yaw,rust);arch.castShadow=quality>0
  solid(new T.CylinderGeometry(19,21,2.4,40),x,y+1,z,0,new T.MeshStandardMaterial({color:'#9aa08f',roughness:1}))
  // Corredor visual libre de árboles entre la escultura y la pista.
  let q=null,b=1e9;for(const p of road.pts){const d=Math.hypot(p.x-x,p.z-z);if(d<b){b=d;q=p}}for(let f=.3;f<1;f+=.12)taken.push([x+(q.x-x)*f,z+(q.z-z)*f,13])
  icons.push({name:'Toro de acero',x,y,z,h:17})
 }
 if(venue.id==='silverstone'){icons.push({name:'Silverstone Wing',s:0})
  for(let i=0;i<3;i++)put('helicopter_med',220+i*26,84,'fwd',{r:8})}
 if(venue.id==='suzuka'){
  for(const f of [.06,.2,.37,.5,.66,.86])for(const side of [1,-1]){if(put('torii',raw*f,side*(wallOf(raw*f,side)+12),'in',{r:5})){put('japanese_house',raw*f,side*(wallOf(raw*f,side)+30),'in',{r:9});break}}
  icons.push({name:'Noria y torii'})
 }
 // Helipuerto médico y helicóptero de televisión en vuelo.
 for(const s of [168,205,245,raw-170,raw-240]){const side=venue.id==='silverstone'?-1:1,p=at(s,side*62);if(p.y===null||!clear(p.x,p.z,30)||!room(p.x,p.z,10)||(mesh&&!mesh.free(p.x,p.z,8)))continue
  const pad=solid(new T.CircleGeometry(9,36).rotateX(-Math.PI/2),p.x,p.y+.12,p.z,0,new T.MeshLambertMaterial({map:helipad()}));pad.receiveShadow=true;field.add('helicopter_med',p.x,p.y+.12,p.z,-p.h,1);taken.push([p.x,p.z,10]);people.add('medical_male_01','idle',p.x+6,p.y,p.z+4,2);break}

 // ---------- Vegetación: alineaciones cerca, bosque y monte bajo lejos ----------
 const plant=(name,x,z,k,guess)=>{const y=land?land.height(x,z):mesh.height(x,z,guess);if(y!==null)field.add(name,x,y-.06,z,rnd()*6.28,k)}
 const step=land?7:15
 for(let s=0;s<raw;s+=step)for(const side of [-1,1])for(const [a,b,p] of [[24,40,.5],[40,75,.75],[75,130,.8],[130,230,.8]]){
  if(rnd()>p*theme.density*thin)continue
  const wood=venue.id==='monza'||venue.id==='spielberg'?1:Math.sin(s*.006+a)>.1?1:.25;if(rnd()>wood)continue
  const w=land?0:wallOf(s,side)-12,q=road.sample(s,side*(between(a,b)+w)),name=pick(theme.trees);if((s<250||s>raw-190)&&(side>0?a<130:a<75))continue
  if(!clear(q.x,q.z,land?23:15)||!room(q.x,q.z,3)||(mesh&&!mesh.free(q.x,q.z,2)))continue
  plant(name,q.x,q.z,between(.78,1.28)*(a>70&&land?1.15:1),q.y);if(rnd()<.4)plant(pick(theme.under),q.x+between(-5,5),q.z+between(-5,5),between(.7,1.3),q.y)
 }
 if(land)for(let i=0;i<(venue.id==='silverstone'?260:venue.id==='spielberg'?2300:1700)*thin;i++){ // bosque profundo
  const p=road.pts[Math.floor(rnd()*road.pts.length)],a=rnd()*6.28,r=between(150,820),x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r
  if(land.distance(x,z)<110||!room(x,z,4)||(venue.id!=='monza'&&Math.sin(x*.009)*Math.cos(z*.008)<(venue.id==='spielberg'?-.15:.35)))continue
  plant(pick(theme.trees),x,z,between(.85,1.4))
 }
 for(let s=0;s<raw;s+=4.2/thin)for(const side of [-1,1]){const w=wallOf(s,side),d=side*(w+between(.5,6)),p=at(s+rnd()*3,d);if(p.y===null||rnd()<.35||(mesh&&!mesh.free(p.x,p.z,1)))continue;const r=rnd();field.add(r<.6?'grass_a':r<.82?'grass_b':r<.95?pick(theme.flowers):'stone',p.x,p.y-.02,p.z,rnd()*6.28,r<.82?between(1.7,3):between(1.2,2))}
 for(let s=40;s<raw;s+=58){const side=rnd()>.5?1:-1;put(pick(['rock_a','rock_b','boulder','stump','rock_moss','stone']),s,side*(wallOf(s,side)+between(9,20)),rnd()*6,{r:.8})}

 // Bandera, pantalla y helicóptero.
 const heli={g:new T.Group(),ok:false};assets.model('helicopter_tv').then(a=>{if(!a)return;const m=new T.Mesh(a.lods[1]||a.lods[0],a.material);heli.g.add(m);const disc=new T.Mesh(new T.CircleGeometry(5.3,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:'#222',transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide}));disc.position.y=3.35;heli.g.add(disc);scene.add(heli.g);heli.ok=true})
 let drawn=-1e9
 const W={field,people,icons,at,land,bends,stands:blocks.length,fans:fans.length,
  board(rows,title){sctx.fillStyle='#0b0f16';sctx.fillRect(0,0,512,288);sctx.fillStyle=theme.accent;sctx.fillRect(0,0,512,44);sctx.fillStyle='#fff';sctx.font='700 26px Arial';sctx.fillText(title,16,31);sctx.font='700 24px Arial';rows.slice(0,8).forEach(([p,n,g,c],i)=>{const y=76+i*27;sctx.fillStyle=c||'#fff';sctx.fillRect(14,y-19,5,23);sctx.fillStyle='#fff';sctx.fillText(p,28,y);sctx.fillText(n,66,y);sctx.textAlign='right';sctx.fillText(g,498,y);sctx.textAlign='left'});screen.needsUpdate=true},
  update(cam,now,dt,cheer,target){
   field.update(cam);people.update(cam,now,dt,cheer)
   if(heli.ok){const t=now*.001,q=road.sample((target?.s||0)+60+30*Math.sin(t*.07));heli.g.position.lerp(new T.Vector3(q.x+46*Math.cos(t*.11),q.y+42+6*Math.sin(t*.2),q.z+46*Math.sin(t*.11)),heli.g.position.lengthSq()?.02:1);heli.g.rotation.set(.1,-t*.11+Math.PI,-.1)}
  }}
 W.board([['','APEX','',theme.accent]],venue.name.toUpperCase())
 return W
}
