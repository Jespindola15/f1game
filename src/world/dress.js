import * as T from 'three'
import {canvas,random,label} from '../art.js'
import {createField} from './field.js'
import {laneMap} from './lane.js'
import {createPeople} from './people.js'
import {meshGround,outerLand} from './terrain.js'
import {THEMES} from './themes.js'
import {skyline,lightWindows,floodlit,MARKS,tunnel,oldWall} from './city.js'
import {pitLane} from './pitlane.js'
import {createCrew} from './crew.js'
import {buildings,bridges} from './surround.js'
import {stand,seat,ROWS,tecpro,banking,wing,steelArch,helipad,painted,pits,PITS,strip} from './icons.js'

const TEAMS=['#15306f','#c41420','#0c8d80','#e9760f','#0c5b48','#1c68c8','#12357d','#23272c','#d8dce0','#74b9e2','#c9a44a']

export async function dressWorld({scene,road,venue,circuit,quality,distance=1,assets,land,surfaces,town=null}){
 const theme=THEMES[venue.id],rnd=random(venue.id.length*977+5),[trees,crowd]=await Promise.all([assets.sheet('trees'),assets.sheet('crowd')])
 const street=venue.verge==='street',city=theme.biome==='city'||street,ticks=[]
 const onLane=road.pit?laneMap(road):null
 const field=createField(scene,assets,quality,trees,theme.night?(name,m)=>/^office_[a-e]|^tower|grand_hotel|japanese|arab/.test(name)?lightWindows(m):/^mosque/.test(name)?floodlit(m):m:null,distance,road),people=createPeople(scene,assets,quality,crowd),mesh=land?null:meshGround(circuit,road),taken=[],fans=[],raw=road.raw,ground=land||(town&&outerLand(scene,mesh,road,theme,town,quality,surfaces.grass))
 const thin=[.45,.8,1][quality],pick=a=>a[Math.floor(rnd()*a.length)],between=(a,b)=>a+(b-a)*rnd()
 // Distancia real a cualquier tramo del circuito, no sólo al más cercano en s.
 const grid=new Map(),cell=(x,z)=>Math.floor(x/30)+','+Math.floor(z/30)
 for(const p of road.pts){const k=cell(p.x,p.z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p)}
 const clear=(x,z,r)=>{const n=Math.ceil(r/30);for(let i=-n;i<=n;i++)for(let j=-n;j<=n;j++)for(const q of grid.get(cell(x+i*30,z+j*30))||[])if((q.x-x)**2+(q.z-z)**2<r*r)return false;return true}
 const room=(x,z,r)=>!(land&&town?.busy(x,z,Math.min(r,12)))&&!taken.some(t=>(t[0]-x)**2+(t[1]-z)**2<(t[2]+r)**2)
 // En la zona de boxes el suelo es plano hasta detrás de los garajes.
 const PL=road.pit,inPit=s=>{const q=PL.local(s);return q>PL.from&&q<PL.to}
 function at(s,d){
  const p=road.sample(s,d),a=Math.abs(d),base=road.sample(s).y
  let y=p.y
  if(land)y=a<=p.wall||(PL&&Math.sign(d)===PL.side&&inPit(s)&&a<PL.out+16)?p.y-.01:a<p.wall+p.reach?p.y-.04-(a-p.wall)*(street?.017:.07):land.height(p.x,p.z)
  else{const h=mesh.height(p.x,p.z,p.y);y=h??(a<24.5?p.y:null)}
  return {x:p.x,z:p.z,y,h:p.h,k:p.k,base,wall:p.wall,reach:p.reach}
 }
 const facing=(p,side,f)=>f==='in'?Math.atan2(-Math.cos(p.h)*side,-Math.sin(p.h)*side):f==='out'?Math.atan2(Math.cos(p.h)*side,Math.sin(p.h)*side):f==='fwd'?Math.PI-p.h:f==='back'?-p.h:f
 function put(name,s,d,f='in',{k=1,c=null,r=0,lift=0,jitter=0,force=false,gap=r+13}={}){
  const p=at(s,d);if(p.y===null||land?.wet(p.x,p.z)||(land&&town?.built(p.x,p.z,.4)))return null
  if(r&&!force&&(!clear(p.x,p.z,gap)||!room(p.x,p.z,r)||(mesh&&!mesh.free(p.x,p.z,r))))return null
  if(r)taken.push([p.x,p.z,r])
  field.add(name,p.x,p.y+lift,p.z,facing(p,Math.sign(d)||1,f)+(rnd()-.5)*jitter,k,c);return p
 }
 function man(name,clip,s,d,f='in',walk=0,lift=0){const p=at(s,d);if(p.y===null||land?.wet(p.x,p.z)||(land&&town?.built(p.x,p.z)))return;people.add(name,clip,p.x,p.y+lift,p.z,facing(p,Math.sign(d)||1,f),walk)}
 const wallOf=(s,side)=>Math.min(34,road.outer(s,side))
 // Los boxes van del lado que tenga más lugar.
 const space=side=>{let t=0;for(let s=-120;s<=105;s+=15)for(let d=24;d<100;d+=8){const p=road.sample(s,side*d);let ok=!land?.wet(p.x,p.z);for(const q of grid.get(cell(p.x,p.z))||[]){const g=Math.abs(((road.pts.indexOf(q)*road.ds-s+raw*1.5)%raw)-raw/2);if(g>70&&(q.x-p.x)**2+(q.z-p.z)**2<500)ok=false}t+=ok}return t}
 const pit=PL?.side??(!land||space(1)*1.12>=space(-1)?1:-1),W0=land?venue.wall||16:16,G=PL?PL.out:W0+7.4,Z=G-7.4,b0=PL?PL.boxes.at(-1).s:-108,b1=PL?PL.boxes[0].s:82,atP=(s,d)=>at(s,d*pit),
  // La explanada del paddock está 12 cm sobre el terreno.
  paved=(s,d)=>land&&s>b0-45&&s<b1+50&&d>G+12.6&&d<G+(town&&venue.id==='monaco'?24:68)?.12:0,putP=(n,s,d,f,o={})=>put(n,s,d*pit,f,{...o,lift:(o.lift||0)+paved(s,d)}),manP=(n,c,s,d,f,w=0)=>man(n,c,s,d*pit,f,w,paved(s,d))
 const bends=[];for(let i=0,n=road.pts.length;i<n;i++){const p=road.pts[i],q=road.pts[(i+n-1)%n];if(Math.abs(p.k)>=.0075&&Math.abs(q.k)<.0075&&(!bends.length||i*road.ds-bends.at(-1).s>150))bends.push({s:i*road.ds,side:-Math.sign(p.k),k:p.k})}

 const pitStyle=PITS[venue.id]||{post:'#e4e7e8',trim:'#f4f5f4',glass:theme.night?'#f3d9a0':'#34505f',roof:theme.biome==='desert'?'#d9cdb4':'#c3cacf',edge:theme.accent,top:9.2+(venue.id.length%3),over:3+venue.id.length%4*.7,fins:venue.id.length%2===0,podium:true}
 // ---------- Edificio de boxes, calle y explanada ----------
 const solid=(g,x=0,y=0,z=0,yaw=0,mat=painted())=>{const m=new T.Mesh(g,mat);m.position.set(x,y,z);m.rotation.y=yaw;m.receiveShadow=true;if(mat.vertexColors)m.castShadow=true;scene.add(m);return m}
 const lanes=PL&&pitLane(scene,road,theme,TEAMS,{asphalt:surfaces.asphalt,level:quality,native:!land})
 // En Mónaco el paddock real es angosto: detrás de los boxes ya están la calle y el puerto.
 const yard=town&&venue.id==='monaco'?24:68
 if(land){
  const apron=surfaces.asphalt.clone();apron.color.set('#b9bdbf');apron.polygonOffset=true;apron.polygonOffsetFactor=-1
  solid(strip(atP,b0-45,b1+50,G+12.6,G+yard,.12),0,0,0,0,apron)
  if(venue.id==='silverstone')solid(wing(atP,b0-110,b1+110,G,24));else solid(pits(atP,b0-12.6,b1+12.6,G,pitStyle,TEAMS))
 }
 // ---------- Calle de boxes: un puesto por equipo, con mecánicos y herramientas ----------
 const lane=PL?PL.wall+1.3:land?W0+2:14.6,garage=land?G+1.6:24.6,tools=['tool_chest','tool_cart','tool_trolley','red_tool_chest','ph_tool_cart']
 for(let i=0;i<TEAMS.length;i++){
  const s=PL?PL.boxes[i].s:-108+i*19,c=TEAMS[i]
  putP(tools[i%5],s-4,garage,'in',{force:true});putP(tools[(i+2)%5],s+5.2,garage,'in',{force:true})
  putP(i%2?'compressor':'compressor_small',s+3.4,garage-.2,'in',{force:true});putP('tyre_rack',s-6.6,garage,'in',{force:true})
  for(let j=0;j<3;j++){putP('rival_wheel_'+['fl','rl','fr'][j],s-1.8+j*.95,garage+1.2,'in',{lift:.35,force:true});putP('rival_wheel_rr',s+1.4+(j%2)*.9,garage+.9,'in',{lift:.35,force:true})}
  putP('trolley_jack',s+.4,garage-.6,'out',{force:true});putP('extinguisher',s+6.6,garage-.2,'in',{force:true})
  if(i%3===0)putP('generator_small',s+7.8,garage,'in',{force:true});if(i%4===1)putP('jerrycan',s+7.4,garage-.1,'in',{force:true});if(i%3!==1)putP('oil_drum',s+8.6,garage+.1,'in',{force:true});if(i%3===1)putP('lpg_tank',s-8,garage,'in',{force:true});if(i%3===2)putP('hand_truck',s-8.2,garage-.1,'in',{force:true})
  manP('fire_male_01',i%2?'work':'talk',s-1.2,garage-.4,'out');manP(pick(['construction_male_05','construction_male_03']),'crouch',s+1.5,garage-.6,'out');manP('fire_male_01','idle',s+2.9,garage-.2,'in');manP('construction_male_05',i%2?'look':'note',s-3.3,garage-.2,'in')
  // Muro de boxes: ingenieros frente a los monitores.
  
 }
 manP('security_male_01','look',b0-16,G-.4,'in');manP('security_female_01','idle',b1+16,G-.4,'in')
 // Salida de boxes: coches de seguridad y médico listos, con luces hacia la pista.
 putP('medical_car',b1+30,G+3,'fwd',{r:2,c:'#e3e6e8'});putP('ambulance',b1+40,G+3.4,'fwd',{r:3})
 manP('medical_male_01','talk',b1+35,G+1.2,'out');manP('medical_female_01','idle',b1+36.5,G+1.4,'out');manP('fire_male_04','look',b1+26,G+1,'in')

 // ---------- Paddock: camiones en fila, motorhomes, generadores y circulación ----------
 const depth=G+(venue.id==='silverstone'?38.6:26.6)
 if(yard===68)for(let i=0;i<9;i++){const s=-112+i*25
  putP('semi',s,depth+9,'out',{r:4.2,c:['#ffffff','#ffc9c2','#c4d6ff','#ffd9b0','#c9efd9'][i%5]});putP(i%2?'box_truck':'scania',s+8,depth+6,'out',{r:3.2,c:i%2?TEAMS[(i+3)%10]:null})
  putP('generator_big',s+14,depth+2,'in',{r:2});putP('shelving',s+16,depth-1,'in',{r:1.6});putP('pallet_truck',s+12,depth-2,'in',{r:1});putP('plastic_crate',s+10.6,depth-2.4,.4,{});putP('cardboard_box',s+11.2,depth-2.2,1,{})
  putP('table_set',s+3,depth-2,'in',{r:1.3});putP('plastic_chair',s+5,depth-2.6,'out',{jitter:2});putP('planter',s-2,depth-3.6,'in');putP('planter_b',s+1,depth-3.6,'in');putP('trash_can',s+18,depth-3,'in')
  putP('street_lamp',s-5,depth-5,'in')
  manP(pick(people.names.slice(0,11)),'talk',s+3.4,depth-4.4,'fwd');manP(pick(people.names.slice(0,11)),'phone',s+4.4,depth-4.4,'back');manP(pick(people.names.slice(0,15)),'walk',s-3,depth-6.5,'fwd',between(10,20))
  if(i%2)putP('vespa',s+7,depth-6.2,'fwd',{jitter:.5});else putP('road_bike',s+6.4,depth-4.6,'in',{jitter:.3});if(i%4===2)putP('oil_drum',s+13.2,depth-2.6,'in')
  if(i%3===1){putP('kiosk',s+20,depth-9,'in',{r:2.6});putP('golf_cart',s+16,depth-7,'fwd',{r:1.4})}
 }
 // Camión clásico del desfile de pilotos, estacionado en el paddock.
 putP('classic_truck',64,depth-6.6,'fwd',{force:true,r:3,lift:.1})
 putP('forklift',-124,depth+1,'fwd',{r:2});putP('satellite',116,depth+6,'in',{r:2});putP('broadcast_tower',128,depth+16,'in',{r:5});putP('motorbike',-120,depth-6,'fwd',{r:1.2});putP('quad',-117,depth-6,'fwd',{r:1.2});putP('aircon',92,depth-3,'in');putP('ladder',96,depth-1,'in')
 for(const [i,n] of ['office_a','office_c','office_b'].entries())if(venue.id!=='spielberg'&&!city)putP(n,-95+i*95,depth+62,'in',{r:13})

 for(let s=-160;s<=170;s+=18)for(const d of [depth-14,depth+4,depth+20]){const p=atP(s,d);taken.push([p.x,p.z,12])}

 // ---------- Comisarios, recuperación y cámaras en cada frenada ----------
 const solidS=[]
 bends.forEach(({s,side,k},i)=>{
  const w=wallOf(s,side),o=side*(w+2.2)
  for(const [n,clip,ds] of [['construction_female_01','look',-3],['construction_male_07',i%2?'wave':'idle',-1.4],['fire_male_04','idle',1.6]])man(n,clip,s+ds,o,'in')
  put('extinguisher',s+.4,o,'in');put('extinguisher',s+.9,o,'in');put('megaphone',s-2.2,o+side*.6,'in');put('life_tools',s+2.6,o+side*.5,'in')
  put('kiosk',s-8,side*(w+5),'in',{r:2.4});put('utility_box',s+5,side*(w+3),'in');put('cone',s+4,side*(w+1.4),'in')
  // Grúa o tractor según la curva; ambulancia en una de cada tres.
  put(['crane','telehandler','tractor','telehandler','forklift'][i%5],s+24,side*(w+8),'in',{r:4});if(i%3===2)put(i%2?'ambulance_eu':'ambulance',s-22,side*(w+7.5),'fwd',{r:3.4})
  // Plataforma de televisión con operador del lado externo de la curva.
  const p=at(s+46,side*(w+4.2));if(p.y!==null&&clear(p.x,p.z,14)&&(!mesh||mesh.free(p.x,p.z,2))){field.add('scissor_lift',p.x,p.y,p.z,facing(p,side,'fwd'),1,null);field.add('tripod',p.x,p.y+3.62,p.z,0,.8);field.add('video_camera',p.x,p.y+4.75,p.z,facing(p,side,'in'),3.2);people.add('male_adult_12','work',p.x-.5*Math.sin(p.h),p.y+3.62,p.z+.5*Math.cos(p.h),facing(p,side,'in'));taken.push([p.x,p.z,2.5])}
  for(let t=-20;t<=58;t+=1.52)solidS.push([s+t,side*(w-.55)])
  put('street_lamp',s+12,side*(w+4),'in');put('security_camera',s+12,side*(w+1.1),'in',{lift:3.3})
  if(i%2)put('van',s-34,side*(w+7),'fwd',{r:3})
 })
 if(land){ // Suzuka conserva sus defensas originales
  const g=tecpro(theme.tecpro),inst=new T.InstancedMesh(g,painted(),solidS.length),o=new T.Object3D();let n=0
  for(const [s,d] of solidS){const p=at(s,d);if(!clear(p.x,p.z,venue.width+(street?1.2:2.4))||onLane?.(p.x,p.z,2))continue;o.position.set(p.x,p.y,p.z);o.rotation.y=facing(p,Math.sign(d),'in');o.updateMatrix();inst.setMatrixAt(n++,o.matrix)}
  inst.count=n;inst.receiveShadow=true;inst.computeBoundingSphere();scene.add(inst)
 }

 // ---------- Tribunas ----------
 const blocks=[];let standGeo=null
 function grandstand(s,side,n,roof=true,main=false){
  const w=wallOf(s,side)+6.5
  for(let i=0;i<n;i++){const t=s+(i-(n-1)/2)*20.1,p=at(t,side*w),q=at(t,side*(w+14));if(p.y===null||q.y===null||land?.wet(q.x,q.z,8)||Math.abs(p.k)>.0035||!clear(p.x,p.z,w-3)||!clear(q.x,q.z,w+6)||(!main&&!room(q.x,q.z,9))||(mesh&&(!mesh.free(p.x,p.z,4)||!mesh.free(q.x,q.z,5))))continue
   taken.push([q.x,q.z,10]);const y=Math.min(p.y,q.y),yaw=facing(p,side,'out'),c=Math.cos(yaw),v=Math.sin(yaw);blocks.push({x:p.x,y,z:p.z,yaw,s:t,roof})
   for(let r=0;r<ROWS;r++)for(let j=0;j<31;j++){const X=-9.7+j*.63;if(Math.abs(X)<.8||rnd()>.86*thin)continue;const k=seat(r);fans.push({x:p.x+X*c+k.z*v,y:y+k.y,z:p.z-X*v+k.z*c,who:people.randomFan(rnd()),seed:rnd()*.98,k:.94+rnd()*.1})}
   // Circulación detrás de la tribuna.
   if(i%2===0){const b=side*(w+19);put('food_truck',t,b,'in',{r:3});put('trash_can',t+6,b,'in');put('street_lamp',t+9,b,'in');for(let m=0;m<2;m++)man(pick(people.names.slice(0,10)),pick(['talk','phone','idle']),t-5+m*1.3,b-side*1.2,m?'fwd':'back');man(pick(people.names.slice(0,10)),'walk',t-8,b+side*2,'fwd',14)}
  }
 }
 if(land)grandstand(10,-pit,13,true,true)
 // Tribunas donde están en la realidad.
 if(town&&land)for(const [s,side,len] of town.stands)if(s>130&&s<raw-130)grandstand(s,side,Math.max(1,Math.min(8,Math.round(len/20.1))))
 const straight=[];for(let s=300;s<raw-220;s+=20)if([-50,-25,0,25,50].every(d=>Math.abs(road.sample(s+d).k)<.0028))straight.push(s)
 const picked=[];for(const b of bends){const c=straight.filter(s=>Math.abs(b.s-s)<190&&b.s>s).at(-1);if(c&&!picked.some(p=>Math.abs(p-c)<240)){picked.push(c);grandstand(c,b.side,venue.id==='silverstone'?5:4,venue.id!=='spielberg'||picked.length%2===0)}}
 if(blocks.length){for(const roof of [true,false]){const list=blocks.filter(b=>b.roof===roof);if(!list.length)continue;standGeo=stand(theme.seats[0],theme.accent,roof);const o=new T.Object3D(),mat=painted();for(let i=0;i<list.length;i+=5){const part=list.slice(i,i+5),m=new T.InstancedMesh(standGeo,mat,part.length);part.forEach((b,j)=>{o.position.set(b.x,b.y,b.z);o.rotation.y=b.yaw;o.updateMatrix();m.setMatrixAt(j,o.matrix)});m.receiveShadow=true;m.castShadow=true;m.computeBoundingSphere();scene.add(m)}}}
 // Suzuka conserva su gran tribuna original.
 if(!land)for(let s=-118;s<142;s+=.72)for(let r=0;r<13;r++){if(rnd()>.62*thin)continue;const d=-(21.4+r*1.18),p=road.sample(s+rnd()*.3,d);fans.push({x:p.x,y:p.y+2.55+(-d-21.4)*.46,z:p.z,who:people.randomFan(rnd()),seed:rnd()*.98,k:.96})}
 // Resto de las gradas de Suzuka: se reconocen en la malla por su pendiente escalonada.
 if(!land)for(let s=155;s<raw-130;s+=1.3)for(const side of [-1,1]){const w=wallOf(s,side);for(let d=w+4;d<w+95;d+=1.45){
  const a=road.sample(s,side*d),b=road.sample(s,side*(d+4)),c=road.sample(s,side*(d+8)),h=[a,b,c].map(p=>mesh.roof(p.x,p.z)),t=(h[0]??-1e6)-road.sample(s).y;if(h.some(v=>v===null||v<-1e5)||t<1||t>26)continue
  const u=(h[1]-h[0])/4,v=(h[2]-h[1])/4;if(u<.24||u>.95||v<.24||v>.95||Math.abs(u-v)>.42||rnd()>.88*thin||!clear(a.x,a.z,14))continue
  fans.push({x:a.x,y:h[0]-.55,z:a.z,who:people.randomFan(rnd()),seed:rnd()*.98,k:.96})}}
 if(theme.fans)for(const f of fans)if(rnd()<.75)f.tint=theme.fans
 people.fans(fans)
 // Aficionados sobre el alambrado en pendientes de césped.
 for(let s=250;s<raw-160;s+=70){const side=rnd()>.5?1:-1,w=wallOf(s,side);for(let j=0;j<4;j++){const d=side*(w+between(4,9)),p=at(s+j*between(1.5,4),d);if(p.y!==null&&clear(p.x,p.z,w+2)&&room(p.x,p.z,1)&&(!mesh||mesh.free(p.x,p.z,1)))people.add(pick(people.names.slice(0,10)),pick(['clap','cheer','wave','look','phone','idle']),p.x,p.y,p.z,facing(p,side,'in'))}
  if(rnd()<.5)put('crowd_fence',s,side*(w+2.6),'in');if(rnd()<.5)put('crowd_fence_b',s+2.4,side*(w+2.6),'in');if(rnd()<.4)put('bench',s+8,side*(w+8),'in');if(rnd()<.3)put('portable_generator',s+12,side*(w+6),'in')}

 // ---------- Estacionamientos y campings ----------
 const cars=['coupe','suv','wagon','supercar','pickup','medical_car','van','covered_car'],paint=['#ffffff','#d6dade','#8c949c','#b33a36','#4c6a96','#e9e3d2','#5d7a62']
 function lot(s,d,nx,nz,kind){
  const o=at(s,d);if(o.y===null)return;const c=Math.cos(o.h),v=Math.sin(o.h)
  for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const a=(i-nx/2)*(kind?9:3.1),b=(j-nz/2)*(kind?11:8.2),x=o.x+v*a+c*b,z=o.z-c*a+v*b;if(rnd()>.84||!clear(x,z,38)||!room(x,z,1.3))continue
   const y=land?land.height(x,z):mesh.height(x,z,o.y);if(y===null||land?.wet(x,z)||(mesh&&!mesh.free(x,z,2)))continue;taken.push([x,z,1.2])
   const name=kind?pick(['caravan','camper','caravan','van','motorbike','table_set']):pick(cars);field.add(name,x,y,z,(kind?rnd()*6:(j%2?-o.h:Math.PI-o.h)),1,/wagon|covered|supercar|motorbike|table|pickup|medical/.test(name)?null:pick(paint))}
 }
 for(const f of [.16,.45,.72])if(!city&&!town)for(const side of [1,-1])lot(raw*f,side*92,16,4,false)
 for(const f of venue.id==='silverstone'?[.12,.3,.55,.8]:city||town?[]:[.33,.62])lot(raw*f,(rnd()>.5?1:-1)*150,8,5,true)
 if(!city&&!town)lot(30,-118*pit,24,5,false)

 // ---------- Pantallas gigantes con la clasificación en vivo ----------
 const screen=canvas(512,288,()=>{}),sctx=screen.image.getContext('2d'),smat=new T.MeshBasicMaterial({map:screen,color:new T.Color(1.35,1.35,1.35),toneMapped:false}),spots=[...picked.slice(0,5).map((s,i)=>[s+55,-1]),[70,-1]]
 for(const [s] of spots)for(const side of [1,-1]){const w=wallOf(s,side),p=at(s,side*(w+13));if(p.y===null||!clear(p.x,p.z,w+6)||!room(p.x,p.z,3)||(mesh&&!mesh.free(p.x,p.z,3)))continue
  taken.push([p.x,p.z,3.5]);const yaw=facing(p,side,'in')+side*.5;field.add('billboard',p.x,p.y,p.z,yaw,1.35);const q=new T.Mesh(new T.PlaneGeometry(8.5,4.8),smat);q.position.set(p.x+Math.sin(yaw)*.5,p.y+9.35,p.z+Math.cos(yaw)*.5);q.rotation.y=yaw;scene.add(q);break}
 if(!land||!city)for(const s of [raw*.28,raw*.58]){put('billboard_big',s,(rnd()>.5?1:-1)*46,'in',{r:7})}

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
 const strong=true,far=[]
 // Busca un lugar libre y seco cerca de un punto del trazado, alejándose de a poco.
 function site(f,side,from,radius,dry=true){for(let d=from;d<from+420;d+=14)for(const ds of [0,40,-40,90,-90]){const p=road.sample(f*raw+ds,side*d);if(clear(p.x,p.z,radius+W0+3)&&room(p.x,p.z,radius)&&(!dry||!land.wet(p.x,p.z,radius*.6)))return {x:p.x,z:p.z,y:land.height(p.x,p.z),h:p.h,side}}return null}
 function mark(id,f,side,from,radius,{yaw,scale=1,lift=0}={}){let real=town?.data.k?.[id];if(town&&!real&&id!=='sakhir')return null;if(real&&real[5]<W0+30){/* La pista pasa por adentro, como en el Foro Sol: se arrima a un costado */let b=1e12,k=0;road.pts.forEach((p,i)=>{const d=(p.x-real[0])**2+(p.z-real[1])**2;if(d<b){b=d;k=i}});f=k/road.pts.length;from=W0+30;real=null}const g=new T.Group(),q=real?{x:real[0],z:real[1],y:land.height(real[0],real[1]),side}:site(f,side,from,radius);if(!q)return null;if(real){yaw=-real[2];const w={miami:134,montreal:62,singapore:160,lasvegas:112,mexico:150,yasmarina:150,baku:90,lusail:120,madrid:208}[id];if(w)scale=Math.max(.6,Math.min(2.2,real[3]/w,(real[5]-W0-8)/(w/2)));radius=w?w*scale/2:radius}MARKS[id](g,theme.night,ticks);g.position.set(q.x,q.y-.4+lift,q.z);g.rotation.y=yaw??facing({h:q.h},side,'in');g.scale.setScalar(scale);g.traverse(o=>{if(o.isMesh){o.castShadow=strong&&!o.material.transparent}});scene.add(g);taken.push([q.x,q.z,radius]);icons.push({name:id,x:q.x,y:q.y,z:q.z,h:60*scale});return q}
 if(land){
  if(venue.id==='sakhir')mark('sakhir',.03,-pit,64,15)
  if(venue.id==='shanghai')for(const s of [58,-176]){const g=new T.Group(),p=at(s,0);MARKS.shanghai(g);g.position.set(p.x,p.base,p.z);g.rotation.y=-p.h;scene.add(g);icons.push({name:'Alas de la recta',s})}
  if(venue.id==='montreal'){const q=mark('montreal',.62,1,70,34)||mark('montreal',.6,-1,60,34)}
  if(venue.id==='miami')mark('miami',.5,1,110,72)||mark('miami',.5,-1,110,72)
  if(venue.id==='baku'){mark('baku',.45,-1,190,60,{scale:1.25});let a=raw*.4,best=1e9;for(let s=raw*.25;s<raw*.6;s+=10){const c=Math.abs(road.sample(s).k)+Math.abs(road.sample(s+60).k)+Math.abs(road.sample(s+120).k);if(c<best){best=c;a=s}}for(const d of [-1,1]){const w=wallOf(a+80,d)+3.4;if(!town&&[0,40,80,120,160].every(q=>{const p=road.sample(a+q,d*(w+3));return clear(p.x,p.z,w)})){const m=solid(oldWall(at,a,a+170,d*w));m.castShadow=strong;for(let q=0;q<=170;q+=10){const p=road.sample(a+q,d*(w+4));taken.push([p.x,p.z,5])}icons.push({name:'Muralla',s:a+60});break}}}
  if(venue.id==='singapore')mark('singapore',.12,1,130,82)||mark('singapore',.12,-1,130,82)
  if(venue.id==='austin')mark('austin',.78,-1,44,24)||mark('austin',.78,1,44,24)
  if(venue.id==='lasvegas')mark('lasvegas',.28,-1,84,60)||mark('lasvegas',.28,1,84,60)
  if(venue.id==='lusail')mark('lusail',.02,-pit,210,74,{scale:1.3})
  if(venue.id==='madrid')mark('madrid',.12,-1,70,104)||mark('madrid',.12,1,70,104)
  if(venue.id==='mexico')mark('mexico',.86,1,78,72)||mark('mexico',.86,-1,78,72)
  if(venue.id==='yasmarina')mark('yasmarina',.78,-1,52,78)||mark('yasmarina',.78,1,52,78)
  if(venue.id==='monaco'){ // Túnel en la curva larga junto al mar
   let a=0,best=-1e9;for(let s=raw*.4;s<raw*.62;s+=10){let v=0;for(let q=0;q<260;q+=20){const p=road.sample(s+q),k=Math.abs(p.k);v+=k>.004&&k<.022?1:0;if(k>.035)v-=6;v-=Math.abs(p.grade)*4;for(const d of [-1,1]){const u=road.sample(s+q,d*(W0+11));if(land.wet(u.x,u.z,20))v+=.6}}if(v>best){best=v;a=s}}
   // Con el mapa se sabe dónde está: del Portier a la bajada al puerto.
   let long=250;if(town){a=1372;long=464}
   const sea=[-1,1].sort((p,q)=>{const c=d=>[0,80,160,240].reduce((n,z)=>n+[14,30,45].reduce((m,w)=>{const u=road.sample(a+z,d*w);return m+(land.wet(u.x,u.z)?1:0)},0),0);return c(q)-c(p)})[0]
   const [g,l,m]=tunnel((s,d)=>{const p=road.sample(s,d),c=road.sample(s);return {x:p.x,z:p.z,base:c.y}},a,a+long,W0,sea);const t=solid(g);t.castShadow=strong;solid(l,0,0,0,0,m);icons.push({name:'Túnel',s:a+40});for(let q=-10;q<=long+10;q+=10)for(const d of [-1,1]){const p=road.sample(a+q,d*(W0+5));taken.push([p.x,p.z,8])}}
  if(venue.id==='zandvoort')for(const f of [.3,.62,.85])put('windmill',raw*f,(rnd()>.5?1:-1)*(W0+46),'in',{r:7,k:1.3})
  if(town&&venue.id==='lasvegas')mark('eiffel',0,1,0,30);if(/singapore|lasvegas/.test(venue.id)){const real=town?.data.k?.rueda,q=real?{x:real[0],z:real[1],y:land.height(real[0],real[1])}:site(venue.id==='singapore'?.02:.52,-pit,120,70);if(q){field.add('ferris_wheel',q.x,q.y,q.z,real?-real[2]:facing({h:q.h},q.side,'in'),venue.id==='singapore'?1:.9);taken.push([q.x,q.z,72]);icons.push({name:'Rueda',x:q.x,y:q.y,z:q.z,h:120})}}
  // Palmeras en hilera al borde de la pista.
  if(theme.palms)for(let s=30;s<raw;s+=theme.palms)for(const side of [-1,1])if(s>180&&s<raw-170||side===-pit)put(theme.trees.filter(n=>/palm/.test(n))[Math.floor(s/400)%theme.trees.filter(n=>/palm/.test(n)).length],s+side*4,side*(wallOf(s,side)+4.6),rnd()*6,{r:1.6,k:.85+rnd()*.25})
  // Edificios que miran a la pista.
  if(theme.city&&!town)for(const side of [-1,1]){let s=180;while(s<raw-170){if(rnd()>theme.city){s+=44;continue}const n=pick(theme.near),[w,h,l]=field.size(n),k=h>70?.55+rnd()*.3:.8+rnd()*.3,deep=l*k/2,d=side*(wallOf(s,side)+9+deep);put(n,s+w*k/2,d,'in',{r:Math.max(w,l)*k*.47,k,gap:W0+3+Math.hypot(w,l)*k*.42});s+=w*k+6+rnd()*14}}
  else if(theme.near&&!town)for(let i=0;i<7;i++)put(pick(theme.near),raw*(.1+i*.12),(rnd()>.5?1:-1)*between(110,170),'in',{r:26})
  // Relleno urbano y torres del horizonte.
  const sky=theme.skyline;if(sky&&!town){const xs=road.pts.map(p=>p.x),zs=road.pts.map(p=>p.z),cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2,[r0,r1]=sky.r||[700,1700],tones=sky.warm?['#d9c9ae','#cdb693','#e3ddcf','#c9a98c','#b8bdb9','#dcd3c2']:['#aeb9c0','#8fa0ab','#c6cdd0','#7d8e9a','#b9b3a6','#97a5a8']
   for(let i=0,m=0;i<sky.n*[.5,1,1][quality]&&m<sky.n*7;m++){const a=(sky.at+(rnd()+rnd()-1)*sky.arc)*Math.PI/180,q=r0+(r1-r0)*rnd(),x=cx+Math.sin(a)*q,z=cz-Math.cos(a)*q,D=land.distance(x,z);if(D<74||land.wet(x,z,20)||!room(x,z,16))continue
    const near=q<650||D<240,h=Math.min(sky.h[0]+(sky.h[1]-sky.h[0])*rnd()**2.1,near?sky.h[0]+60:1e9),w=between(15,30)+h*.06,l=between(14,28)+h*.05;far.push({x,z,y:land.height(x,z)-3,h:h+3,w,l,yaw:Math.floor(rnd()*4)*.4+a,c:pick(tones)});taken.push([x,z,w*.6]);i++}}
  {if(onLane)for(let i=far.length-1;i>=0;i--)if(onLane(far[i].x,far[i].z,Math.max(far[i].w,far[i].l)*.72))far.splice(i,1)}
  skyline(scene,far,theme.night,theme.dusk,theme.neon)
  // Barcos: amarrados cerca de la costa, separados entre sí.
  if(theme.boats){const at_=[];for(let m=0;m<2600&&at_.length<[16,30,46][quality];m++){const p=road.pts[Math.floor(rnd()*road.pts.length)],a=rnd()*6.28,d=between(34,m<1700?190:520),x=p.x+Math.cos(a)*d,z=p.z+Math.sin(a)*d;if(!land.sail(x,z)||(town&&!town.sails(x,z))||at_.some(b=>Math.hypot(b[0]-x,b[1]-z)<24))continue;at_.push([x,z]);const n=pick(theme.boats);field.add(n,x,land.level-(n==='yacht'?.35:.15),z,rnd()*6.28,n==='yacht'?.8+rnd()*.9:1)}}
 }
 // Rincones propios de cada sede con modelos nuevos.
 if(land){
  const spot=(name,f,side,from,r,o={})=>{if(town)return null;const q=site(f,side,from,r);if(!q)return null;field.add(name,q.x,q.y-.1,q.z,o.yaw??facing({h:q.h},side,'in')+(o.turn||0),o.k||1,o.c||null);taken.push([q.x,q.z,r]);icons.push({name:o.name||name,x:q.x,y:q.y,z:q.z,h:o.h||30});return q}
  // Playa o terraza: filas de sombrillas con reposeras.
  const terrace=(f,side,n,rows,kind='beach_umbrella',from=9)=>{if(town)return 0;const s0=f*raw;let c=0;for(let r=0;r<rows;r++)for(let i=0;i<n;i++){const s=s0+i*4.4+r*1.3,d=side*(wallOf(s,side)+from+r*4.6);if(!put(kind,s,d,rnd()*6,{r:1.5,gap:wallOf(s,side)*.8}))continue;c++;put('sun_lounger',s+1.3,d+side*.4,'in',{force:true});if(i%2)put('sun_lounger',s-1.3,d+side*.4,'in',{force:true});if(rnd()<.5)man(pick(people.names.slice(0,10)),pick(['talk','idle','phone','look']),s+1.9,d-side*1.1,'in')}return c}
  const marina=(name,n,min=24,max=210)=>{const a=[];for(let m=0;m<1600&&a.length<n;m++){const p=road.pts[Math.floor(rnd()*road.pts.length)],t=rnd()*6.28,d=between(min,max),x=p.x+Math.cos(t)*d,z=p.z+Math.sin(t)*d;if(!land.sail(x,z)||(town&&!town.sails(x,z))||a.some(b=>Math.hypot(b[0]-x,b[1]-z)<16))continue;a.push([x,z]);field.add(name,x,land.level-.12,z,rnd()*6.28,1)}}
  const stack=(f,side,n)=>{if(town)return;for(let i=0;i<n;i++){const s=f*raw+i*7.2,d=side*(wallOf(s,side)+13);for(let h=0;h<1+(i*7)%3;h++)if(h===0?put((i+h)%2?'container_red':'container_blue',s,d,'fwd',{r:3}):true)h&&put((i+h)%2?'container_red':'container_blue',s,d,'fwd',{lift:h*2.58,force:true});else break}}
  const V=venue.id
  if(V==='jeddah'){spot('mosque_blue',.3,-1,60,48,{name:'Mezquita de la costa',h:70})||spot('mosque_blue',.6,1,60,48);marina('jet_ski',10);stack(.52,1,9)
   const q=town?null:site(.14,-1,90,16)||site(.14,1,70,16);if(q){const g=new T.Group();MARKS.jeddah(g,theme.night,ticks);g.position.set(q.x,q.y,q.z);scene.add(g);taken.push([q.x,q.z,18]);icons.push({name:'Mástil de la bandera',x:q.x,y:q.y,z:q.z,h:120})}}
  if(V==='sakhir')spot('mosque_gold',.42,1,120,30,{h:40})||spot('mosque_gold',.42,-1,120,30,{h:40})
  if(V==='lusail')spot('mosque_gold',.55,1,130,30,{h:40})||spot('mosque_gold',.55,-1,130,30,{h:40})
  if(V==='baku'){spot('mosque_gold',.7,-1,70,30,{h:40});stack(.9,1,6)}
  if(V==='monaco'){spot('church',.07,1,24,13,{name:'Sainte-Dévote',h:24,k:.8})||spot('church',.07,-1,24,13,{name:'Sainte-Dévote',h:24,k:.8});for(const f of [.2,.3,.9])spot('flats_red',f,1,40,40,{c:'#f3dfc2',k:.8})||spot('flats_red',f,-1,40,40,{c:'#f3dfc2',k:.8});marina('racing_boat',14);marina('jet_ski',6);terrace(.74,-1,7,1,'patio_umbrella',5);terrace(.74,1,7,1,'patio_umbrella',5)}
  if(V==='miami'){terrace(.42,1,12,3);terrace(.42,-1,12,3);marina('racing_boat',8);stack(.68,1,7)}
  if(V==='zandvoort'){terrace(.5,1,14,3);terrace(.14,-1,12,2);stack(.2,1,5)}
  if(V==='yasmarina'){terrace(.7,1,12,2,'patio_umbrella');terrace(.7,-1,12,2,'patio_umbrella');marina('racing_boat',12);spot('mosque_blue',.4,1,260,48,{h:70})||spot('mosque_blue',.4,-1,260,48,{h:70})}
  if(V==='melbourne'){marina('racing_boat',5);terrace(.36,1,8,2,'patio_umbrella');terrace(.6,-1,8,2,'patio_umbrella')}
  if(V==='montreal'){marina('racing_boat',6);marina('jet_ski',6);terrace(.5,-1,8,1,'patio_umbrella')}
  if(V==='singapore'){marina('racing_boat',6);stack(.4,-1,6)}
  if(V==='shanghai')for(const [f,s] of [[.03,-1],[.2,1],[.62,-1]])spot('garden_pavilion',f,s,44,11,{h:13})
  if(V==='interlagos'){for(const [f,s] of [[.3,1],[.42,1],[.55,-1],[.72,1]])spot(f<.4||f>.7?'flats_red':'flats_tower',f,s,90,f<.4||f>.7?58:26,{h:40});stack(.8,-1,4)}
  if(V==='mexico')for(const [f,s] of [[.35,1],[.5,-1]])spot('flats_tower',f,s,90,26,{h:44})
  if(V==='barcelona'){spot('flats_tower',.5,1,150,26,{h:44});terrace(.3,1,7,1,'patio_umbrella')}
  if(V==='madrid')for(const [f,s] of [[.4,1],[.66,-1]])spot('flats_red',f,s,90,58,{h:36})
  if(V==='spa'){spot('wood_chapel',.86,1,60,12,{h:19,k:.9})||spot('wood_chapel',.86,-1,60,12,{h:19,k:.9});stack(.33,1,4)}
  if(V==='spielberg')spot('wood_chapel',.3,-1,90,12,{h:19,k:.85})||spot('wood_chapel',.3,1,90,12,{h:19,k:.85})
  if(V==='budapest'){spot('church',.45,1,150,14,{h:24});terrace(.62,-1,8,1,'patio_umbrella')}
  if(V==='silverstone'||V==='austin'){stack(.4,1,5);terrace(.22,-1,7,1,'patio_umbrella')}
 }
 // Helipuerto médico y helicóptero de televisión en vuelo.
 for(const s of [168,205,245,raw-170,raw-240]){const side=venue.id==='silverstone'?-1:pit,p=at(s,side*62);if(p.y===null||city||land?.wet(p.x,p.z,12)||!clear(p.x,p.z,30)||!room(p.x,p.z,10)||(mesh&&!mesh.free(p.x,p.z,8)))continue
  const pad=solid(new T.CircleGeometry(9,36).rotateX(-Math.PI/2),p.x,p.y+.12,p.z,0,new T.MeshLambertMaterial({map:helipad()}));pad.receiveShadow=true;field.add('helicopter_med',p.x,p.y+.12,p.z,-p.h,1);taken.push([p.x,p.z,10]);people.add('medical_male_01','idle',p.x+6,p.y,p.z+4,2);break}

 // ---------- Ciudad real ----------
 let built=null
 if(town&&mesh)town.houses=town.houses.filter(q=>!q.p.some(([x,z])=>ground.inside(x,z)))
 // Mezquitas: el modelo con cúpula y minaretes, en el lugar y con el tamaño de cada una.
 if(town&&land&&/jeddah|sakhir|lusail|yasmarina|baku/.test(venue.id))town.houses=town.houses.filter(b=>{if(b.kind!==4)return true;const x=b.p.reduce((a,p)=>a+p[0],0)/b.p.length,z=b.p.reduce((a,p)=>a+p[1],0)/b.p.length;let l=0,a=0;b.p.forEach((p,i)=>{const q=b.p[(i+1)%b.p.length],d=Math.hypot(q[0]-p[0],q[1]-p[1]);if(d>l){l=d;a=Math.atan2(q[1]-p[1],q[0]-p[0])}});const r=Math.max(...b.p.map(p=>Math.hypot(p[0]-x,p[1]-z))),n=r>24?'mosque_blue':'mosque_gold',[w,,d]=field.size(n),k=r*1.7/Math.max(w,d);if(k<.25)return true;field.add(n,x,land.height(x,z)-.1,z,-a,Math.min(1.6,k));return false})
 if(town){built=buildings(scene,town,ground,theme,venue,quality);bridges(scene,town,ground,road,theme)
  for(const q of town.polys)if(q.k==='p'){ // Autos estacionados en los playones que existen
   let best=0,a=0;q.o.forEach(([x,z],i)=>{const [u,v]=q.o[(i+1)%q.o.length],l=Math.hypot(u-x,v-z);if(l>best){best=l;a=Math.atan2(v-z,u-x)}})
   const c=Math.cos(a),s=Math.sin(a),[x0,z0,x1,z1]=q.box;const R=Math.hypot(x1-x0,z1-z0)/2,mx=(x0+x1)/2,mz=(z0+z1)/2
   if(R>420)continue;for(let i=-R;i<R;i+=2.9)for(let j=-R;j<R;j+=8.2){if(field.parked>700)break;const x=mx+c*i-s*j,z=mz+s*i+c*j;if(rnd()>.55||ground.distance(x,z)>150||town.zone(x,z)!=='p'||town.built(x,z,2)||!clear(x,z,W0+9)||taken.some(t=>(t[0]-x)**2+(t[1]-z)**2<(t[2]+1)**2))continue;taken.push([x,z,1.2]);field.parked=(field.parked||0)+1;const n=pick(cars);if(ground.inside?.(x,z))continue;field.add(n,x,ground.height(x,z),z,-a+(j%2?0:Math.PI)+Math.PI/2,1,/wagon|covered|supercar|medical|pickup/.test(n)?null:pick(paint))}}
 }
 // ---------- Vegetación: alineaciones cerca, bosque y monte bajo lejos ----------
 const plant=(name,x,z,k,guess)=>{if(land?.wet(x,z,9))return;const y=land?land.height(x,z):mesh.height(x,z,guess);if(y!==null)field.add(name,x,y-.06,z,rnd()*6.28,k)}
 const grow=(name,x,z,k)=>{if(!ground.wet(x,z))field.add(name,x,ground.height(x,z)-.06,z,rnd()*6.28,k)},step=land?7:15
 for(let s=0;s<raw;s+=step)for(const side of [-1,1])for(const [a,b,p] of [[W0+8,W0+24,.5],[W0+24,W0+59,.75],[75,130,.8],[130,230,.8]]){
  if(rnd()>p*theme.density*thin)continue
  const wood=theme.density>=.8?1:Math.sin(s*.006+a)>.1?1:.25;if(rnd()>wood)continue
  const w=land?0:wallOf(s,side)-12,q=road.sample(s,side*(between(a,b)+w)),name=pick(theme.trees);if((s<250||s>raw-190)&&(side===pit?a<130:a<75))continue
  if(town&&land){const k=town.zone(q.x,q.z);if(rnd()>({w:1,b:.3,g:.22,f:.04}[k]??(k||city?0:theme.biome==='green'?.3:.12)))continue}
  if(!clear(q.x,q.z,land?W0+7:15)||!room(q.x,q.z,3)||(mesh&&!mesh.free(q.x,q.z,2)))continue
  plant(name,q.x,q.z,between(.78,1.28)*(a>70&&land?1.15:1),q.y);if(rnd()<.4)plant(pick(theme.under),q.x+between(-5,5),q.z+between(-5,5),between(.7,1.3),q.y)
 }
 if(town){ // Cada árbol del mapa, y bosque sólo donde hay bosque
  const spread=[theme.trees.filter(n=>!/palm|coc/.test(n)),theme.trees];for(const [x,z] of town.trees){if(rnd()>[.5,.85,1][quality]||!clear(x,z,W0+2.5)||taken.some(t=>(t[0]-x)**2+(t[1]-z)**2<(t[2]+1)**2))continue;if(ground.inside?.(x,z))continue;grow(pick(spread[0].length&&theme.biome!=='desert'?spread[0]:spread[1]),x,z,between(.62,1.05))}
  for(let i=0,n=0;i<26000&&n<2600*thin;i++){const p=road.pts[Math.floor(rnd()*road.pts.length)],a=rnd()*6.28,r=between(40,760),x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r,k=town.zone(x,z);if(k!=='w'&&!(k==='b'&&rnd()<.2)&&!(k==='g'&&rnd()<.06)&&!(!k&&theme.biome==='green'&&rnd()<.012))continue;if(!clear(x,z,W0+9)||ground.wet(x,z)||ground.inside?.(x,z)||town.busy(x,z,2)||taken.some(t=>(t[0]-x)**2+(t[1]-z)**2<(t[2]+2)**2))continue;n++;grow(pick(theme.trees),x,z,between(.85,1.4))}
 }
 if(land&&!town)for(let i=0;i<(theme.forest||0)*thin;i++){ // bosque profundo
  const p=road.pts[Math.floor(rnd()*road.pts.length)],a=rnd()*6.28,r=between(150,820),x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r
  if(land.distance(x,z)<110||land.wet(x,z,14)||!room(x,z,4)||(theme.density<1&&Math.sin(x*.009)*Math.cos(z*.008)<(theme.density>.7?-.15:.2)))continue
  plant(pick(theme.trees),x,z,between(.85,1.4))
 }
 if(!city&&theme.biome!=='desert')for(let s=0;s<raw;s+=4.2/thin)for(const side of [-1,1]){const w=wallOf(s,side),d=side*(w+between(.5,6)),p=at(s+rnd()*3,d);if(p.y===null||rnd()<.35||(mesh&&!mesh.free(p.x,p.z,1)))continue;const r=rnd();field.add(r<.6?'grass_a':r<.82?'grass_b':r<.95?pick(theme.flowers):'stone',p.x,p.y-.02,p.z,rnd()*6.28,r<.82?between(1.7,3):between(1.2,2))}
 if(!city)for(let s=40;s<raw;s+=58){const side=rnd()>.5?1:-1;put(pick(['rock_a','rock_b','boulder','stump','rock_moss','stone']),s,side*(wallOf(s,side)+between(9,20)),rnd()*6,{r:.8})}

 // Bandera, pantalla y helicóptero.
 const heli={g:new T.Group(),ok:false};assets.model('helicopter_tv').then(a=>{if(!a)return;const m=new T.Mesh(a.lods[1]||a.lods[0],a.material);heli.g.add(m);const disc=new T.Mesh(new T.CircleGeometry(5.3,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:'#222',transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide}));disc.position.y=3.35;heli.g.add(disc);scene.add(heli.g);heli.ok=true})
 let drawn=-1e9
 const crew=createCrew(scene,road,people,assets)
 const W={assets,lanes,crew,town,built,entries:null,field,people,icons,at,land,bends,stands:blocks.length,fans:fans.length,
  board(rows,title){sctx.fillStyle='#0b0f16';sctx.fillRect(0,0,512,288);sctx.fillStyle=theme.accent;sctx.fillRect(0,0,512,44);sctx.fillStyle='#fff';sctx.font='700 26px Arial';sctx.fillText(title,16,31);sctx.font='700 24px Arial';rows.slice(0,8).forEach(([p,n,g,c],i)=>{const y=76+i*27;sctx.fillStyle=c||'#fff';sctx.fillRect(14,y-19,5,23);sctx.fillStyle='#fff';sctx.fillText(p,28,y);sctx.fillText(n,66,y);sctx.textAlign='right';sctx.fillText(g,498,y);sctx.textAlign='left'});screen.needsUpdate=true},
  update(cam,now,dt,cheer,target){
   for(const f of ticks)f(now*.001)
   crew.update(W.entries,cam,now);field.update(cam);people.update(cam,now,dt,cheer)
   if(heli.ok){const t=now*.001,q=road.sample((target?.s||0)+60+30*Math.sin(t*.07));heli.g.position.lerp(new T.Vector3(q.x+46*Math.cos(t*.11),q.y+42+6*Math.sin(t*.2),q.z+46*Math.sin(t*.11)),heli.g.position.lengthSq()?.02:1);heli.g.rotation.set(.1,-t*.11+Math.PI,-.1)}
  }}
 W.board([['','APEX','',theme.accent]],venue.name.toUpperCase())
 return W
}
