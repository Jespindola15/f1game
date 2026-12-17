import * as T from 'three'
// Alturas continuas alrededor del trazado: cerca siguen la pista, lejos forman lomas.
export function terrain(scene,road,venue,material){
 const pts=road.pts,step=26,margin=1150,xs=pts.map(p=>p.x),zs=pts.map(p=>p.z),x0=Math.min(...xs)-margin,z0=Math.min(...zs)-margin
 const nx=Math.ceil((Math.max(...xs)+margin-x0)/step)+1,nz=Math.ceil((Math.max(...zs)+margin-z0)/step)+1,h=new Float32Array(nx*nz),near=new Float32Array(nx*nz),few=pts.filter((_,i)=>i%7===0)
 const hills=venue.id==='spielberg'?1:venue.id==='monza'?.04:.06
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const x=x0+i*step,z=z0+j*step;let w=0,y=0,best=1e12
  for(const p of few){const d=(p.x-x)**2+(p.z-z)**2,q=1/(d+300)**2;w+=q;y+=q*p.y;if(d<best)best=d}
  const D=Math.sqrt(best),rise=Math.min(1,Math.max(0,(D-90)/620))
  near[j*nx+i]=D
  h[j*nx+i]=y/w-1.75-Math.max(0,1-D/60)*.5+hills*rise*(34+26*Math.sin(x*.0041+1)*Math.cos(z*.0037)+15*Math.sin(x*.011+z*.009))
 }
 const at=(a,x,z)=>{const u=Math.min(nx-1.001,Math.max(0,(x-x0)/step)),v=Math.min(nz-1.001,Math.max(0,(z-z0)/step)),i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j;return (a[j*nx+i]*(1-f)+a[j*nx+i+1]*f)*(1-g)+(a[(j+1)*nx+i]*(1-f)+a[(j+1)*nx+i+1]*f)*g}
 const pos=new Float32Array(nx*nz*3),uv=new Float32Array(nx*nz*2),col=new Float32Array(nx*nz*3),idx=[]
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const k=j*nx+i,x=x0+i*step,z=z0+j*step;pos.set([x,h[k],z],k*3);uv.set([x/5,z/5],k*2)
  const t=.82+.12*Math.sin(x*.013)*Math.cos(z*.017)+.06*Math.sin(x*.05+z*.04);col.set(venue.id==='silverstone'?[t*1.02,t,t*.78]:[t*.9,t,t*.82],k*3)
  if(i&&j)idx.push(k-nx-1,k-1,k-nx,k-nx,k-1,k)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setAttribute('color',new T.BufferAttribute(col,3));g.setIndex(idx);g.computeVertexNormals()
 const m=new T.MeshStandardMaterial({map:material.map,vertexColors:true,roughness:.98}),mesh=new T.Mesh(g,m);mesh.receiveShadow=true;mesh.name='terrain';scene.add(mesh)
 // Llanura lejana: tapa el hueco entre el relieve y las montañas del horizonte.
 const far=new T.Mesh(new T.RingGeometry(900,3600,64,1).rotateX(-Math.PI/2),new T.MeshLambertMaterial({color:venue.id==='spielberg'?'#4d6b3c':'#6f8f48'}));far.position.set((x0+x0+nx*step)/2,Math.min(...h)-6,(z0+z0+nz*step)/2);scene.add(far)
 return {height:(x,z)=>at(h,x,z),distance:(x,z)=>at(near,x,z)}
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
  top:(x,z)=>{const q=idx(x,z);return q<0||solid[q]<-1e5||low[q]<-1e5?null:solid[q]-low[q]},
  roof:(x,z)=>{const q=idx(x,z);return q<0?null:solid[q]},
  free:(x,z,r)=>{for(let u=-r;u<=r;u+=cell)for(let v=-r;v<=r;v+=cell){const q=idx(x+u,z+v);if(q<0||low[q]<-1e5||solid[q]>low[q]+.45)return false}return true},
 }
}
