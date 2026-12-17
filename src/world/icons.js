import * as T from 'three'
import {canvas} from '../art.js'
// Geometría con color por vértice fusionada en una sola malla por estructura.
export function build(){
 const pos=[],col=[],idx=[],c=new T.Color()
 const B={
  quad(a,b,d,e,color,shade=1){const i=pos.length/3;c.set(color).multiplyScalar(shade);for(const p of [a,b,d,e]){pos.push(...p);col.push(c.r,c.g,c.b)}idx.push(i,i+1,i+2,i,i+2,i+3);return B},
  box(x,y,z,w,h,l,color){const X=[x-w/2,x+w/2],Y=[y,y+h],Z=[z-l/2,z+l/2],q=(a,b,d,e)=>B.quad(a,b,d,e,color)
   q([X[0],Y[0],Z[1]],[X[1],Y[0],Z[1]],[X[1],Y[1],Z[1]],[X[0],Y[1],Z[1]]);q([X[1],Y[0],Z[0]],[X[0],Y[0],Z[0]],[X[0],Y[1],Z[0]],[X[1],Y[1],Z[0]])
   q([X[1],Y[0],Z[1]],[X[1],Y[0],Z[0]],[X[1],Y[1],Z[0]],[X[1],Y[1],Z[1]]);q([X[0],Y[0],Z[0]],[X[0],Y[0],Z[1]],[X[0],Y[1],Z[1]],[X[0],Y[1],Z[0]])
   q([X[0],Y[1],Z[1]],[X[1],Y[1],Z[1]],[X[1],Y[1],Z[0]],[X[0],Y[1],Z[0]]);return B},
  beam(a,b,r,color){const A=new T.Vector3(...a),D=new T.Vector3(...b).sub(A),u=new T.Vector3(0,1,0);if(Math.abs(D.clone().normalize().y)>.95)u.set(1,0,0)
   const p=D.clone().cross(u).normalize().multiplyScalar(r),q=D.clone().cross(p).normalize().multiplyScalar(r),k=[[1,1],[1,-1],[-1,-1],[-1,1]].map(([s,t])=>A.clone().addScaledVector(p,s).addScaledVector(q,t))
   for(let i=0;i<4;i++){const m=k[i],n=k[(i+1)%4];B.quad(m.toArray(),n.toArray(),n.clone().add(D).toArray(),m.clone().add(D).toArray(),color,.85+.1*(i%2))}return B},
  geometry(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx);const f=g.toNonIndexed();f.computeVertexNormals();f.computeBoundingSphere();return f},
 }
 return B
}
export const painted=()=>new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:.08,side:T.DoubleSide})

// Módulo de tribuna de 20 m: gradas, butacas, pasillos, barandas, cerchas y techo.
export const ROWS=13,RISE=.46,DEPTH=.86,BASE=2.6
export const seat=r=>({z:1.1+r*DEPTH,y:BASE+r*RISE})
export function stand(seats,accent,roof=true){
 const B=build(),back=1+ROWS*DEPTH+.8,top=BASE+ROWS*RISE
 for(let r=0;r<ROWS;r++){const {z,y}=seat(r);B.box(0,y-.5,z,20,.5,DEPTH,r%2?'#a9adb0':'#b4b8ba')
  for(const [x,w] of [[-5.35,8.7],[5.35,8.7]]){B.box(x,y+.36,z+.12,w,.07,.42,seats);B.box(x,y+.4,z+.36,w,.42,.07,seats)}
  B.box(0,y,z-.2,1.5,.23,.42,'#e7c23d')}
 B.box(0,0,.35,20,BASE+.35,.18,'#dadde0');B.box(0,BASE*.45,.24,20,.9,.06,accent)
 for(let x=-10;x<=10;x+=2)B.beam([x,BASE+.3,.4],[x,BASE+1.35,.4],.03,'#7a838a')
 B.beam([-10,BASE+1.35,.4],[10,BASE+1.35,.4],.035,'#7a838a');B.beam([-10,BASE+.85,.4],[10,BASE+.85,.4],.025,'#7a838a')
 for(const x of [-10,-3.4,3.4,10]){B.beam([x,0,3.2],[x,seat(3).y,3.6],.13,'#5a646c');B.beam([x,0,back-.4],[x,roof?top+5.2:top+.6,back-.4],.17,'#4d575f');B.beam([x,0,3.2],[x,top-.4,back-.5],.09,'#5a646c')
  if(roof){B.beam([x,top+5.2,back-.4],[x,top+4.3,-.8],.12,'#e4e7e9');B.beam([x,top+3.1,back-.4],[x,top+4.25,2],.08,'#e4e7e9');for(let k=0;k<4;k++){const z=back-.6-k*2.6;B.beam([x,top+3.15+k*.22,z],[x,top+5.1-k*.2,z-1.3],.05,'#c9ced2')}}}
 B.quad([-10,0,back],[10,0,back],[10,top+1.1,back],[-10,top+1.1,back],'#8b949a')
 if(roof){B.box(0,top+5.25,back/2-.6,20.3,.16,back+1.4,'#eef1f2');B.box(0,top+4.2,-1.2,20.3,.75,.14,accent)}
 return B.geometry()
}
// Bloque TecPro: módulo gris con cara de color, correas y base.
export function tecpro(face){const B=build();B.box(0,.04,0,1.48,1.16,.62,'#b9bec3');B.box(0,.1,.33,1.4,1.02,.06,face);for(const x of [-.5,.5])B.box(x,.06,.37,.09,1.12,.03,'#23282d');B.box(0,0,0,1.5,.06,.7,'#33393f');return B.geometry()}

// Peralte abandonado de Monza: arco de hormigón que cruza por encima de la pista.
export function banking(at,s,ground){
 const B=build(),o=at(s,0),R=330,half=250,gap=19,N=100,lat=[Math.cos(o.h),Math.sin(o.h)],fwd=[Math.sin(o.h),-Math.cos(o.h)],pts=[]
 for(let i=0;i<=N;i++){
  const t=-half+2*half*i/N,a=t/R,x=o.x+lat[0]*R*Math.sin(a)+fwd[0]*R*(1-Math.cos(a)),z=o.z+lat[1]*R*Math.sin(a)+fwd[1]*R*(1-Math.cos(a))
  const nx=-lat[0]*Math.sin(a)+fwd[0]*Math.cos(a),nz=-lat[1]*Math.sin(a)+fwd[1]*Math.cos(a),lift=Math.max(0,1-Math.abs(t)/170),y=Math.max(o.y+7.4*lift*lift*(3-2*lift),ground(x,z)+.9)
  pts.push({t,in:[x+nx*5,y,z+nz*5],out:[x-nx*5,y+6.6,z-nz*5],g:ground(x,z)-1})
 }
 const tone=i=>['#a39e93','#99948a','#aba699','#948f86'][(i*7)%4]
 for(let i=0;i<N;i++){const a=pts[i],b=pts[i+1],open=Math.abs((a.t+b.t)/2)<gap
  B.quad(a.in,b.in,b.out,a.out,tone(i));B.beam([a.out[0],a.out[1]+.8,a.out[2]],[b.out[0],b.out[1]+.8,b.out[2]],.08,'#7d7f80');B.beam(a.out,[a.out[0],a.out[1]+.9,a.out[2]],.06,'#7d7f80')
  if(open){const low=p=>[p[0],p[1]-.7,p[2]];B.quad(low(a.in),low(b.in),b.in,a.in,'#8a857b');const u=[a,b].map(p=>[p.out[0],p.in[1]-.7,p.out[2]]);B.quad(low(a.in),low(b.in),u[1],u[0],'#6d6963');B.quad(u[0],u[1],b.out,a.out,'#8a857b')}
  else for(const k of ['in','out'])B.quad([a[k][0],a.g,a[k][2]],[b[k][0],b.g,b[k][2]],b[k],a[k],k==='in'?'#87906f':tone(i+1),.9)
 }
 for(const e of pts.filter((p,i)=>i&&Math.abs(Math.abs(p.t)-gap)<half/N+.1))B.quad([e.in[0],e.g,e.in[2]],[e.out[0],e.g,e.out[2]],e.out,e.in,'#8f897e')
 return B.geometry()
}
// Edificio de boxes largo siguiendo la recta: vidrio en tres plantas y cubierta quebrada.
export function wing(at,from,to,near,depth){
 const B=build(),n=Math.round((to-from)/10),P=(i,d,y)=>{const p=at(from+i*10,d);return [p.x,p.base+y,p.z]},roof=i=>{const u=i/n*6,k=Math.floor(u),f=u-k;return 14.5+f*(5.5+k%2*2.5)}
 for(let i=0;i<n;i++){
  const h=roof(i),g=(roof(i+1)<h-1?h+.8:roof(i+1)),f=near
  B.quad(P(i,f,-3),P(i+1,f,-3),P(i+1,f,4.4),P(i,f,4.4),i%2?'#2b3138':'#343b43');B.quad(P(i+.12,f-.06,0),P(i+.88,f-.06,0),P(i+.88,f-.06,3.6),P(i+.12,f-.06,3.6),'#c8ced3')
  for(const y of [4.4,8.6])B.quad(P(i,f-1.8,y),P(i+1,f-1.8,y),P(i+1,f-1.8,y+.5),P(i,f-1.8,y+.5),'#f2f4f5').quad(P(i,f-1.8,y+.5),P(i+1,f-1.8,y+.5),P(i+1,f,y+.5),P(i,f,y+.5),'#dfe3e6')
  for(const [a,b] of [[4.9,8.5],[9.1,12.6]])B.quad(P(i+.04,f,a),P(i+.96,f,a),P(i+.96,f,b),P(i+.04,f,b),i%3?'#3f5d74':'#4b6c85')
  B.quad(P(i,f,12.6),P(i+1,f,12.6),P(i+1,f,g-1.1),P(i,f,h-1.1),'#e9edef')
  B.quad(P(i,f-4.5,h+.5),P(i+1,f-4.5,g+.5),P(i+1,f+depth,g-3),P(i,f+depth,h-3),'#f7f8f9');B.quad(P(i,f-4.5,h-.1),P(i+1,f-4.5,g-.1),P(i+1,f-4.5,g+.5),P(i,f-4.5,h+.5),'#c7102e')
  B.quad(P(i,f+depth,-3),P(i+1,f+depth,-3),P(i+1,f+depth,g-3),P(i,f+depth,h-3),'#b8c0c6')
 }
 for(const i of [0,n])B.quad(P(i,near,-3),P(i,near+depth,-3),P(i,near+depth,roof(i?n-.01:0)-3),P(i,near,roof(i?n-.01:0)),'#dfe4e7')
 // La "hoja" de 30 m que corona la entrada.
 const m=n*.62;B.quad(P(m,near-5,14),P(m+3.4,near-5,16),P(m+4.6,near+depth*.4,30),P(m+3.8,near+depth*.4,30),'#ffffff').quad(P(m,near-4.6,14),P(m+3.4,near-4.6,16),P(m+4.6,near+depth*.4+.5,30),P(m+3.8,near+depth*.4+.5,30),'#cfd6da')
 return B.geometry()
}
export function steelArch(radius,tube=.9){const g=new T.TorusGeometry(radius,tube,10,44,Math.PI);g.scale(1,1,1);return g}
export const helipad=()=>canvas(256,256,c=>{c.fillStyle='#565c60';c.fillRect(0,0,256,256);c.strokeStyle='#f4f4f0';c.lineWidth=9;c.beginPath();c.arc(128,128,108,0,7);c.stroke();c.fillStyle='#f4f4f0';c.font='900 150px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText('H',128,136)})

// Boxes propios de cada circuito: garajes abiertos, planta vidriada, terraza y cubierta.
export function pits(at,from,to,near,style,teams){
 const B=build(),bay=6.33,n=Math.round((to-from)/bay),P=(i,d,y)=>{const p=at(from+i*bay,d);return [p.x,p.base+y,p.z]},F=near,D=near+13,S=style
 const wall=(a,b,d,y0,y1,c,k=1)=>B.quad(P(a,d,y0),P(b,d,y0),P(b,d,y1),P(a,d,y1),c,k),slab=(a,b,d0,d1,y,c,k=1)=>B.quad(P(a,d0,y),P(b,d0,y),P(b,d1,y),P(a,d1,y),c,k),side=(i,d0,d1,y0,y1,c,k=1)=>B.quad(P(i,d0,y0),P(i,d1,y0),P(i,d1,y1),P(i,d0,y1),c,k)
 for(let i=0;i<n;i++){
  const t=teams[Math.floor(i/3)%teams.length],a=i+.07,b=i+.93
  wall(i,a,F,-1.6,4.2,S.post);wall(b,i+1,F,-1.6,4.2,S.post);side(a,F,D,-.02,3.5,'#c9ced2');side(b,F,D,-.02,3.5,'#c9ced2');wall(a,b,D-.2,-.02,3.5,t);slab(a,b,F,D,-.01,'#8d949a');slab(a,b,F,D,3.5,'#e6eaec')
  for(const d of [3,6.5,10])slab(a+.2,b-.2,F+d,F+d+.35,3.46,'#ffffff')
  wall(a,b,F-.02,3.35,4.2,t);wall(i+.3,i+.7,F-.05,3.55,4,'#ffffff')
  slab(i,i+1,F-1.6,F,4.2,S.trim);wall(i,i+1,F-1.6,4.2,4.65,S.trim);slab(i,i+1,F-1.6,F+1.2,4.65,'#aeb5ba')
  for(let k=0;k<3;k++){const u=i+k/3;wall(u+.02,u+.315,F+1.2,4.8,S.top-.35,S.glass,.9+.12*((i*3+k)%3));if(S.fins)side(u,F+.35,F+1.25,4.65,S.top,S.trim)}
  wall(i,i+1,F+1.22,4.65,4.85,S.trim);wall(i,i+1,F+1.22,S.top-.4,S.top,S.trim)
  B.beam(P(i,F-1.5,5.6),P(i+1,F-1.5,5.6),.03,'#6c767e');B.beam(P(i,F-1.5,4.65),P(i,F-1.5,5.6),.03,'#6c767e')
  slab(i,i+1,F-S.over,D+.6,S.top+.35,S.roof);slab(i,i+1,F-S.over,D+.6,S.top,'#d5dade',.8);wall(i,i+1,F-S.over,S.top,S.top+.35,S.edge);wall(i,i+1,D+.6,-2.5,S.top+.35,'#c3cacf');
  for(const q of [.2,.6])if(i%2)wall(i+q,i+q+.22,D+.65,1,3,'#41515e')
  if(i%6===2){for(const d of [4,8]){const u=P(i+.3,F+d,S.top+.35);B.box(u[0],u[1],u[2],1.6,1.1,1.6,'#b7bec3')}}
  if(i%9===5)B.beam(P(i,F+2,S.top),P(i,F+2,S.top+5.5),.06,'#e8eaec')
 }
 for(const i of [0,n])side(i,F,D+.6,-2.5,S.top+.35,S.post)
 // Torre de control en un extremo.
 const T0=n-5,T1=n-2,h=S.top+9;for(const d of [F+1,D-2])wall(T0,T1,d,S.top,h,S.post);for(const i of [T0,T1])side(i,F+1,D-2,S.top,h,S.post);wall(T0-.2,T1+.2,F+.2,h-3.4,h-.6,S.glass);side(T0-.2,F+.2,D-1.5,h-3.4,h-.6,S.glass);side(T1+.2,F+.2,D-1.5,h-3.4,h-.6,S.glass);slab(T0-.5,T1+.5,F-.6,D-1,h,S.roof);slab(T0-.5,T1+.5,F-.6,D-1,h-.4,S.edge)
 // Podio suspendido sobre la calle de boxes.
 if(S.podium){const m=Math.floor(n*.55);for(const i of [m,m+2.4]){B.beam(P(i,F,4.4),P(i,F-5.2,6.4),.16,'#d9dee1');B.beam(P(i,F,S.top),P(i,F-5.2,6.5),.1,'#d9dee1')}slab(m,m+2.4,F-5.4,F,6.5,'#e9edef');wall(m,m+2.4,F-5.4,6,7.6,S.edge);slab(m,m+2.4,F-5.4,F,6,'#9aa3a9');wall(m+.1,m+2.3,F-.1,6.6,S.top+2.2,S.edge)}
 return B.geometry()
}
export const PITS={
 monza:{post:'#dfe2e1',trim:'#f2f3f1',glass:'#35505f',roof:'#c9cfd0',edge:'#b3131c',top:9.4,over:3.2,fins:true,podium:true},
 spielberg:{post:'#343b44',trim:'#8d979f',glass:'#274056',roof:'#3c454e',edge:'#1b2f63',top:10.2,over:5.4,fins:false,podium:false},
}
// Cinta de asfalto u hormigón paralela a la pista.
export function strip(at,from,to,d0,d1,lift=.03){
 const pos=[],uv=[],idx=[],n=Math.ceil((to-from)/5),m=Math.ceil(Math.abs(d1-d0)/8);for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){const p=at(from+i*(to-from)/n,d0+(d1-d0)*j/m);pos.push(p.x,p.y+lift,p.z);uv.push(p.x/5.7,p.z/5.7);if(i&&j){const k=i*(m+1)+j;idx.push(k-m-2,k-1,k-m-1,k-m-1,k-1,k)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();if(g.attributes.normal.getY(0)<0){for(let i=0;i<idx.length;i+=3)[idx[i],idx[i+1]]=[idx[i+1],idx[i]];g.setIndex(idx);g.computeVertexNormals()}return g
}
