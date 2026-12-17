import * as T from 'three'
import { teams } from './teams.js'
// Libreas ficticias. Todo se calcula en ejes del auto (x derecha, y arriba, -z adelante), así la misma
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
  if(k==0){b=max(lv_over(y*1.1+z*.34,.77)*(1.-nose),nose*lv_band(p.x,0.,.07));b=max(b,lv_over(-z,2.35)*lv_over(x,.55));}
  else if(k==1){b=max(lv_band(y-.10*z,.40,.018),lv_band(y-.10*z,.35,.006));b=max(b,lv_over(-z,2.3)*lv_over(x,.72));c=mix(c,vec3(.02),lv_over(.30,y)*lv_over(x,.3));}
  else if(k==2){float s=y*1.6-z*.5;b=lv_band(s,.35,.035)+lv_band(s,.48,.016);c=mix(A,vec3(.03,.035,.04),lv_over(z,.75)*lv_over(s,-.2)*(1.-lv_over(s,.22)));b=max(b,nose*spine);}
  else if(k==3){b=lv_over(.66-.16*z-.35*x,y*1.35);b=max(b,nose*lv_band(x,.10,.012));c=mix(A,C,lv_band(.66-.16*z-.35*x-y*1.35,0.,.014));}
  else if(k==4){b=max(lv_band(y-.05*z,.52,.012),lv_band(x,.085,.010)*(1.-lv_over(z,-.6)));b=max(b,lv_over(-z,2.2)*lv_over(x,.80));b=max(b,lv_over(z,2.)*lv_over(x,.42));}
  else if(k==5){float s=z+y*1.3;b=lv_over(s,.95)+lv_band(s,.82,.03)+lv_band(s,.70,.018)+lv_band(s,.61,.009);b=max(b,nose*lv_over(-z,2.05));}
  else if(k==6){float s=-z*.6+y*.9;b=lv_over(s,1.35)+lv_band(s,1.2,.03);c=mix(A,C,lv_band(y-.22*z,.36,.02));b=max(b,lv_over(z,1.95));}
  else if(k==7){vec2 g=vec2(z*9.,y*9.);float q=abs(mod(floor(g.x)+floor(g.y),2.)-0.)*lv_over(z,.35+.5*fract(sin(dot(floor(g),vec2(12.9,78.2)))*437.))*lv_over(x,.12);b=q;b=max(b,nose*lv_band(p.x,0.,.05));b=max(b,lv_over(-z,2.35)*lv_over(x,.6));}
  else if(k==8){b=max(nose*lv_over(-z,1.75),lv_over(z,1.9));b=max(b,lv_band(y-.3*z,.28,.035)*lv_over(x,.25));b=max(b,smoothstep(.135,.13,length(vec2(z+1.18,p.x)))*step(.5,n.y));}
  else if(k==9){b=lv_band(x,.0,.085);b=max(b,lv_band(y,.47,.055)*lv_over(x,.22)*(1.-lv_over(-z,1.4)));b=max(b,lv_over(-z,2.3)*lv_over(x,.4)*(1.-lv_over(x,.72)));}
  else {b=lv_over(.60-.06*z,y*1.2);c=mix(A,A*.55,lv_band(x,.0,.05));c=mix(c,C,lv_band(.60-.06*z-y*1.2,0.,.008));}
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
export const LIVERY_RB = GLSL.replace('(y-.555)/.125', '(y-.70)/.105').replace('(flip*(z-.48))/1.15', '(flip*(z-.55))/.82')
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
