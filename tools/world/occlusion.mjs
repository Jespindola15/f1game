// Agrega oclusión horneada por vértice (_AO) a todos los niveles de un GLB ya procesado.
// Uso: node occlusion.mjs binario-de-ao.c entrada.glb salida.glb
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS,EXTMeshoptCompression,KHRMeshQuantization} from '@gltf-transform/extensions'
import {MeshoptDecoder,MeshoptEncoder} from 'meshoptimizer'
await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready])
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder}),[,,bin,src,out]=process.argv
const D=await io.read(src),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ao-'))
for(const n of D.getRoot().listNodes()){const m=n.getMesh();if(!m)continue;const M=n.getWorldMatrix(),p=m.listPrimitives()[0],P=p.getAttribute('POSITION'),N=p.getAttribute('NORMAL'),c=P.getCount(),pos=new Float32Array(c*3),nor=new Float32Array(c*3),e=[]
 for(let i=0;i<c;i++){P.getElement(i,e);for(let k=0;k<3;k++)pos[i*3+k]=M[k]*e[0]+M[4+k]*e[1]+M[8+k]*e[2]+M[12+k];N.getElement(i,e);const l=Math.hypot(...e)||1;for(let k=0;k<3;k++)nor[i*3+k]=e[k]/l}
 fs.writeFileSync(tmp+'/ao.pos',pos);fs.writeFileSync(tmp+'/ao.nor',nor);fs.writeFileSync(tmp+'/ao.idx',new Uint32Array(p.getIndices().getArray()));process.stdout.write(n.getName()+' '+execFileSync(path.resolve(bin),{cwd:tmp}))
 const a=new Uint8Array(c*4),o=fs.readFileSync(tmp+'/ao.bin');for(let i=0;i<c;i++)a[i*4]=o[i]
 p.setAttribute('_AO',D.createAccessor().setType('VEC4').setArray(a).setNormalized(true).setBuffer(D.getRoot().listBuffers()[0]))}
D.createExtension(KHRMeshQuantization).setRequired(true);D.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.FILTER})
fs.writeFileSync(out,await io.writeBinary(D));fs.rmSync(tmp,{recursive:true})
