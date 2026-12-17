// The original model's 2001 centreline, sampled from cross sections of ROAD01/02.
export const L=5861.98,clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),wrap=s=>((s%L)+L)%L
export function track({rows,length}){
 if(!Number.isFinite(length)||length<=0||!rows.length)throw Error("Contacto inválido")
 const n=rows.length,ds=length/n,at=i=>rows[(i+n)%n]
 const pts=rows.map(([x,y,z,bank],i)=>{
   const a=at(i-1),b=at(i+1)
   return {x,y,z,bank,h:Math.atan2(b[0]-a[0],a[2]-b[2]),grade:(b[1]-a[1])/(2*ds)}
 })
 const delta=x=>Math.atan2(Math.sin(x),Math.cos(x))
 pts.forEach((p,i)=>p.k=delta(pts[(i+3)%n].h-pts[(i+n-3)%n].h)/(6*ds))
 function sample(s,d=0){
  const f=((s%length)+length)%length/ds,i=Math.floor(f)%n,j=(i+1)%n,t=f-Math.floor(f),a=pts[i],b=pts[j]
  const mix=k=>a[k]+(b[k]-a[k])*t, h=a.h+delta(b.h-a.h)*t
  const side=d<0?4:9,col=k=>rows[i][side+k]*(1-t)+rows[j][side+k]*t
  const r=Math.abs(d),width=col(0),wall=col(1),bank=mix('bank')
  const q=d<0?14:15,paved=rows[i][q]>.5,reach=rows[i][q+2]??18
  const surface=r<=width?'asphalt':col(3)>col(2)*.99&&r>=col(2)&&r<=col(3)?'kerb':paved?'runoff':r>=col(4)?'gravel':'grass'
  return {x:mix('x')+Math.cos(h)*d,z:mix('z')+Math.sin(h)*d,y:mix('y')+bank*d,h,grade:mix('grade'),k:mix('k'),width,wall,bank,surface,reach}
 }
 return {pts,ds,raw:length,sample}
}
