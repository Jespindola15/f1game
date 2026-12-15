export function audio(){
 const ctx=new AudioContext(),master=ctx.createGain()
 master.connect(ctx.destination)
 const noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
 const samples=noise.getChannelData(0)
 for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
 function voice(type){
   const src=type?ctx.createOscillator():ctx.createBufferSource(),gain=ctx.createGain(),filter=ctx.createBiquadFilter()
   if(type)src.type=type
   else{src.buffer=noise;src.loop=true}
   filter.type=type?'lowpass':'bandpass';filter.Q.value=type?.7:1.2;gain.gain.value=0
   src.connect(filter).connect(gain).connect(master);src.start()
   return (freq,volume,cut)=>{let t=ctx.currentTime
    if(type)src.frequency.setTargetAtTime(freq,t,.027)
    gain.gain.setTargetAtTime(volume,t,.02);filter.frequency.setTargetAtTime(cut,t,.018)
   }
 }
 const bass=voice('sawtooth'),high=voice('triangle'),whine=voice('sine'),wind=voice(),rubber=voice(),road=voice(),hit=voice()
 return {start:()=>ctx.resume(),stop:()=>ctx.suspend(),update(c,gas,volume){
   const hz=c.rpm/60,loud=(.26+gas*.72)*(c.shift?.32:1)*(c.rpm>14800?.48:1)
   master.gain.setTargetAtTime(volume*.52,ctx.currentTime,.08)
   bass(hz*1.5,.21*loud,490+gas*1700);high(hz*3,.15*loud,2260);whine(130+c.u*16,.034*loud,2500)
   wind(0,(c.u/95)**2*.41,360+c.u*4)
   const slip=Math.max(...c.wheels.map(w=>Math.abs(w.alpha)+Math.abs(w.slip)*.046))
   rubber(0,Math.min(.32,Math.max(0,slip-.082)*2)*Math.min(1,c.u/8),1410-c.u*4)
   const gravel=c.wheels.some(w=>w.surface==='gravel'),kerb=c.wheels.some(w=>w.surface==='kerb')
   road(0,Math.min(c.u/22,1)*(gravel?.52:kerb?.28+.2*Math.sin(c.s*4):.014),gravel?870:134)
   hit(0,c.impact+(c.shift?.18:0),115)
 }}
}
