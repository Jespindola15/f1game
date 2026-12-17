// Normaliza modelos externos: escala real, pivote en la base, un atlas PBR por
// modelo (un solo material = un draw call), LOD0/LOD1 y compresión Meshopt + KTX2.
// Uso: node process.mjs manifest.json carpetaFuente carpetaSalida [nombre...]
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import {Document,NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS,KHRTextureBasisu} from '@gltf-transform/extensions'
import {meshopt} from '@gltf-transform/functions'
import {MeshoptDecoder,MeshoptEncoder,MeshoptSimplifier} from 'meshoptimizer'
import {encodeToKTX2} from 'ktx2-encoder'
import draco from 'draco3dgltf'
await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready,MeshoptSimplifier.ready])
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder,'draco3d.decoder':await draco.createDecoderModule()})
const [,,manFile,srcDir,outDir,...only]=process.argv
const man=JSON.parse(fs.readFileSync(manFile))
fs.mkdirSync(outDir,{recursive:true})
const srgb=c=>Math.round(255*(c<=.0031308?c*12.92:1.055*c**(1/2.4)-.055))
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
export async function ktx(raw,w,h,srgbSpace,quality=170){
 return encodeToKTX2(new Uint8Array([0]),{isUASTC:false,qualityLevel:quality,compressionLevel:2,generateMipmap:true,needSupercompression:false,
  isPerceptual:srgbSpace,isSetKTX2SRGBTransferFunc:srgbSpace,imageDecoder:async()=>({data:new Uint8Array(raw),width:w,height:h})})
}
// El formato antiguo especular/brillo guarda el color en una extensión.
const baseOf=(mat)=>{
 const sg=mat?.getExtension('KHR_materials_pbrSpecularGlossiness')
 return sg?{tex:sg.getDiffuseTexture(),color:sg.getDiffuseFactor(),set:sg.getDiffuseTextureInfo()?.getTexCoord()||0,sg}:{tex:mat?.getBaseColorTexture(),color:mat?.getBaseColorFactor()||[.7,.7,.7,1],set:mat?.getBaseColorTextureInfo()?.getTexCoord()||0}
}
function gather(doc,m){
 const groups=new Map()
 const scene=doc.getRoot().getDefaultScene()||doc.getRoot().listScenes()[0]
 scene.traverse(node=>{
  const mesh=node.getMesh();if(!mesh)return
  if(m.node&&![node.getName(),mesh.getName()].some(s=>new RegExp(m.node).test(s)))return
  if(m.drop&&new RegExp(m.drop,'i').test(node.getName()+' '+mesh.getName()))return
  const M=node.getWorldMatrix()
  const det=M[0]*(M[5]*M[10]-M[6]*M[9])-M[4]*(M[1]*M[10]-M[2]*M[9])+M[8]*(M[1]*M[6]-M[2]*M[5])
  for(const p of mesh.listPrimitives()){
   if(p.getMode()!==4)continue
   const mat=p.getMaterial(),lo=p.getAttribute('POSITION').getMin([]),hi=p.getAttribute('POSITION').getMax([]),d=hi.map((x,k)=>x-lo[k]).sort((a,b)=>a-b)
   if(m.ground&&d[0]<d[1]*.02&&p.getIndices()?.getCount()<600&&d[1]>.5*Math.max(...d))continue // suelo de presentación
   if(m.dropMat&&mat&&new RegExp(m.dropMat,'i').test(mat.getName()))continue
   if(!groups.has(mat))groups.set(mat,{mat,pos:[],nrm:[],uv:[],idx:[]})
   const g=groups.get(mat),base=g.pos.length/3,P=p.getAttribute('POSITION'),N=p.getAttribute('NORMAL'),e=[],n=[]
   const set=baseOf(mat).set,U=p.getAttribute('TEXCOORD_'+set)||p.getAttribute('TEXCOORD_0')
   for(let i=0;i<P.getCount();i++){
    P.getElement(i,e);for(let k=0;k<3;k++)g.pos.push(M[k]*e[0]+M[4+k]*e[1]+M[8+k]*e[2]+M[12+k])
    if(N){N.getElement(i,n);const q=[0,1,2].map(k=>(M[k]*n[0]+M[4+k]*n[1]+M[8+k]*n[2])*(det<0?-1:1)),l=Math.hypot(...q)||1;g.nrm.push(q[0]/l,q[1]/l,q[2]/l)}else g.nrm.push(0,0,0)
    if(U){U.getElement(i,n);g.uv.push(n[0],n[1])}else g.uv.push(.5,.5)
   }
   const I=p.getIndices(),c=I?I.getCount():P.getCount()
   for(let i=0;i<c;i+=3){
    const t=[0,1,2].map(k=>base+(I?I.getScalar(i+k):i+k));if(det<0)t.reverse()
    if(m.box&&[0,1,2].some(k=>{const q=(g.pos[t[0]*3+k]+g.pos[t[1]*3+k]+g.pos[t[2]*3+k])/3;return q<m.box[k]||q>m.box[k+3]}))continue
    g.idx.push(...t)
   }
   if(!N){
    for(let i=0;i<c;i+=3){const t=g.idx.slice(g.idx.length-c+i,g.idx.length-c+i+3),v=t.map(j=>g.pos.slice(j*3,j*3+3)),a=v[1].map((x,k)=>x-v[0][k]),b=v[2].map((x,k)=>x-v[0][k])
     const q=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];for(const j of t)for(let k=0;k<3;k++)g.nrm[j*3+k]+=q[k]}
   }
  }
 })
 return [...groups.values()].filter(g=>g.idx.length)
}
// Vegetación: se quitan tarjetas completas y se agrandan las restantes; colapsar
// aristas de un plano con alfa destruye la silueta.
function prune(g,target,scale){
 const tris=g.idx.length/3;if(tris<=target)return
 const n=g.pos.length/3,map=new Map(),id=new Int32Array(n),par=new Int32Array(n).map((_,i)=>i)
 const find=i=>{while(par[i]!==i)i=par[i]=par[par[i]];return i}
 for(let i=0;i<n;i++){const k=g.pos.slice(i*3,i*3+3).map(x=>x.toFixed(5)).join();if(!map.has(k))map.set(k,i);id[i]=map.get(k)}
 for(let i=0;i<g.idx.length;i+=3)for(const k of [1,2]){const a=find(id[g.idx[i]]),b=find(id[g.idx[i+k]]);par[a]=b}
 const comp=new Map()
 for(let i=0;i<g.idx.length;i+=3){const r=find(id[g.idx[i]]);if(!comp.has(r))comp.set(r,[]);comp.get(r).push(i)}
 const keep=scale?1:target/tris,s=scale||Math.min(2.1,Math.sqrt(1/keep)*.86),list=[...comp.values()];let acc=0;const out=[],seen=new Set()
 if(list.length<40)return false
 for(const c of list){
  acc+=keep;if(acc<1)continue;acc-=1
  const vs=new Set(c.flatMap(i=>[g.idx[i],g.idx[i+1],g.idx[i+2]])),ctr=[0,0,0]
  for(const v of vs)for(let k=0;k<3;k++)ctr[k]+=g.pos[v*3+k]/vs.size
  for(const v of vs)if(!seen.has(v)){seen.add(v);for(let k=0;k<3;k++)g.pos[v*3+k]=ctr[k]+(g.pos[v*3+k]-ctr[k])*s}
  for(const i of c)out.push(g.idx[i],g.idx[i+1],g.idx[i+2])
 }
 g.idx=out
}
function weld(v){
 const map=new Map(),r={pos:[],nrm:[],uv:[],idx:[]}
 for(const i of v.idx){
  const k=[...v.pos.slice(i*3,i*3+3).map(x=>Math.round(x*1e4)),...v.nrm.slice(i*3,i*3+3).map(x=>Math.round(x*40)),...v.uv.slice(i*2,i*2+2).map(x=>Math.round(x*8192))].join()
  let j=map.get(k);if(j===undefined){j=r.pos.length/3;map.set(k,j);r.pos.push(...v.pos.slice(i*3,i*3+3));r.nrm.push(...v.nrm.slice(i*3,i*3+3));r.uv.push(...v.uv.slice(i*2,i*2+2))}
  r.idx.push(j)
 }
 return r
}
function reduce(v,target,slop=.06){
 const P=new Float32Array(v.pos),I=new Uint32Array(v.idx),at=new Float32Array(P.length/3*5)
 for(let i=0;i<P.length/3;i++){at.set(v.nrm.slice(i*3,i*3+3),i*5);at.set(v.uv.slice(i*2,i*2+2),i*5+3)}
 if(I.length/3<=target)return I
 let [r]=MeshoptSimplifier.simplifyWithAttributes(I,P,3,at,5,[.35,.35,.35,.5,.5],null,Math.floor(target)*3,slop,['Prune'])
 if(slop>0&&r.length/3>target*1.5){const pos=MeshoptSimplifier.generatePositionRemap?.(P,3);let J=r
  const q=MeshoptSimplifier.simplifySloppy(J,P,3,null,Math.floor(target)*3,.05);const s=q[0];if(s.length>600)r=s}
 return r
}
async function cellImage(tex,info,g,size,res=1024){
 // Muestra la región UV usada (hasta 4 repeticiones) en una celda del atlas.
 const [u0,v0,u1,v1]=g.box
 if(!tex)return null
 const {data,info:{width:w,height:h}}=await sharp(Buffer.from(tex.getImage()),{limitInputPixels:false}).resize(res,res,{fit:'inside',withoutEnlargement:true}).ensureAlpha().raw().toBuffer({resolveWithObject:true})
 const full=sharp(data,{raw:{width:w,height:h,channels:4}})
 const unit=u0>=-1e-3&&v0>=-1e-3&&u1<=1.001&&v1<=1.001
 if(unit){
  const x=Math.floor(clamp(u0,0,1)*w),y=Math.floor(clamp(v0,0,1)*h),W=Math.max(1,Math.ceil(clamp(u1,0,1)*w)-x),H=Math.max(1,Math.ceil(clamp(v1,0,1)*h)-y)
  return full.extract({left:Math.min(x,w-1),top:Math.min(y,h-1),width:Math.min(W,w-Math.min(x,w-1)),height:Math.min(H,h-Math.min(y,h-1))}).resize(size,size,{fit:'fill'}).raw().toBuffer()
 }
 const out=Buffer.alloc(size*size*4)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  let u=u0+(u1-u0)*(x+.5)/size,v=v0+(v1-v0)*(y+.5)/size;u-=Math.floor(u);v-=Math.floor(v)
  data.copy(out,(y*size+x)*4,(Math.min(h-1,Math.floor(v*h))*w+Math.min(w-1,Math.floor(u*w)))*4,(Math.min(h-1,Math.floor(v*h))*w+Math.min(w-1,Math.floor(u*w)))*4+4)
 }
 return out
}
async function one(m){
 const doc=await io.read(path.join(srcDir,m.src)),groups=gather(doc,m)
 if(m.rx){const c=Math.cos(m.rx*Math.PI/180),S=Math.sin(m.rx*Math.PI/180);for(const g of groups)for(const a of [g.pos,g.nrm])for(let i=0;i<a.length;i+=3){const y=a[i+1],z=a[i+2];a[i+1]=y*c-z*S;a[i+2]=y*S+z*c}}
 const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]
 for(const g of groups)for(const i of g.idx)for(let k=0;k<3;k++){const x=g.pos[i*3+k];lo[k]=Math.min(lo[k],x);hi[k]=Math.max(hi[k],x)}
 const sz=hi.map((x,k)=>x-lo[k]),kind=m.dim[0],val=+m.dim.slice(1)
 const s=kind==='h'?val/sz[1]:kind==='l'?val/Math.max(sz[0],sz[2]):1
 const yaw=(m.yaw||0)*Math.PI/180,c=Math.cos(yaw),S=Math.sin(yaw),mid=m.pivot||(m.centre?[(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,(lo[2]+hi[2])/2]:[(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2])
 const rot=(a,i)=>{const x=a[i],z=a[i+2];a[i]=x*c+z*S;a[i+2]=z*c-x*S}
 for(const g of groups){for(let i=0;i<g.pos.length;i+=3){for(let k=0;k<3;k++)g.pos[i+k]=(g.pos[i+k]-mid[k])*s;rot(g.pos,i);rot(g.nrm,i);const l=Math.hypot(g.nrm[i],g.nrm[i+1],g.nrm[i+2])||1;for(let k=0;k<3;k++)g.nrm[i+k]/=l}}
 // Quita la caída de las ruedas: el eje de giro queda en X y el juego la repone fuera del giro.
 if(m.rz){const c=Math.cos(m.rz*Math.PI/180),S=Math.sin(m.rz*Math.PI/180);for(const g of groups)for(const a of [g.pos,g.nrm])for(let i=0;i<a.length;i+=3){const x=a[i],y=a[i+1];a[i]=x*c-y*S;a[i+1]=x*S+y*c}}
 const foliage=/tree|plant/.test(m.cat)
 let total=0
 for(const g of groups){
  const bs=baseOf(g.mat),t=g.map=m.flat&&new RegExp(m.flat).test(g.mat?.getName()||'')?null:bs.tex;g.sg=bs.sg;g.alpha=g.mat?.getAlphaMode()||'OPAQUE';g.color=[...bs.color]
  for(const [rx,col] of Object.entries(m.tint||{}))if(new RegExp(rx).test(g.mat?.getName()||'')){g.color=[...col,1];g.matte=m.matte}
  if(t&&g.alpha!=='OPAQUE'){const st=await sharp(Buffer.from(t.getImage())).ensureAlpha().resize(64,64).extractChannel(3).stats();g.cut=st.channels[0].min<200}
  g.glass=g.alpha==='BLEND'&&(g.color[3]<.85||(t&&g.cut&&!foliage&&/glass|window|vidro|windsh/i.test(g.mat.getName())))||/glass|vidro|windshield/i.test(g.mat?.getName()||'')&&!t||(g.mat?.getExtension('KHR_materials_transmission')!=null)
  total+=g.idx.length/3
 }
 const cards=groups.filter(g=>foliage&&(g.cut||m.cat==='plant')),solid=groups.filter(g=>!cards.includes(g))
 if(m.cat==='tree'&&total>m.tris){
  const ct=cards.reduce((a,g)=>a+g.idx.length/3,0),budget=m.tris*.78
  for(const g of cards)if(prune(g,Math.max(60,budget*g.idx.length/3/ct))===false)g.weak=true
 }
 if(m.leaf)for(const g of cards)prune(g,g.idx.length/3-1,m.leaf) // copas ralas: tarjetas más grandes
 for(const g of groups){
  let a=1e9,b=1e9,d=-1e9,e=-1e9,area=0
  for(let i=0;i<g.idx.length;i+=3){const v=[0,1,2].map(k=>g.idx[i+k]);for(const j of v){a=Math.min(a,g.uv[j*2]);d=Math.max(d,g.uv[j*2]);b=Math.min(b,g.uv[j*2+1]);e=Math.max(e,g.uv[j*2+1])}
   const p=v.map(j=>g.pos.slice(j*3,j*3+3)),x=p[1].map((q,k)=>q-p[0][k]),y=p[2].map((q,k)=>q-p[0][k]);area+=.5*Math.hypot(x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0])}
  g.area=area;g.tex=!!g.map&&!g.glass
  // UV enormes (corteza repetida, asfalto): se pliegan a un número manejable de repeticiones.
  const span=Math.max(d-a,e-b);g.fold=span>4
  if(g.fold){const f=4/span;g.box=[0,0,4,4];for(let i=0;i<g.uv.length;i+=2){g.uv[i]=(g.uv[i]-a)*f;g.uv[i+1]=(g.uv[i+1]-b)*f}}else g.box=[a,b,Math.max(d,a+1e-4),Math.max(e,b+1e-4)]
 }
 const A=m.atlas||(groups.some(g=>g.tex)?1024:512),sum=groups.filter(g=>g.tex).reduce((a,g)=>a+g.area,0)||1
 const want=groups.map(g=>g.tex?clamp(2**Math.round(Math.log2(A*Math.sqrt(g.area/sum))),A/16,A):64)
 if(groups.length>1)for(let i=0;i<want.length;i++)if(want[i]===A)want[i]=A/2
 while(want.reduce((a,x)=>a+x*x,0)>A*A){const i=want.indexOf(Math.max(...want.map((x,k)=>groups[k].tex?x:0)));want[i]/=2}
 const order=groups.map((_,i)=>i).sort((a,b)=>want[b]-want[a]);let morton=0
 const img=Buffer.alloc(A*A*4),orm=Buffer.alloc(A*A*4,255),nor=Buffer.alloc(A*A*4);let hasN=false
 for(let i=0;i<nor.length;i+=4){nor[i]=nor[i+1]=128;nor[i+2]=nor[i+3]=255}
 for(const gi of order){
  const g=groups[gi],size=want[gi],cell=morton;morton+=(size/16)**2
  let X=0,Y=0;for(let b=0;b<16;b++){X|=(cell>>(2*b)&1)<<b;Y|=(cell>>(2*b+1)&1)<<b}X*=16;Y*=16
  const pad=size>=256?8:size>=64?4:2,inner=size-pad*2,mat=g.mat
  const col=g.tex?await cellImage(g.map,null,g,inner,m.atlas>2048?4096:1024):null
  const mr=g.tex&&mat.getMetallicRoughnessTexture()?await cellImage(mat.getMetallicRoughnessTexture(),null,g,inner):null
  const nm=g.tex&&size>=128&&mat.getNormalTexture()&&!foliage?await cellImage(mat.getNormalTexture(),null,g,inner):null;if(nm)hasN=true
  if(col&&g.cut){ // sangrado de color bajo el alfa y cobertura estable en los mipmaps
   const av=[0,0,0];let n=0;for(let i=0;i<col.length;i+=4)if(col[i+3]>200){n++;for(let k=0;k<3;k++)av[k]+=col[i+k]}
   for(let i=0;i<col.length;i+=4){if(col[i+3]<120&&n)for(let k=0;k<3;k++)col[i+k]=av[k]/n;if(foliage)col[i+3]=Math.min(255,col[i+3]*1.8)}
  }
  if(m.lift&&g.cut&&col)for(let i=0;i<col.length;i+=4)for(let k=0;k<3;k++)col[i+k]=Math.min(255,255*(m.lift[k]*(col[i+k]/255)**2.2)**(1/2.2))
  const F=g.color,mt=g.matte&&F[0]<.1,solidC=g.glass?[18,24,30]:F.slice(0,3).map(srgb),R=g.glass?.07:mt?.6:g.sg?.62:mat?.getRoughnessFactor()??.7,Me=g.glass||g.sg||mt?0:mat?.getMetallicFactor()??0
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const i=((Y+y)*A+X+x)*4,q=(clamp(y-pad,0,inner-1)*inner+clamp(x-pad,0,inner-1))*4
   if(col){for(let k=0;k<3;k++)img[i+k]=clamp(F[k]===1?col[q+k]:srgb(F[k]*((col[q+k]/255)**2.2)),0,255);img[i+3]=g.cut||m.alpha?col[q+3]:255}else{for(let k=0;k<3;k++)img[i+k]=solidC[k];img[i+3]=255}
   orm[i+1]=clamp(255*R*(mr?mr[q+1]/255:1),12,255);orm[i+2]=255*Me*(mr?mr[q+2]/255:1);orm[i]=255
   if(nm)for(let k=0;k<3;k++)nor[i+k]=nm[q+k]
  }
  const [a,b,d,e]=g.box
  if(!g.tex){for(let i=0;i<g.uv.length;i+=2){g.uv[i]=(X+size/2)/A;g.uv[i+1]=(Y+size/2)/A}}
  else for(let i=0;i<g.uv.length;i+=2){
   g.uv[i]=(X+pad+clamp((g.uv[i]-a)/(d-a),0,1)*inner)/A;g.uv[i+1]=(Y+pad+clamp((g.uv[i+1]-b)/(e-b),0,1)*inner)/A
  }
 }
 // Reducción de geometría, separando tarjetas de sólidos.
 const merge=list=>{const v={pos:[],nrm:[],uv:[],idx:[]};for(const g of list){const b=v.pos.length/3;if(m.mask&&new RegExp(m.mask).test(g.mat?.getName()||''))for(let i=0;i<g.uv.length;i+=2)g.uv[i]+=2;for(const x of g.pos)v.pos.push(x);for(const x of g.nrm)v.nrm.push(x);for(const x of g.uv)v.uv.push(x);for(const i of g.idx)v.idx.push(i+b)}return weld(v)}
 const ct=cards.reduce((a,g)=>a+g.idx.length/3,0)
 const build=(v,target)=>({v,I:reduce(v,target,m.err??.06)})
 const solidV=solid.length?merge(solid):null,cardV=cards.length?merge(cards):null
 const lods=[]
 for(const f of m.steps||(m.cat==='vehicle'||m.tris>=3000?[1,.22]:[1])){
  const parts=[]
  if(solidV)parts.push(build(solidV,Math.max(150,(m.tris-ct*(foliage?1:0))*f)))
  if(cardV){if(f===1)parts.push({v:cardV,I:new Uint32Array(cardV.idx)});else{const c={pos:[...cardV.pos],nrm:cardV.nrm,uv:cardV.uv,idx:[...cardV.idx]};prune(c,ct*f);parts.push({v:c,I:new Uint32Array(c.idx)})}}
  lods.push(parts)
 }
 const D=new Document();D.createBuffer();const scene=D.createScene('world')
 const basis=D.createExtension(KHRTextureBasisu).setRequired(true)
 const tex=async(raw,name,sr,size)=>{const px=size===A?raw:await sharp(raw,{raw:{width:A,height:A,channels:4}}).resize(size,size).raw().toBuffer();return D.createTexture(name).setMimeType('image/ktx2').setImage(await ktx(px,size,size,sr))}
 const material=D.createMaterial(m.name).setBaseColorTexture(await tex(img,'color',true,Math.min(A,3456))).setMetallicRoughnessTexture(await tex(orm,'orm',false,A/4)).setRoughnessFactor(1).setMetallicFactor(1).setDoubleSided(true)
 if(hasN)material.setNormalTexture(await tex(nor,'normal',false,A/2))
 if(groups.some(g=>g.cut))material.setAlphaMode('MASK').setAlphaCutoff(.42)
 const counts=[]
 lods.forEach((parts,l)=>{
  const pos=[],nrm=[],uv=[],idx=[]
  for(const {v,I} of parts){const map=new Map();for(const i of I){let j=map.get(i);if(j===undefined){j=pos.length/3;map.set(i,j);pos.push(...v.pos.slice(i*3,i*3+3));nrm.push(...v.nrm.slice(i*3,i*3+3));uv.push(...v.uv.slice(i*2,i*2+2))}idx.push(j)}}
  const col=[];if(m.mask)for(let i=0;i<uv.length;i+=2){const on=uv[i]>1;if(on)uv[i]-=2;const c=on?1:0;col.push(c,c,c,1)}
  counts.push(idx.length/3)
  const b=D.getRoot().listBuffers()[0],ac=(t,a)=>D.createAccessor().setType(t).setArray(a).setBuffer(b)
  const prim=D.createPrimitive().setMaterial(material).setIndices(ac('SCALAR',pos.length/3>65535?new Uint32Array(idx):new Uint16Array(idx))).setAttribute('POSITION',ac('VEC3',new Float32Array(pos))).setAttribute('NORMAL',ac('VEC3',new Float32Array(nrm))).setAttribute('TEXCOORD_0',ac('VEC2',new Float32Array(uv)))
  if(m.mask)prim.setAttribute('_PAINT',ac('SCALAR',new Float32Array(col.filter((_,i)=>i%4===0))))
  scene.addChild(D.createNode('lod'+l).setMesh(D.createMesh('lod'+l).addPrimitive(prim)))
 })
 await D.transform(meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:14,quantizeTexcoord:14}))
 const bin=await io.writeBinary(D);fs.writeFileSync(path.join(outDir,m.name+'.glb'),bin)
 const size=sz.map(x=>+(x*s).toFixed(2));if((m.yaw||0)%180)[size[0],size[2]]=[size[2],size[0]]
 return {name:m.name,size,mid:m.centre?mid.map(x=>+x.toFixed(4)):undefined,tris:counts,kb:Math.round(bin.length/1024),mats:groups.length,from:Math.round(total)}
}
const report=fs.existsSync(path.join(outDir,'report.json'))?JSON.parse(fs.readFileSync(path.join(outDir,'report.json'))):{}
for(const m of man){
 if(only.length&&!only.includes(m.name))continue
 try{const r=await one(m);report[m.name]=r;console.log(JSON.stringify(r))}catch(e){console.log('FALLO',m.name,e.stack.split('\n').slice(0,3).join(' | '))}
 fs.writeFileSync(path.join(outDir,'report.json'),JSON.stringify(report))
}
