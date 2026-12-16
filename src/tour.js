// Replay the same inputs as the lap test. No state is persisted in tour mode.
export function autopilot(c,road,input){
 const a=road.sample(c.s+3+c.u*.18)
 let target=68
 for(let j=0;j<185;j+=8)
  target=Math.min(target,Math.sqrt(7/Math.max(.0001,Math.abs(road.sample(c.s+j).k))+16*j))
 input.turn=(Math.atan(a.k*3.52)-c.e*.81-c.d*.025-c.v*.009)/Math.min(.46,Math.atan(3.52*(17+.0046*c.u**2)/(c.u**2+4))+.036)
 input.gas=Math.max(0,(target-c.u)*.44)
 input.brake=Math.max(0,(c.u-target)*.28)
 input.assist=true
}
export function benchmark(){
 const rows=[]
 let elapsed=[],calls=0,tris=0
 return (gap,info,s,length,stats)=>{
  if(rows.length>=2)return
  elapsed.push(gap);calls+=info.render.calls;tris+=info.render.triangles
  if(s<(rows.length+1)*length)return
  const ms=elapsed.reduce((a,b)=>a+b,0)/elapsed.length
  elapsed.sort((a,b)=>a-b)
  const n=elapsed.length
  rows.push({lap:rows.length+1,frames:n,fps:+(1000/ms).toFixed(1),ms:+ms.toFixed(2),p95:elapsed[Math.floor(n*.95)],max:elapsed[n-1],draws:Math.round(calls/n),triangles:Math.round(tris/n),errors:stats.errors})
  elapsed=[];calls=tris=0
  const text=document.getElementById('result')||document.createElement('output')
  text.id='result'
  text.style.cssText='position:fixed;top:5%;left:20%;width:60%;z-index:44;background:#121922ed;color:white;font:13px monospace;padding:12px;overflow-wrap:anywhere'
  document.body.append(text)
  text.textContent='APEX · 1920 × 1080 · '+JSON.stringify(rows)
 }
}
