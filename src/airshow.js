import * as T from 'three'
import {box,rod,material,mesh,group} from './art.js'

// Civilian race broadcast helicopter. A local orbit follows the course.
export function coverage(scene,road){
 const heli=group(scene,'Broadcast')
 const paint=material('#f3f1e6'),glass=material('#193042'),accent=material('#f5390c'),black=material('#161d29')
 const ball=new T.SphereGeometry(1,12,8)
 mesh(heli,ball,paint).scale.set(1.12,1.12,2.54)
 mesh(heli,ball,glass,0,.12,-1).scale.set(1.1,1,1.72)
 mesh(heli,ball,accent,0,.8,.55).scale.set(.8,.56,1.36)
 rod(heli,paint,[0,0,1],[0,.58,6.5],.26)
 box(heli,accent,0,1.1,6.4,.2,2.2,.82).rotation.x=.27
 box(heli,accent,0,.64,5.2,2.6,.1,.65)
 for(const d of [-1,1]){
  rod(heli,black,[d,-1.4,-1.9],[d,-1.4,1.8],.075)
  for(const z of [-1,1])rod(heli,black,[d*.5,-.65,z],[d,-1.4,z],.058)
 }
 rod(heli,black,[0,1,0],[0,1.65,0],.11)
 const rotor=group(heli,'Rotor',0,1.65,0)
 box(rotor,black,0,0,0,11,.045,.15)
 box(rotor,black,0,0,0,.15,.045,11)
 const tail=group(heli,'Tail',.23,1,6.45)
 box(tail,black,0,0,0,.06,1.95,.15)
 heli.traverse(o=>o.castShadow=false)
 return now=>{
  const sec=now*.001,p=road.sample(sec*31+175)
  heli.position.set(p.x+52*Math.sin(sec*.17),p.y+55+9*Math.cos(sec*.15),p.z+51*Math.cos(sec*.17))
  heli.rotation.set(-.11,-p.h+.3*Math.sin(sec*.21),-.16*Math.sin(sec*.23),'YXZ')
  rotor.rotation.y=sec*28;tail.rotation.x=-sec*49
 }
}
