// Dibujo de las gomas de lluvia sobre el neumático liso: dos canales que dan la vuelta y surcos en
// diagonal que sacan el agua hacia los costados. La intermedia los tiene más finos y poco profundos.
// Se dibuja en ejes de la rueda (x hacia el costado, el giro en y-z), en metros. kind: 0 liso, 1 intermedio, 2 lluvia.
const GLSL = `
varying vec3 vTrP,vTrN;
float trBand(float d,float w,float px){return smoothstep(w+px,w-px,d);}
// Profundidad del surco en este punto: 0 en el taco, 1 en el fondo.
float tread(vec3 p,vec3 n,float kind,float blur){
  float r=length(p.yz);vec2 q=p.yz/max(r,.001);float on=smoothstep(.45,.8,dot(q,n.yz))*smoothstep(.30,.325,r);if(kind<.5||on<=0.)return 0.;
  float x=abs(p.x),px=min(.02,length(fwidth(p))*.6),a=atan(p.z,p.y)/6.2831853,wet=step(1.5,kind);
  float ring=mix(max(trBand(x,.0028,px),trBand(abs(x-.058),.0032,px)),max(trBand(abs(x-.030),.0058,px),trBand(abs(x-.082),.0052,px)),wet);
  float teeth=mix(64.,42.,wet),pitch=2.262/teeth,k=a*teeth+x*mix(15.,17.,wet)+mix(.16*sin(x*210.),0.,wet),d=abs(fract(k)-.5)*pitch;
  float w=mix(.0032,.0072,wet),cut=trBand(d,w*.5,px)*smoothstep(.0,.006,x-.004);cut=mix(cut,w/pitch,max(blur,smoothstep(.25,.6,px/pitch)));
  float k2=a*teeth*.5-x*mix(22.,12.,wet)+.3,d2=abs(fract(k2)-.5)*pitch*2.,cut2=trBand(d2,.0016,px)*step(.02,x)*(1.-wet)*(1.-blur)*smoothstep(.5,.2,px/pitch);
  return max(ring,max(cut,cut2*.7))*on;
}
`
export function treaded(s, kind, blur = '0.') {
  s.vertexShader = 'varying vec3 vTrP,vTrN;\n' + s.vertexShader.replace('#include <project_vertex>', 'vTrP=position;vTrN=normal;\n#include <project_vertex>')
  s.fragmentShader = GLSL + s.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
      float trK=${kind},trD=tread(vTrP,normalize(vTrN),trK,${blur});
      if(trK>.5){float top_=smoothstep(.30,.325,length(vTrP.yz))*smoothstep(.45,.8,dot(normalize(vTrP.yz),normalize(vTrN).yz));diffuseColor.rgb=mix(diffuseColor.rgb+vec3(.016,.017,.018)*top_,vec3(.0025),trD*.94);}`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if(trK>.5){ // Los bordes del surco toman la luz como un escalón.
        float h=-trD*mix(.0022,.0045,step(1.5,trK));vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1)*faceDirection;
        vec3 bump=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);normal=normalize(abs(det)*normal-bump*.6);}`)
}
