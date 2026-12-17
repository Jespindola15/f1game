import * as T from 'three'
// Suelos: rompe la repetición de las texturas y agrega variación a varias escalas.
const NOISE = `float gh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gh(i),gh(i+vec2(1.,0.)),f.x),mix(gh(i+vec2(0.,1.)),gh(i+vec2(1.,1.)),f.x),f.y);}
float gf(vec2 p){return gn(p)*.55+gn(p*2.13+7.)*.29+gn(p*4.7+3.)*.16;}
`
function base(m, key, vertex, fragment) {
  const own = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    own?.call(m, s, r)
    s.vertexShader = 'varying vec3 vSoil;\n' + vertex.head + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvSoil=(modelMatrix*vec4(transformed,1.)).xyz;' + vertex.body)
    s.fragmentShader = 'varying vec3 vSoil;\n' + vertex.headF + NOISE + s.fragmentShader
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
    color: `${MIXED('.85')}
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
      diffuseColor.rgb*=col*vec3(1.05,1.,.91);`,
    // Áspero siempre: la goma apenas alisa. Nunca llega a verse mojado.
    rough: 'roughnessFactor=clamp(.93-.10*big-gloss*.5+.05*mid,.62,1.);', normal: NORMALS,
  })
}
export function turf(m, { level = 2, tint = [1, 1, 1], key = '' } = {}) {
  if (!level) return m
  return base(m, 'turf' + key + level + tint, { head: '', headF: '', body: '' }, {
    color: `${MIXED('.7')}
      float a=gf(vSoil.xz*.013),b=gf(vSoil.xz*.11+3.),c=gn(vSoil.xz*1.7);
      // El verde se apaga en manchas secas y se aclara donde el corte cambia de sentido.
      float lum=dot(soil,vec3(.2126,.7152,.0722));vec3 dry=lum*vec3(1.42,1.16,.62);
      soil=mix(soil,vec3(lum)*vec3(.98,1.04,.74),.34);
      soil=mix(soil,dry,clamp((a-.42)*1.5+(b-.5)*.8,0.,.62));
      diffuseColor.rgb*=soil*(.72+.42*b)*(.9+.2*c)*vec3(${tint.map((x) => x.toFixed(3))});`,
    rough: '', normal: NORMALS,
  })
}
export function loose(m, level = 2) {
  if (!level) return m
  return base(m, 'loose' + level, { head: '', headF: '', body: '' }, {
    color: `${MIXED('.6')} float a=gf(vSoil.xz*.05),b=gf(vSoil.xz*.6);diffuseColor.rgb*=soil*(.80+.26*a)*(.88+.24*b);`, rough: '', normal: NORMALS,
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
