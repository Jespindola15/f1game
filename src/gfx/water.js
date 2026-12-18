import * as T from 'three'
// Agua sobre los autos. Todo es por código: gotas apoyadas, chorritos que el viento arrastra hacia
// atrás (o que bajan por los costados cuando el auto va despacio) y una película que ondula.
// Se trabaja en ejes del auto: x derecha, y arriba, z hacia atrás, en metros.
export const waterUniforms = {
  wetSkin: { value: 0 }, // cuánta agua quedó sobre la carrocería
  wetRain: { value: 0 }, // lluvia que está cayendo
  wetTime: { value: 0 }, // reloj
  wetFlow: { value: 0 }, // metros que corrió el agua empujada por el viento
  wetWind: { value: 0 }, // 0 detenido, 1 a fondo
}
const GLSL = `
uniform float wetSkin,wetRain,wetTime,wetFlow,wetWind;varying vec3 vWatX,vWatY;
vec3 wtTilt=vec3(0.);float wtDrop=0.,wtRim=0.,wtFilm=0.;
vec3 wtHash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
// Gotas apoyadas: cada celda tiene una que aparece, crece y se va. Devuelve inclinación, máscara y borde.
void wtBeads(vec2 p,float cell,float cover,float px,inout vec2 tilt){
  float seen=smoothstep(.55,.22,px/cell);if(seen<=0.)return;
  vec2 q=p/cell,i=floor(q);vec3 h=wtHash(i+cell*917.);
  float turn=h.z*9.+wetTime*(.04+.22*h.x)*(.25+wetRain),life=fract(turn);h=fract(h+floor(turn)*vec3(.618,.755,.569));
  float r=(.15+.31*h.y*h.y)*smoothstep(0.,.05,life)*(1.-smoothstep(.86,1.,life))*step(h.z,cover);if(r<.04)return;
  vec2 d=(fract(q)-.5-(h.xy-.5)*(1.-2.*r))/r;d.y*=mix(1.,.78,wetWind);float l=dot(d,d);
  float m=smoothstep(1.,.72,l)*seen;tilt=mix(tilt,d*(.35+.65*l),m);wtDrop=max(wtDrop,m);wtRim=max(wtRim*(1.-m),m*smoothstep(.35,.95,l));
}
// Chorritos: una gota cabeza que avanza y deja un hilo angosto detrás. along crece hacia donde corre.
void wtStreams(float across,float along,float run,float width,float cover,float px,inout vec2 tilt){
  float seen=smoothstep(.5,.2,px/width);if(seen<=0.)return;
  float lane=floor(across/width);vec3 a=wtHash(vec2(lane,width*313.));float len=.10+.16*a.x;
  float s=along/len-run/len*(.45+.9*a.y)+a.z*17.,j=floor(s),f=fract(s);vec3 h=wtHash(vec2(lane,j+width*71.));if(h.x>cover)return;
  float bend=(sin(along*31.+a.x*40.)+.6*sin(along*73.+a.y*40.))*.09,x=fract(across/width)-.5-(h.y-.5)*.36-bend;
  float tail=.035+.055*smoothstep(0.,.84,f),d=x/tail,m=smoothstep(1.,.6,abs(d))*smoothstep(0.,.25,f)*step(f,.86)*seen;
  vec2 t=vec2(d*.75,0.);float r=.15+.07*h.z;vec2 k=vec2(x/r,(f-.86)*len/(width*r));float l=dot(k,k),b=smoothstep(1.,.7,l)*seen;
  t=mix(t,k*(.35+.65*l),b);m=max(m,b);tilt=mix(tilt,t,m);wtDrop=max(wtDrop,m);wtRim=max(wtRim*(1.-m),b*smoothstep(.35,.95,l)+(m-b)*.35);
}
void wtRun(vec3 p,vec3 n,float open_){
  if(wetSkin<.01)return;
  vec3 a=abs(n);float px=max(length(dFdx(p)),length(dFdy(p)));
  float out_=open_*smoothstep(-.75,-.05,n.y),cover=clamp(wetSkin*out_,0.,1.);if(cover<.02)return;
  bool top=a.y>=a.x&&a.y>=a.z,side=!top&&a.x>=a.z;
  vec2 uv=top?p.xz:side?p.yz:p.xy;vec2 t=vec2(0.);
  // Película: ondas largas que el aire lleva hacia atrás.
  float z=uv.y*(side||top?1.:-1.)-wetFlow*1.35;vec2 w=vec2(sin(uv.x*61.+z*19.+sin(z*47.)*1.3)*.6+sin(uv.x*143.-z*37.)*.4,cos(z*88.+uv.x*27.)*.5+sin(z*171.-uv.x*52.)*.3);
  float calm=smoothstep(.02,.004,px);t=w*(.018+.05*wetWind)*cover*calm;wtFilm=cover;
  wtBeads(uv,.0072,cover*.66,px,t);wtBeads(uv+3.7,.0125,cover*.5,px,t);
  if(top||side)wtStreams(uv.x,uv.y,wetFlow,.017,cover*(.10+.70*wetWind),px,t);
  if(!top)wtStreams(side?uv.y:uv.x,-p.y,wetTime*.075,.03,cover*.5*(1.-wetWind),px,t);
  wtBeads(uv+9.1,.023,cover*.22*(1.-.7*wetWind),px,t);
  vec3 X=normalize(vWatX),Y=normalize(vWatY),Z=cross(X,Y);wtTilt=top?X*t.x+Z*t.y:side?Y*t.x+Z*t.y:X*t.x+Y*t.y;
}
`
// at: posición en ejes del auto (GLSL). axisX y axisY: esos ejes en coordenadas de la malla.
// open: de 0 a 1, cuánto cielo ve el punto. cloth: tela, que se oscurece en vez de brillar.
export function wetBody(s, { at, axisX = 'vec3(1.,0.,0.)', axisY = 'vec3(0.,1.,0.)', open = '1.', cloth = false }) {
  Object.assign(s.uniforms, waterUniforms)
  s.vertexShader = 'varying vec3 vWatX,vWatY;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    { mat3 wm=mat3(modelViewMatrix);
    #ifdef USE_INSTANCING
      wm=wm*mat3(instanceMatrix);
    #endif
    vWatX=wm*${axisX};vWatY=wm*${axisY}; }`)
  s.fragmentShader = GLSL + s.fragmentShader
    .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
      { vec3 wx=normalize(vWatX),wy=normalize(vWatY),flat_=normalize(vNormal)*faceDirection;wtRun(${at},vec3(dot(flat_,wx),dot(flat_,wy),dot(flat_,cross(wx,wy))),${open});
      normal=normalize(normal+wtTilt*${cloth ? '.2' : '.95'});
      #ifdef USE_CLEARCOAT
        clearcoatNormal=normalize(clearcoatNormal+wtTilt*.95);
      #endif
      }`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      { float wf=wtFilm*.75,wd=wtDrop;
      ${cloth ? 'material.diffuseColor*=1.-.42*wf;material.roughness=mix(material.roughness,.42,wf*.6);' : `material.roughness=mix(material.roughness,max(.06,material.roughness*.4),max(wf*.7,wd));
      material.diffuseColor*=1.-.10*wf-.34*wtRim;material.diffuseColor+=material.diffuseColor*(wd-wtRim)*.28;
      #ifdef USE_CLEARCOAT
        material.clearcoat=max(material.clearcoat,max(wf*.85,wd));material.clearcoatRoughness=mix(material.clearcoatRoughness,.03,max(wf,wd));
      #endif
`} }`)
}
