import * as T from 'three'
import { groundUniforms } from './planar.js'
// Suelos: rompe la repetición de las texturas y agrega variación a varias escalas.
const NOISE = `float gh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1.,0.)),f.x),mix(gh(i+vec2(0.,1.)),gh(i+vec2(1.,1.)),f.x),f.y);}
float gf(vec2 p){return gn(p)*.55+gn(p*2.13+7.)*.29+gn(p*4.7+3.)*.16;}
`
// Detalle a escala real (2 m por baldosa, 1 mm por píxel): piedras del asfalto, hojas del césped, grava.
// Se apaga con la distancia, donde ya no se distinguiría y sólo produciría destellos.
const blank = () => { const t = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); t.needsUpdate = true; return t }
const details = { asphalt: { value: blank() }, grass: { value: blank() }, gravel: { value: blank() } }
export async function loadDetails(level, anisotropy = 16) {
  if (!level) return
  await Promise.all(Object.keys(details).map(async (k) => {
    try {
      const size = level > 1 ? 2048 : 1024, blob = await (await fetch('/ground/' + k + '.avif')).blob(), bmp = await createImageBitmap(blob, { resizeWidth: size, resizeHeight: size, resizeQuality: 'high', colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
      const t = new T.Texture(bmp); t.wrapS = t.wrapT = T.RepeatWrapping; t.flipY = false; t.anisotropy = anisotropy; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.needsUpdate = true; details[k].value = t
    } catch { /* sin detalle fino el suelo sigue viéndose con las texturas base */ }
  }))
}
const FINE = (amp, bump, far) => `vec2 fq=vSoil.xz*.5;float fPick=smoothstep(.4,.6,gn(vSoil.xz*.43+17.)),fNear=1.-smoothstep(${(far * 0.3).toFixed(1)},${far.toFixed(1)},length(vViewPosition));
  vec3 fA=texture2D(fineMap,fq).rgb,fB=texture2D(fineMap,mat2(.6,-.8,.8,.6)*fq*.83+.37).rgb;vec3 fD=mix(fA,fB,fPick);vec2 fN=mix(fA.gb*2.-1.,(fB.gb*2.-1.)*mat2(.6,-.8,.8,.6),fPick)*${bump.toFixed(2)}*fNear;float fine=mix(1.,fD.r*2.,${amp.toFixed(2)}*fNear);`
const FINE_N = `
  normal=normalize(normal+(viewMatrix*vec4(fN.x,0.,fN.y,0.)).xyz);`
// Agua sobre el pavimento: oscurece, alisa, forma charcos y refleja el entorno real de ese punto.
const WET_HEAD = `uniform sampler2D planar;uniform mat4 planarMatrix;uniform float planarOn,planarTop,wetness,dryline,rainNow,rainTime;uniform vec3 skyTone;
float gFilm,gPuddle;
vec2 ringlets(vec2 p,float t){vec2 c=floor(p),f=fract(p)-.5,o=vec2(gh(c),gh(c+19.7))-.5;float k=fract(t*(.7+.6*gh(c+3.3))+gh(c+7.1));vec2 r=f-o*.55;float d=length(r),w=sin((d-k*.45)*52.)*smoothstep(.07,.0,abs(d-k*.45))*(1.-k);return d>.001?r/d*w:vec2(0.);}
`
const WET_FILM = (lane) => `gFilm=wetness*(1.-.55*dryline*${lane ? 'exp(-pow((vLane.x-vLane.z)/2.2,2.))' : '0.'});gPuddle=gFilm>.06?smoothstep(.80-.42*gFilm,.92-.36*gFilm,gf(vSoil.xz*.13+31.)*.72+gf(vSoil.xz*.52)*.28)*smoothstep(.1,.5,gFilm):0.;`
const WET_MIX = (dry) => `{vec3 eye=cameraPosition-vSoil;float far_=length(eye);eye/=far_;vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz);float nv=clamp(dot(eye,normalize(mix(vec3(0.,1.,0.),wn,.35))),0.,1.),F=.02+.98*pow(1.-nv,5.);
  float water=clamp(gFilm*2.4,0.,1.),sheen=mix(${dry},mix(.40,.92,gPuddle),water);vec3 mirror=skyTone*.55;
  if(planarOn>.5){vec4 q=planarMatrix*vec4(vSoil,1.);vec2 uv=q.xy/q.w+wn.xz*mix(.03,.012,gPuddle);float lod=mix(planarTop*.74,mix(planarTop*.5,.4,gPuddle),water);vec3 a=textureLod(planar,uv,lod).rgb;
    // De cerca el reflejo se estira hacia el espectador, como en el agua real.
    a=.5*a+.25*textureLod(planar,uv+vec2(0.,.018+.02*(1.-gPuddle)),lod).rgb+.25*textureLod(planar,uv-vec2(0.,.018+.02*(1.-gPuddle)),lod).rgb;mirror=min(a,vec3(9.));}
  outgoingLight=mix(outgoingLight,mirror,clamp(F*sheen,0.,.96));}
#include <opaque_fragment>`
function base(m, key, vertex, fragment) {
  const own = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    own?.call(m, s, r)
    if (fragment.wet) Object.assign(s.uniforms, groundUniforms)
    if (fragment.fine) s.uniforms.fineMap = details[fragment.fine]
    s.vertexShader = 'varying vec3 vSoil;\n' + vertex.head + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvSoil=(modelMatrix*vec4(transformed,1.)).xyz;' + vertex.body)
    s.fragmentShader = 'varying vec3 vSoil;\n' + vertex.headF + (fragment.fine ? 'uniform sampler2D fineMap;\n' : '') + NOISE + (fragment.wet ? WET_HEAD : '') + s.fragmentShader
      .replace('#include <opaque_fragment>', fragment.wet || '#include <opaque_fragment>')
      .replace('#include <map_fragment>', fragment.color).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + fragment.rough)
      .replace('#include <normal_fragment_maps>', fragment.normal)
  }
  m.customProgramCacheKey = () => key
  // Las copias (calle de boxes, escapes, veredas) conservan el mismo sombreado sin la trazada.
  m.clone = () => base(new T.MeshStandardMaterial().copy(m), key, vertex, fragment)
  return m
}
// Dos muestras de la misma textura a escalas y ángulos distintos: la baldosa deja de verse.
const MIXED = (k) => `float reach=length(vViewPosition);
  vec2 uv2=mat2(.8,-.6,.6,.8)*vMapUv*.37;
  vec3 t1=texture2D(map,vMapUv).rgb,t2=texture2D(map,uv2).rgb;float patch_=smoothstep(.35,.65,gf(vSoil.xz*.055));
  vec3 soil=mix(t1,t2,mix(.5,${k},patch_));`
const NORMALS = `#ifdef USE_NORMALMAP_TANGENTSPACE
  vec3 mapN=texture2D(normalMap,vNormalMapUv).xyz*2.-1.;mapN.xy*=normalScale*(1.-.85*smoothstep(18.,75.,length(vViewPosition)));
  normal=normalize(tbn*mapN);
#endif`
// lane: la malla trae por vértice [lateral, avance, trazada, frenada].
export function tarmac(m, { lane = false, level = 2, tone = 1 } = {}) {
  if (!level) return m
  m.roughness = 0.9
  return base(m, 'tarmac' + lane + level + tone, {
    head: lane ? 'attribute vec4 lane;varying vec4 vLane;\n' : '', headF: lane ? 'varying vec4 vLane;\n' : '', body: lane ? 'vLane=lane;' : '',
  }, {
    fine: 'asphalt',
    color: `${MIXED('.85')} ${FINE(0.8, 0.55, 46)} soil*=fine;
      float big=gf(vSoil.xz*.021),mid=gf(vSoil.xz*.31+9.);
      float tone=${tone.toFixed(2)}*(.94+.30*big)*(.91+.18*mid);
      vec3 col=soil*tone;float gloss=0.;
      ${lane ? `
      float s=vLane.y,d=vLane.x,off=abs(d-vLane.z),band=gn(vec2(d*2.6,s*.018))*.6+gn(vec2(d*9.,s*.05))*.4;
      // Goma de la trazada: dos huellas, más marcadas donde se frena.
      float ruts=exp(-pow((off-.78)/.34,2.)),worn=exp(-pow(off/1.75,2.));
      float rub=worn*(.13+.10*band)+ruts*(.10+.13*band)+vLane.w*(ruts*.26+worn*.10)*(.55+.9*gn(vec2(d*13.,s*.09)));
      // Frenadas con bloqueo: rayas finas, largas e irregulares.
      float lock=smoothstep(.80,.93,gn(vec2(d*6.5+floor(s/31.)*7.3,floor(s/31.)*3.1)))*smoothstep(.0,.2,fract(s/31.))*smoothstep(1.,.5,fract(s/31.))*vLane.w*worn;
      // Junta entre dos pasadas de la pavimentadora, parches y suciedad fuera de la trazada.
      float seam=(1.-smoothstep(.012,.05+reach*.0016,abs(abs(d)-2.35)))*.22*gn(vec2(s*.7,1.))*(1.-smoothstep(30.,90.,reach));
      float lot=gh(floor(vec2(s/57.,(d+20.)/4.7)));float repair=step(.93,lot)*.10;
      float dust=smoothstep(2.6,6.,off)*.10*(.4+gf(vSoil.xz*.12));
      col*=1.-clamp(rub,0.,.62)-lock*.35-seam-repair;col+=vec3(.105,.098,.085)*dust;
      gloss=clamp(rub*.75,0.,.42);` : ''}
      ${WET_FILM(lane)}
      diffuseColor.rgb*=col*vec3(1.05,1.,.91)*mix(1.,.42,clamp(gFilm*1.9,0.,1.));`,
    // Áspero siempre: la goma apenas alisa. Nunca llega a verse mojado.
    rough: 'roughnessFactor=mix(clamp(.93-.10*big-gloss*.5+.05*mid,.62,1.),mix(.34,.07,gPuddle),clamp(gFilm*2.2,0.,1.));',
    normal: NORMALS + FINE_N + `
    if(gFilm>.04){vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);normal=normalize(mix(normal,up,clamp(gFilm*.9,0.,.8)*mix(.6,1.,gPuddle)));
      if(rainNow>.02&&length(vViewPosition)<24.){vec2 r=ringlets(vSoil.xz*3.1,rainTime*1.7)+ringlets(vSoil.xz*4.7+8.,rainTime*2.1);normal=normalize(normal+(viewMatrix*vec4(r.x,0.,r.y,0.)).xyz*.22*rainNow*gPuddle);}}`,
    wet: WET_MIX('.13'),
  })
}
export function turf(m, { level = 2, tint = [1, 1, 1], key = '' } = {}) {
  if (!level) return m
  return base(m, 'turf' + key + level + tint, { head: '', headF: '', body: '' }, {
    fine: 'grass',
    color: `${MIXED('.7')} ${FINE(0.95, 0.75, 60)} soil*=mix(vec3(1.),vec3(fine*1.03,fine,fine*.86),1.);
      float a=gf(vSoil.xz*.013),b=gf(vSoil.xz*.11+3.),c=gn(vSoil.xz*1.7);
      // El verde se apaga en manchas secas y se aclara donde el corte cambia de sentido.
      float lum=dot(soil,vec3(.2126,.7152,.0722));vec3 dry=lum*vec3(1.42,1.16,.62);
      soil=mix(soil,vec3(lum)*vec3(.96,1.06,.7),.2);
      soil=mix(soil,dry,clamp((a-.42)*1.5+(b-.5)*.8,0.,.45));
      diffuseColor.rgb*=soil*(.72+.42*b)*(.9+.2*c)*vec3(${tint.map((x) => x.toFixed(3))});`,
    rough: '', normal: NORMALS + FINE_N,
  })
}
export function loose(m, level = 2) {
  if (!level) return m
  return base(m, 'loose' + level, { head: '', headF: '', body: '' }, {
    fine: 'gravel',
    color: `${MIXED('.6')} ${FINE(0.7, 0.6, 34)} soil*=fine; float a=gf(vSoil.xz*.05),b=gf(vSoil.xz*.6);diffuseColor.rgb*=soil*(.80+.26*a)*(.88+.24*b);`, rough: '', normal: NORMALS + FINE_N,
  })
}
// Mapa de normales a partir del brillo de una textura dibujada.
export function bump(map, strength = 2) {
  const src = map.image, w = src?.width, ctx = src?.getContext?.('2d')
  if (!ctx?.getImageData) return null
  const h = src.height, a = ctx.getImageData(0, 0, w, h).data, c = document.createElement('canvas'); c.width = w; c.height = h
  const x = c.getContext('2d'), im = x.createImageData(w, h), o = im.data, L = (i, j) => a[(((j + h) % h) * w + ((i + w) % w)) * 4 + 1] / 255
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const u = (L(i - 1, j) - L(i + 1, j)) * strength, v = (L(i, j + 1) - L(i, j - 1)) * strength, n = Math.hypot(u, v, 1), k = (j * w + i) * 4; o[k] = 127.5 + (127.5 * u) / n; o[k + 1] = 127.5 + (127.5 * v) / n; o[k + 2] = 127.5 + 127.5 / n; o[k + 3] = 255 }
  x.putImageData(im, 0, 0)
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t
}

// Pintura, pianos y hormigón: misma agua y mismo reflejo, sin la textura de asfalto.
export function slick(m, { dry = 0.16, key = 'slick' } = {}) {
  const own = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    own?.call(m, s, r); Object.assign(s.uniforms, groundUniforms)
    s.vertexShader = 'varying vec3 vSoil;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvSoil=(modelMatrix*vec4(transformed,1.)).xyz;')
    s.fragmentShader = 'varying vec3 vSoil;\n' + NOISE + WET_HEAD + s.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + WET_FILM(false) + 'diffuseColor.rgb*=mix(1.,.68,clamp(gFilm*1.9,0.,1.));roughnessFactor=mix(roughnessFactor,.12,clamp(gFilm*2.2,0.,1.));')
      .replace('#include <opaque_fragment>', WET_MIX(dry.toFixed(2)))
  }
  m.customProgramCacheKey = () => key + dry
  return m
}
