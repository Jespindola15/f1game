import * as T from 'three'
import { AUX, MOVER } from './layers.js'
// Reflejos dinámicos del entorno. Dos cubemaps HDR: uno se muestra mientras el otro se va
// dibujando de a una o dos caras por cuadro. Al completarse, se funden. La rugosidad elige el
// nivel de mipmap, y el rayo se corta contra el piso y las defensas para que lo cercano
// aparezca en su lugar y no como si estuviera en el infinito.
const N = T.ShaderChunk.envmap_physical_pars_fragment
export const probeUniforms = {
  probeA: { value: null }, probeB: { value: null }, probePosA: { value: new T.Vector3() }, probePosB: { value: new T.Vector3() },
  probeMix: { value: 1 }, probeOn: { value: 0 }, probeMips: { value: 6 }, probeAxis: { value: new T.Vector4(1, 0, 0, 0) }, probeWalls: { value: new T.Vector4(16, 16, 0, 0) }, probeStatic: { value: 0.45 },
}
const GLSL = `
uniform samplerCube probeA,probeB;uniform vec3 probePosA,probePosB;uniform float probeMix,probeOn,probeMips,probeStatic;
uniform vec4 probeAxis,probeWalls; // eje lateral (x,z) y centro; distancia a cada muro y altura del piso
varying vec3 vProbeWorld;
vec3 probeHit(vec3 p,vec3 r){
  float side=dot(r.xz,probeAxis.xy),at=dot(p.xz,probeAxis.xy)-probeAxis.z;
  float lane=(side>0.?probeWalls.y-at:probeWalls.x+at)/max(abs(side),.0001);
  lane=max(lane,.5);float high=p.y-probeWalls.z+r.y*lane;
  // Por encima de la defensa el rayo sigue hasta tribunas, árboles o cielo.
  lane=mix(lane,lane+9.+30.*clamp(r.y,0.,1.),smoothstep(1.1,3.,high));
  float floor_=r.y<-.001?(p.y-probeWalls.z)/-r.y:1e4;
  return p+r*min(min(max(floor_,.02),lane),140.);
}
vec3 probeSample(vec3 p,vec3 r,float lod){
  vec3 hit=probeHit(p,r);
  vec3 b=textureLod(probeB,hit-probePosB,lod).rgb;
  if(probeMix<.999)b=mix(textureLod(probeA,hit-probePosA,lod).rgb,b,probeMix);
  return min(b,vec3(14.));
}
float probeLod(float r){return probeMips*r*(1.75-.75*r);}
`
const CHUNK = N.replace('return PI * envMapColor.rgb * envMapIntensity;', `
      vec3 still=envMapColor.rgb;
      if(probeOn>.5){vec3 near=.5*(textureLod(probeB,worldNormal,probeMips-.4).rgb+textureLod(probeA,worldNormal,probeMips-.4).rgb);still=mix(min(near,vec3(4.)),still,probeStatic);}
      return PI * still * envMapIntensity;`)
  .replace('return envMapColor.rgb * envMapIntensity;', `
      if(probeOn>.5){
        // Las curvas muy cerradas por píxel se filtran para que el brillo no titile.
        vec3 dx=dFdx(reflectVec),dy=dFdy(reflectVec);float spread=.5*log2(max(1e-6,max(dot(dx,dx),dot(dy,dy))))+probeMips+.35;
        return probeSample(vProbeWorld,reflectVec,max(probeLod(roughness),spread))*envMapIntensity;
      }
      return envMapColor.rgb * envMapIntensity;`)
// Conecta un material físico a la sonda.
export function reflective(s) {
  Object.assign(s.uniforms, probeUniforms)
  s.vertexShader = 'varying vec3 vProbeWorld;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    { vec4 pw=vec4(transformed,1.);
    #ifdef USE_INSTANCING
      pw=instanceMatrix*pw;
    #endif
    vProbeWorld=(modelMatrix*pw).xyz; }`)
  s.fragmentShader = s.fragmentShader.replace('#include <envmap_physical_pars_fragment>', GLSL + CHUNK)
}
export function createProbe(renderer, scene) {
  let size = 0, cubes = [], rigs = [], face = 0, primed = false, age = 1, shown = 0, old = 0, write = 1
  const U = probeUniforms, spot = new T.Vector3(), order = [0, 1, 4, 2, 3, 5]
  function resize(next) {
    if (next === size) return
    for (const c of cubes) c.dispose()
    size = next; cubes = []; rigs = []; face = 0; primed = false; U.probeOn.value = 0
    if (!size) { U.probeA.value = U.probeB.value = null; return }
    for (let i = 0; i < 3; i++) {
      const rt = new T.WebGLCubeRenderTarget(size, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter })
      const rig = new T.CubeCamera(0.25, 1300, rt); rig.coordinateSystem = renderer.coordinateSystem; rig.updateCoordinateSystem()
      for (const c of rig.children) { c.layers.set(0); c.layers.enable(AUX); c.layers.enable(MOVER) }
      cubes.push(rt); rigs.push(rig)
    }
    U.probeMips.value = Math.log2(size) - 1
  }
  const show = () => { U.probeA.value = cubes[old].texture; U.probePosA.value.copy(rigs[old].position); U.probeB.value = cubes[shown].texture; U.probePosB.value.copy(rigs[shown].position) }
  function shoot(i, f) { const rt = cubes[i]; rt.texture.generateMipmaps = f === 5; renderer.setRenderTarget(rt, f); renderer.render(scene, rigs[i].children[f]) }
  // La captura se adelanta un poco: se va a ver durante el ciclo siguiente, cuando el auto ya avanzó.
  const place = (i, car, lead) => { spot.copy(car.position).addScaledVector(car.velocity, lead); spot.y = car.position.y + 0.95; rigs[i].position.copy(spot); rigs[i].updateMatrixWorld(true) }
  return {
    resize, get size() { return size }, get cubes() { return cubes }, reset() { primed = false },
    // faces: caras por cuadro. hide(true|false): oculta y repone lo que no debe reflejarse.
    update(car, road, faces, hide) {
      if (!size) return
      const p = road.sample(car.s, 0), L = road.sample(car.s, -1), R = road.sample(car.s, 1), ax = Math.cos(p.h), az = Math.sin(p.h)
      U.probeAxis.value.set(ax, az, p.x * ax + p.z * az, 0); U.probeWalls.value.set(L.wall, R.wall, car.position.y, 0)
      hide(true)
      if (!primed || U.probePosB.value.distanceToSquared(car.position) > 4900) {
        // Salto de lugar (largada, recuperación): se rehace entero.
        U.probeOn.value = 0; U.probeA.value = U.probeB.value = cubes[1].texture; shown = old = 0; write = 1; face = 0; age = 1; primed = true
        place(0, car, 0); for (let f = 0; f < 6; f++) shoot(0, f)
        show(); U.probeMix.value = U.probeOn.value = 1
      } else {
        for (let k = 0; k < faces; k++) {
          if (!face) place(write, car, 0.05)
          U.probeOn.value = 0; shoot(write, order[face++]); U.probeOn.value = 1
          if (face === 6) { face = 0; old = shown; shown = write; write = 3 - old - shown; age = 0; show(); if (old === shown) write = (shown + 1) % 3 }
        }
        age = Math.min(1, age + faces / 6); U.probeMix.value = age
      }
      hide(false); renderer.setRenderTarget(null)
    },
  }
}
