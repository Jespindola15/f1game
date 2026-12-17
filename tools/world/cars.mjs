// Adapta carrocerías externas a los ejes del RB22: quita sus ruedas, escala por distancia entre ejes,
// clasifica pintura y carbono, y deja un GLB intermedio que process.mjs reduce y comprime.
// Uso: node cars.mjs carpetaFuente salida [nombre]
import fs from 'node:fs'
import sharp from 'sharp'
import {Document,NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS),[,,src,out,only]=process.argv
// Ejes del RB22 en coordenadas del juego: x derecha, y arriba, -z adelante.
const AXLE={front:-1.801,rear:1.601,y:.35}
const CARS={
 vista:{file:'c_vistra.glb',front:1,mask:1,box:[70,100,180],wheel:[46,100,33.4,144.9,35]},
 base:{file:'c_generic.glb',front:1,paint:/^Material\.001$/},
}
for(const [name,o] of Object.entries(CARS)){if(only&&only!==name)continue
 const doc=await io.read(src+'/'+o.file),T=[];const scene=doc.getRoot().getDefaultScene()||doc.getRoot().listScenes()[0],jobs=[]
 scene.traverse(n=>{const m=n.getMesh();if(m)for(const p of m.listPrimitives())if(p.getMode()===4)jobs.push([n,p])})
 for(const [n,p] of jobs){const M=n.getWorldMatrix(),P=p.getAttribute('POSITION'),N=p.getAttribute('NORMAL'),U=p.getAttribute('TEXCOORD_0'),I=p.getIndices(),mat=p.getMaterial(),tex=mat?.getBaseColorTexture(),e=[],f=[]
  let img=null;if(tex&&o.mask)img=o.img??=await sharp(Buffer.from(tex.getImage())).resize(2048,2048,{fit:'fill'}).removeAlpha().raw().toBuffer()
  const V=[];for(let i=0;i<P.getCount();i++){P.getElement(i,e);if(N)N.getElement(i,f);else f.splice(0,3,0,0,0);const q=[0,1,2].map(k=>M[k]*e[0]+M[4+k]*e[1]+M[8+k]*e[2]+M[12+k]),r=[0,1,2].map(k=>M[k]*f[0]+M[4+k]*f[1]+M[8+k]*f[2]),l=Math.hypot(...r)||1;let u=[0,0];if(U)U.getElement(i,u);V.push([...q,...r.map(x=>x/l),...u])}
  const c=I?I.getCount():P.getCount();for(let i=0;i+2<c;i+=3)T.push({v:[0,1,2].map(k=>V[I?I.getScalar(i+k):i+k]),mat:mat?.getName()||'',color:mat?.getBaseColorFactor(),img})}
 // Sin normales en el archivo: se calculan por cara con suavizado de 40 grados.
 const raw=jobs.some(([,p])=>!p.getAttribute('NORMAL'))
 // Componentes conexas por posición, para reconocer las ruedas.
 const id=new Map(),par=[],find=i=>{while(par[i]!==i)i=par[i]=par[par[i]];return i},key=v=>v.slice(0,3).map(x=>x.toFixed(3)).join()
 for(const t of T){t.k=t.v.map(v=>{const k=key(v);let i=id.get(k);if(i===undefined){i=par.length;id.set(k,i);par.push(i)}return i});const a=find(t.k[0]);for(const j of [1,2])par[find(t.k[j])]=a}
 if(raw){const fan=new Map(),fn=t=>{const [a,b,c]=t.v,u=[0,1,2].map(k=>b[k]-a[k]),w=[0,1,2].map(k=>c[k]-a[k]),n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];t.a=Math.hypot(...n)||1e-9;t.n=n.map(x=>x/t.a)}
  for(const t of T){fn(t);for(const k of t.k){if(!fan.has(k))fan.set(k,[]);fan.get(k).push(t)}}
  for(const t of T)t.v=t.v.map((v,i)=>{const n=[0,0,0];for(const q of fan.get(t.k[i]))if(q.n[0]*t.n[0]+q.n[1]*t.n[1]+q.n[2]*t.n[2]>.766)for(let k=0;k<3;k++)n[k]+=q.n[k]*q.a;const l=Math.hypot(...n)||1;return [v[0],v[1],v[2],...n.map(x=>x/l),v[6],v[7]]})}
 const comp=new Map();for(const t of T){const r=find(t.k[0]);let c=comp.get(r);if(!c)comp.set(r,c={lo:[1e9,1e9,1e9],hi:[-1e9,-1e9,-1e9],n:0,mats:new Set()});c.n++;c.mats.add(t.mat);for(const v of t.v)for(let k=0;k<3;k++){c.lo[k]=Math.min(c.lo[k],v[k]);c.hi[k]=Math.max(c.hi[k],v[k])}}
 const all=[...comp.values()],len=Math.max(...all.map(c=>c.hi[2]))-Math.min(...all.map(c=>c.lo[2]))
 const round=all.filter(c=>{const y=c.hi[1]-c.lo[1],z=c.hi[2]-c.lo[2];return (Math.abs(y-z)<.06*y||o.round&&[...c.mats].some(m=>o.round.test(m)))&&y>.1*len&&y<.2*len}).sort((a,b)=>b.n-a.n)
 if(process.env.VER)for(const c of all.filter(c=>c.n>150).sort((a,b)=>b.n-a.n).slice(0,24))console.log('   ',c.n,[...c.mats].join(),c.lo.map(x=>x.toFixed(2)).join(),c.hi.map(x=>x.toFixed(2)).join())
 console.log(name,'triángulos',T.length,'piezas',all.length,'largo',len.toFixed(2));for(const c of round.slice(0,10))console.log('  rueda',c.n,[...c.mats].join(),c.lo.map((x,k)=>((x+c.hi[k])/2).toFixed(3)).join(),'diám',(c.hi[1]-c.lo[1]).toFixed(3),'ancho',(c.hi[0]-c.lo[0]).toFixed(3))

 if(o.box&&process.env.VER){for(const sd of [-1,1]){const q=[];for(const t of T)for(const v of t.v)if(v[0]*sd>60&&v[2]>40&&v[1]<1.2)q.push(v);console.log('  apoyo',sd,[0,2].map(k=>Math.min(...q.map(v=>v[k])).toFixed(1)+'..'+Math.max(...q.map(v=>v[k])).toFixed(1)).join(' '))}}
 if(o.box){for(const sd of [-1,1]){const c={lo:[1e9,1e9,1e9],hi:[-1e9,-1e9,-1e9],n:0};for(const t of T)for(const v of t.v)if(v[0]*sd>o.box[0]&&v[2]>o.box[1]&&v[2]<o.box[2])for(let k=0;k<3;k++){c.lo[k]=Math.min(c.lo[k],v[k]);c.hi[k]=Math.max(c.hi[k],v[k])}console.log('  caja',sd,c.lo.map(x=>x.toFixed(1)).join(),c.hi.map(x=>x.toFixed(1)).join());if(o.wheel)round.push({lo:[Math.min(sd*o.wheel[0],sd*o.wheel[1]),o.wheel[2]-o.wheel[4],o.wheel[3]-o.wheel[4]],hi:[Math.max(sd*o.wheel[0],sd*o.wheel[1]),o.wheel[2]+o.wheel[4],o.wheel[3]+o.wheel[4]],n:0})}}
 if(!round.length)continue
 const D=Math.max(...round.map(c=>c.hi[1]-c.lo[1])),big=round.filter(c=>c.hi[1]-c.lo[1]>D*.8),cz=c=>(c.lo[2]+c.hi[2])/2*o.front,zs=big.map(cz),zf=Math.max(...zs),zr=Math.min(...zs),yc=big.reduce((a,c)=>a+(c.lo[1]+c.hi[1])/2,0)/big.length,xc=(Math.max(...big.map(c=>c.hi[0]))+Math.min(...big.map(c=>c.lo[0])))/2
 const s=(AXLE.rear-AXLE.front)/(zf-zr),mid=(zf+zr)/2,R=D/2*s
 const tx=o.front>0?([x,y,z])=>[-(x-xc)*s,(y-yc)*s+AXLE.y,-(z-mid)*s+(AXLE.front+AXLE.rear)/2]:null,rn=([x,y,z])=>[-x,y,-z]
 const wheels=big.map(c=>({c:tx(c.lo.map((x,k)=>(x+c.hi[k])/2)),w:(c.hi[0]-c.lo[0])*s})).map(w=>({x:Math.abs(w.c[0]),side:Math.sign(w.c[0]),z:w.c[2],in:Math.abs(w.c[0])-w.w/2}))
 console.log('  escala',s.toFixed(4),'radio',R.toFixed(3),wheels.map(w=>[w.side,w.x.toFixed(2),w.z.toFixed(2),'int',w.in.toFixed(2)].join(' ')).join(' | '))
 const groups={paint:[],carbon:[]};let cut=0
 for(const t of T){const v=t.v.map(q=>[...tx(q),...rn(q.slice(3,6)),q[6],q[7]]),m=[0,1,2].map(k=>(v[0][k]+v[1][k]+v[2][k])/3)
  if(wheels.some(w=>Math.sign(m[0])===w.side&&Math.abs(m[0])>w.in-.015&&Math.hypot(m[1]-AXLE.y,m[2]-w.z)<R*1.015)){cut++;continue}
  const [x,y,z]=[Math.abs(m[0]),m[1],m[2]],kind=o.mask?'paint':o.paint.test(t.mat)?'paint':'carbon'
  // Zonas que llevaban publicidad: pasan a ser pintura lisa.
  v.force=o.mask&&(y>.44&&y<.955&&z>.1&&z<1.62||z>1.7&&y>.72||z>1.9&&y>.5&&x>.16||z<-1.02&&x<.17)
  groups[kind].push(v)}
 let map=null
 if(o.mask){ // Máscara de pintura por píxel sobre las UV originales: bordes nítidos entre color y carbono.
  const W=2048,A=Buffer.alloc(W*W);for(let i=0;i<W*W;i++){const [r,g,b]=[o.img[i*3],o.img[i*3+1],o.img[i*3+2]];A[i]=b-r>14&&b>30||Math.min(r,g,b)>150||Math.max(r,g,b)-Math.min(r,g,b)>60?255:0}
  const soft=await sharp(A,{raw:{width:W,height:W,channels:1}}).median(9).toColourspace('b-w').extractChannel(0).raw().toBuffer()
  for(const v of groups.paint)if(v.force){const p=v.map(q=>[(q[6]-Math.floor(q[6]))*W,(q[7]-Math.floor(q[7]))*W]),x0=Math.floor(Math.min(...p.map(a=>a[0])))-1,x1=Math.ceil(Math.max(...p.map(a=>a[0])))+1,y0=Math.floor(Math.min(...p.map(a=>a[1])))-1,y1=Math.ceil(Math.max(...p.map(a=>a[1])))+1;if(x1-x0>700||y1-y0>700)continue
   const E=(a,b,x,y)=>(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]),ar=E(p[0],p[1],p[2][0],p[2][1]),k=Math.sign(ar)||1,pad=1.5
   for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){let ok=true;for(let e=0;e<3;e++){const a=p[e],b=p[(e+1)%3],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;if(E(a,b,x+.5,y+.5)*k<-pad*l)ok=false}if(ok)soft[((y%W+W)%W)*W+(x%W+W)%W]=255}}
  const m=await sharp(soft,{raw:{width:W,height:W,channels:1}}).extractChannel(0).blur(1.1).toColourspace('b-w').raw().toBuffer(),C=Buffer.alloc(W*W*3)
  for(let i=0;i<W*W;i++){const k=m[m.length===W*W?i:i*3]/255,g=Math.min(70,18+.45*(o.img[i*3]+o.img[i*3+1]+o.img[i*3+2])/3);for(let c=0;c<3;c++)C[i*3+c]=g+(255-g)*k}
  map=await sharp(C,{raw:{width:W,height:W,channels:3}}).png().toBuffer()
 }

 console.log('  recorte',cut,'pintura',groups.paint.length,'carbono',groups.carbon.length)
 const Z=new Document(),B=Z.createBuffer(),S=Z.createScene();for(const k in groups){const g=groups[k];if(!g.length)continue;const mat=Z.createMaterial(k).setBaseColorTexture(map?Z.createTexture('m').setMimeType('image/png').setImage(map):null).setBaseColorFactor(k==='paint'?[1,1,1,1]:[.028,.029,.032,1]).setRoughnessFactor(k==='paint'?.3:.5).setMetallicFactor(0)
  const ac=(t,n,a)=>Z.createAccessor().setType(t).setArray(new Float32Array(g.flatMap(v=>v.flatMap(q=>q.slice(a,a+n))))).setBuffer(B)
  S.addChild(Z.createNode(k).setMesh(Z.createMesh(k).addPrimitive(Z.createPrimitive().setMaterial(mat).setAttribute('POSITION',ac('VEC3',3,0)).setAttribute('NORMAL',ac('VEC3',3,3)).setAttribute('TEXCOORD_0',ac('VEC2',2,6)))))}
 fs.writeFileSync(out+'/prep_'+name+'.glb',await io.writeBinary(Z))
}
