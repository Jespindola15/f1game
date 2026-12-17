// Une cabeza, cuerpo y accesorios en un atlas, reduce el esqueleto de 8.000 triángulos
// a dos niveles y conserva huesos y pesos para compartir animaciones.
import fs from 'node:fs'
import sharp from 'sharp'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS,KHRTextureBasisu} from '@gltf-transform/extensions'
import {meshopt,prune,resample,dedup} from '@gltf-transform/functions'
import {MeshoptDecoder,MeshoptEncoder,MeshoptSimplifier} from 'meshoptimizer'
import {encodeToKTX2} from 'ktx2-encoder'
await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready,MeshoptSimplifier.ready])
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder})
const [,,src,out]=process.argv,A=1024
const CELLS=[[0,0,640],[640,0,384],[640,384,256],[0,640,384],[384,640,256],[640,640,256]]
for(const f of fs.readdirSync(src)){
 const name=f.replace('.glb','').toLowerCase()
 const D=await io.read(src+'/'+f),R=D.getRoot()
 if(f==='_clips.glb'){
  for(const m of R.listMeshes())m.dispose()
  // Sólo rotaciones y la posición de la cadera: las escalas y dedos estáticos no aportan.
  for(const a of R.listAnimations())for(const c of a.listChannels()){const n=c.getTargetNode()?.getName()||'';if(c.getTargetPath()==='scale'||c.getTargetPath()==='translation'&&!/^Bip0?1( Pelvis)?$|^Bip0?1_Pelvis$/.test(n)||/Finger|Nub|Eye|Lip|Brow|Mouth|Lid|Tongue|Cheek|Jaw|Teeth|Toe/i.test(n)){const s=c.getSampler();c.dispose();s.dispose()}}
  // Caminar en el lugar: el avance lo da la escena.
  for(const a of R.listAnimations())for(const c of a.listChannels())if(c.getTargetNode()?.getName()==='Bip01'&&c.getTargetPath()==='translation'){
   const o=c.getSampler().getOutput(),e=[];for(let i=0;i<o.getCount();i++){o.getElement(i,e);o.setElement(i,[0,e[1],0])}
  }
  await D.transform(resample({tolerance:8e-4}),dedup(),prune({keepLeaves:true}),meshopt({encoder:MeshoptEncoder,level:'medium'}))
  fs.writeFileSync(out+'/people_clips.glb',await io.writeBinary(D));console.log('clips',R.listAnimations().map(a=>a.getName()+':'+a.listChannels().length).join(' '),fs.statSync(out+'/people_clips.glb').size>>10,'KB');continue
 }
 const node=R.listNodes().find(n=>n.getMesh()),mesh=node.getMesh()
 for(const p of mesh.listPrimitives())if(/pistol|equipment/.test(p.getMaterial().getName()))p.dispose()
 const prims=mesh.listPrimitives()
 const order=['body','head'],rank=p=>{const i=order.findIndex(o=>p.getMaterial().getName().includes(o));return i<0?9:i}
 prims.sort((a,b)=>rank(a)-rank(b))
 const img=Buffer.alloc(A*A*4,0),V={pos:[],nrm:[],uv:[],jo:[],we:[]},idx=[];let cut=false
 for(const [k,p] of prims.entries()){
  const [X,Y,S]=CELLS[k],t=p.getMaterial().getBaseColorTexture(),px=await sharp(Buffer.from(t.getImage())).ensureAlpha().resize(S,S,{fit:'fill'}).raw().toBuffer(),op=p.getMaterial().getAlphaMode()!=='OPAQUE'
  cut||=op
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const s=(y*S+x)*4,d=((Y+y)*A+X+x)*4;px.copy(img,d,s,s+3);img[d+3]=op?px[s+3]:255}
  const b=V.pos.length/3,e=[],get=(n,a,c)=>{const q=p.getAttribute(n);for(let i=0;i<q.getCount();i++){q.getElement(i,e);a.push(...e.slice(0,c))}}
  get('POSITION',V.pos,3);get('NORMAL',V.nrm,3);get('JOINTS_0',V.jo,4);get('WEIGHTS_0',V.we,4)
  const q=p.getAttribute('TEXCOORD_0');for(let i=0;i<q.getCount();i++){q.getElement(i,e);const u=e[0]-Math.floor(e[0]===1?0:e[0]),v=e[1]-Math.floor(e[1]===1?0:e[1]);V.uv.push((X+1.5+u*(S-3))/A,(Y+1.5+v*(S-3))/A)}
  for(const i of p.getIndices().getArray())idx.push(b+i)
 }
 const P=new Float32Array(V.pos),at=new Float32Array(P.length/3*5);for(let i=0;i<P.length/3;i++){at.set(V.nrm.slice(i*3,i*3+3),i*5);at.set(V.uv.slice(i*2,i*2+2),i*5+3)}
 const size=512,small=await sharp(img,{raw:{width:A,height:A,channels:4}}).resize(size,size).raw().toBuffer()
 D.createExtension(KHRTextureBasisu).setRequired(true)
 const ktx=await encodeToKTX2(new Uint8Array([0]),{isUASTC:false,qualityLevel:200,compressionLevel:2,generateMipmap:true,needSupercompression:false,isPerceptual:true,isSetKTX2SRGBTransferFunc:true,imageDecoder:async()=>({data:new Uint8Array(small),width:size,height:size})})
 const mat=D.createMaterial(name).setBaseColorTexture(D.createTexture('color').setMimeType('image/ktx2').setImage(ktx)).setRoughnessFactor(.85).setMetallicFactor(0).setDoubleSided(true)
 if(cut)mat.setAlphaMode('MASK').setAlphaCutoff(.4)
 for(const p of prims)p.dispose()
 const buf=R.listBuffers()[0],tris=[]
 for(const [l,target] of [[0,3400],[1,900]]){
  const [I]=MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx),P,3,at,5,[.3,.3,.3,.6,.6],null,target*3,.2,['Prune'])
  const map=new Map(),o={pos:[],nrm:[],uv:[],jo:[],we:[]},J=[]
  for(const i of I){let j=map.get(i);if(j===undefined){j=map.size;map.set(i,j);o.pos.push(...V.pos.slice(i*3,i*3+3));o.nrm.push(...V.nrm.slice(i*3,i*3+3));o.uv.push(...V.uv.slice(i*2,i*2+2));o.jo.push(...V.jo.slice(i*4,i*4+4));o.we.push(...V.we.slice(i*4,i*4+4))}J.push(j)}
  tris.push(J.length/3)
  const ac=(t,a)=>D.createAccessor().setType(t).setArray(a).setBuffer(buf)
  const m=l?D.createMesh('lod1'):mesh;m.setName('lod'+l)
  m.addPrimitive(D.createPrimitive().setMaterial(mat).setIndices(ac('SCALAR',new Uint16Array(J))).setAttribute('POSITION',ac('VEC3',new Float32Array(o.pos))).setAttribute('NORMAL',ac('VEC3',new Float32Array(o.nrm))).setAttribute('TEXCOORD_0',ac('VEC2',new Float32Array(o.uv))).setAttribute('JOINTS_0',ac('VEC4',new Uint16Array(o.jo))).setAttribute('WEIGHTS_0',ac('VEC4',new Float32Array(o.we))))
  if(l){const n=D.createNode('lod1').setMesh(m).setSkin(node.getSkin());(node.getParentNode()||R.getDefaultScene()).addChild(n)}else node.setName('lod0')
 }
 await D.transform(prune({keepLeaves:true}),meshopt({encoder:MeshoptEncoder,level:'medium'}))
 fs.writeFileSync(`${out}/p_${name}.glb`,await io.writeBinary(D));console.log(name,tris,fs.statSync(`${out}/p_${name}.glb`).size>>10,'KB',prims.length,'mat')
}
