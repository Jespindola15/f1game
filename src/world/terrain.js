import * as T from 'three'
import {THEMES} from './themes.js'
import {makeGround} from './surfaces.js'
import {turf,loose} from '../gfx/ground.js'
// Alturas continuas alrededor del trazado: cerca siguen la pista, lejos forman lomas.
export function terrain(scene,road,venue,material,detail=2,town=null){
 const pts=road.pts,step=town?13:26,margin=1150,xs=pts.map(p=>p.x),zs=pts.map(p=>p.z),x0=Math.min(...xs)-margin,z0=Math.min(...zs)-margin
 const nx=Math.ceil((Math.max(...xs)+margin-x0)/step)+1,nz=Math.ceil((Math.max(...zs)+margin-z0)/step)+1,h=new Float32Array(nx*nz),near=new Float32Array(nx*nz),few=pts.filter((_,i)=>i%7===0)
 const theme=THEMES[venue.id],hills=theme.hills,street=venue.verge==='street',ys=pts.map(p=>p.y),lowest=Math.min(...ys),sink=street?.75:1.75,level=lowest-sink-1,waters=town?(town.lakes?[1]:[]):theme.water||[],wet=new Uint8Array(nx*nz)
 // Agua: mar hacia un rumbo, lago dentro del trazado, río alrededor o laguna puntual.
 const poly=few,inside=(x,z)=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)c=!c}return c}
 const ponds=town?[]:waters.filter(w=>w.kind==='pond').map(w=>({...road.sample(w.f*road.raw,w.d),r:w.r}))
 const isWet=(x,z,D,q)=>waters.some(w=>w.kind==='around'?D>w.min:w.kind==='inner'?D>w.min&&inside(x,z):w.kind==='sea'?D>w.min&&!inside(x,z)&&((x-q.x)*Math.sin(w.at*Math.PI/180)-(z-q.z)*Math.cos(w.at*Math.PI/180))>D*.62:false)||(D>24&&ponds.some(p=>Math.hypot(p.x-x,p.z-z)<p.r))
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const x=x0+i*step,z=z0+j*step;let w=0,y=0,best=1e12,q=few[0],low=1e9
  for(const p of few){const d=(p.x-x)**2+(p.z-z)**2,k=1/(d+300)**2;w+=k;y+=k*p.y;if(d<best){best=d;q=p}const sunk=p.y-(Math.abs(p.bank)>.06?Math.abs(p.bank)*(venue.width+3)*1.25:0);if(d<2600&&sunk<low)low=sunk}
  const D=Math.sqrt(best),rise=Math.min(1,Math.max(0,(D-90)/620)),k=j*nx+i
  near[k]=D
  const soft=y/w,blend=Math.min(1,Math.max(0,(D-30)/45)),floor=low<1e8?Math.min(soft,low)*(1-blend)+soft*blend:soft
  h[k]=floor-sink-Math.max(0,1-D/60)*.5+hills*rise*(34+26*Math.sin(x*.0041+1)*Math.cos(z*.0037)+15*Math.sin(x*.011+z*.009))
  if(waters.length){if(town?D>9&&town.wet(x,z)&&(town.sea(x,z)||h[k]-level<7):isWet(x,z,D,q)){wet[k]=1;h[k]=Math.min(h[k],level)-2.6}else h[k]=Math.max(h[k],level+.5)}
 }
 // La costa baja en pendiente hasta el agua en vez de caer a pique, salvo pegado a la pista.
 if(town&&waters.length){const far=new Float32Array(nx*nz).fill(1e6);let list=[];for(let k=0;k<wet.length;k++)if(wet[k]){far[k]=0;list.push(k)}
  for(let q=1;q<12&&list.length;q++){const next=[];for(const k of list)for(const u of [k-1,k+1,k-nx,k+nx])if(u>=0&&u<wet.length&&far[u]>q){far[u]=q;next.push(u)}list=next}
  for(let k=0;k<wet.length;k++)if(far[k]>0&&far[k]<12&&h[k]>level){const free=Math.min(1,Math.max(0,(near[k]-24)/45)),top=level+1.2+far[k]*step*.28;if(h[k]>top)h[k]+=(top-h[k])*free}}
 const at=(a,x,z)=>{const u=Math.min(nx-1.001,Math.max(0,(x-x0)/step)),v=Math.min(nz-1.001,Math.max(0,(z-z0)/step)),i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j;return (a[j*nx+i]*(1-f)+a[j*nx+i+1]*f)*(1-g)+(a[(j+1)*nx+i]*(1-f)+a[(j+1)*nx+i+1]*f)*g}
 const soil=/desert|dune/.test(theme.biome)?makeGround('sand'):theme.biome==='city'&&!town?makeGround('plaza'):{map:material.map,size:5},unit=soil.size
 const pos=new Float32Array(nx*nz*3),uv=new Float32Array(nx*nz*2),col=new Float32Array(nx*nz*3),idx=[]
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i,x=x0+i*step,z=z0+j*step;pos.set([x,h[k],z],k*3);uv.set([x/unit,z/unit],k*2)
  const t=.82+.12*Math.sin(x*.013)*Math.cos(z*.017)+.06*Math.sin(x*.05+z*.04);{const n=theme.night?Math.max(theme.dusk?.4:.16,1-near[k]/210):1,c=town?[1,1,1]:({green:venue.id==='silverstone'?[.9,.89,.66]:[.76,.87,.67],dry:[1.02,.88,.5],desert:[1,1,1],dune:near[k]>60&&Math.sin(x*.03)*Math.cos(z*.026)>.1?[1.1,1.06,.95]:[.78,.86,.55],city:near[k]>170?[.62,.74,.5]:[.8,.81,.78]})[theme.biome];col.set([t*c[0]*n,t*c[1]*n,t*c[2]*n],k*3)}
  if(i&&j)idx.push(k-nx-1,k-1,k-nx,k-nx,k-1,k)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('color',new T.BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals()
 const m=new T.MeshStandardMaterial({map:soil.map,vertexColors:true,roughness:.98});(/desert|dune/.test(theme.biome)||(theme.biome==='city'&&!town)?loose(m,detail):turf(m,{level:detail,key:'t'}));town?.cover(m,{green:venue.id==='silverstone'?[.9,.89,.66]:[.76,.87,.67],dry:[1.02,.88,.5],desert:[1,1,1],dune:[.86,.92,.66],city:[.66,.78,.54]}[theme.biome]);const mesh=new T.Mesh(g,m);mesh.receiveShadow=true;mesh.name='terrain';scene.add(mesh)
 // Llanura lejana: tapa el hueco entre el relieve y las montañas del horizonte.
 const far=new T.Mesh(new T.RingGeometry(900,4700,64,1).rotateX(-Math.PI/2),new T.MeshLambertMaterial({color:new T.Color(theme.far).multiplyScalar(theme.night?(theme.dusk?.3:.1):1)}));far.position.set((x0+x0+nx*step)/2,lowest-9-(waters.length?6:0),(z0+z0+nz*step)/2);scene.add(far)
 let ripple=null
 if(waters.length){const t=makeGround('water'),size=7000;ripple=t.map;ripple.repeat.set(size/t.size,size/t.size)
  const sea=new T.Mesh(new T.PlaneGeometry(size,size).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:theme.night?'#0a1a2a':venue.id==='miami'?(town?'#2c5f5e':'#1d8ea0'):'#1f5872',roughness:.16,metalness:.15,normalMap:t.map,normalScale:new T.Vector2(.5,.5),envMapIntensity:theme.night?.6:1.15}));sea.position.set((x0+x0+nx*step)/2,level,(z0+z0+nz*step)/2);sea.receiveShadow=true;sea.name='water';scene.add(sea)}
 const spot=(x,z)=>{const i=Math.round((x-x0)/step),j=Math.round((z-z0)/step);return i<0||j<0||i>=nx||j>=nz?0:wet[j*nx+i]}
 return {height:(x,z)=>at(h,x,z),distance:(x,z)=>at(near,x,z),level,wet:(x,z,r=0)=>!!(spot(x,z)||(r&&(spot(x+r,z)||spot(x-r,z)||spot(x,z+r)||spot(x,z-r)))),sail:(x,z)=>[0,1,2,3].every(k=>spot(x+[26,-26,0,0][k],z+[0,0,26,-26][k])),tick:t=>{if(ripple)ripple.offset.set(t*.006,t*.0035)}}
}
// Suzuka ya trae su relieve: se rasteriza su malla para apoyar objetos sin atravesarla.
export function meshGround(circuit,road){
 const cell=2,xs=road.pts.map(p=>p.x),zs=road.pts.map(p=>p.z),x0=Math.min(...xs)-260,z0=Math.min(...zs)-260,nx=Math.ceil((Math.max(...xs)+260-x0)/cell),nz=Math.ceil((Math.max(...zs)+260-z0)/cell)
 const low=new Float32Array(nx*nz).fill(-1e6),solid=new Float32Array(nx*nz).fill(-1e6),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 circuit.updateMatrixWorld(true)
 circuit.traverse(o=>{
  if(!o.isMesh)return
  const name=o.material.userData.apexName||o.material.name,floor=/^(GRASS|ROAD|GRVL|RMBL|RDCP|RDLT|SKID|CONC|groove|grid|aa-)/i.test(name),skip=/TREE|SHRUB|LINE|TIESI|DIANTA|GAOYA|groove/i.test(name)
  if(skip)return
  const p=o.geometry.attributes.position,I=o.geometry.index,n=I?I.count:p.count,get=(v,i)=>v.fromBufferAttribute(p,I?I.getX(i):i).applyMatrix4(o.matrixWorld)
  for(let i=0;i<n;i+=3){
   get(a,i);get(b,i+1);get(c,i+2)
   const i0=Math.max(0,Math.floor((Math.min(a.x,b.x,c.x)-x0)/cell)),i1=Math.min(nx-1,Math.floor((Math.max(a.x,b.x,c.x)-x0)/cell)),j0=Math.max(0,Math.floor((Math.min(a.z,b.z,c.z)-z0)/cell)),j1=Math.min(nz-1,Math.floor((Math.max(a.z,b.z,c.z)-z0)/cell))
   if((i1-i0)*(j1-j0)>2e5)continue
   const det=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z)
   for(let j=j0;j<=j1;j++)for(let k=i0;k<=i1;k++){
    const x=x0+(k+.5)*cell,z=z0+(j+.5)*cell;let y
    if(Math.abs(det)<(floor?1e-6:.05)){if(floor)continue;y=Math.max(a.y,b.y,c.y)}
    else{const u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/det,v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/det;const slack=floor?.01:.12;if(u<-slack||v<-slack||u+v>1+slack)continue;y=u*a.y+v*b.y+(1-u-v)*c.y}
    const arr=floor?low:solid,q=j*nx+k;if(y>arr[q])arr[q]=y
   }
  }
 })
 const idx=(x,z)=>{const i=Math.floor((x-x0)/cell),j=Math.floor((z-z0)/cell);return i<0||j<0||i>=nx||j>=nz?-1:j*nx+i}
 return {
  height:(x,z,guess=0)=>{const q=idx(x,z);return q<0||low[q]<-1e5||Math.abs(low[q]-guess)>9?null:low[q]},
  raw:(x,z)=>{const q=idx(x,z);return q<0||low[q]<-1e5?null:low[q]},
  top:(x,z)=>{const q=idx(x,z);return q<0||solid[q]<-1e5||low[q]<-1e5?null:solid[q]-low[q]},
  roof:(x,z)=>{const q=idx(x,z);return q<0?null:solid[q]},
  free:(x,z,r)=>{for(let u=-r;u<=r;u+=cell)for(let v=-r;v<=r;v+=cell){const q=idx(x+u,z+v);if(q<0||low[q]<-1e5||solid[q]>low[q]+.45)return false}return true},
 }
}
// Terreno alrededor del modelo de Suzuka: continúa la altura de su borde hacia afuera y pasa por debajo de la malla.
export function outerLand(scene,mesh,road,theme,town,detail,material){
 const step=13,margin=1150,xs=road.pts.map(p=>p.x),zs=road.pts.map(p=>p.z),x0=Math.min(...xs)-margin,z0=Math.min(...zs)-margin,nx=Math.ceil((Math.max(...xs)+margin-x0)/step)+1,nz=Math.ceil((Math.max(...zs)+margin-z0)/step)+1
 const h=new Float32Array(nx*nz),known=new Uint8Array(nx*nz);let list=[]
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const y=mesh.raw(x0+i*step,z0+j*step);if(y!==null){h[j*nx+i]=y;known[j*nx+i]=1;list.push(j*nx+i)}}
 const done=Uint8Array.from(known),near=k=>[k-1,k+1,k-nx,k+nx].filter(q=>q>=0&&q<nx*nz&&Math.abs(q%nx-k%nx)<2)
 while(list.length){const next=[];for(const k of list)for(const q of near(k))if(!done[q]){const a=near(q).filter(u=>done[u]);h[q]=a.reduce((s,u)=>s+h[u],0)/a.length-.12;done[q]=1;next.push(q)}list=next}
 for(let t=0;t<60;t++)for(let k=0;k<nx*nz;k++)if(!known[k]){const a=near(k);h[k]=a.reduce((s,u)=>s+h[u],0)/a.length}
 const pos=new Float32Array(nx*nz*3),uv=new Float32Array(nx*nz*2),col=new Float32Array(nx*nz*3),idx=[],g=new T.BufferGeometry(),soil={map:material.map}
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i,x=x0+i*step,z=z0+j*step,inner=known[k]&&near(k).every(q=>known[q]);pos.set([x,h[k]-(inner?3.2:known[k]?.9:.25),z],k*3);uv.set([x/5,z/5],k*2);const t=.82+.12*Math.sin(x*.013)*Math.cos(z*.017)+.06*Math.sin(x*.05+z*.04);col.set([t,t,t],k*3);if(i&&j)idx.push(k-nx-1,k-1,k-nx,k-nx,k-1,k)}
 g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('color',new T.BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals()
 const m=new T.MeshStandardMaterial({map:soil.map,vertexColors:true,roughness:.98});turf(m,{level:detail,key:'t'});town.cover(m,[.76,.87,.67]);const o=new T.Mesh(g,m);o.receiveShadow=true;o.name='terrain';scene.add(o)
 const far=new T.Mesh(new T.RingGeometry(900,4700,64,1).rotateX(-Math.PI/2),new T.MeshLambertMaterial({color:new T.Color(theme.far)}));far.position.set(x0+nx*step/2,Math.min(...h)-6,z0+nz*step/2);scene.add(far)
 const height=(x,z)=>{const u=Math.min(nx-1.001,Math.max(0,(x-x0)/step)),v=Math.min(nz-1.001,Math.max(0,(z-z0)/step)),i=Math.floor(u),j=Math.floor(v),f=u-i,q=v-j;return (h[j*nx+i]*(1-f)+h[j*nx+i+1]*f)*(1-q)+(h[(j+1)*nx+i]*(1-f)+h[(j+1)*nx+i+1]*f)*q}
 return {height,level:-1e6,wet:()=>false,inside:(x,z)=>mesh.raw(x,z)!==null,distance:(x,z)=>{let b=1e12;for(let i=0;i<road.pts.length;i+=9){const p=road.pts[i];b=Math.min(b,(p.x-x)**2+(p.z-z)**2)}return Math.sqrt(b)}}
}
