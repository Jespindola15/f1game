import * as T from 'three'
import {MOVER,onlyLayer} from './gfx/layers.js'
import {LOOSE} from './collision.js'
import {region} from './car.js'
import {teams} from './session.js'
// Restos con física propia en coordenadas de pista (avance, lateral, altura): caen,
// rebotan, rozan, ruedan y quedan en el asfalto hasta que se necesita el lugar.
export function createDebris(scene,road,quality){
 const MAX=[8,16,26][quality],N=[40,110,200][quality],big=[],v=new T.Vector3(),q=new T.Quaternion(),o=new T.Object3D()
 const tri=new T.BufferGeometry();tri.setAttribute('position',new T.Float32BufferAttribute([-.5,0,-.3,.6,.03,-.1,.1,.05,.5,-.5,0,-.3,.1,.05,.5,-.45,-.02,.25],3));tri.computeVertexNormals()
 const shards=new T.InstancedMesh(tri,new T.MeshStandardMaterial({roughness:.55,metalness:.2,side:T.DoubleSide}),N);shards.frustumCulled=false;shards.castShadow=true;shards.layers.set(MOVER);scene.add(shards)
 const bits=Array.from({length:N},()=>({on:false,y:-99,s:0,d:0,vs:0,vd:0,vy:0,a:new T.Vector3(),q:new T.Quaternion(),k:1}));let next=0
 for(let i=0;i<N;i++){o.position.set(0,-999,0);o.updateMatrix();shards.setMatrixAt(i,o.matrix);shards.setColorAt(i,new T.Color('#15171a'))}
 const flow=c=>[c.u*Math.cos(c.e)-c.v*Math.sin(c.e),c.u*Math.sin(c.e)+c.v*Math.cos(c.e)],rnd=k=>(Math.random()-.5)*k
 function local(c,x,z){return [c.s+z*Math.cos(c.e)-x*Math.sin(c.e),c.d+x*Math.cos(c.e)+z*Math.sin(c.e)]}
 function fly(b,dt,r,bounce,grip){
  const p=road.sample(b.s,b.d);b.vy-=9.81*dt;b.s+=b.vs*dt;b.d+=b.vd*dt;b.y+=b.vy*dt
  if(Math.abs(b.d)>p.wall-r){b.d=Math.sign(b.d)*(p.wall-r);b.vd*=-.45;b.vs*=.7;b.a.multiplyScalar(.7)}
  const floor=b.y<r;if(floor){b.y=r;if(Math.abs(b.vy)>.7){b.vy*=-bounce;b.a.x+=rnd(4);b.a.z+=rnd(4)}else b.vy=0;const f=Math.exp(-grip*dt);b.vs*=f;b.vd*=f;b.a.multiplyScalar(Math.exp(-(grip+1)*dt))}
  const w=b.a.length();if(w>.01)b.q.premultiply(q.setFromAxisAngle(v.copy(b.a).divideScalar(w),w*dt))
  return floor&&Math.hypot(b.vs,b.vd)<.12&&Math.abs(b.vy)<.1
 }
 const D={
  // Una pieza grande ya separada del auto.
  part(obj,c,pos,size,wheel){
   const p=road.sample(c.s,c.d),dx=pos.x-p.x,dz=pos.z-p.z,f=[Math.sin(p.h),-Math.cos(p.h)],r=[Math.cos(p.h),Math.sin(p.h)],[vs,vd]=flow(c)
   if(big.length>=MAX)scene.remove(big.shift().obj)
   scene.add(onlyLayer(obj,MOVER));const side=Math.sign(dx*r[0]+dz*r[1]-0)||1
   big.push({obj,s:c.s+dx*f[0]+dz*f[1],d:c.d+dx*r[0]+dz*r[1],y:Math.max(.2,pos.y-p.y),vs:vs*(wheel?1.04:.9)+rnd(5),vd:vd+side*(wheel?4:2)+rnd(4),vy:wheel?3.5+Math.random()*3:2+Math.random()*3.5,a:wheel?new T.Vector3(r[0],0,r[1]).multiplyScalar(-vs/.35):new T.Vector3(rnd(14),rnd(9),rnd(14)),q:obj.quaternion.clone(),r:wheel?.34:Math.max(.05,Math.min(size.x,size.y,size.z)*.35),wheel,rest:false})
  },
  burst(c,z,x,n,color){
   const [s,d]=local(c,x,z),[vs,vd]=flow(c)
   for(let i=0;i<n;i++){const b=bits[next],k=next++%N;next%=N;Object.assign(b,{on:true,s:s+rnd(.8),d:d+rnd(.8),y:.2+Math.random()*.6,vs:vs*(.35+Math.random()*.7)+rnd(9),vd:vd*.5+rnd(11),vy:1+Math.random()*6,k:.05+Math.random()**2*.3});b.a.set(rnd(40),rnd(40),rnd(40));shards.setColorAt(k,new T.Color(Math.random()<.62?'#15171a':color))}
   shards.instanceColor.needsUpdate=true
  },
  clear(){for(const b of big)scene.remove(b.obj);big.length=0;bits.forEach((b,i)=>{b.on=false;o.position.set(0,-999,0);o.scale.setScalar(1);o.updateMatrix();shards.setMatrixAt(i,o.matrix)});shards.instanceMatrix.needsUpdate=true},
  update(dt){
   for(let h=dt;h>0;h-=1/60){const t=Math.min(h,1/60)
    for(const b of big){if(b.rest)continue;if(b.wheel){b.rest=fly(b,t,b.r,.52,.32)}else b.rest=fly(b,t,b.r,.3,1.5)}
    for(const b of bits)if(b.on&&!b.rest)b.rest=fly(b,t,.015,.3,2.2)}
   for(const b of big){const p=road.sample(b.s,b.d);b.obj.position.set(p.x,p.y+b.y,p.z);b.obj.quaternion.copy(b.q)}
   let dirty=false
   bits.forEach((b,i)=>{if(!b.on||b.done)return;const p=road.sample(b.s,b.d);o.position.set(p.x,p.y+b.y+.01,p.z);o.quaternion.copy(b.q);o.scale.setScalar(b.k);o.updateMatrix();shards.setMatrixAt(i,o.matrix);dirty=true;b.done=b.rest})
   if(dirty)shards.instanceMatrix.needsUpdate=true
  },
  count:()=>big.length,
 }
 for(const b of bits)Object.defineProperty(b,'rest',{value:false,writable:true})
 const start=D.burst;D.burst=(...a)=>{const from=next;start(...a);for(let i=0;i<a[3];i++){const b=bits[(from+i)%N];b.rest=false;b.done=false}}
 return D
}
// Vigila los golpes de todos los autos y traduce el daño en piezas y partículas.
export function createWreckage(debris,effects,rivalBody){
 const seen=new Map(),cuts={},mats=teams.map(t=>new T.MeshStandardMaterial({color:t.colors[0],roughness:.4,metalness:.25,side:T.DoubleSide}))
 const tyre=new T.Mesh(new T.CylinderGeometry(.35,.35,.36,26).rotateZ(Math.PI/2),new T.MeshStandardMaterial({color:'#15161a',roughness:.9})),rim=new T.Mesh(new T.CylinderGeometry(.22,.22,.37,18).rotateZ(Math.PI/2),new T.MeshStandardMaterial({color:'#3a3f45',roughness:.4,metalness:.6}));tyre.add(rim);tyre.castShadow=true
 if(rivalBody){const g=rivalBody.lods[1]||rivalBody.lods[0],p=g.attributes.position,I=g.index,sets={1:[],2:[],3:[]};for(let i=0;i<I.count;i+=3){const a=[0,1,2].map(k=>I.getX(i+k)),x=a.reduce((q,k)=>q+p.getX(k),0)/3,y=a.reduce((q,k)=>q+p.getY(k),0)/3,z=a.reduce((q,k)=>q+p.getZ(k),0)/3,r=region(x,y,z);if(r)sets[r].push(...a)}
  for(const k in sets){if(!sets[k].length)continue;const h=new T.BufferGeometry(),map=new Map(),pos=[],idx=[];for(const i of sets[k]){if(!map.has(i)){map.set(i,pos.length/3);pos.push(p.getX(i),p.getY(i),p.getZ(i))}idx.push(map.get(i))}h.setAttribute('position',new T.Float32BufferAttribute(pos,3));h.setIndex(idx);h.computeBoundingBox();const c=h.boundingBox.getCenter(new T.Vector3()),size=h.boundingBox.getSize(new T.Vector3());h.translate(-c.x,-c.y,-c.z);h.computeVertexNormals();cuts[k]={g:h,c,size}}}
 const root=new T.Object3D(),at=new T.Vector3()
 return {
  reset(){seen.clear();debris.clear()},
  update(entries,road,player,dt){
   if(player)for(const {key,g,size} of player.shed.splice(0))debris.part(g,entries.find(e=>e.player).car,g.position.clone(),size,typeof key==='string')
   for(const e of entries){
    const c=e.car,d=c.damage;let m=seen.get(e);if(!m)seen.set(e,m={hits:c.hits,out:{},total:0})
    const total=d.wl+d.wr+d.rear+d.left+d.right+d.engine
    if(c.hits!==m.hits||total>m.total+.02){
     const grow=total-m.total;m.hits=c.hits;m.total=total
     if(grow>.02){const z=d.rear+d.engine>d.wl+d.wr?-2.1:2.4;debris.burst(c,z,(Math.random()-.5)*1.4,Math.min(26,4+Math.floor(grow*26)),teams[e.team%10]?.colors[0]||'#15306f')}
    }
    if(total<m.total-.05){m.total=total;m.out={}}
    if(!e.player){
     const out={1:d.wl>=LOOSE.wing,2:d.wr>=LOOSE.wing,3:d.rear>=LOOSE.rear};for(let i=0;i<4;i++)out['w'+i]=d['w'+i]>=LOOSE.wheel
     for(const k in out){if(!out[k]||m.out[k])continue;m.out[k]=true;const p=road.sample(c.s,c.d);root.position.set(p.x,p.y,p.z);root.rotation.set(0,-p.h-c.e,0);root.updateMatrixWorld()
      let obj,pos,size;if(k[0]==='w'){obj=tyre.clone();pos=at.set(+k[1]%2?.78:-.78,.35,+k[1]<2?-1.8:1.6);size=new T.Vector3(.36,.7,.7)}else if(cuts[k]){obj=new T.Mesh(cuts[k].g,mats[e.team%10]);obj.castShadow=true;pos=at.copy(cuts[k].c);size=cuts[k].size}else continue
      pos=root.localToWorld(pos.clone());obj.quaternion.copy(root.quaternion);debris.part(obj,c,pos,size,k[0]==='w')}
    }
    // Chispas del fondo o del alerón colgando, humo y fuego del motor.
    const u=Math.abs(c.u),dangling=[d.wl,d.wr].some(x=>x>.3&&x<LOOSE.wing),lost=[0,1,2,3].filter(i=>d['w'+i]>=LOOSE.wheel)
    if(u>9&&(lost.length||dangling)&&Math.random()<dt*34){const i=lost[Math.floor(Math.random()*lost.length)],x=lost.length?(i%2?.8:-.8):(d.wl>d.wr?-.6:.6),z=lost.length?(i<2?1.8:-1.6):2.7,p=road.sample(c.s+z*Math.cos(c.e)-x*Math.sin(c.e),c.d+x*Math.cos(c.e)+z*Math.sin(c.e));for(let j=0;j<4;j++)effects.emit(0,p.x,p.y+.04,p.z,(Math.random()-.5)*4+Math.sin(p.h)*u*.5,Math.random()*2.6,(Math.random()-.5)*4-Math.cos(p.h)*u*.5,.3+Math.random()*.5)}
    if(d.engine>.3&&Math.random()<dt*(10+d.engine*26)){const p=road.sample(c.s-1.9,c.d);effects.emit(d.engine>.6?4:1,p.x,p.y+.65,p.z,(Math.random()-.5),1.3+Math.random(),(Math.random()-.5),1.6);if(d.engine>.75)effects.emit(5,p.x,p.y+.5,p.z,(Math.random()-.5)*.6,1.6,(Math.random()-.5)*.6,.4)}
   }
   debris.update(dt)
  },
 }
}
