import * as T from 'three'
import {build,painted} from './icons.js'
// Torres lejanas: cajas instanciadas en un solo draw, con ventanas dibujadas en el shader.
export function skyline(scene,list,night,dusk,neon){
 if(!list.length)return null
 const m=new T.MeshStandardMaterial({roughness:.9,envMapIntensity:night?.5:1}),on=night?1:0
 m.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 vAt,vSide;varying float vId;\n'+s.vertexShader.replace('#include <begin_vertex>','vec3 transformed=position;vec3 sz=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vAt=(position+vec3(.5,0.,.5))*sz;vSide=normal;vId=fract(instanceMatrix[3].x*.137+instanceMatrix[3].z*.071);')
  s.fragmentShader='varying vec3 vAt,vSide;varying float vId;float hs(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}\n'+s.fragmentShader.replace('#include <map_fragment>',`
   float up=step(.5,abs(vSide.y)),across=abs(vSide.x)>.5?vAt.z:vAt.x;
   vec2 g=vec2(across/(2.6+vId*1.8),vAt.y/(3.2+vId*.6)),c=floor(g),f=fract(g);
   // De lejos las ventanas son más chicas que un píxel: se funden en su promedio.
   float fade=clamp(1.4-fwidth(g.y)*2.2,0.,1.),pane=step(.14,f.x)*step(f.x,.86)*step(.22,f.y)*step(f.y,.82);pane=mix(.46,pane,fade)*(1.-up);
   diffuseColor.rgb*=mix(1.,vId>.55?.34:.52,pane);diffuseColor.b*=1.+.1*pane;`)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(.9,.16+.2*vId,pane);').replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=mix(0.,.55,pane);')
   .replace('#include <emissivemap_fragment>',`float lit=step(.6+vId*.2,hs(c+vId*91.));lit=mix(.27,lit,fade)*pane;vec3 tone=mix(vec3(1.,.78,.48),vec3(.78,.9,1.),step(.66,hs(c*1.7+3.)));
   totalEmissiveRadiance+=${on.toFixed(1)}*tone*lit*(.75+.5*vId);${neon?'float edge=step(.965,fract(vAt.y/(9.+vId*22.)))*(1.-up);totalEmissiveRadiance+=edge*(.5+.5*cos(6.283*(vId*3.+vec3(0.,.33,.67))))*1.5;':''}`)
 }
 const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1).translate(0,.5,0),m,list.length),o=new T.Object3D(),dim=night?(dusk?.5:.2):1
 list.forEach((b,i)=>{o.position.set(b.x,b.y,b.z);o.rotation.y=b.yaw;o.scale.set(b.w,b.h,b.l);o.updateMatrix();mesh.setMatrixAt(i,o.matrix);mesh.setColorAt(i,new T.Color(b.c).multiplyScalar(dim))})
 mesh.computeBoundingSphere();mesh.name='skyline';scene.add(mesh);return mesh
}
// Ventanas encendidas para los edificios modelados, en las carreras nocturnas.
export function lightWindows(material){
 const m=material.clone();m.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 vP,vN2;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvP=position+vec3(instanceMatrix[3].x*.01,0.,0.);vN2=normal;')
  s.fragmentShader='varying vec3 vP,vN2;\n'+s.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   float wall=step(abs(vN2.y),.5);vec2 g=vec2((abs(vN2.x)>abs(vN2.z)?vP.z:vP.x)/2.7,vP.y/3.3),c=floor(g),f=fract(g);float on=step(.52,fract(sin(dot(c,vec2(12.9,78.2)))*43758.5));
   totalEmissiveRadiance+=wall*on*step(.16,f.x)*step(f.x,.84)*step(.24,f.y)*step(f.y,.8)*mix(vec3(1.,.74,.42),vec3(.8,.9,1.),step(.7,fract(c.x*.37+c.y*.61)))*.95;`)}
 m.customProgramCacheKey=()=>'lit';return m
}
const glow=(color,k=1)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(k),toneMapped:false,side:T.DoubleSide})
const lathe=(pts,n=40,from=0,arc=Math.PI*2)=>new T.LatheGeometry(pts.map(p=>new T.Vector2(...p)),n,from,arc)
const std=(color,rough=.5,metal=.2,extra={})=>new T.MeshStandardMaterial({color,roughness:rough,metalness:metal,side:T.DoubleSide,...extra})
// Estructuras reconocibles. Son versiones propias y simplificadas, hechas por código.
// Edificios bañados por reflectores: de noche muestran su propio color.
export function floodlit(material){const m=material.clone();m.emissive=new T.Color('#fff1d8');m.emissiveMap=m.map;m.emissiveIntensity=.55;return m}
export const MARKS={
 jeddah(g,night,ticks){ // Mástil gigante con bandera lisa verde y surtidor marino de gran altura.
  const pole=new T.Mesh(new T.CylinderGeometry(.55,1.5,118,20).translate(0,59,0),std('#e9edef',.35,.6));g.add(pole,new T.Mesh(new T.SphereGeometry(1.3,18,12).translate(0,119,0),std('#d8b04a',.3,.9)),new T.Mesh(new T.CylinderGeometry(12,13,1.6,48).translate(0,.8,0),std('#d9d2c0',.8,0)))
  const cloth=new T.PlaneGeometry(34,22,26,10).translate(17,0,0),rest=cloth.attributes.position.clone(),m=new T.MeshStandardMaterial({color:'#0f7a45',roughness:.85,side:T.DoubleSide,emissive:'#0f7a45',emissiveIntensity:night?.35:0}),flag=new T.Mesh(cloth,m);flag.position.set(.6,105,0);g.add(flag)
  const jet=new T.Mesh(new T.CylinderGeometry(5.5,.6,96,24,1,true).translate(0,48,0),new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{now:{value:0},tone:{value:new T.Color(night?'#b9d4f2':'#f4f9ff').multiplyScalar(night?.55:.9)}},vertexShader:'varying vec2 u_;varying float f_;void main(){u_=uv;vec4 p=modelViewMatrix*vec4(position,1.);f_=abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)));gl_Position=projectionMatrix*p;}',fragmentShader:'uniform float now;uniform vec3 tone;varying vec2 u_;varying float f_;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}void main(){float y=u_.y,k=n(vec2(u_.x*18.,y*9.-now*1.6))*.6+n(vec2(u_.x*40.,y*22.-now*3.))*.4;gl_FragColor=vec4(tone,f_*f_*smoothstep(.1,.8,k+.45*(1.-y))*(1.-smoothstep(.55,1.,y))*.62);}'}));jet.position.set(-46,0,10);jet.renderOrder=2;g.add(jet)
  ticks.push(t=>{const p=cloth.attributes.position;for(let i=0;i<p.count;i++){const x=rest.getX(i);p.setZ(i,Math.sin(x*.28-t*2.1)*x*.07+Math.sin(x*.11+rest.getY(i)*.12-t*1.2)*x*.04);p.setY(i,rest.getY(i)-x*x*.0035)}p.needsUpdate=true;jet.material.uniforms.now.value=t;jet.scale.set(1+.05*Math.sin(t*3),1+.015*Math.sin(t*5),1)});return 120},
 sakhir(g,night){ // Torre de control cilíndrica con pisos en voladizo y toldo.
  const mat=painted();for(let i=0;i<8;i++)g.add(new T.Mesh(lathe([[0,i*4.4],[8.4+(i%2)*.9,i*4.4],[8.4+(i%2)*.9,i*4.4+.7]]),std('#e9dfc9')),new T.Mesh(new T.CylinderGeometry(7.4,7.4,3.7,36,1,true).translate(0,i*4.4+2.5,0),night?glow('#ffd79a',.62):std('#4b6b7d',.2,.5)))
  g.add(new T.Mesh(lathe([[0,44],[3,41.5],[7,38],[10.5,35.4],[9.6,35.2]],28),std('#f7f3e8')));return 13},
 shanghai(g){ // Edificio elíptico sobre dos torres, que cruza la recta.
  const top=new T.Mesh(new T.SphereGeometry(1,40,14).scale(62,4.2,17),std('#e6eaec',.35,.35));top.position.y=33;g.add(top);const band=new T.Mesh(new T.CylinderGeometry(1,1,2.4,48,1,true).scale(61,1,16.6),std('#39566a',.15,.6));band.position.y=33;g.add(band)
  for(const x of [-44,44])g.add(new T.Mesh(new T.CylinderGeometry(4.4,6.2,34,20).translate(x,15,0),std('#cfd5d8')));return 0},
 montreal(g){ // Cúpula geodésica de barras.
  const R=31,ico=new T.IcosahedronGeometry(R,5),e=new T.LineSegments(new T.WireframeGeometry(ico),new T.LineBasicMaterial({color:'#59646c'})),skin=new T.Mesh(ico,std('#9fb1bb',.2,.2,{transparent:true,opacity:.2,depthWrite:false}));for(const o of [e,skin]){o.position.y=R*.72;g.add(o)}return 34},
 miami(g){const s=new T.Mesh(lathe([[52,0],[64,16],[67,27],[47,29],[44,27.6]],48),std('#dfe5e8'));s.scale.z=.82;g.add(s);for(const [x,z] of [[1,1],[1,-1],[-1,1],[-1,-1]])g.add(new T.Mesh(new T.CylinderGeometry(.5,1.2,74,8).translate(x*55,37,z*46),std('#f1f3f4')));const r=new T.Mesh(new T.CylinderGeometry(66.6,64.6,7,48,1,true).translate(0,21,0),std('#00a0a8'));r.scale.z=.82;g.add(r);return 72},
 baku(g,night){ // Tres torres con forma de llama.
  for(const [x,z,h,a] of [[-34,0,128,0],[22,26,116,2.1],[16,-34,108,4.2]]){const pts=[];for(let i=0;i<=18;i++){const t=i/18;pts.push([17*Math.sin(Math.PI*(.2+.8*t))**.8*(1-.18*t)+.05,h*t])}const f=lathe(pts,20),p=f.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i)/h;p.setX(i,p.getX(i)*.72+11*y*y);p.setZ(i,p.getZ(i))}f.computeVertexNormals();const m=new T.Mesh(f,std('#4e7f9d',.16,.65));m.position.set(x,0,z);m.rotation.y=a;g.add(m)}return 58},
 singapore(g,night){ // Tres torres unidas por una cubierta con forma de barco.
  const lit=night?glow('#ffe2ae',.5):null;for(const x of [-46,0,46])for(const d of [-1,1]){const b=build();for(let i=0;i<14;i++){const y=i*10,z=d*(5+16*(1-i/13)**2);b.box(x,y,z,24,9.2,9,'#c9d2d6')}g.add(new T.Mesh(b.geometry(),painted()));if(lit)for(let i=0;i<14;i++)g.add(new T.Mesh(new T.PlaneGeometry(23,3.2).translate(x,i*10+5,d*(9.6+16*(1-i/13)**2)),lit))}
  const s=new T.Shape();s.moveTo(-76,0);s.quadraticCurveTo(0,-17,84,0);s.quadraticCurveTo(0,17,-76,0);g.add(new T.Mesh(new T.ExtrudeGeometry(s,{depth:7,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,141,0),std('#dfe5e8')));if(night){const r=new T.Mesh(new T.ExtrudeGeometry(s,{depth:1.2,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,143,0).scale(1.005,1,1.02),glow('#9fd8ff',.9));g.add(r)}return 80},
 austin(g){ // Torre mirador con velo de tubos rojos.
  g.add(new T.Mesh(new T.CylinderGeometry(1.7,1.9,66,14).translate(0,33,0),std('#eceff1')),new T.Mesh(new T.CylinderGeometry(6.4,5.2,3.6,20).translate(0,66,0),std('#33424e')));for(let i=-5;i<=5;i++){const c=new T.CatmullRomCurve3([[i*1.1,0,26-Math.abs(i)],[i*1.05,9,17],[i*.95,38,5.6],[i*.8,70,4.6],[i*.6,77,0]].map(p=>new T.Vector3(...p)));g.add(new T.Mesh(new T.TubeGeometry(c,26,.26,6),std('#c8102e',.45,.3)))}return 24},
 lasvegas(g,night,tick){ // Esfera luminosa con un dibujo propio que cambia de color.
  const u={t:{value:0}},m=new T.ShaderMaterial({uniforms:u,vertexShader:'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`uniform float t;varying vec3 p;void main(){float a=atan(p.z,p.x),b=asin(p.y);vec2 g=vec2(a*46.,b*46.);float dotp=smoothstep(.5,.3,length(fract(g)-.5));float w=sin(a*3.+sin(b*4.+t*.5)*1.6+t*.35)+sin(b*7.-t*.6);vec3 c=.5+.5*cos(w*1.1+t*.12+vec3(0.,2.1,4.2));gl_FragColor=vec4(c*(.35+.95*dotp)*smoothstep(-.75,-.3,p.y),1.);}`})
  g.add(new T.Mesh(new T.SphereGeometry(56,56,36).translate(0,38,0),m));tick.push(t=>u.t.value=t);return 60},
 eiffel(g,night){ // Réplica de la torre: cuatro patas curvas, tres plataformas y celosía.
  const H=165,r=y=>26*Math.exp(-y/42)+.9,iron=new T.MeshStandardMaterial({color:'#6d5a45',roughness:.6,metalness:.4,emissive:'#ffb45a',emissiveIntensity:night?.16:0}),b=build();
  for(let i=0;i<22;i++){const y0=H*(i/22)**1.15,y1=H*((i+1)/22)**1.15,a=r(y0),c=r(y1),w=Math.max(.35,a*.07);for(const [x,z] of [[1,1],[1,-1],[-1,1],[-1,-1]]){b.beam([x*a,y0,z*a],[x*c,y1,z*c],w*2,'#6d5a45');if(i>3||true){const k=i<6?.62:0;b.beam([x*a,y0,z*a],[x*c*k+(k?0:-x*c),y1,z*c],w*.8,'#6d5a45').beam([x*a,y0,z*a],[x*c,y1,z*c*k+(k?0:-z*c)],w*.8,'#6d5a45')}}}
  for(const y of [29,60,142])b.box(0,y,0,r(y)*2.5,2.2,r(y)*2.5,'#5d4c3a');g.add(new T.Mesh(b.geometry(),iron));return 30},
 lusail(g,night){ // Dos torres curvas enfrentadas, como un creciente.
  for(const d of [-1,1]){const c=new T.CatmullRomCurve3([[d*16,0,0],[d*54,34,0],[d*58,84,0],[d*26,132,0]].map(p=>new T.Vector3(...p))),t=new T.TubeGeometry(c,40,9,12),p=t.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)*1.5);t.computeVertexNormals();g.add(new T.Mesh(t,std('#b9a67d',.3,.55)));if(night)g.add(new T.Mesh(new T.TubeGeometry(c,40,9.25,12,false).scale(1,1,.25),glow('#ffcf8a',.75)))}return 72},
 madrid(g){const b=build();for(const [x,w,h] of [[-70,60,17],[0,66,21],[72,58,17]]){b.box(x,0,0,w,h,46,'#e4e7e8');b.box(x,h*.28,23.3,w*.92,h*.42,.5,'#3c5a6c');b.box(x,h,0,w+4,1.1,52,'#c8102e');for(let i=-3;i<=3;i++)b.beam([x+i*w/7,h+1,-24],[x+i*w/7,h+5,0],.35,'#8b959c').beam([x+i*w/7,h+5,0],[x+i*w/7,h+1,24],.35,'#8b959c')}g.add(new T.Mesh(b.geometry(),painted()));return 104},
 mexico(g){const s=lathe([[38,0],[46,2],[66,19],[68,20],[68,0]],48,.95,4.38);g.add(new T.Mesh(s,std('#b7bcbe',.9,0)));for(const [i,c] of ['#e2007a','#1ba35f','#f0a51e','#2a7fc4'].entries())g.add(new T.Mesh(lathe([[47+i*4.6,3.4+i*3.8],[51+i*4.6,7.1+i*3.8]],48,.95,4.38),std(c,.8,0)));return 72},
 yasmarina(g,night){ // Hotel bajo una malla de rombos iluminada.
  const b=build();b.box(0,0,0,118,24,24,'#dfe6ea');for(let i=0;i<6;i++)b.box(0,2+i*3.8,12.3,114,2.2,.4,'#27485c');g.add(new T.Mesh(b.geometry(),painted()));const sh=new T.CylinderGeometry(1,1,150,56,38,true,0,Math.PI).rotateZ(Math.PI/2),p=sh.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),k=1-.45*(x/75)**2+.14*Math.sin(x*.06);const y=p.getY(i),z=p.getZ(i);p.setXYZ(i,x,Math.max(y,z)===y?y*34*k:y*34*k,z*27*k)}
  const up=new T.Mesh(sh,new T.MeshBasicMaterial({color:night?'#8f6bff':'#dfe8ee',wireframe:true,transparent:true,opacity:night?.85:.6,toneMapped:false}));if(p.getY(Math.floor(p.count/2))<0)up.scale.y=-1;g.add(up);return 80},
}
// Túnel sobre la pista, con columnas y aberturas del lado del mar.
export function tunnel(at,from,to,W,open){
 const B=build(),n=Math.round((to-from)/5),P=(i,d,y)=>{const p=at(from+i*5,d);return [p.x,p.base+y,p.z]},H=6.1
 for(let i=0;i<n;i++){const a=i,b=i+1,w=W
  B.quad(P(a,-w,H),P(b,-w,H),P(b,w,H),P(a,w,H),i%2?'#8f9290':'#989b99').quad(P(a,-w-9,H+1.6),P(b,-w-9,H+1.6),P(b,w+9,H+1.6),P(a,w+9,H+1.6),'#b9b4a6')
  for(const s of [-1,1]){const d=s*(w+.25);if(s===open){if(i%2===0)B.quad(P(a,d,-.2),P(a+.5,d,-.2),P(a+.5,d,H),P(a,d,H),'#c9c6bb');B.quad(P(a,d,H-1),P(b,d,H-1),P(b,d,H),P(a,d,H),'#c9c6bb')}else B.quad(P(a,d,-.2),P(b,d,-.2),P(b,d,H),P(a,d,H),'#a9aaa4')
   B.quad(P(a,s*(w+9),-4),P(b,s*(w+9),-4),P(b,s*(w+9),H+1.6),P(a,s*(w+9),H+1.6),'#cfc8b6')}
 }
 for(const i of [0,n])B.quad(P(i,-w0(W),H),P(i,w0(W),H),P(i,w0(W),H+1.7),P(i,-w0(W),H+1.7),'#d8d2c2')
 const lamps=build();for(let i=0;i<n;i+=1)for(const d of [-W*.45,W*.45]){const p=P(i+.2,d-.16,H-.08),q=P(i+.75,d-.16,H-.08),r=P(i+.75,d+.16,H-.08),s=P(i+.2,d+.16,H-.08);lamps.quad(p,q,r,s,'#fff0cf')}
 return [B.geometry(),lamps.geometry(),glow('#ffe9bd',1.2)]
}
const w0=W=>W+9
// Muralla antigua con almenas, para las calles angostas.
export function oldWall(at,from,to,d){const B=build(),n=Math.round((to-from)/4),P=(i,q,y)=>{const p=at(from+i*4,q);return [p.x,p.y+y,p.z]},s=Math.sign(d);for(let i=0;i<n;i++){const h=10+(i%14===0?3:0),t=['#c3a57a','#b99a70','#cbae84'][i%3];B.quad(P(i,d,-2),P(i+1,d,-2),P(i+1,d,h),P(i,d,h),t).quad(P(i,d,h),P(i+1,d,h),P(i+1,d+s*2.4,h),P(i,d+s*2.4,h),'#a98d66').quad(P(i,d+s*2.4,-2),P(i+1,d+s*2.4,-2),P(i+1,d+s*2.4,h),P(i,d+s*2.4,h),t);B.quad(P(i+.1,d,h),P(i+.6,d,h),P(i+.6,d,h+1.3),P(i+.1,d,h+1.3),t)}return B.geometry()}
