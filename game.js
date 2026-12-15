import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {computeBoundsTree,acceleratedRaycast} from 'three-mesh-bvh';
T.BufferGeometry.prototype.computeBoundsTree=computeBoundsTree; T.Mesh.prototype.raycast=acceleratedRaycast;
const $=id=>document.getElementById(id), scene=new T.Scene(), camera=new T.PerspectiveCamera(68,innerWidth/innerHeight,.05,3500), renderer=new T.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.72;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;document.body.prepend(renderer.domElement);scene.background=new T.Color(0x9bbad1);scene.add(new T.HemisphereLight(0xe6f1ff,0x72725b,.65));const sun=new T.DirectionalLight(0xfff2dc,2.6);sun.position.set(-100,180,70);scene.add(sun,sun.target);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-18,right:18,top:18,bottom:-18,near:1,far:100});sun.shadow.normalBias=.035;const manager=new T.LoadingManager();manager.onProgress=(url,n,total)=>{$('loadText').textContent='Recursos procesados: '+n+' / '+total;$('progress').value=n/total*100;};const loader=new GLTFLoader(manager);const road=[],ground=[],car=new T.Group(), ray=new T.Raycaster();ray.firstHitOnly=true;const down=new T.Vector3(0,-1,0);let pos=new T.Vector3(501,0,450),yaw=0,v=0,steer=0,cam=0,elapsed=0,started=false;const keys={};const clamp=T.MathUtils.clamp;let ready=false,paused=true,loading=false;let yawRate=0;let lateral=0, pitch=0, roll=0, wheelSpin=0;const wheels=[];const up=new T.Vector3(0,1,0);const wheelbase=3.4,halfTrack=.82;let throttleDisplay=0,brakeDisplay=0;
function hit(x,z,objects){ray.set(new T.Vector3(x,120,z),down);return ray.intersectObjects(objects,false)[0];}
function reset(){pos.set(501,0,450);yaw=0;v=0;steer=0;lateral=0;yawRate=0;pitch=0;roll=0;wheelSpin=0;elapsed=0;started=false;let h=hit(pos.x,pos.z,road);if(h)pos.y=h.point.y;}
addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='KeyC'&&!e.repeat)cam=(cam+1)%3;if(e.code==='KeyR'&&ready&&!paused)reset();if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault()});addEventListener('keyup',e=>keys[e.code]=false);addEventListener('blur',()=>Object.keys(keys).forEach(k=>keys[k]=false));addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
async function start(){if(ready){paused=false;$('menu').style.display='none';$('hud').style.display='block';return;}if(loading)return;loading=true;$('menu').style.display='none';$('load').style.display='grid';try{const [track,model,hdr]=await Promise.all([loader.loadAsync('assets/suzuka.glb'),loader.loadAsync('assets/rb22.glb'),new RGBELoader(manager).loadAsync('assets/sky.hdr')]);hdr.mapping=T.EquirectangularReflectionMapping;scene.environment=hdr;scene.background=new T.Color(0x9bbad1);scene.environmentIntensity=.9;scene.add(track.scene);track.scene.updateMatrixWorld(true);track.scene.traverse(o=>{if(!o.isMesh)return;o.receiveShadow=true;let n=o.material.name||'';if(/^(ROAD|PITROAD|GRASS)/i.test(n)){o.geometry.computeBoundsTree();ground.push(o);if(/^(ROAD|PITROAD)/i.test(n)&&!/GREEN/i.test(n))road.push(o);}});car.add(model.scene);model.scene.updateMatrixWorld(true);model.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}}); // Only animate explicitly named independent wheel nodes; never rotate a combined body mesh.
// RB22 GLB has one node with separate material primitives. Split wheel triangles by axle and side in car coordinates.
const buckets=new Map(), originals=[];
model.scene.updateMatrixWorld(true);
model.scene.traverse(o=>{if(!o.isMesh||!/^(discs|redbull_wheel_hub|sidewall)/i.test(o.material.name||''))return;originals.push(o);const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrixWorld);const p=g.attributes.position;
for(let i=0;i<p.count;i+=3){const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3,z=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3;const k=(x>0?'R':'L')+(z>0?'F':'B');if(!buckets.has(k))buckets.set(k,new Map());const m=buckets.get(k);if(!m.has(o.material))m.set(o.material,{});const out=m.get(o.material);for(const [name,attr] of Object.entries(g.attributes)){if(!out[name])out[name]={size:attr.itemSize,values:[]};for(let j=i;j<i+3;j++)for(let c=0;c<attr.itemSize;c++)out[name].values.push(attr.array[j*attr.itemSize+c]);}}g.dispose();});
if(buckets.size===4){for(const o of originals)o.visible=false;for(const [key,parts] of buckets){const pivot=new T.Group(),spin=new T.Group(),box=new T.Box3();for(const [mat,attrs] of parts){const g=new T.BufferGeometry();for(const [name,a] of Object.entries(attrs))g.setAttribute(name,new T.Float32BufferAttribute(a.values,a.size));g.computeBoundingBox();box.union(g.boundingBox);const mesh=new T.Mesh(g,mat);mesh.castShadow=true;mesh.receiveShadow=true;spin.add(mesh);}const center=box.getCenter(new T.Vector3());pivot.position.copy(center);for(const mesh of spin.children)mesh.geometry.translate(-center.x,-center.y,-center.z);pivot.add(spin);car.add(pivot);wheels.push({pivot,spin,front:key.endsWith('F')});}}
car.position.copy(pos);scene.add(car);reset();ready=true;paused=false;smoothY=pos.y;$('load').style.display='none';$('hud').style.display='block';}catch(e){$('loadText').textContent='Error al cargar: '+e.message;console.error(e);}finally{loading=false;}}
const clock=new T.Clock();let acc=0;const forward=new T.Vector3(), target=new T.Vector3(), eye=new T.Vector3();let smoothY=pos.y;function step(dt){
 const pad=navigator.getGamepads?.()[0];
 const throttle=keys.KeyW||keys.ArrowUp?1:pad?.buttons[7]?.value||0, brake=keys.KeyS||keys.ArrowDown?1:pad?.buttons[6]?.value||0;
 throttleDisplay=throttle;brakeDisplay=brake;
 let input=(keys.KeyA||keys.ArrowLeft?1:0)-(keys.KeyD||keys.ArrowRight?1:0);
 if(!input&&pad)input=-(Math.abs(pad.axes[0])>.1?pad.axes[0]:0);
 forward.set(Math.sin(yaw),0,Math.cos(yaw));
 const right=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
 const samples=[];
 for(const z of [wheelbase/2,-wheelbase/2])for(const x of [-halfTrack,halfTrack]){
 const p=pos.clone().addScaledVector(forward,z).addScaledVector(right,x);
 const r=hit(p.x,p.z,road),g=r||hit(p.x,p.z,ground);samples.push({road:!!r,y:g?.point.y??pos.y,contact:!!g});
 }
 const fraction=samples.filter(s=>s.road).length/4,grip=.38+.62*fraction;
 const acceleration=throttle*Math.min(13,510/Math.max(v,8))*grip-brake*19*grip-.18-.0017*v*v-(1-fraction)*(.8+.045*v);
 v=clamp(v+acceleration*dt,0,94);
 const maxSteer=Math.min(.32,Math.atan((10+.003*v*v)*wheelbase/Math.max(v*v,1)));
 steer+=(input*maxSteer-steer)*(1-Math.exp(-dt*8));
 const desired=v*Math.tan(steer)/wheelbase, limit=(9.81*grip+.0025*v*v)/Math.max(v,1);
 const targetRate=clamp(desired,-limit,limit);yawRate+=(targetRate-yawRate)*(1-Math.exp(-dt*12));const rate=yawRate;
 lateral+=(-clamp((desired-rate)*v,-3,3)-lateral)*(1-Math.exp(-dt*8));
 yaw+=rate*dt;forward.set(Math.sin(yaw),0,Math.cos(yaw));pos.addScaledVector(forward,v*dt).addScaledVector(right,lateral*dt);
 if(samples.some(s=>s.contact)){pos.y=samples.reduce((a,b)=>a+b.y,0)/4;
 const front=(samples[0].y+samples[1].y)/2,rear=(samples[2].y+samples[3].y)/2;
 const left=(samples[0].y+samples[2].y)/2,rightY=(samples[1].y+samples[3].y)/2;
 pitch+=(Math.atan2(rear-front,wheelbase)+clamp(acceleration*.0006,-.015,.015)-pitch)*(1-Math.exp(-dt*12));
 roll+=(Math.atan2(rightY-left,halfTrack*2)-clamp(rate*v*.0007,-.018,.018)-roll)*(1-Math.exp(-dt*12));
 }else v*=Math.exp(-dt*3);
 wheelSpin=(wheelSpin+v*dt/.33)%(Math.PI*2);
 if(throttle)started=true;if(started)elapsed+=dt;
 $('surface').textContent=fraction===1?'PISTA · SECO':fraction===0?'FUERA DE PISTA':'LÍMITE DE PISTA';
}
function frame(){requestAnimationFrame(frame);let dt=Math.min(clock.getDelta(),.05);if(!ready||paused)return;acc+=dt;while(acc>=1/120){step(1/120);acc-=1/120;}smoothY+=(pos.y-smoothY)*(1-Math.exp(-dt*18));car.position.set(pos.x,smoothY+.025,pos.z);car.rotation.order='YXZ';car.rotation.set(pitch,yaw,roll);for(const w of wheels){w.pivot.rotation.y=w.front?steer:0;w.spin.rotation.x=wheelSpin;}sun.target.position.copy(car.position);sun.position.copy(car.position).add(new T.Vector3(-24,42,17));forward.set(Math.sin(yaw),0,Math.cos(yaw));let offset=cam===0?[0,1.48,-.65]:cam===1?[0,1.08,.05]:[0,3.1,-7];eye.set(...offset).applyAxisAngle(T.Object3D.DEFAULT_UP,yaw).add(car.position);camera.position.copy(eye);target.copy(eye).addScaledVector(forward,30);target.y-=cam===2?5:2.8;camera.lookAt(target);$('km').textContent=Math.round(v*3.6);let gear=1+Math.min(7,Math.floor(v/12));$('gear').textContent=gear;$('rpm').textContent='▰'.repeat(Math.min(10,Math.floor(v%12)))+'▱'.repeat(Math.max(0,10-Math.floor(v%12)));$('clock').textContent=Math.floor(elapsed/60)+':'+(elapsed%60).toFixed(3).padStart(6,'0');$('throttle').style.width=(throttleDisplay*100)+'%';$('brake').style.width=(brakeDisplay*100)+'%';$('fps').textContent=Math.round(1/Math.max(dt,.001))+' FPS';renderer.render(scene,camera);}frame();$('play').onclick=start;$('settings').onclick=()=>{$('options').hidden=!$('options').hidden;};$('controls').onclick=()=>{$('controlInfo').hidden=!$('controlInfo').hidden;};$('quality').onchange=()=>renderer.setPixelRatio(Math.min(devicePixelRatio,Number($('quality').value)));addEventListener('keydown',e=>{if(e.code==='Escape'&&ready){paused=true;acc=0;Object.keys(keys).forEach(k=>keys[k]=false);$('menu').style.display='flex';$('hud').style.display='none';$('play').textContent='CONTINUAR';}});
