import * as T from 'three'

// World-space axle measured from the original Suzuka wheel's spoke plane.
export function ferris(scene,circuit){
 const center=new T.Vector3(622.065,60.536,135.434)
 const axis=new T.Vector3(.96621,.0031048,-.257738).normalize()
 const rotor=new T.Group(),cabins=[]
 rotor.position.copy(center);scene.add(rotor)
 const pieces=[]
 circuit.traverse(o=>{if(o.isMesh&&/^ZHUANPAN(00|03|06)$/.test(o.material.name))pieces.push(o)})
 for(const o of pieces){
  const g=o.geometry.clone().applyMatrix4(o.matrixWorld)
  g.translate(-center.x,-center.y,-center.z)
  o.geometry=g
  o.position.setScalar(0);o.rotation.set(0,0,0);o.scale.setScalar(1)
  rotor.add(o)
  if(o.material.name!=='ZHUANPAN06')continue
  // Angular gaps isolate each gondola even though all share one draw call.
  const pos=g.attributes.position,angles=[]
  for(let i=0;i<pos.count;i++)angles.push([Math.atan2(pos.getY(i),pos.getZ(i)*axis.x-pos.getX(i)*axis.z),i])
  angles.sort((a,b)=>a[0]-b[0])
  const groups=[[]]
  for(let i=0;i<angles.length;i++){
   if(i&&angles[i][0]-angles[i-1][0]>.03)groups.push([])
   groups.at(-1).push(angles[i][1])
  }
  if(angles[0][0]+2*Math.PI-angles.at(-1)[0]<.03)groups[0].push(...groups.pop())
  const pivots=new Float32Array(pos.count*3)
  for(const group of groups){
   const pivot=new T.Vector3(),point=new T.Vector3()
   for(const i of group)pivot.add(point.fromBufferAttribute(pos,i))
   pivot.divideScalar(group.length)
   for(const i of group)pivot.toArray(pivots,3*i)
  }
  g.setAttribute('pivot',new T.BufferAttribute(pivots,3))
  const inverse=new T.Matrix3()
  o.material=o.material.clone()
  o.material.onBeforeCompile=shader=>{
   shader.uniforms.upright={value:inverse}
   shader.vertexShader='attribute vec3 pivot; uniform mat3 upright;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','vec3 transformed=pivot+upright*(position-pivot);')
    .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=upright*objectNormal;')
  }
  cabins.push(inverse)
 }
 return now=>{
  rotor.quaternion.setFromAxisAngle(axis,now*.000015)
  rotor.updateMatrix()
  for(const inverse of cabins)inverse.setFromMatrix4(rotor.matrix).transpose()
 }
}
