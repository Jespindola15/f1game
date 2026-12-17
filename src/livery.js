import * as T from 'three'
import { teams } from './teams.js'
// Libreas con los colores de la parrilla real de 2026 y nombres ficticios, sin logos de los equipos. Todo se calcula en ejes del auto (x derecha, y arriba, -z adelante), así la misma
// pintura sirve para cualquier carrocería, para el auto del jugador y para los rivales instanciados.
const GLSL = `
uniform sampler2D liveryText;
float lv_band(float v,float c,float w){float e=fwidth(v)+.0015;return smoothstep(w+e,w-e,abs(v-c));}
float lv_over(float v,float c){float e=fwidth(v)+.0015;return smoothstep(c-e,c+e,v);}
vec4 lv_word(vec2 uv,float team,float row){if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)return vec4(0.);return texture2D(liveryText,vec2((uv.x+row)*.5,1.-(team+1.-uv.y)/11.));}
// Devuelve el color; team va de 0 a 10 y n es la normal en ejes del auto.
vec3 livery(vec3 p,vec3 n,float team,vec3 A,vec3 B){
  float x=abs(p.x),y=p.y,z=p.z,b=0.,nose=lv_over(-z,1.2),spine=lv_band(p.x,0.,.055);
  vec3 C=vec3(.92,.93,.94),c=A;int k=int(team+.5);
  vec3 K=vec3(.014,.015,.017);float low=lv_over(.27+.02*z,y),rear=lv_over(z,1.86);
  // 1 roja, tapa blanca. 2 negra, trompa plateada y filo turquesa. K es carbono mate.
  if(k==0){b=max(lv_over(y*1.1+z*.34,.77)*(1.-nose),nose*lv_band(p.x,0.,.07));b=max(b,lv_over(-z,2.35)*lv_over(x,.55));}
  else if(k==1){float u=y-.05*z;b=lv_over(u,.735)*lv_over(z,-.75)*(1.-lv_over(z+(y-.74)*1.2,1.02));c=mix(A,K,max(low,rear));b*=1.-rear;b=max(b,nose*lv_band(x,.115,.004));}
  else if(k==2){float top=lv_over(y-.13*z,.60)*(1.-lv_over(z,-.35)),q=y-.20*z;c=mix(K,A,max(top,nose*lv_over(.145,x)*lv_over(y,.20)));c=mix(c,A,lv_over(y-.04*z,.76)*lv_over(-.05,z)*lv_over(z,-.9));float hit=lv_over(z,-.75)*lv_over(1.25-.0*z,z);c=mix(c,A*.9,lv_band(q,.475-.05*z,.030)*lv_over(z,-.1)*lv_over(.75,z));b=(lv_band(q,.415,.013)+lv_band(q,.385,.005))*hit;b=max(b,lv_band(x,.155,.010)*nose);b=max(b,lv_band(y-.10*z,.875,.008)*lv_over(z,.1));c=mix(c,K,low);b*=1.-rear;b=max(b,rear*lv_band(y,.835,.006));}
  // 3 papaya con bandas negras. 4 verde con filo lima.
  else if(k==3){float q=z+y*1.15;b=lv_over(q,.55)*(1.-lv_over(q,1.05))+lv_over(q,1.45)*(1.-lv_over(q,1.80));b=max(b,lv_over(.40-.05*z,y)*lv_over(z,-1.0));b=max(b,low);b*=1.-rear;b=max(b,nose*lv_over(.19,y)*lv_over(x,.05));}
  else if(k==4){c=mix(A,K,low);c=mix(c,A*.45,lv_over(.44+.10*z,y)*lv_over(z,-.1)*.75);b=lv_band(y-.10*z,.445,.008)*lv_over(z,-.2);b=max(b,lv_band(y-.02*z,.285,.007));b=max(b,lv_band(x,.095,.006)*lv_over(-z,.9));b=max(b,rear*lv_band(x,.47,.016));}
  // 5 azul arriba, rosa en los pontones. 6 azul con tapa y alerones blancos y celeste en los pontones.
  else if(k==5){float f=.655-.05*z;b=lv_over(f,y)*lv_over(y,.30+.10*z)*lv_over(z,-.45+(.5-y)*.6);b=max(b,lv_band(y,f+.018,.006)*lv_over(z,-.45));b=max(b,rear*lv_over(y,.60));b=max(b,nose*lv_over(-z,2.45));b=max(b,lv_over(-z,2.2)*lv_over(x,.30));c=mix(A,K,max(low,lv_over(.30+.10*z,y)*lv_over(z,-1.15)));}
  else if(k==6){float s=y-.07*z;c=mix(A,C,max(lv_over(s,.70)*lv_over(z,.02),max(rear,lv_over(-z,2.28)*lv_over(x,.30))));c=mix(c,K,lv_band(s,.69,.010)*lv_over(z,.0)*(1.-rear));b=lv_over(.50+.05*z,y)*smoothstep(-.35,.9,z)*(1.-rear)*(1.-low);c=mix(c,K,low);c=mix(c,C,nose*lv_band(x,.11,.008));}
  // 7 titanio, cuña roja y cola negra. 8 blanca arriba, negra abajo y filo rojo.
  else if(k==7){float q=z+(y-.6)*.12;c=mix(A,K,lv_over(q,.42));c=mix(c,K,max(low,lv_over(.30,y)*lv_over(z,-.9)));b=lv_over(q,.42)*(1.-lv_over(q+(y-.30)*1.5,1.18))*lv_over(.70-.26*(z-.42),y)*(1.-low);b=mix(b,0.,rear);b=max(b,rear*lv_band(y,.80,.010));}
  else if(k==8){float f=.60+.17*(z+.1)*step(-.1,z)+.05*(z+.1)*step(z,-.1);float side=lv_over(f,y)*lv_over(x,nose*.10);c=mix(A,K,max(max(side,low),rear));b=lv_band(y,f+.010,.010)*lv_over(x,.10)*(1.-rear);b=max(b,lv_band(y-.14*z,.40,.005)*lv_over(z,-.2)*(1.-rear));b=max(b,rear*lv_over(y,.80));c=mix(c,K,nose*lv_band(x,0.,.035)*lv_over(-z,1.9));b=max(b,nose*(lv_band(x,.052,.008)));}
  // 9 blanca con azul. 10 negra con cuñas blancas.
  else if(k==9){float q=z*.55-y;b=lv_over(q,-.20)*(1.-lv_over(y,.80))*(1.-rear);b=max(b,lv_over(.36+.22*z,y)*lv_over(z,-.1));b=max(b,lv_band(q,-.255,.012)*lv_over(z,.2)*(1.-rear));b=max(b,nose*lv_band(x,.0,.045)*lv_over(-z,1.35));b=max(b,nose*lv_over(-z,2.8));b=max(b,rear*(1.-lv_over(y,.82)));c=mix(A,K,low);}
  else {float q=y-.42*z,g=smoothstep(.95,-.15,z);c=A;b=lv_over(q,.30)*(1.-lv_over(q,.44))*g*lv_over(z,-.85)*lv_over(x,.12);b=max(b,lv_over(y-.06*z,.625)*(1.-lv_over(z,-.75))*smoothstep(-.8,-1.5,z));b=max(b,lv_band(y-.14*z,.80,.010)*lv_over(z,-.1)*(1.-rear));b=max(b,lv_over(y,.82)*lv_over(.0,z)*lv_over(z,-.8));b=max(b,rear*lv_over(y,.82));b=max(b,nose*(lv_band(fract(p.z*5.),.5,.06)*lv_over(x,.12)*lv_over(y,.2)));c=mix(c,K,low);b*=1.-low;}
  c=mix(c,B,clamp(b,0.,1.));
  // Nombre del equipo en los costados y en el alerón trasero; número en la trompa.
  float flip=p.x<0.?1.:-1.;vec2 side=vec2((flip*(z-.48))/1.15+.5,(y-.555)/.125+.5);
  vec4 w=lv_word(side,team,0.)*step(.45,abs(n.x));
  if(z>1.9){w=max(w,lv_word(vec2(p.x/.86+.5,(y-.80)/.12+.5),team,0.)*step(.25,abs(n.z)+abs(n.y)*.6));}
  if(z<-1.15&&z>-1.75)w=max(w,lv_word(vec2(p.x/.26+.5,(-z-1.42)/.16+.5),team,1.)*step(.4,n.y));
  float la=dot(c,vec3(.3,.6,.1));return mix(c,la>.28?vec3(.015):vec3(.95),w.a);
}
`
export const LIVERY = GLSL
// En el RB22 el nombre va más arriba: ahí la tapa del motor es una sola superficie.
export const LIVERY_RB = GLSL.replace('step(.45,abs(n.x))', 'step(.12,abs(n.x))').replace('(y-.555)/.125', '(y-.70)/.088').replace('(flip*(z-.48))/1.15', '(flip*(z-.60))/.68')
// En el Fórmula 2022 el lateral es un solo panel inclinado: el nombre entra más grande.
export const LIVERY_WIDE = GLSL.replace('(y-.555)/.125', '(y-.60)/.19').replace('(flip*(z-.48))/1.15', '(flip*(z-.52))/1.2').replace('step(.45,abs(n.x))', 'step(.18,abs(n.x))')
  // Nombre en las placas del alerón delantero.
  .replace('float la=', 'if(z<-2.4&&x>.7)w=max(w,lv_word(vec2((flip*(z+2.74))/.40+.5,(y-.27)/.05+.5),team,0.)*step(.5,abs(n.x)));float la=')
let text = null
export function liveryText() {
  if (text) return text
  const c = document.createElement('canvas'); c.width = 2048; c.height = 1408; const x = c.getContext('2d'), h = 128
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'
  teams.forEach((t, i) => {
    let size = 112; x.font = `italic 900 ${size}px "Arial Black", Arial, sans-serif`; const word = t.short.toUpperCase(); while (x.measureText(word).width > 960) x.font = `italic 900 ${(size -= 4)}px "Arial Black", Arial, sans-serif`
    x.fillText(word, 512, h * (i + 0.53)); x.font = '900 112px "Arial Black", Arial, sans-serif'; x.fillText(String(t.number), 1536, h * (i + 0.53))
  })
  text = new T.CanvasTexture(c); text.anisotropy = 16; return text
}
export const linear = teams.map((t) => t.colors.map((q) => new T.Color(q)))
