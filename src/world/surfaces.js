import * as T from 'three'
import {canvas,random} from '../art.js'
import {bump} from '../gfx/ground.js'
// Suelos generados: se suman a las texturas de asfalto y césped ya incluidas en el juego.
export function makeGround(kind){
 const rnd=random(kind.length*71),[r,g,b,grain,size]={sand:[203,176,132,26,9],gravel:[181,166,139,74,2.4],plaza:[139,141,141,15,6],water:[128,128,255,0,30]}[kind]
 const m=canvas(512,512,c=>{const im=c.createImageData?.(512,512);if(!im?.data)return;const d=im.data
  if(kind==='water'){const W=Array.from({length:15},()=>{const a=rnd()*6.283,f=2+Math.floor(rnd()*13);return [Math.round(Math.cos(a)*f),Math.round(Math.sin(a)*f),rnd()*6.28,1/Math.sqrt(f)]})
   for(let y=0;y<512;y++)for(let x=0;x<512;x++){let u=0,v=0;for(const [p,q,o,k] of W){const c=Math.cos((x*p+y*q)/512*6.28318+o)*k;u+=c*p;v+=c*q}const i=(y*512+x)*4;d[i]=128+u*5;d[i+1]=128+v*5;d[i+2]=255;d[i+3]=255}}
  else{const low=Array.from({length:6},()=>[1+Math.floor(rnd()*4),1+Math.floor(rnd()*4),rnd()*6.28]);for(let y=0;y<512;y++)for(let x=0;x<512;x++){let n=(rnd()-.5)*grain;for(const [p,q,o] of low)n+=3*Math.sin((x*p+y*q)/512*6.28318+o)
    if(kind==='sand')n+=5*Math.sin((y+9*Math.sin(x/512*6.28318*3))/512*6.28318*26)
    if(kind==='plaza'&&(x%128<2||y%128<2))n-=30
    const i=(y*512+x)*4;d[i]=r+n;d[i+1]=g+n;d[i+2]=b+n*.95;d[i+3]=255}}
  c.putImageData(im,0,0)})
 m.wrapS=m.wrapT=T.RepeatWrapping;if(kind==='water')m.colorSpace=T.NoColorSpace
 return {map:m,size,normal:()=>kind==='water'?m:bump(m,{gravel:2.6,sand:3,plaza:2}[kind])}
}
