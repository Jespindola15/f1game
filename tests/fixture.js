import fs from 'node:fs'
import * as T from 'three'
// Read positions directly from the prepared GLB to test pivots without a browser.
export function hardwareFixture(){
 const buf=fs.readFileSync('tools/modules.bin'),end=20+buf.readUInt32LE(12)
 const j=JSON.parse(buf.subarray(20,end))
 const parts=new T.Group()
 for(const node of j.nodes){
  const p=j.meshes[node.mesh].primitives[0],a=j.accessors[p.attributes.POSITION]
  const v=j.bufferViews[a.bufferView],g=new T.BufferGeometry()
  const xyz=new Float32Array(buf.buffer,buf.byteOffset+end+8+(v.byteOffset||0)+(a.byteOffset||0),a.count*3)
  g.setAttribute('position',new T.BufferAttribute(xyz,3))
  const o=new T.Mesh(g,new T.MeshStandardMaterial())
  o.material.name=j.materials[p.material].name
  if(node.translation)o.position.fromArray(node.translation)
  if(node.rotation)o.quaternion.fromArray(node.rotation)
  if(node.scale)o.scale.fromArray(node.scale)
  parts.add(o)
 }
 return {parts,rb:new T.Group()}
}
