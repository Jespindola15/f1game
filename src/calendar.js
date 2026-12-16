export const venues=[
 {id:'suzuka',name:'Suzuka',country:'Japón',length:5861.98,flag:'🇯🇵',title:'Suzuka International Racing Course'},
 {id:'monza',name:'Monza',country:'Italia',length:5793,flag:'🇮🇹',title:'Autodromo Nazionale Monza',file:'it-1922',width:6,trees:1,profile:[0,2,6,9,8,6,4,2,0,-2,-2,-1]},
 {id:'spielberg',name:'Red Bull Ring',country:'Austria',length:4318,flag:'🇦🇹',title:'Spielberg · Estiria',file:'at-1969',width:6.5,trees:.58,profile:[0,15,36,63,54,32,21,31,38,28,4,-2]},
 {id:'silverstone',name:'Silverstone',country:'Gran Bretaña',length:5891,flag:'🇬🇧',title:'Silverstone Circuit',file:'gb-1948',width:7.5,trees:.13,profile:[0,1,-2,-4,-6,-4,-3,-1,2,4,3,1]},
]
// Resample by distance before smoothing so widely spaced points on straights
// don't pull the spline away from the tight chicanes.
function resample(points,n){
 const s=[0]
 for(let i=0;i<points.length;i++){
  const [x,z]=points[i],b=points[(i+1)%points.length]
  s.push(s[i]+Math.hypot(b[0]-x,b[1]-z))
 }
 const total=s.at(-1)
 let j=0
 const line=Array.from({length:n},(_,i)=>{
  const d=i*total/n
  while(s[j+1]<=d)j++
  return points[j].map((v,k)=>v+(points[(j+1)%points.length][k]-v)*(d-s[j])/(s[j+1]-s[j]))
 })
 return {line,total}
}
export function layout(v,data){
 const feature=data.features[0],coords=feature.geometry.coordinates
 if(feature.properties.id!==v.file)throw Error('Trazado incorrecto')
 const [lon,lat]=coords[0],n=Math.round(v.length/2)
 const projected=coords.slice(0,-1).map(([x,y])=>[(x-lon)*111320*Math.cos(lat*Math.PI/180),(lat-y)*111320])
 const raw=resample(projected,n).line
 const smooth=raw.map((p,i)=>p.map((_,k)=>{
  let sum=0,w=0
  for(let j=-10;j<=10;j++){
   const a=Math.exp(-j*j/18)
   sum+=a*raw[(i+j+n)%n][k];w+=a
  }
  return sum/w
 }))
 const {line,total}=resample(smooth,n),scale=v.length/total
 const rows=line.map(([x,z],i)=>{
  const f=i/n*v.profile.length,j=Math.floor(f),at=k=>v.profile[(j+k+v.profile.length)%v.profile.length]
  const t=f-j,a=at(0),b=at(1),u=(b-at(-1))/2,w=(at(2)-a)/2
  const y=a+t*(u+t*(3*(b-a)-2*u-w+t*(2*(a-b)+u+w)))
  const side=[v.width,16,v.width,v.width+1.25,60]
  return [x*scale,y,z*scale,0,...side,...side]
 })
 return {rows,length:v.length}
}
