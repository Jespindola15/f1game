import * as T from 'three'
import {FINE} from './gfx/layers.js'
// Chispas, humo, polvo y marcas de neumático con reservas fijas: no se crea basura por cuadro.
export function createEffects(scene,quality,day=1){
 const N=[260,620,1000][quality],pos=new Float32Array(N*3).fill(-1e4),vel=new Float32Array(N*3),life=new Float32Array(N),max=new Float32Array(N).fill(1),kind=new Float32Array(N),data=new Float32Array(N*4)
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));g.setAttribute('data',new T.BufferAttribute(data,4).setUsage(T.DynamicDrawUsage))
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{px:{value:700},day:{value:day}},
  vertexShader:'attribute vec4 data; varying vec4 v; uniform float px; void main(){v=data;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(220.,data.x*px/max(.3,-p.z));}',
  fragmentShader:'varying vec4 v; uniform float day; void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;vec3 c=v.z<.5?mix(vec3(1.,.35,.05),vec3(1.,.93,.6),v.y):v.z<1.5?vec3(.86):v.z<2.5?vec3(.55,.46,.33):v.z<3.5?vec3(.07):v.z<4.5?vec3(.1,.1,.11):v.z>5.5?vec3(.66,.7,.76):mix(vec3(1.,.2,.02),vec3(1.,.8,.3),v.y);float a=v.z<.5?1.-r*r:(1.-r)*v.w*v.y;c*=v.z<.5||(v.z>4.5&&v.z<5.5)?7.:day*.62;gl_FragColor=vec4(c,a);}'})
 const points=new T.Points(g,m);points.frustumCulled=false;points.renderOrder=5;points.layers.set(FINE);scene.add(points)
 let next=0
 function emit(k,x,y,z,vx,vy,vz,t){const i=next++%N;pos.set([x,y,z],i*3);vel.set([vx,vy,vz],i*3);life[i]=max[i]=t;kind[i]=k}
 const S=[200,500,900][quality],skid=new Float32Array(S*12).fill(-1e4),shade=new Float32Array(S*4),index=[];for(let i=0;i<S;i++)index.push(i*4,i*4+1,i*4+2,i*4+2,i*4+1,i*4+3)
 const sg=new T.BufferGeometry();sg.setAttribute('position',new T.BufferAttribute(skid,3));sg.setAttribute('shade',new T.BufferAttribute(shade,1));sg.setIndex(index)
 const sm=new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,side:T.DoubleSide,vertexShader:'attribute float shade; varying float s; void main(){s=shade;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float s; void main(){gl_FragColor=vec4(.03,.03,.035,s*.55);}'})
 const marks=new T.Mesh(sg,sm);marks.frustumCulled=false;scene.add(marks)
 let mark=0;const trail=Array.from({length:4},()=>null),a=new T.Vector3(),r=new T.Vector3()
 return {
  emit,
  hit(root,c,strength){
   const n=Math.min(44,Math.floor(strength*4)),front=c.damage.front>=c.damage.rear
   for(let i=0;i<n;i++){a.set((Math.random()-.5)*1.9,.12+Math.random()*.45,front?-2.5:2.3);root.localToWorld(a);const f=r.set((Math.random()-.5)*9,1+Math.random()*5,-c.u*.55+(Math.random()-.5)*8).applyQuaternion(root.quaternion);emit(i%6?0:3,a.x,a.y,a.z,f.x,f.y,f.z,.35+Math.random()*.7)}
  },
  // Estela de agua: cada auto levanta una nube que crece con la velocidad y tapa la vista al que sigue.
  spray(entries,road,cam,sky){
   if(sky.wet<.1)return
   for(const e of entries){const c=e.car;if(c.u<14||c.out||e.out)continue;const k=Math.min(1,c.u/75)*Math.min(1,sky.wet*1.5);if(Math.random()>k*.95)continue
    const s=c.s-2.3,p=road.sample(s,c.d),far=(p.x-cam.position.x)**2+(p.z-cam.position.z)**2;if(far>26000||(e.player&&Math.random()<.75))continue
    const side=(Math.random()<.5?-1:1)*(.75+Math.random()*.2),h=p.h,vx=Math.sin(h)*c.u*.5,vz=-Math.cos(h)*c.u*.5;for(let i=0;i<2;i++)emit(6,p.x+Math.cos(h)*side+(Math.random()-.5)*.7,p.y+.25+Math.random()*.4,p.z+Math.sin(h)*side+(Math.random()-.5)*.7,vx+(Math.random()-.5)*4,1.5+Math.random()*3.4,vz+(Math.random()-.5)*4,.7+Math.random()*.7)}
  },
  wheels(root,c,axle,sky=null){
   r.set(1,0,0).applyQuaternion(root.quaternion)
   c.wheels.forEach((w,i)=>{
    axle[i].hub.getWorldPosition(a);a.y-=axle[i].radius-.012
    const loose=w.surface==='grass'||w.surface==='gravel',slide=Math.max(Math.abs(w.alpha)-.15,(Math.abs(w.slip)-1.02)*.22,0)*Math.min(1,Math.abs(c.u)/10)
    if(loose&&Math.abs(c.u)>7&&Math.random()<.4)emit(2,a.x,a.y+.06,a.z,(Math.random()-.5)*3,1+Math.random()*1.6,(Math.random()-.5)*3,.7)
    if(!loose&&!(sky?.wet>.2)&&slide>.05&&Math.random()<slide*4)emit(1,a.x,a.y+.1,a.z,(Math.random()-.5),.7,(Math.random()-.5),.9)
    if(!loose&&slide>.025){
     const half=i<2?.14:.18,now=[a.x-r.x*half,a.y,a.z-r.z*half,a.x+r.x*half,a.y,a.z+r.z*half],old=trail[i],s=Math.min(1,slide*6)
     if(old&&Math.hypot(now[0]-old.p[0],now[2]-old.p[2])>.45){if(Math.hypot(now[0]-old.p[0],now[2]-old.p[2])<6){const k=mark++%S;skid.set([...old.p,...now],k*12);shade.set([old.s,old.s,s,s],k*4);sg.attributes.position.needsUpdate=sg.attributes.shade.needsUpdate=true}trail[i]={p:now,s}}
     else if(!old)trail[i]={p:now,s}
    }else trail[i]=null
   })
  },
  update(dt,height){
   m.uniforms.px.value=height
   for(let i=0;i<N;i++){
    if(life[i]<=0)continue
    life[i]-=dt;const j=i*3,k=kind[i],f=Math.max(0,life[i]/max[i])
    if(k===0||k===3)vel[j+1]-=9.8*dt;else{vel[j]*=1-1.5*dt;vel[j+2]*=1-1.5*dt}
    pos[j]+=vel[j]*dt;pos[j+1]+=vel[j+1]*dt;pos[j+2]+=vel[j+2]*dt
    data.set(k===6?[1.1+(1-f)*4.2,f,6,.15]:k===4?[.5+(1-f)*2.4,f,4,.75]:k===5?[.35+.3*f,f,5,1]:k===0?[.028,f,0,1]:k===3?[.07,f,3,1]:[k===1?.35+(1-f)*1.5:.2+(1-f)*.9,f,k,k===1?.3:.5],i*4)
    if(life[i]<=0)pos[j+1]=-1e4
   }
   g.attributes.position.needsUpdate=g.attributes.data.needsUpdate=true
  },
 }
}
