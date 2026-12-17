import * as T from 'three'
import skies from './skies.json'
// Extiende los fragmentos GLSL de three antes de que se compile ningún material:
// - niebla con color según la dirección del sol y menos densa hacia arriba;
// - una luz solar con dos cascadas de sombra (cerca nítida, lejos amplia);
// - luz de cielo para los materiales simples sin sumarla dos veces en los físicos.
const C = T.ShaderChunk, n = (x) => Number(x).toFixed(5)
let patched = false
export const unlit = { value: 1 }
export function patchShaders(sun, glow, day) {
  if (patched) return
  patched = true
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogRay;\n#endif'
  C.fog_vertex = '#ifdef USE_FOG\n vFogRay = mvPosition.xyz * mat3( viewMatrix );\n#endif'
  C.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogDensity; varying vec3 vFogRay;\n#endif'
  C.fog_fragment = `#ifdef USE_FOG
    float fogLength=length(vFogRay);vec3 fogDir=vFogRay/max(fogLength,.001);
    float fogPath=fogDensity*fogLength*mix(1.,.5,smoothstep(0.,.22,fogDir.y));
    float fogFactor=1.-exp(-pow(fogPath,1.55));
    float fogSun=pow(max(0.,dot(fogDir,vec3(${n(sun.x)},${n(sun.y)},${n(sun.z)}))),6.);
    // La distancia también aplana el contraste y lo lleva hacia el color del aire.
    vec3 fogTone=fogColor+vec3(${n(glow[0])},${n(glow[1])},${n(glow[2])})*fogSun;
    gl_FragColor.rgb=mix(gl_FragColor.rgb,fogTone,fogFactor);
  #endif`
  const at = C.lights_fragment_begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), end = C.lights_fragment_begin.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )')
  C.lights_fragment_begin = C.lights_fragment_begin.slice(0, at) + `
    #if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
      getDirectionalLightInfo( directionalLights[ 0 ], directLight );
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
        if(receiveShadow){
          vec3 cNear=vDirectionalShadowCoord[0].xyz,cFar=vDirectionalShadowCoord[1].xyz;
          vec2 eNear=abs(cNear.xy-.5)*2.,eFar=abs(cFar.xy-.5)*2.;
          float inNear=1.-smoothstep(.86,.98,max(eNear.x,eNear.y)),inFar=1.-smoothstep(.8,1.,max(eFar.x,eFar.y));
          float lit=1.;
          if(inFar>0.)lit=mix(1.,getShadow(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,1.,directionalLightShadows[1].shadowBias,directionalLightShadows[1].shadowRadius,vDirectionalShadowCoord[1]),inFar);
          if(inNear>0.)lit=mix(lit,min(lit,getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,1.,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0])),inNear);
          directLight.color*=lit;
        }
      #endif
      RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    #endif
  ` + C.lights_fragment_begin.slice(end).replace('irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );', `
      #if defined( STANDARD ) && defined( USE_ENVMAP )
        irradiance += .12 * getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
      #else
        irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
      #endif`)
  // Carteles y pantallas sin iluminación: se expresan en la misma escala que la escena en HDR.
  T.ShaderLib.basic.fragmentShader = T.ShaderLib.basic.fragmentShader.replace('vec3 outgoingLight = reflectedLight.indirectDiffuse;', `vec3 outgoingLight = reflectedLight.indirectDiffuse*${n(day)};`)
}
// Condiciones de luz por sede. key: intensidad del sol. exposure: calibrada con el asfalto y el blanco.
export const MOODS = {
  fair: { basic: 1.75, fill: [1.95, 2.12, 2.6], bounce: [1.5, 1.4, 1.2], key: 6.2, tint: [1, 0.94, 0.85], exposure: 0.78, white: [1.07, 1, 0.9], glow: [0.2, 0.16, 0.1], density: 1 },
  clear: { basic: 1.75, fill: [1.45, 1.75, 2.4], bounce: [1.55, 1.4, 1.15], key: 6.9, tint: [1, 0.89, 0.74], exposure: 0.76, white: [1.05, 1, 0.9], glow: [0.34, 0.25, 0.13], density: 0.9 },
  overcast: { basic: 1.45, fill: [2.55, 2.65, 2.85], bounce: [0.95, 0.95, 0.9], key: 1.7, tint: [1, 0.97, 0.93], exposure: 0.84, white: [1.06, 1, 0.9], glow: [0.07, 0.07, 0.06], density: 1.35 },
  dusk: { basic: 0.95, fill: [1.0, 0.9, 1.15], bounce: [0.75, 0.6, 0.55], key: 2.3, tint: [1, 0.93, 0.84], exposure: 1.1, white: [1.04, 1, 0.94], glow: [0.5, 0.2, 0.06], density: 0.8 },
  night: { basic: 0.95, fill: [1.0, 1.04, 1.16], bounce: [0.85, 0.83, 0.8], key: 2.9, tint: [0.96, 0.98, 1], exposure: 1.5, white: [1, 1, 1], glow: [0, 0, 0], density: 0.8 },
}
export const moodOf = (theme) => (theme.night ? (theme.dusk ? 'dusk' : 'night') : theme.sky || 'fair')
// Dirección del sol: la altura es la del HDRI; el rumbo se conserva de la versión anterior.
export function solar(kind) {
  if (kind === 'night' || kind === 'dusk') return { dir: new T.Vector3(16, 74, -12).normalize(), turn: 0 }
  const s = skies[kind].sun, a = Math.atan2(s[2], s[0]), b = Math.atan2(-32, 39), flat = Math.hypot(s[0], s[2]), y = Math.max(s[1], 0.42), r = Math.sqrt(1 - y * y)
  return { dir: new T.Vector3(Math.cos(b) * r, y, Math.sin(b) * r), turn: a - b, flat }
}
// Cúpula: medio cielo en 4K, horizonte fundido con la niebla y el disco solar en HDR.
export function createSky(scene, kind, texture, sun, turn, fog, second = null) {
  const night = kind === 'night'
  const m = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { map: { value: texture }, map2: { value: second }, cloudy: { value: 0 }, gloom: { value: 0 }, turn: { value: turn }, sun: { value: sun }, disc: { value: 1 }, fogTone: { value: fog }, sunTint: { value: new T.Vector3(...(MOODS[kind].tint)) } },
    vertexShader: 'varying vec3 ray;void main(){ray=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);p.z=p.w*.99999;gl_Position=p;}',
    fragmentShader: `varying vec3 ray;uniform sampler2D map,map2;uniform float turn,disc,cloudy,gloom;uniform vec3 sun,fogTone,sunTint;
    float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec3 d=normalize(ray),c;float h=max(d.y,0.);
    ${night ? `c=mix(vec3(.011,.014,.028),vec3(.0022,.0034,.0085),smoothstep(0.,.55,h))+vec3(.05,.036,.026)*exp(-h*13.);
      vec2 g=d.xz/(d.y+1.2)*210.;vec2 f=fract(g)-.5;float s=hash(floor(g));c+=step(.986,s)*smoothstep(.16,.0,length(f))*smoothstep(.1,.4,h)*(.12+.6*fract(s*91.7));`
    : `float a=atan(d.z,d.x)+turn;vec2 uv=vec2(fract(a/6.2831853+.5),asin(clamp(h,0.,1.))/1.5707963);
      vec3 t=textureLod(map,uv,0.).rgb;t+=(hash(gl_FragCoord.xy)-.5)/255.;t=pow(clamp(t,0.,.985),vec3(2.2));c=t/(1.-t);
      ${kind === 'dusk' || kind === 'overcast' ? '' : 'float q=dot(d,sun);c+=sunTint*(smoothstep(.99985,.99996,q)*90.+pow(max(q,0.),900.)*3.);'}`}
      ${night ? 'c=mix(c,fogTone*(.5+.6*h),cloudy*.9);' : `if(cloudy>.003){vec3 o=textureLod(map2,uv,0.).rgb;o+=(hash(gl_FragCoord.xy+3.)-.5)/255.;o=pow(clamp(o,0.,.985),vec3(2.2));o=o/(1.-o)*mix(vec3(1.),vec3(.62,.66,.72),gloom);c=mix(c,o,cloudy);}`}
      c=mix(fogTone,c,smoothstep(-.004,${night ? '.05' : '.085'},d.y));
      gl_FragColor=vec4(min(c,vec3(disc>.5?80.:7.)),1.);}`,
  })
  const dome = new T.Mesh(new T.SphereGeometry(1, 48, 24), m)
  dome.frustumCulled = false; dome.renderOrder = 50; dome.name = 'sky'; scene.add(dome)
  return dome
}
export const horizonTone = (kind) => (kind === 'night' ? new T.Color(0.026, 0.024, 0.03) : new T.Color(...skies[kind].horizon.map((x) => x * { fair: 0.98, clear: 0.6, overcast: 1.02, dusk: 0.42 }[kind])))
export const zenithTone = (kind) => (kind === 'night' ? new T.Color(0.2, 0.22, 0.28) : new T.Color(...skies[kind].zenith))
