import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {computeBoundsTree,acceleratedRaycast} from 'three-mesh-bvh';
T.BufferGeometry.prototype.computeBoundsTree=computeBoundsTree; T.Mesh.prototype.raycast=acceleratedRaycast;
const $=id=>document.getElementById(id), scene=new T.Scene(), camera=new T.PerspectiveCamera(68,innerWidth/innerHeight,.05,3500), renderer=new T.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.72;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;document.body.prepend(renderer.domElement);scene.background=new T.Color(0x9bbad1);scene.add(new T.HemisphereLight(0xe6f1ff,0x72725b,.65));const sun=new T.DirectionalLight(0xfff2dc,2.6);sun.position.set(-100,180,70);scene.add(sun,sun.target);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-18,right:18,top:18,bottom:-18,near:1,far:100});sun.shadow.normalBias=.035;const manager=new T.LoadingManager();manager.onProgress=(url,n,total)=>{$('loadText').textContent='Recursos procesados: '+n+' / '+total;$('progress').value=n/total*100;};const loader=new GLTFLoader(manager);const road=[],ground=[],car=new T.Group(), ray=new T.Raycaster();ray.firstHitOnly=true;const down=new T.Vector3(0,-1,0);let pos=new T.Vector3(501,0,450),yaw=0,v=0,steer=0,cam=0,elapsed=0,started=false;const keys={};const clamp=T.MathUtils.clamp;let ready=false,paused=true,loading=false;let yawRate=0,vy=0;let lateral=0, pitch=0, roll=0, wheelSpin=0;const wheels=[];const up=new T.Vector3(0,1,0);const wheelbase=3.4,halfTrack=.82;let throttleDisplay=0,brakeDisplay=0;const spawn=new T.Vector3();let spawnYaw=0,visualSteer=0,renderSpin=0;
function hit(x,z,objects){ray.set(new T.Vector3(x,120,z),down);return ray.intersectObjects(objects,false)[0];}
function reset(){pos.copy(spawn);yaw=spawnYaw;v=0;steer=0;lateral=0;yawRate=0;vy=0;pitch=0;roll=0;wheelSpin=0;renderSpin=0;visualSteer=0;elapsed=0;started=false;let h=hit(pos.x,pos.z,road);if(h)pos.y=h.point.y;}
addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='KeyC'&&!e.repeat)cam=(cam+1)%3;if(e.code==='KeyR'&&ready&&!paused)reset();if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))e.preventDefault()});addEventListener('keyup',e=>keys[e.code]=false);addEventListener('blur',()=>Object.keys(keys).forEach(k=>keys[k]=false));addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)});
async function start(){if(ready){paused=false;$('menu').style.display='none';$('hud').style.display='block';return;}if(loading)return;loading=true;$('menu').style.display='none';$('load').style.display='grid';try{const [model,hdr]=await Promise.all([loader.loadAsync('assets/rb22.glb'),new RGBELoader(manager).loadAsync('assets/sky.hdr')]);hdr.mapping=T.EquirectangularReflectionMapping;scene.environment=hdr;scene.background=new T.Color(0x9bbad1);scene.environmentIntensity=.9;buildCircuit();car.add(model.scene);model.scene.updateMatrixWorld(true);model.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}}); // Only animate explicitly named independent wheel nodes; never rotate a combined body mesh.
// RB22 GLB has one node with separate material primitives. Split wheel triangles by axle and side in car coordinates.
const buckets=new Map(), originals=[];
model.scene.updateMatrixWorld(true);
model.scene.traverse(o=>{if(!o.isMesh||!/^(discs|redbull_wheel_hub|sidewall)/i.test(o.material.name||''))return;originals.push(o);const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrixWorld);const p=g.attributes.position;
for(let i=0;i<p.count;i+=3){const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3,z=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3;const k=(x>0?'R':'L')+(z>0?'F':'B');if(!buckets.has(k))buckets.set(k,new Map());const m=buckets.get(k);if(!m.has(o.material))m.set(o.material,{});const out=m.get(o.material);for(const [name,attr] of Object.entries(g.attributes)){if(!out[name])out[name]={size:attr.itemSize,values:[]};for(let j=i;j<i+3;j++)for(let c=0;c<attr.itemSize;c++)out[name].values.push(attr.array[j*attr.itemSize+c]);}}g.dispose();});
if(buckets.size===4){for(const o of originals)o.visible=false;for(const [key,parts] of buckets){const pivot=new T.Group(),spin=new T.Group(),box=new T.Box3();for(const [mat,attrs] of parts){const g=new T.BufferGeometry();for(const [name,a] of Object.entries(attrs))g.setAttribute(name,new T.Float32BufferAttribute(a.values,a.size));g.computeBoundingBox();box.union(g.boundingBox);const mesh=new T.Mesh(g,mat);mesh.castShadow=true;mesh.receiveShadow=true;spin.add(mesh);}const center=box.getCenter(new T.Vector3());const tire=spin.children.find(m=>/^sidewall/i.test(m.material.name||''));if(tire){tire.geometry.computeBoundingBox();const c=tire.geometry.boundingBox.getCenter(new T.Vector3());center.y=c.y;center.z=c.z;}pivot.position.copy(center);for(const mesh of spin.children)mesh.geometry.translate(-center.x,-center.y,-center.z);pivot.add(spin);car.add(pivot);wheels.push({pivot,spin,front:key.endsWith('F')});}}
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
 const maxSteer=Math.min(.38,Math.atan((10+.003*v*v)*wheelbase/Math.max(v*v,1)));
 steer+=(input*maxSteer-steer)*(1-Math.exp(-dt*8));
 // Dynamic bicycle: independent axle slip forces, friction ellipse and yaw inertia.
 const mass=800,lf=1.65,lr=1.75,iz=1050, speed=Math.max(v,3);
 const af=steer-Math.atan2(vy+lf*yawRate,speed), ar=-Math.atan2(vy-lr*yawRate,speed);
 const load=mass*9.81+.95*v*v, transfer=mass*acceleration*.32/wheelbase;
 const frontLoad=Math.max(500,load*.49-transfer),rearLoad=Math.max(500,load*.51+transfer);
 const mu=1.65*grip, combined=Math.sqrt(Math.max(.12,1-Math.min(.88,Math.pow(acceleration/(mu*9.81+.001*v*v),2))));
 const fyf=mu*frontLoad*combined*Math.tanh(af*9),fyr=mu*rearLoad*combined*Math.tanh(ar*10);
 if(v>4){vy+=( (fyf+fyr)/mass-v*yawRate)*dt;yawRate+=(lf*fyf-lr*fyr)/iz*dt;}else{yawRate+=(v*Math.tan(steer)/wheelbase-yawRate)*Math.min(1,dt*12);vy*=Math.exp(-dt*10);}
 vy=clamp(vy,-15,15);yawRate=clamp(yawRate,-2,2);const rate=yawRate;
 yaw+=rate*dt;forward.set(Math.sin(yaw),0,Math.cos(yaw));right.set(Math.cos(yaw),0,-Math.sin(yaw));pos.addScaledVector(forward,v*dt).addScaledVector(right,vy*dt);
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
function frame(){requestAnimationFrame(frame);let dt=Math.min(clock.getDelta(),.05);if(!ready||paused)return;acc+=dt;while(acc>=1/120){step(1/120);acc-=1/120;}smoothY+=(pos.y-smoothY)*(1-Math.exp(-dt*18));car.position.set(pos.x,smoothY+.025,pos.z);car.rotation.order='YXZ';car.rotation.set(pitch,yaw,roll);visualSteer+=(steer-visualSteer)*(1-Math.exp(-dt*10));renderSpin=(renderSpin+v*dt/.33)%(Math.PI*2);for(const w of wheels){const radius=Math.max(.01,Math.abs(visualSteer));const turnR=wheelbase/Math.tan(radius);w.pivot.rotation.y=w.front?Math.sign(visualSteer)*Math.atan(wheelbase/Math.max(1,turnR-Math.sign(visualSteer)*w.pivot.position.x)):0;w.angle=( (w.angle||0)+(v-yawRate*w.pivot.position.x)*dt/.33)%(Math.PI*2);w.spin.rotation.x=w.angle;}sun.target.position.copy(car.position);sun.position.copy(car.position).add(new T.Vector3(-24,42,17));forward.set(Math.sin(yaw),0,Math.cos(yaw));let offset=cam===0?[0,1.48,-.65]:cam===1?[0,1.08,.05]:[0,3.1,-7];eye.set(...offset).applyAxisAngle(T.Object3D.DEFAULT_UP,yaw).add(car.position);camera.position.copy(eye);target.copy(eye).addScaledVector(forward,30);target.y-=cam===2?5:2.8;camera.lookAt(target);$('km').textContent=Math.round(v*3.6);let gear=1+Math.min(7,Math.floor(v/12));$('gear').textContent=gear;$('rpm').textContent='▰'.repeat(Math.min(10,Math.floor(v%12)))+'▱'.repeat(Math.max(0,10-Math.floor(v%12)));$('clock').textContent=Math.floor(elapsed/60)+':'+(elapsed%60).toFixed(3).padStart(6,'0');$('throttle').style.width=(throttleDisplay*100)+'%';$('brake').style.width=(brakeDisplay*100)+'%';$('fps').textContent=Math.round(1/Math.max(dt,.001))+' FPS';renderer.render(scene,camera);}frame();$('play').onclick=start;$('settings').onclick=()=>{$('options').hidden=!$('options').hidden;};$('controls').onclick=()=>{$('controlInfo').hidden=!$('controlInfo').hidden;};$('quality').onchange=()=>renderer.setPixelRatio(Math.min(devicePixelRatio,Number($('quality').value)));addEventListener('keydown',e=>{if(e.code==='Escape'&&ready){paused=true;acc=0;Object.keys(keys).forEach(k=>keys[k]=false);$('menu').style.display='flex';$('hud').style.display='none';$('play').textContent='CONTINUAR';}});

function buildCircuit(){
 // Suzuka centerline: Tomislav Bacinger, f1-circuits, MIT. See license below.
 const pts=[[0,0],[121.15,-145.83],[262.85,-319.49],[275.82,-337.86],[283.04,-357],[286.79,-374.26],[286.51,-391.18],[284.41,-404.2],[267.87,-455.3],[260.02,-468.66],[248.6,-478.79],[239,-484.24],[221.74,-488.47],[206.02,-487.92],[188.75,-482.13],[172.67,-469.44],[156.32,-444.72],[72.72,-316.37],[56.92,-302.9],[43.31,-298.56],[22.75,-295],[-20.47,-294.66],[-42.21,-288.43],[-57.56,-277.63],[-69.16,-263.49],[-74.64,-249.69],[-94.1,-175.77],[-102.23,-156.85],[-115.21,-140.6],[-130.28,-129.58],[-149.29,-120.67],[-168.75,-117],[-219,-116.22],[-242.2,-111.77],[-258.1,-104.2],[-274.54,-91.51],[-286.6,-73.81],[-294,-55.77],[-297.38,-38.74],[-297.2,-22.49],[-294.1,-8.68],[-269.43,58.78],[-265.68,72.47],[-265.04,90.5],[-267.69,102.41],[-274.18,119.67],[-283.86,134.36],[-302.41,147.5],[-324.98,159.74],[-351.74,173.21],[-375.32,182.68],[-392.86,187.57],[-417.53,191.69],[-445.48,192.14],[-467.5,191.25],[-485.86,186.35],[-500.76,180],[-523.96,170.1],[-548.36,156.4],[-576.4,133.47],[-598.33,110.21],[-690.52,-1.56],[-695.27,-8.02],[-709.98,-11.47],[-844.64,-23.6],[-853.32,-22.49],[-862.55,-16.25],[-866.3,-5.68],[-867.94,3.23],[-888.41,87.39],[-915.72,245.46],[-920.93,274.52],[-922.21,289.21],[-920.75,304.35],[-917.83,320.04],[-911.61,336.3],[-904.58,352.44],[-882.83,402.31],[-880.55,409.99],[-882.19,417],[-886.31,423.46],[-893.34,428.25],[-901.47,430.81],[-909.33,430.25],[-918.28,424.24],[-925.68,413.55],[-957.38,358.78],[-983.15,317.48],[-999.96,292.99],[-1013.85,276.85],[-1025.82,266.61],[-1046.37,250.36],[-1068.02,238.78],[-1090.68,231.99],[-1130.15,226.2],[-1167.52,224.64],[-1195.66,226.76],[-1229.19,234.11],[-1265.92,244.46],[-1307.03,259.82],[-1332.98,271.84],[-1355.72,285.54],[-1376.74,301.23],[-1398.94,321.16],[-1421.87,346.54],[-1437.04,368.69],[-1450.65,392.96],[-1484.27,482.46],[-1502.27,521.65],[-1511.41,537.34],[-1523.83,548.92],[-1540.09,556.27],[-1559.55,559.94],[-1582.85,559.38],[-1604.41,556.27],[-1625.52,551.59],[-1646.07,543.13],[-1662.88,530.33],[-1673.03,514.08],[-1676.95,498.16],[-1675.77,478.12],[-1671.2,463.2],[-1664.53,448.17],[-1653.11,435.6],[-1630.54,414.44],[-1602.31,390.96],[-1574.72,366.8],[-1539.73,340.31],[-1499.71,313.03],[-1458.78,287.43],[-1413.01,265.61],[-1372.08,244.68],[-1330.05,228.65],[-1261.8,205.05],[-1186.7,175.77],[-1095.8,143.94],[-1005.62,115.44],[-943.22,93.84],[-862.55,63.01],[-844.1,58.33],[-825.73,57.78],[-806.27,61.45],[-787.36,66.68],[-753.28,79.82],[-721.94,95.51],[-695.63,111.77],[-668.41,132.92],[-617.52,180.56],[-547.81,245.57],[-528.44,261.6],[-514.64,271.29],[-502.04,279.64],[-493.08,284.98],[-488.24,285.42],[-481.84,282.75],[-466.13,268.73],[-454.8,259.26],[-445.57,256.59],[-436.89,258.26],[-426.66,265.05],[-409.85,280.3],[-390.94,293.88],[-369.83,302.79],[-344.07,305.02],[-320.04,303.68],[-294.64,298.45],[-269.24,288.54],[-247.68,278.19],[-220.64,259.82],[-196.34,237.22],[-171.4,209.39]];
 const curve=new T.CatmullRomCurve3(pts.map(([x,z])=>new T.Vector3(x,0,z)),true,'centripetal');
 const count=2400, path=curve.getSpacedPoints(count), normals=path.map((p,i)=>{const d=path[(i+1)%count].clone().sub(path[(i+count-1)%count]).normalize();return new T.Vector3(d.z,0,-d.x);});
 let seed=54;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 function tex(base,noise){const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d'),im=ctx.createImageData(512,512);for(let i=0;i<im.data.length;i+=4){const n=(rand()-.5)*noise;for(let j=0;j<3;j++)im.data[i+j]=base[j]+n;im.data[i+3]=255;}ctx.putImageData(im,0,0);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t;}
 const mat=(color,map)=>new T.MeshStandardMaterial({color,map,roughness:.95,side:T.DoubleSide});
 const asphalt=mat(0xffffff,tex([76,77,79],38)),grass=mat(0xffffff,tex([75,105,45],60)),white=mat(0xe8e8df),red=mat(0xc91e28),gravel=mat(0xffffff,tex([163,146,113],70)),rail=mat(0x9aa4ab),dark=mat(0x303236);
 function strip(left,right,y,material,from=0,to=count){const p=[],uv=[],idx=[];for(let i=from;i<=to;i++){const q=path[i],n=normals[i%count];for(const x of [left,right]){p.push(q.x+n.x*x,y,q.z+n.z*x);uv.push(x/2,i*curve.getLength()/count/2);}if(i>from){const k=(i-from)*2;idx.push(k-2,k-1,k,k-1,k+1,k);}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();const m=new T.Mesh(g,material);m.receiveShadow=true;scene.add(m);return m;}
 const floor=new T.Mesh(new T.PlaneGeometry(6500,6500),grass);floor.geometry.attributes.uv.array.forEach((v,i,a)=>a[i]=v*650);floor.rotation.x=-Math.PI/2;floor.position.y=-.045;floor.receiveShadow=true;scene.add(floor);floor.updateMatrixWorld(true);floor.geometry.computeBoundsTree();ground.push(floor);
 const track=strip(-6,6,0,asphalt);track.updateMatrixWorld(true);track.geometry.computeBoundsTree();road.push(track);ground.push(track);
 for(const side of [-1,1]){strip(side*5.72,side*5.9,.012,white);strip(side*6.9,side*11,-.015,gravel);strip(side*13,side*13.18,.65,rail);for(let i=0;i<count;i+=6){const j=Math.min(i+6,count);strip(side*6,side*6.85,.035,(i/6)%2?white:red,i,j);}}
 const post=new T.InstancedMesh(new T.BoxGeometry(.14,1.2,.14),rail,Math.ceil(count/8)*2);const dummy=new T.Object3D();let k=0;for(let i=0;i<count;i+=8)for(const side of [-1,1]){dummy.position.copy(path[i]).addScaledVector(normals[i],side*13);dummy.position.y=.6;dummy.updateMatrix();post.setMatrixAt(k++,dummy.matrix);}scene.add(post);
 const trees=new T.InstancedMesh(new T.ConeGeometry(3,10,7),mat(0x355b32),360),trunks=new T.InstancedMesh(new T.CylinderGeometry(.22,.32,3,6),mat(0x69513b),360);for(let i=0;i<360;i++){const j=Math.floor(rand()*count),side=rand()>.5?1:-1;const p=path[j].clone().addScaledVector(normals[j],side*(24+rand()*65));dummy.position.copy(p);dummy.position.y=6;dummy.scale.setScalar(.7+rand()*.6);dummy.updateMatrix();trees.setMatrixAt(i,dummy.matrix);dummy.position.y=1.5;dummy.updateMatrix();trunks.setMatrixAt(i,dummy.matrix);}scene.add(trees,trunks);
 spawn.copy(curve.getPointAt(.02));const d=curve.getTangentAt(.02);spawnYaw=Math.atan2(d.x,d.z);
}

/*
Copyright (c) 2019-2025 Tomislav Bacinger

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
