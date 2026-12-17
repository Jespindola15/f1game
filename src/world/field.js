import * as T from 'three'
import catalog from './catalog.json'
const TREES=catalog.trees
// Campo de instancias. Guarda todas las ubicaciones y cada pocos metros reparte las
// visibles entre LOD0, LOD1 e impostor. Los tipos lejanos ni siquiera se descargan.
export function createField(scene,assets,quality,treeSheet,dye=null){
 const types=new Map(),o=new T.Object3D(),reach=[.62,1,1.3][quality]
 const stats={instances:0,visible:0,models:0}
 function add(name,x,y,z,yaw=0,scale=1,color=null,pitch=0){
  const info=catalog.models[name];if(!info)throw Error('Sin catálogo: '+name)
  let t=types.get(name)
  if(!t){
   const big=Math.max(...info.size),tree=TREES[name]
   types.set(name,t={name,tree,items:[],big,near:(tree?40:Math.min(90,10+big*6))*reach,far:(tree?(/spruce|fir|pine|cypress|bamboo|palm/.test(name)?75:41):Math.min(1300,45+big*42))*reach,asset:null,meshes:[],asked:false})
  }
  o.position.set(x,y,z);o.rotation.set(pitch,yaw,0,'YXZ');o.scale.setScalar(scale);o.updateMatrix()
  t.items.push({x,y,z,r:t.big*scale*.6,m:o.matrix.clone(),c:color&&new T.Color(color),k:scale,yaw});stats.instances++
 }
 function ready(t,asset){
  t.asset=asset;if(!asset)return
  stats.models++;const mat=dye?dye(t.name,asset.material):asset.material
  asset.lods.forEach((g,l)=>{
   // Holgura: en el peor caso todas las instancias caen en el mismo nivel.
   const mesh=new T.InstancedMesh(g,mat,t.items.length)
   mesh.count=0;mesh.frustumCulled=false;mesh.visible=false;mesh.receiveShadow=l===0
   mesh.castShadow=quality>0&&l===0&&!/grass|dandelion|celandine|gazania|nettle/.test(t.name)
   if(t.items.some(i=>i.c))mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(t.items.length*3).fill(1),3)
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.name=t.name+l;scene.add(mesh);t.meshes.push(mesh)
  })
  last.set(1e9,0,0)
 }
 // Un único lote de tarjetas cruzadas para todos los árboles lejanos.
 let impostor=null,cells
 function sheet(total){
  const q=new T.PlaneGeometry(1,1).translate(0,.5,0),pos=[],uv=[],nor=[],idx=[]
  for(const a of [0,Math.PI/2]){const g=q.clone().rotateY(a),b=pos.length/3;pos.push(...g.attributes.position.array);uv.push(...g.attributes.uv.array);for(let i=0;i<4;i++)nor.push(0,1,0);for(const i of g.index.array)idx.push(b+i)}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setIndex(idx)
  cells=new T.InstancedBufferAttribute(new Float32Array(total),1).setUsage(T.DynamicDrawUsage);g.setAttribute('cell',cells)
  const m=new T.MeshLambertMaterial({map:treeSheet,alphaTest:.36,side:T.DoubleSide})
  m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');s.vertexShader='attribute float cell;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvMapUv=vec2((mod(cell,5.)+vMapUv.x)*.2,1.-(floor(cell/5.)+1.-vMapUv.y)*.25);')}
  impostor=new T.InstancedMesh(g,m,total);impostor.frustumCulled=false;impostor.count=0;impostor.name='trees';scene.add(impostor)
 }
 const last=new T.Vector3(1e9,0,0),dir=new T.Vector3(),seen=new T.Vector3()
 function update(cam,force){
  cam.getWorldDirection(dir)
  if(!force&&last.distanceToSquared(cam.position)<16&&seen.dot(dir)>.994)return
  last.copy(cam.position);seen.copy(dir)
  const {x:cx,y:cy,z:cz}=cam.position;let far=0;stats.visible=0
  if(!impostor&&treeSheet){const total=[...types.values()].reduce((a,t)=>a+(t.tree?t.items.length:0),0);if(total)sheet(total)}
  for(const t of types.values()){
   const n=[0,0],load=t.asked?0:(t.far+260)**2,[a,b]=t.meshes,n2=t.near**2,f2=t.far**2
   for(const i of t.items){
    const dx=i.x-cx,dz=i.z-cz,d2=dx*dx+dz*dz+(i.y-cy)**2
    if(load&&d2<load&&!t.asked){t.asked=true;assets.model(t.name).then(v=>ready(t,v))}
    if(dx*dir.x+dz*dir.z<-i.r-12)continue
    const impost=t.tree&&(d2>f2||!t.asset)
    if(impost){
     if(d2>4e6*reach||!impostor)continue
     const s=t.tree.size*i.k,e=impostor.instanceMatrix.array,k=far*16,c=Math.cos(i.yaw)*s,q=Math.sin(i.yaw)*s
     e[k]=c;e[k+2]=-q;e[k+5]=s;e[k+8]=q;e[k+10]=c;e[k+12]=i.x;e[k+13]=i.y-.02*s;e[k+14]=i.z;e[k+15]=1;e[k+1]=e[k+3]=e[k+4]=e[k+6]=e[k+7]=e[k+9]=e[k+11]=0
     cells.array[far++]=t.tree.i;continue
    }
    if(!a||d2>f2)continue
    const l=d2<n2||!b?0:1,mesh=l?b:a
    if(mesh.instanceColor)(i.c||white).toArray(mesh.instanceColor.array,n[l]*3)
    mesh.instanceMatrix.array.set(i.m.elements,16*n[l]++)
   }
   t.meshes.forEach((m,l)=>{m.count=n[l];m.visible=n[l]>0;stats.visible+=n[l];if(n[l]){m.instanceMatrix.clearUpdateRanges();m.instanceMatrix.addUpdateRange(0,n[l]*16);m.instanceMatrix.needsUpdate=true;if(m.instanceColor){m.instanceColor.needsUpdate=true}}})
  }
  if(impostor){impostor.count=far;impostor.visible=far>0;impostor.instanceMatrix.needsUpdate=cells.needsUpdate=true}
 }
 return {add,size:n=>catalog.models[n].size,update,stats,types,kick:()=>last.set(1e9,0,0)}
}
const white=new T.Color(1,1,1)
