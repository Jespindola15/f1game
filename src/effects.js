import * as T from 'three'
import {FINE} from './gfx/layers.js'
import {groundUniforms} from './gfx/planar.js'
// Chispas, humo, polvo y marcas de neumático con reservas fijas: no se crea basura por cuadro.
export function createEffects(scene,quality,day=1){
 const N=[420,1000,1800][quality],pos=new Float32Array(N*3).fill(-1e4),vel=new Float32Array(N*3),life=new Float32Array(N),max=new Float32Array(N).fill(1),kind=new Float32Array(N),data=new Float32Array(N*4),seed=Float32Array.from({length:N},Math.random),big=new Float32Array(N).fill(4)
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));g.setAttribute('data',new T.BufferAttribute(data,4).setUsage(T.DynamicDrawUsage))
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{px:{value:700},day:{value:day},sky:groundUniforms.skyTone},
  vertexShader:'attribute vec4 data; varying vec4 v; uniform float px; void main(){v=data;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(v.z>6.5?9.:v.z>5.5?460.:220.,data.x*px/max(.3,-p.z));}',
  fragmentShader:`varying vec4 v; uniform float day; uniform vec3 sky;
  float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
  void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;
  // Agua en el aire: 6 es la nube que queda flotando, con grumos; 7, las gotas gruesas que tiran las ruedas.
  if(v.z>5.5){float a;vec3 w=sky*1.18+.03;if(v.z<6.5){float g=v.w*6.2831;vec2 q=mat2(cos(g),-sin(g),sin(g),cos(g))*(gl_PointCoord-.5);float m=n2(q*4.+v.w*91.+v.y*.8)*.62+n2(q*10.-v.w*37.)*.38;a=smoothstep(1.,.1,r)*smoothstep(.18,.78,m)*v.y*smoothstep(1.,.86,v.y)*.46;w*=.9+.28*m;}else a=(1.-r*r)*min(1.,v.y*2.)*.5;gl_FragColor=vec4(w,a);return;}
  vec3 c=v.z<.5?mix(vec3(1.,.35,.05),vec3(1.,.93,.6),v.y):v.z<1.5?vec3(.86):v.z<2.5?vec3(.55,.46,.33):v.z<3.5?vec3(.07):v.z<4.5?vec3(.1,.1,.11):mix(vec3(1.,.2,.02),vec3(1.,.8,.3),v.y);float a=v.z<.5?1.-r*r:(1.-r)*v.w*v.y;c*=v.z<.5||(v.z>4.5&&v.z<5.5)?7.:day*.62;gl_FragColor=vec4(c,a);}`})
 const points=new T.Points(g,m);points.frustumCulled=false;points.renderOrder=5;points.layers.set(FINE);scene.add(points)
 let next=0
 function emit(k,x,y,z,vx,vy,vz,t,size=4){const i=next++%N;big[i]=size;pos.set([x,y,z],i*3);vel.set([vx,vy,vz],i*3);life[i]=max[i]=t;kind[i]=k}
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
  // Estela de agua. Cada rueda trasera levanta una cortina que sube y se abre; el difusor tira una
  // nube más alta. Cerca se ven además las gotas sueltas, y las delanteras salpican hacia los costados.
  spray(entries,road,cam,sky,dt=1/60){
   if(sky.wet<.1)return
   for(const e of entries){const c=e.car;if(c.u<9||c.out||e.out)continue
    const k=Math.min(1,(c.u-6)/62)*Math.min(1,sky.wet*1.5),p=road.sample(c.s,c.d),far=Math.hypot(p.x-cam.position.x,p.z-cam.position.z);if(far>170)continue
    const h=p.h+c.e,sx=Math.sin(h),cz=Math.cos(h),put=(kind,back,side,up,drag,out,lift,mess,life,size)=>{const w=c.u*drag;emit(kind,p.x-sx*back+cz*side,p.y+up,p.z+cz*back+sx*side,sx*w+cz*out+(Math.random()-.5)*mess,lift*(.6+Math.random()*.8),-cz*w+sx*out+(Math.random()-.5)*mess,life*(.75+Math.random()*.5),size)}
    const times=(rate)=>{const n=rate*dt;return Math.floor(n)+(Math.random()<n%1?1:0)},flip=()=>Math.random()<.5?-1:1
    for(let n=times(k*(far<70?80:34));n>0;n--){const side=flip();Math.random()<.65?put(6,1.75+Math.random()*.5,side*(.72+Math.random()*.2),.2+Math.random()*.35,.55,side*(.4+Math.random()*1.6),2.2+3*k,2.4,.95,3.2+2.4*k):put(6,2.5,(Math.random()-.5)*.7,.35+Math.random()*.3,.62,0,3.6+3.4*k,1.6,1.15,3.8+2.6*k)}
    if(far<30){for(let n=times(k*(e.player?120:70));n>0;n--){const front=Math.random()<.45,side=flip();put(7,front?-1.55:1.85,side*(front?.80+Math.random()*.16:.62+Math.random()*.34),.12+Math.random()*(front?.4:.6),.78,side*(front?1.4+Math.random()*2.6:Math.random()*1.6),1.6+Math.random()*3.4*k,1.8,.34,0)}
     if(e.player)for(let n=times(k*16);n>0;n--){const side=flip();put(6,-1.35,side*.86,.16,.72,side*2.1,1.1,1.2,.34,.9)}}
   }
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
    if(k===0||k===3||k>6)vel[j+1]-=9.8*dt;else{vel[j]*=1-1.5*dt;vel[j+2]*=1-1.5*dt}
    pos[j]+=vel[j]*dt;pos[j+1]+=vel[j+1]*dt;pos[j+2]+=vel[j+2]*dt
    data.set(k===8?[.05+.12*(1-f),f,6,seed[i]]:k===6?[.5+(1-f)**.7*big[i],f,6,seed[i]]:k===7?[.005+.011*seed[i]*seed[i],f,7,1]:k===4?[.5+(1-f)*2.4,f,4,.75]:k===5?[.35+.3*f,f,5,1]:k===0?[.028,f,0,1]:k===3?[.07,f,3,1]:[k===1?.35+(1-f)*1.5:.2+(1-f)*.9,f,k,k===1?.3:.5],i*4)
    if(life[i]<=0)pos[j+1]=-1e4
   }
   g.attributes.position.needsUpdate=g.attributes.data.needsUpdate=true
  },
 }
}
