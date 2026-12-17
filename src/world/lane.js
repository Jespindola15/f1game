// Celdas de 2 m por donde pasa la calle de boxes: ahí no crece ni se apoya nada.
export function laneMap(road){
 const P=road.pit,set=new Set(),key=(x,z)=>Math.floor(x/2)+','+Math.floor(z/2)
 for(let s=P.from;s<P.to;s+=1){const q=P.at(s);for(let d=q.d-3.6;d<=(q.sep?q.out:q.d+3.6);d+=1){const p=road.sample(s,P.side*d);set.add(key(p.x,p.z))}}
 return (x,z,r=0)=>{for(let a=-r;a<=r;a+=2)for(let b=-r;b<=r;b+=2)if(set.has(key(x+a,z+b)))return true;return false}
}
