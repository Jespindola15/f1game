import {track} from './track.js'
// pit: costado de la calle de boxes (1 derecha, -1 izquierda), entrada y salida en metros desde la meta,
// y límite de velocidad: 80 km/h por reglamento, 60 en Mónaco. banks: curvas peraltadas [desde, hasta, pendiente].
// Circuitos en el orden del calendario. width: semiancho del asfalto. wall: distancia del eje a la defensa.
// verge: qué hay detrás del piano. gravel: trampas de grava afuera de las curvas. runoff: escapes
// asfaltados. street: calle, todo pavimento hasta el muro. profile: desnivel real en metros (SRTM).
export const venues=[
 {id:'suzuka',pit:{side:1,in:-430,out:450,a:-115,b:205,wall:8.35,fast:13.3,box:17.4,gar:23.5,mid:20,keys:[[-430,9.5,-0.36],[-425,9.8,-0.41],[-410,12.1,-0.46],[-395,13.1,-0.2],[-380,13.8,-0.35],[-365,14.5,-0.45,4.2,3.8],[-350,14.6,-0.39,3.0,2.9],[-335,14.8,-0.34,2.9,2.6],[-320,14.9,-0.32,2.9,2.7],[-305,15.0,-0.29,2.6,2.8],[-290,14.8,-0.27,2.3,2.9],[-275,13.0,0.07,2.4,2.6],[-260,12.1,0.03,3.0,2.6],[-245,11.1,-0.05,2.5,2.4],[-230,10.0,-0.15,2.7,3.4],[-215,9.9,-0.26,2.8,3.6],[-200,10.1,-0.21,3.4,3.6],[-185,10.7,-0.13,3.7,3.7],[-170,11.4,-0.08,3.7,3.8],[-155,12.3,-0.06,3.5,3.7],[-140,13.6,-0.06,3.2,3.4],[-125,15.0,-0.07,2.9,3.1],[-110,15.7,-0.06,3.0,2.8],[-95,15.1,-0.06,2.9,2.8],[-80,13.4,-0.07],[-65,13.3,-0.07],[175,13.3,-0.01],[240,10.6,-0.02],[300,7.9,0],[400,7.9,0],[450,3.4,0]]},name:'Suzuka',country:'Japón',length:5861.98,title:'Suzuka International Racing Course'},
 {id:'melbourne',pit:{side:1,in:-440,out:430},name:'Melbourne',country:'Australia',length:5278,title:'Albert Park',file:'au-1953',width:6.5,verge:'runoff',wall:13,profile:[0,-1.1,-2.2,-2.6,-2.4,-1.9,-0.8,0.4,0.9,0.4,-1,-1.7,-0.6,1.5,3,3.3,2.5,1.3,-0.2,-1.8,-2.3,-1.4,-0.3,-0.3,-0.9,-1.1,-0.7,-0.5,-0.4,0.2,1.2,2,2.2,2,1.5,0.8,-0,-0.2,0.5,0.8,0,-1,-1.8,-2.1,-2,-1.2,-0.1,0.4]},
 {id:'shanghai',pit:{side:1,in:-600,out:330},name:'Shanghái',country:'China',length:5451,title:'Shanghai International Circuit',file:'cn-2004',width:7,verge:'runoff',wall:18,profile:[0,-0.2,-0.3,-0.8,-1.2,-1,-0.3,0.3,0.7,1,1.1,0.7,0,-0.4,-0.3,0.2,0.9,1.3,1,0.8,0.7,0.5,0.3,0.1,-0.2,-0.1,0.4,0.8,1.1,1.2,1,0.7,0.9,1.5,1.7,1.3,1.1,1.1,0.8,0.6,0.9,1.2,1.4,1.8,2,1.8,1.1,0.5]},
 {id:'sakhir',pit:{side:1,in:-520,out:520},name:'Baréin',country:'Baréin',length:5412,title:'Bahrain International Circuit, Sakhir',file:'bh-2002',width:7.2,verge:'runoff',wall:18,profile:[0,0.5,1,1.1,1,1.5,3.2,5.8,8.6,11.6,14.2,16,17.1,17.9,18.1,16.9,14.6,11.9,9.8,8.3,7.3,6.8,6.6,6.1,5.8,5.7,5.6,5.2,5.1,6,7.8,10.1,13,16.2,18.4,18.2,16.6,15.2,13.8,11.8,9.1,6.9,5.7,4.6,3.5,2.3,1.1,0.2]},
 {id:'jeddah',pit:{side:-1,in:-560,out:405},name:'Yeda',country:'Arabia Saudita',length:6174,title:'Jeddah Corniche Circuit',file:'sa-2021',width:5.9,verge:'street',wall:9.4,spread:true,profile:[0,-0.2,-0.4,-0.6,-0.4,-0.1,0,-0.1,-0.3,-0.6,-0.8,-1,-1.3,-1.5,-1.1,-0.3,0.3,0.6,0.6,0.3,0,0,0,-0.2,-0.4,-0.5,-0.3,0.1,0.1,-0.2,-0.5,-0.6,-0.7,-0.8,-0.5,0,0.2,0.2,0,0,0.1,0.3,0.4,0.6,0.6,0.4,0.1,-0]},
 {id:'miami',pit:{side:1,in:-330,out:330},name:'Miami',country:'Estados Unidos',length:5412,title:'Miami International Autodrome',file:'us-2022',width:6.4,verge:'runoff',wall:11,profile:[0,-0.1,-0.1,-0.2,-0.1,-0.1,-0.1,0,0,-0.1,-0.2,-0.3,-0.3,-0.4,-0.3,-0.2,-0.1,0,0,-0.1,-0.1,-0.1,-0.1,-0.2,-0.4,-0.5,-0.5,-0.4,-0.5,-0.7,-0.7,-0.7,-0.5,-0.3,-0.2,-0.2,-0.2,-0.2,-0.2,-0.2,-0.3,-0.2,-0.2,-0.1,-0.1,-0.1,-0.1,0]},
 {id:'montreal',pit:{side:-1,in:-270,out:590},name:'Montreal',country:'Canadá',length:4361,title:'Circuit Gilles Villeneuve',file:'ca-1978',width:5.8,verge:'runoff',wall:10,profile:[0,0,0,0,0,0,-0,-0.1,-0.2,-0.2,-0.1,0.1,0.2,0,-0.1,0.1,0.2,0,-0.1,-0.2,-0.2,-0.2,-0.1,-0.1,-0,0,0.1,0.4,1.2,1.9,1.7,0.9,0.4,0.6,1,0.9,0.4,0.1,0,0,0,0,0,0,0,0,-0,0]},
 {id:'monaco',pit:{side:1,in:-330,out:235,limit:60},name:'Mónaco',country:'Mónaco',length:3337,title:'Circuit de Monaco',file:'mc-1929',width:4.9,verge:'street',wall:7.3,offset:-845,spread:true,profile:[0,2,2.9,4.6,7.6,11.2,14.7,18.3,21.9,24.7,25.5,24.1,21.2,17.2,12.7,8.3,3.7,-2.2,-8.1,-10.7,-8.1,-3.1,0.5,0.9,-0.5,-2.3,-3.7,-5.3,-6.8,-7.9,-8.5,-9.1,-11.1,-14.6,-18.3,-20.5,-20.5,-18.6,-15.8,-12.9,-11,-11.3,-13.6,-16.1,-16.8,-14.5,-9.6,-4]},
 {id:'barcelona',pit:{side:1,in:-350,out:770},name:'Barcelona',country:'España',length:4657,title:'Circuit de Barcelona-Catalunya',file:'es-1991',width:6.3,verge:'gravel',wall:16,profile:[0,-0.8,-1.8,-3,-4.5,-6,-6.4,-5.9,-4.3,-1.9,0.7,3.1,6.1,10.2,13.4,14.1,13.1,12.5,12.5,12,10,6.5,2.9,0,-2,-2.4,0.2,5.4,10.7,13.7,13.8,12.5,10.9,9.2,8,8.4,11.1,15.4,19.7,21.5,19.9,15.4,10.3,6.2,3.8,2.4,1.5,0.8]},
 {id:'spielberg',pit:{side:1,in:-395,out:400},name:'Red Bull Ring',country:'Austria',length:4318,title:'Spielberg, Estiria',file:'at-1969',width:6.5,verge:'gravel',profile:[0,15,36,63,54,32,21,31,38,28,4,-2]},
 {id:'spa',pit:{side:1,in:-296,out:208},name:'Spa-Francorchamps',country:'Bélgica',length:7004,title:'Circuit de Spa-Francorchamps',file:'be-1925',width:6.2,verge:'gravel',wall:15,profile:[0,3.9,4.8,1.2,-6.5,-16.3,-22,-18,-6.5,6.2,15.1,20.2,24.9,31,36.3,39.8,43,46.3,46.5,42,35.3,27.7,16.3,2.7,-8.5,-18.2,-28.4,-36.7,-40.4,-40.4,-40.6,-42.3,-43.9,-46.2,-48.1,-46.3,-42,-37.4,-32.8,-28.2,-23.9,-21.3,-18.7,-13.8,-9,-7.4,-6.8,-4.1]},
 {id:'silverstone',pit:{side:1,in:-400,out:550},name:'Silverstone',country:'Gran Bretaña',length:5891,title:'Silverstone Circuit',file:'gb-1948',offset:-2700,width:7.5,verge:'runoff',profile:[0,2.5,5,5.5,4,2.5,2.5,1.5,-1,-3,-3,-1.5]},
 {id:'budapest',pit:{side:1,in:-440,out:440},name:'Hungaroring',country:'Hungría',length:4381,title:'Hungaroring, Mogyoród',file:'hu-1986',width:6,verge:'gravel',wall:15,profile:[0,-3,-5.4,-7.6,-10,-11.9,-12.9,-13.6,-14.8,-17.4,-21.2,-25.2,-28.9,-31.6,-32.4,-31.2,-28.7,-26.5,-25,-23.2,-20,-16.1,-12.8,-11.3,-11.2,-11,-10,-8.8,-8,-6.9,-5.4,-4.2,-3.9,-4.3,-5.1,-6.4,-8.3,-10.4,-11.2,-10.2,-7.8,-4.5,-1.2,0.9,1.8,2.5,3.1,2.4]},
 {id:'zandvoort',banks:[[850,988,.33],[3700,3985,.31]],pit:{side:1,in:-270,out:530},name:'Zandvoort',country:'Países Bajos',length:4259,title:'Circuit Zandvoort',file:'nl-1948',width:5.6,verge:'gravel',wall:12.5,profile:[0,0.4,0.7,0.8,1.1,1,0.6,0.1,-0,-0.1,-0.3,-0.5,-0.5,-0.6,-1,-1.5,-1.5,-0.8,0.1,0.6,0.8,0.6,0.3,-0.4,-1.2,-1.9,-2.2,-2.2,-1.9,-1.6,-1.4,-1.5,-1.7,-1.6,-1.3,-1.4,-1.8,-2.2,-2.4,-2.2,-1.7,-1.1,-0.6,-0.1,0.1,0,-0.2,-0.3]},
 {id:'monza',pit:{side:1,in:-480,out:585},name:'Monza',country:'Italia',length:5793,title:'Autodromo Nazionale Monza',file:'it-1922',width:6,verge:'gravel',profile:[0,2,6,9,8,6,4,2,0,-2,-2,-1]},
 {id:'madrid',banks:[[2245,2700,.24]],pit:{side:1,in:-382,out:172},name:'Madrid',country:'España',length:5416,title:'Madring',file:'es-2026',width:6.3,verge:'street',wall:10,profile:[0,-1.6,-3.6,-5.8,-6.3,-4.7,-2.2,-0,1.6,3.5,7,11.7,15.9,19,20.6,19.8,17.7,15.2,12.2,9.6,8,6.3,4.4,3.2,3.5,5.2,7.5,9.1,10,11.3,12.9,12.7,9.1,4.5,1.4,-0.4,-1.6,-1.4,0.3,2.2,3.3,3.4,2.9,2.4,2.3,2.7,2.6,1.6]},
 {id:'baku',pit:{side:-1,in:-420,out:300},name:'Bakú',country:'Azerbaiyán',length:6003,title:'Baku City Circuit',file:'az-2016',width:6,verge:'street',wall:8.8,spread:true,profile:[0,-0.1,-0.1,0.2,0.9,2.1,4,5.1,4.8,3.8,2.7,1.8,1.9,2.7,3.3,3.3,3.3,3,2,1.8,3.2,5.2,7.5,10.7,14.1,16.3,17.4,17.4,15.9,12.1,6.9,2.7,1.1,0.8,0.6,0.3,0.4,0.8,1.7,2.4,2.4,2.6,3.1,3.2,3.1,2.9,1.9,0.5]},
 {id:'singapore',pit:{side:-1,in:-330,out:400},name:'Singapur',country:'Singapur',length:4940,title:'Marina Bay Street Circuit',file:'sg-2008',width:6,verge:'street',wall:9,reverse:true,spread:true,profile:[0,0.2,0.7,1.4,1.9,2,2.2,2.4,2.4,2.7,3,2.8,2.4,2.2,2,1.8,2.1,2.9,3.4,3.2,2.7,2,1.6,1.5,1.4,1.3,0.7,-0.2,-0.7,-0.6,-0.5,-0.6,-0.4,0.1,0.6,0.5,0.2,0.4,1.2,2.2,2.8,2.3,1,-0.3,-0.9,-1,-0.7,-0.3]},
 {id:'austin',pit:{side:-1,in:-435,out:296},name:'Austin',country:'Estados Unidos',length:5513,title:'Circuit of the Americas',file:'us-2012',width:7,verge:'runoff',wall:17,profile:[0,4.9,11.2,14.6,12.7,8.7,6.6,5.9,5.3,4.6,4.5,4.8,5.3,6.9,10.3,13.2,12,8.2,6.3,6.9,6.1,3.2,1.6,2.4,3.2,2.5,1,-0.3,-1.4,-2.2,-2.4,-1.7,-0.4,0.5,1.7,3.4,5.1,6,4.9,1.3,-2.5,-5.4,-7.9,-9.2,-8.4,-6.7,-5.1,-3]},
 {id:'mexico',pit:{side:1,in:-135,out:480},name:'Ciudad de México',country:'México',length:4304,title:'Autódromo Hermanos Rodríguez',file:'mx-1962',width:6.4,verge:'runoff',wall:14,profile:[0,-0.5,-0.4,-0,0.4,0.1,-1.4,-3.2,-3.4,-1.5,0.3,0.3,-1.1,-0.9,0.5,0.6,-1.1,-2.4,-3,-3.4,-3.7,-3.5,-3,-2.1,-0.9,0.6,0.6,-1.9,-5.4,-6.1,-3.4,-0.9,-0.4,-0.7,-0.7,-1.3,-2.3,-2.8,-2.3,-1.1,-0.4,-1.3,-2.4,-1.3,2,4.5,4,1.8]},
 {id:'interlagos',pit:{side:-1,in:-345,out:560},name:'Interlagos',country:'Brasil',length:4309,title:'Autódromo José Carlos Pace',file:'br-1940',width:6.4,verge:'runoff',wall:14,profile:[0,1.1,1.1,-0.2,-3.1,-6.8,-10.2,-13.4,-16.6,-19.7,-22.6,-25,-27.3,-29.4,-31.5,-34.2,-37.1,-39.1,-39.4,-37.9,-34.8,-30.3,-25.2,-20.4,-17.2,-16.6,-18.3,-20.3,-20.3,-18,-16.3,-17.7,-22.1,-27.3,-31,-31.9,-30,-26.1,-20.6,-14.1,-8.3,-4.3,-2.4,-2.3,-3.1,-3.5,-3,-1.7]},
 {id:'lasvegas',pit:{side:-1,in:-400,out:330},name:'Las Vegas',country:'Estados Unidos',length:6201,title:'Las Vegas Strip Circuit',file:'us-2023',width:6.8,verge:'street',wall:10,spread:true,profile:[0,-0.3,-0.2,0.1,0.2,0.3,0.3,0.3,0.3,0.4,0.3,0.2,-0.1,-0.5,-0.9,-1,-1.1,-0.9,-0.5,-0,0.2,0.1,-0.1,-0,0.3,0.8,1.5,2.2,2.7,3.1,3.3,3.5,3.6,3.8,3.9,4,4.2,4.4,4.6,4.8,4.7,4.4,4,3.6,3,2.3,1.5,0.7]},
 {id:'lusail',pit:{side:1,in:-560,out:640},name:'Lusail',country:'Catar',length:5419,title:'Lusail International Circuit',file:'qa-2004',width:6.4,verge:'gravel',wall:18,profile:[0,-0.5,-0.5,-0.2,0.2,0.3,0.1,-0.3,-0.7,-1,-1.5,-2.3,-2.9,-3,-2.4,-1,0.4,1,0.6,0,-0.5,-0.6,0.1,0.3,-0.4,-0.5,0.6,1.3,1.2,1.1,0.7,-0.2,-0.8,-0.6,1,2.6,2.9,2.3,2,2,1.8,1.2,1.1,1.4,1.5,1.3,1,0.6]},
 {id:'yasmarina',pit:{side:1,in:-255,out:226},name:'Yas Marina',country:'Emiratos Árabes Unidos',length:5281,title:'Yas Marina Circuit',file:'ae-2009',width:6.7,verge:'runoff',wall:13,profile:[0,0.1,0.9,0.7,-0.5,-0.8,0.1,0.8,0.8,0.1,-0.4,-0.4,0,0.2,0.3,0.2,0.2,0.5,0.6,0.2,-0.5,-0.5,0.1,0.5,0.6,1.1,2.2,3,3,2.1,1.2,0.1,-1.1,-2.1,-2.2,-1.6,-0.9,-0.4,0.3,0.8,1.1,1.1,0.6,-0,-0.2,0.1,0.8,0.8]},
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
const bend=pts=>pts.map((_,i)=>{const n=pts.length,a=pts[(i+n-3)%n],b=pts[i],c=pts[(i+3)%n],u=[b[0]-a[0],b[1]-a[1]],w=[c[0]-b[0],c[1]-b[1]];return Math.atan2(u[0]*w[1]-u[1]*w[0],u[0]*w[0]+u[1]*w[1])/((Math.hypot(...u)+Math.hypot(...w))/2)})
// Grilla para encontrar rápido otros tramos de la misma pista que pasan cerca.
function nearby(pts,size){const g=new Map(),key=(x,z)=>Math.floor(x/size)*4096+Math.floor(z/size);pts.forEach(([x,z],i)=>{const k=key(x,z);if(!g.has(k))g.set(k,[]);g.get(k).push(i)});return (x,z,f)=>{for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const i of g.get(key(x+a*size,z+b*size))||[])f(i)}}
// Espacio libre hacia un costado: la mitad de la distancia al tramo vecino, o el radio en horquillas.
function clearance(pts,k,side,max){
 const n=pts.length,near=nearby(pts,2*max+12),out=pts.map((p,i)=>{
  const a=pts[(i+n-1)%n],b=pts[(i+1)%n],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,f=[(b[0]-a[0])/l,(b[1]-a[1])/l],r=[-f[1]*side,f[0]*side];let best=max
  near(p[0],p[1],j=>{let g=Math.abs(i-j);g=Math.min(g,n-g);if(g<18)return;const x=pts[j][0]-p[0],z=pts[j][1]-p[1],d=x*r[0]+z*r[1];if(d>0&&Math.abs(x*f[0]+z*f[1])<5)best=Math.min(best,d/2-.35)})
  if(Math.sign(k[i])===side&&Math.abs(k[i])>.012)best=Math.min(best,.86/Math.abs(k[i]))
  return best})
 const low=out.map((_,i)=>{let m=max;for(let j=-7;j<=7;j++)m=Math.min(m,out[(i+j+n)%n]);return m})
 return low.map((_,i)=>{let s=0;for(let j=-6;j<=6;j++)s+=low[(i+j+n)%n];return s/13})
}
// Separa tramos paralelos que en el plano quedan más juntos que el ancho de dos pistas.
function spread(pts,min){
 const n=pts.length
 for(let pass=0;pass<40;pass++){const near=nearby(pts,min+4),push=pts.map((p,i)=>{let best=min,v=null;near(p[0],p[1],j=>{let g=Math.abs(i-j);g=Math.min(g,n-g);if(g<30)return;const x=p[0]-pts[j][0],z=p[1]-pts[j][1],d=Math.hypot(x,z);if(d<best){best=d;v=[x/(d||1),z/(d||1)]}});return v?[v[0]*(min-best)*.35,v[1]*(min-best)*.35]:null})
  if(!push.some(Boolean))return
  for(let i=0;i<n;i++){let x=0,z=0,w=0;for(let j=-16;j<=16;j++){const a=Math.exp(-j*j/90),q=push[(i+j+n)%n];w+=a;if(q){x+=a*q[0];z+=a*q[1]}}pts[i][0]+=x/w;pts[i][1]+=z/w}}
}
export function layout(v,data){
 const feature=data.features[0],coords=feature.geometry.coordinates
 if(feature.properties.id!==v.file)throw Error('Trazado incorrecto')
 const [lon,lat]=coords[0],n=Math.round(v.length/2)
 const projected=coords.slice(0,-1).map(([x,y])=>[(x-lon)*111320*Math.cos(lat*Math.PI/180),(lat-y)*111320])
 if(v.reverse){projected.reverse();projected.unshift(projected.pop())}
 const base=resample(projected,n).line,shift=Math.round((v.offset||0)/2),raw=base.map((_,i)=>base[(i+shift+n)%n])
 const smooth=raw.map((p,i)=>p.map((_,k)=>{
  let sum=0,w=0
  for(let j=-10;j<=10;j++){
   const a=Math.exp(-j*j/18)
   sum+=a*raw[(i+j+n)%n][k];w+=a
  }
  return sum/w
 }))
 if(v.spread)spread(smooth,2*v.width+5.2)
 const {line,total}=resample(smooth,n),scale=v.length/total
 const pts=line.map(([x,z])=>[x*scale,z*scale]),W=v.wall||16,k=bend(pts),room=[-1,1].map(side=>clearance(pts,k,side,W+18))
 // Trampas y escapes: del lado de afuera de cada curva, desde antes del vértice hasta la salida.
 const zone=[-1,1].map(side=>{const z=new Float32Array(n);for(let i=0;i<n;i++)if(Math.abs(k[i])>.0055&&-Math.sign(k[i])===side)for(let j=-24;j<=32;j++)z[(i+j+n)%n]=1;return z})
 // Pianos sólo donde se dobla: entrada, vértice y salida.
 const curb=new Uint8Array(n);for(let i=0;i<n;i++)if(Math.abs(k[i])>.0048)for(let j=-13;j<=17;j++)curb[(i+j+n)%n]=1
 // Peralte: entra y sale en 40 m y cae hacia el lado de adentro.
 const tilt=s=>{let b=0;for(const [a,e,g] of v.banks||[]){const f=Math.max(0,Math.min(1,(s-a+20)/40,(e+20-s)/40));if(f){const c=Math.round((a+e)/4);b=-Math.sign(k[c])*g*f*f*(3-2*f)}}return b}
 const rows=pts.map(([x,z],i)=>{
  const f=i/n*v.profile.length,j=Math.floor(f),at=k=>v.profile[(j+k+v.profile.length)%v.profile.length]
  const t=f-j,a=at(0),b=at(1),u=(b-at(-1))/2,w=(at(2)-a)/2
  const y=a+t*(u+t*(3*(b-a)-2*u-w+t*(2*(a-b)+u+w)))
  const side=q=>[v.width,Math.max(v.width+1.9,Math.min(W,room[q][i])),v.width,curb[i]?v.width+1.25:0,v.verge==='gravel'&&zone[q][i]?v.width+2.9:60]
  const paved=q=>v.verge==='street'||(v.verge==='runoff'&&zone[q][i])?1:0
  return [x,y,z,tilt(i*2),...side(0),...side(1),paved(0),paved(1),Math.max(0,Math.min(18,room[0][i]-W)),Math.max(0,Math.min(18,room[1][i]-W))]
 })
 return {rows,length:v.length,scale}
}

// Trazado listo para usar, con su calle de boxes.
export const roadOf=(v,data)=>track({...(v.file?layout(v,data):data),pit:v.pit})
// Clave de los tiempos guardados. Cambia en los trazados cuya línea de meta se corrigió: sus parciales y fantasmas viejos ya no valen.
export const recordKey = (v) => 'apex2.' + (v.file ? v.id + (/^(monaco|silverstone)$/.test(v.id) ? '.b' : '') : '2001')
// Orden del calendario 2026. La lista de circuitos empieza por el que abre el juego, que no es la primera fecha.
export const SEASON_ORDER = ['melbourne', 'shanghai', 'suzuka', 'sakhir', 'jeddah', 'miami', 'montreal', 'monaco', 'barcelona', 'spielberg', 'silverstone', 'spa', 'budapest', 'zandvoort', 'monza', 'madrid', 'baku', 'singapore', 'austin', 'mexico', 'interlagos', 'lasvegas', 'lusail', 'yasmarina']
