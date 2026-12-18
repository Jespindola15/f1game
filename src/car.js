import * as T from 'three'
import {LOOSE} from './collision.js'
import {treaded} from './gfx/tread.js'
import {vec,mesh,group,canvas} from './art.js'
import {LIVERY_RB as LIVERY,liveryText,linear} from './livery.js'
import {BODIES,bodyOf,shellMaterial,helmetGeometry,helmetMaterial} from './bodies.js'
function baked(o){
 const g=o.geometry.clone().applyMatrix4(o.matrixWorld)
 g.computeBoundingBox()
 return g
}
const NOISE='float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float noise3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}\n'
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
const bands={soft:[255,48,48],medium:[255,208,40],hard:[240,244,248],inter:[58,205,92],wet:[58,128,235]}
// El flanco original es rojo: se recolorea la banda según el compuesto.
function bandTexture(map,rgb){
 const src=map.image,c=document.createElement('canvas');c.width=c.height=1024
 const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0,1024,1024)
 const im=x.getImageData(0,0,1024,1024),d=im.data
 for(let i=0;i<d.length;i+=4){const k=d[i]-Math.max(d[i+1],d[i+2]);if(k>28){const f=d[i]/255,t=Math.min(1,k/90);for(let j=0;j<3;j++)d[i+j]=d[i+j]*(1-t)+rgb[j]*f*t}}
 x.putImageData(im,0,0)
 const t=new T.CanvasTexture(c);t.flipY=map.flipY;t.wrapS=map.wrapS;t.wrapT=map.wrapT;t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t
}
// Zonas desprendibles en coordenadas del auto: alerón delantero en dos mitades y alerón trasero.
export const region=(x,y,z)=>z<-2.32&&y<.42&&Math.abs(x)>.13?(x<0?1:2):z>1.98&&y>.5?3:0
export const CAMBER=2.9*Math.PI/180
// Superficie de revolución con el color promedio de la rueda: a alta velocidad
// reemplaza letras y radios, que a 60 Hz se verían saltar.
function spunFace(cut,side,radius){
 const N=22,prof=new Float32Array(N).fill(-9),sum=Array.from({length:N},()=>[0,0,0,0]),cache=new Map()
 for(const [m,g] of cut){
  const p=g.attributes.position,u=g.attributes.uv,n=g.attributes.normal
  if(m.map?.image&&!cache.has(m)){const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(m.map.image,0,0,256,256);cache.set(m,x.getImageData(0,0,256,256).data)}
  const px=cache.get(m)
  for(let i=0;i<p.count;i++){const k=Math.min(N-1,Math.floor(Math.hypot(p.getY(i),p.getZ(i))/radius*N)),x=p.getX(i)*side;if(x>prof[k])prof[k]=x
   if(px&&n.getX(i)*side>.35&&x>.04){const a=u.getX(i),b=u.getY(i),q=(Math.floor((b-Math.floor(b))*255)*256+Math.floor((a-Math.floor(a))*255))*4;for(let j=0;j<3;j++)sum[k][j]+=(px[q+j]/255)**2.2;sum[k][3]++}}
 }
 for(let k=1;k<N;k++)if(prof[k]<-1)prof[k]=prof[k-1]
 const pos=[],col=[],idx=[],S=40;for(let k=0;k<N;k++)for(let j=0;j<=S;j++){const a=j/S*Math.PI*2,R=(k+.5)/N*radius,c=sum[k];pos.push(side*(prof[k]+.004),Math.cos(a)*R,Math.sin(a)*R);for(let q=0;q<3;q++)col.push(c[3]?c[q]/c[3]*.8:.012);if(k&&j){const i=k*(S+1)+j;idx.push(i-S-2,i-1,i-S-1,i-S-1,i-1,i)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals();return g
}
export function createCar(scene,{rb,parts}){
 const wreck={value:new T.Vector4()},scars={value:new T.Vector4()}
 // Colores de la escudería: los comparten el RB22 pintado y las otras carrocerías.
 const kit={tintA:{value:new T.Color()},tintB:{value:new T.Color()},crew:{value:0},dressed:{value:0}}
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
  const paintwork=/paint|decals|number|carbon|detail/.test(m.name)
  m.onBeforeCompile=s=>{
   s.uniforms.wreck=wreck;s.uniforms.scars=scars;Object.assign(s.uniforms,kit)
   const painted=/paint/.test(m.name);if(painted)s.uniforms.liveryText={value:liveryText()}
   s.vertexShader='uniform vec4 wreck,scars; varying vec3 vBody,vBodyN;\n'+s.vertexShader.replace('#include <begin_vertex>',`vec3 transformed=position;vBody=position;vBodyN=normal;
    float half_=position.x>0.?wreck.x:wreck.y;
    float nose=smoothstep(1.95,2.75,position.y)*half_;
    transformed.z+=nose*(.1+.34*abs(position.x));transformed.y-=nose*.3*abs(position.x);transformed.x+=nose*.06*sin(position.y*9.);
    float tail=smoothstep(-1.75,-2.35,position.y)*smoothstep(-.62,-.85,position.z)*wreck.z;
    transformed.z+=tail*(.1+.2*position.x);transformed.y-=tail*.12;
    // Abolladuras: hundimientos irregulares en el costado golpeado.
    float flank=smoothstep(.28,.5,abs(position.x))*(1.-smoothstep(1.5,2.2,abs(position.y)))*(position.x>0.?scars.z:scars.w);
    float lump=sin(position.y*7.3+1.)*sin(position.z*11.+position.y*3.)*.5+.5;
    transformed.x-=sign(position.x)*flank*lump*.075;transformed.z+=flank*lump*.02;`)
   if(paintwork)s.fragmentShader='uniform vec4 wreck,scars;uniform vec3 tintA,tintB;uniform float crew,dressed;varying vec3 vBody,vBodyN;\n'+(painted?LIVERY:'')+NOISE+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    ${painted?'if(dressed>.5)diffuseColor.rgb=livery(vec3(-vBody.x,-vBody.z+.027,-vBody.y-.10),normalize(vec3(-vBodyN.x,-vBodyN.z,-vBodyN.y)),crew,tintA,tintB);':/decals|number/.test(m.name)?'if(dressed>.5)discard;':''}
    float at=max(max(smoothstep(1.2,2.6,vBody.y)*(vBody.x>0.?scars.x:scars.y),smoothstep(-1.2,-2.2,vBody.y)*wreck.w),smoothstep(.2,.55,abs(vBody.x))*(vBody.x>0.?scars.z:scars.w));
    at=clamp(at*1.15,0.,1.);
    float scrape=noise3(vec3(vBody.x*16.,vBody.y*3.2,vBody.z*95.))*.66+noise3(vBody*vec3(70.,40.,70.))*.34;
    float chip=smoothstep(1.02-at*.72,1.07-at*.72,scrape);
    float smear=smoothstep(.95-at*.6,1.15-at*.6,noise3(vec3(vBody.x*3.,vBody.y*1.1,vBody.z*7.)+4.))*.6;
    diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.32+vec3(.035,.03,.026),smear*step(.02,at));
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.018),vec3(.2,.2,.21),step(.72,noise3(vBody*130.))),chip*step(.02,at));`)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.92,max(chip,smear));')
  }
 })
 parts.updateMatrixWorld(true)
 const wheels=[],axle=[],treadKind={value:0},treadBlur={value:0}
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
   const mid=size.getCenter(vec()),lean=front?side*CAMBER:0
   const hub=group(root,['FL','FR','RL','RR'][i],mid.x,.35,mid.z),rack=group(hub,'Steer'),tilt=group(rack,'Camber'),spin=group(tilt,'Spin')
   // La caída va en un nodo que no gira. Si queda dentro de la malla, la rueda bambolea.
   tilt.rotation.z=lean;let radius=0
   cut.sort(([a])=>/sidewall/.test(a.name)?-1:1)
   for(const [,g] of cut){g.translate(-mid.x,-mid.y,-mid.z);g.rotateZ(-lean);g.computeBoundingBox();radius=Math.max(radius,g.boundingBox.max.y)}
   hub.position.y=radius
   for(const [m,g] of cut){
    let mat=m
    if(/discs/.test(m.name)){mat=m.clone();mat.emissive=new T.Color('#ff5a14');mat.emissiveIntensity=0;heat[i]=mat}
    if(/sidewall/.test(m.name)){mat=m;mat.roughness=.86;mat.metalness=0;mat.envMapIntensity=.55;if(!rubber.includes(mat)){rubber.push(mat);const own_=mat.onBeforeCompile;mat.onBeforeCompile=(s,r)=>{own_.call(mat,s,r);s.uniforms.treadKind=treadKind;s.uniforms.treadBlur=treadBlur;treaded(s,'treadKind','treadBlur');s.fragmentShader='uniform float treadKind,treadBlur;\n'+s.fragmentShader}}}
    mesh(spin,g,mat)
   }
   const blur=mesh(tilt,new T.BufferGeometry(),new T.MeshStandardMaterial({vertexColors:true,roughness:.85,transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false}));blur.castShadow=false;blur.visible=false
   axle.push({hub,rack,tilt,spin,radius,blur,lean,face:()=>{blur.geometry.dispose();blur.geometry=spunFace(cut,side,radius)}})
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
 // Separa las piezas que pueden soltarse compartiendo los mismos vértices.
 const loose={1:[],2:[],3:[]}
 if(native){const list=[];rb.traverse(o=>o.isMesh&&list.push(o))
  for(const o of list){const p=o.geometry.attributes.position,I=o.geometry.index,v=vec(),R=new Uint8Array(p.count),sets=[[],[],[],[]]
   for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);R[i]=region(v.x,v.y,v.z)}
   for(let i=0;i<I.count;i+=3){const a=I.getX(i),b=I.getX(i+1),c=I.getX(i+2),q=R[a]===R[b]||R[a]===R[c]?R[a]:R[b];sets[q].push(a,b,c)}
   if(!sets[1].length&&!sets[2].length&&!sets[3].length)continue
   for(const k of [1,2,3]){if(!sets[k].length)continue;const g=new T.BufferGeometry();for(const n in o.geometry.attributes)g.setAttribute(n,o.geometry.attributes[n]);g.setIndex(sets[k]);const part=new T.Mesh(g,o.material);part.castShadow=part.receiveShadow=true;part.position.copy(o.position);part.quaternion.copy(o.quaternion);part.scale.copy(o.scale);o.parent.add(part);loose[k].push(part)}
   o.geometry.setIndex(sets[0])}
 }
 // ---------- Carrocería elegida ----------
 const RB_SEAT={wheel:[0,.591,-.773],elbow:[.235,.43,-.36],head:[0,.775,-.25]}
 let dashboard=null,alt=null,arms=null,want='rb22',inside=true
 const shown=()=>alt&&alt.name===want&&!inside?alt:null
 const helmet=mesh(chassis,helmetGeometry(),helmetMaterial(),0,.775,-.25);helmet.visible=false
 for(const k of ['tintA','tintB'])helmet.geometry.setAttribute(k,new T.BufferAttribute(new Float32Array(helmet.geometry.attributes.position.count*3),3))
 function arrange(){const a=shown();rb.visible=!a;if(alt)alt.group.visible=!!a;helmet.visible=!inside;const seat=a?BODIES[a.name].seat:RB_SEAT,on=seat||RB_SEAT;helmet.position.fromArray(on.head);if(dashboard){dashboard.visible=!!seat;dashboard.position.fromArray(on.wheel)}arms?.show(!!seat,on.elbow)}
 // Al mirar desde adentro se usa siempre el habitáculo del RB22, pintado con los colores del equipo.
 function view(inner){if(inner===inside)return;inside=inner;arrange()}
 async function dress(team,choice,assets){
  const t=team%linear.length,name=bodyOf(choice,t);kit.tintA.value.copy(linear[t][0]);kit.tintB.value.copy(linear[t][1]);kit.crew.value=t;kit.dressed.value=t?1:0;want=name
  for(const [k,q] of [['tintA',linear[t][0]],['tintB',linear[t][1]]]){const a=helmet.geometry.attributes[k];for(let i=0;i<a.count;i++)a.setXYZ(i,q.r,q.g,q.b);a.needsUpdate=true}
  arrange();if(name==='rb22'||alt?.name===name)return
  const asset=await assets.model(BODIES[name].model);if(!asset||want!==name)return
  if(alt){alt.group.removeFromParent()}
  const g=asset.lods[0],p=g.attributes.position,I=g.index,R=new Uint8Array(p.count),sets=[[],[],[],[]],material=shellMaterial(asset,{own:BODIES[name].own,uniforms:{...kit,wreck,scars}})
  for(let i=0;i<p.count;i++){const z=p.getZ(i),y=p.getY(i),x=p.getX(i);R[i]=z<-2.2&&y<.5&&Math.abs(x)>.13?(x<0?1:2):z>1.98&&y>.5?3:0}
  for(let i=0;i<I.count;i+=3){const a=I.getX(i),b=I.getX(i+1),c=I.getX(i+2);sets[R[a]===R[b]||R[a]===R[c]?R[a]:R[b]].push(a,b,c)}
  const box=group(chassis,'Carroceria'),pieces={1:[],2:[],3:[]}
  sets.forEach((list,k)=>{if(!list.length)return;const h=new T.BufferGeometry();for(const n in g.attributes)h.setAttribute(n,g.attributes[n]);h.setIndex(list);const o=mesh(box,h,material);o.castShadow=o.receiveShadow=true;if(k){pieces[k].push(o);o.visible=!gone[k]}})
  alt={name,group:box,loose:pieces};arrange()
 }
 const gone={1:false,2:false,3:false,w0:false,w1:false,w2:false,w3:false},shed=[]
 // Copia una pieza en coordenadas del mundo para que siga sola.
 function detach(key){
  const src=typeof key==='number'?(shown()?.loose||loose)[key]:[axle[+key[1]].spin],g=new T.Group(),box=new T.Box3();root.updateMatrixWorld(true)
  for(const o of src){const c=o.clone(true);c.applyMatrix4(new T.Matrix4());o.matrixWorld.decompose(c.position,c.quaternion,c.scale);g.add(c)}
  if(typeof key==='number'){for(const o of src)if(o.geometry.index.count){const p=o.geometry.attributes.position,I=o.geometry.index,v=vec();for(let i=0;i<I.count;i+=9)box.expandByPoint(v.fromBufferAttribute(p,I.getX(i)).applyMatrix4(o.matrixWorld))}}else box.setFromCenterAndSize(axle[+key[1]].hub.getWorldPosition(vec()),vec(.4,.7,.7))
  const mid=box.getCenter(vec());for(const c of g.children)c.position.sub(mid);g.position.copy(mid)
  return {key,g,size:box.getSize(vec())}
 }
 const art=rubber[0]?.map,bandCache={}
 function setCompound(name){treadKind.value=name==='wet'?2:name==='inter'?1:0;if(!art?.image)return;bandCache[name]??=name==='soft'?art:bandTexture(art,bands[name]);for(const m of rubber)m.map=bandCache[name];for(const a of axle)a.face?.()}
 dashboard=group(chassis,'W11',0,.591,-.773)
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
  treadBlur.value=Math.min(1,Math.max(0,(Math.abs(c.wheels[0].omega)-14)/22))
  if(c.damage){const d=c.damage
   wreck.value.set(d.wl,d.wr,d.rear,Math.max(d.rear,d.engine));scars.value.set(d.wl,d.wr,d.left,d.right)
   const now={1:d.wl>=LOOSE.wing,2:d.wr>=LOOSE.wing,3:d.rear>=LOOSE.rear};for(let i=0;i<4;i++)now['w'+i]=d['w'+i]>=LOOSE.wheel
   for(const k in now){if(now[k]===gone[k])continue;const key=k.length===1?+k:k
    if(now[k]&&native)shed.push(detach(key))
    gone[k]=now[k];if(key in loose){for(const o of loose[key])o.visible=!now[k];if(alt)for(const o of alt.loose[key])o.visible=!now[k]}else if(axle[+k[1]].tilt)axle[+k[1]].tilt.visible=!now[k]}
  }
  dashboard.rotation.z=-Math.atan(c.steer*7)*1.05;arms?.update()
  chassis.rotation.x=-c.ax*.00076;chassis.rotation.z=c.ay*.0007
  chassis.position.y=-Math.min(.02,c.u*c.u*.000003)-(gone.w0+gone.w1+gone.w2+gone.w3?.06:0);if(native&&(gone.w0||gone.w1||gone.w2||gone.w3)){chassis.rotation.z+=((gone.w0+gone.w2)-(gone.w1+gone.w3))*.035;chassis.rotation.x+=((gone.w2+gone.w3)-(gone.w0+gone.w1))*.016}
  for(let i=0;i<4;i++){
   const w=c.wheels[i],{hub,rack,spin}=axle[i]
   hub.position.y=axle[i].radius+Math.max(0,w.travel-w.load/110000)
   if(heat[i])heat[i].emissiveIntensity=Math.max(0,(w.brake-480)/260)
   rack.rotation.y=-w.angle
   spin.rotation.x=-w.spin
   const {tilt,blur,lean}=axle[i]
   if(tilt&&c.damage){const bent=c.damage['w'+i];tilt.rotation.z=lean-(i%2?1:-1)*bent*.16;rack.rotation.y=-w.angle+bent*.07*(i%2?1:-1)}
   if(blur){const f=Math.min(1,Math.max(0,(Math.abs(w.omega)-58)/55));blur.visible=f>.02;blur.material.opacity=f*.9}
  }
  const km=Math.round(c.u*3.6),rpm=Math.round(c.rpm/100),key=[km,c.gear,rpm].join()
  if(key===last)return
  last=key;ctx.fillStyle='#040911';ctx.fillRect(0,0,384,196)
  for(let i=0;i<14;i++){ctx.fillStyle=i>rpm/10?'#232b39':i<6?'#33ef80':i<11?'#ff3232':'#66bfff';ctx.fillRect(9+26*i,6,21,16)}
  ctx.fillStyle='white';ctx.font='bold 146px Arial';ctx.fillText(c.gear,14,155);ctx.font='bold 84px Arial';ctx.fillText(km,130,112)
  ctx.fillStyle='#60ffdf';ctx.font='bold 32px Arial';ctx.fillText(rpm*100+' RPM',134,167);screen.needsUpdate=true
 }
 return {root,axle,dashboard,crew(make){return make({chassis,wheel:dashboard,kit}).then(a=>{arms=a;a.update();arrange();return a})},animate,setCompound,shed,dress,view,get body(){return shown()?.name||'rb22'}}
}
