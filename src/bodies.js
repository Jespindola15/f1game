import * as T from 'three'
import { reflective } from './gfx/probe.js'
import { wetBody } from './gfx/water.js'
import { LIVERY, LIVERY_WIDE, liveryText, linear } from './livery.js'
import { teams } from './teams.js'
// Carrocerías alternativas. Comparten ejes, ruedas, física y daños con el RB22: cambia sólo la cáscara.
export const BODIES = { rb22: { name: 'RB22' }, theo: { name: 'Fórmula 2022', model: 'car_theo' }, amr23: { name: 'AMR23', model: 'car_amr23', own: 4 }, a523: { name: 'A523', model: 'car_a523', own: 5, seat: { wheel: [0, 0.615, -0.7], elbow: [0.145, 0.53, -0.33], head: [0, 0.78, -0.3] }, tv: [1.32, 0.05, 0.29] } }
// seat: volante, codos y casco dentro de ese habitáculo. tv: altura, posición y ángulo de la cámara de TV.
// own: escudería que lleva la pintura original del modelo; las demás lo pintan con sus colores.
export const bodyOf = (choice, team) => (BODIES[choice] ? choice : teams[team % teams.length].body)
const TWILL = `vec3 bd_twill(vec3 p,vec3 n,out float fade){vec3 a=abs(n);vec2 q=a.z>a.x&&a.z>a.y?p.xy:a.x>a.y?p.yz:p.xz;q=mat2(.7071,-.7071,.7071,.7071)*q*240.;vec2 w=fwidth(q);fade=clamp(1.25-max(w.x,w.y)*1.6,0.,1.);vec2 i=floor(q),f=fract(q)-.5;float over=step(2.,mod(i.x+i.y,4.));return vec3(mix(vec2(f.x*1.5,f.y*.35),vec2(f.x*.35,f.y*1.5),over),over);}
float bd_h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}float bd_n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(bd_h(i),bd_h(i+vec3(1,0,0)),f.x),mix(bd_h(i+vec3(0,1,0)),bd_h(i+vec3(1,1,0)),f.x),f.y),mix(mix(bd_h(i+vec3(0,0,1)),bd_h(i+vec3(1,0,1)),f.x),mix(bd_h(i+vec3(0,1,1)),bd_h(i+vec3(1,1,1)),f.x),f.y),f.z);}
`
// Pintura con laca y carbono trenzado en un solo material. instanced: los datos llegan por instancia.
export function shellMaterial(asset, { instanced = false, uniforms = null, level = 2, cut = false, own = -1 } = {}) {
  const m = new T.MeshPhysicalMaterial({ map: asset.material.map, roughness: 0.34, metalness: 0.1, clearcoat: level ? 1 : 0, clearcoatRoughness: 0.04, side: T.DoubleSide })
  m.name = 'carroceria'; if (m.map) m.map.anisotropy = 16
  m.onBeforeCompile = (s) => {
    if (level > 1 || !instanced) reflective(s)
    s.uniforms.liveryText = { value: liveryText() }; if (uniforms) Object.assign(s.uniforms, uniforms)
    const data = instanced ? 'attribute vec3 tintA,tintB;attribute vec4 harm;attribute float crew;' : 'uniform vec3 tintA,tintB;uniform vec4 wreck,scars;uniform float crew;'
    s.vertexShader = data + 'attribute float _ao;varying vec3 vAt,vNo,vA,vB;varying vec4 vHarm,vScar;varying float vAo,vCrew;\n' + s.vertexShader
      .replace('#include <begin_vertex>', `vec3 transformed=position;vAt=position;vNo=normal;vA=tintA;vB=tintB;vCrew=crew;vAo=_ao;
        ${instanced ? 'vHarm=harm;vScar=vec4(harm.x,harm.y,harm.w,harm.w);' : 'vHarm=vec4(wreck.x,wreck.y,wreck.z,wreck.w);vScar=scars;'}
        float half_=position.x<0.?vHarm.x:vHarm.y,nose_=smoothstep(1.95,2.6,-position.z)*half_;transformed.y-=nose_*(.06+.2*abs(position.x));transformed.z+=nose_*.3*abs(position.x);
        float tail_=smoothstep(1.75,2.35,position.z)*smoothstep(.5,.75,position.y)*vHarm.z;transformed.y-=tail_*(.1+.2*position.x);
        float flank_=smoothstep(.28,.5,abs(position.x))*(1.-smoothstep(1.5,2.2,abs(position.z)))*(position.x<0.?vScar.z:vScar.w);
        transformed.x-=sign(position.x)*flank_*(sin(position.z*7.3+1.)*sin(position.y*11.+position.z*3.)*.5+.5)*.07;`)
    s.fragmentShader = 'varying vec3 vAt,vNo,vA,vB;varying vec4 vHarm,vScar;varying float vAo,vCrew;float bdPaint,bdFade,bdRough;vec3 bdTwill;\n' + (own < 0 ? LIVERY_WIDE : LIVERY) + TWILL + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${cut ? 'if(vAt.z<-2.2&&vAt.y<.5&&abs(vAt.x)>.13&&(vAt.x<0.?vHarm.x:vHarm.y)>=.6)discard;if(vAt.z>1.98&&vAt.y>.5&&vHarm.z>=.62)discard;' : ''}
        ${own < 0 ? 'bdPaint=smoothstep(.30,.62,diffuseColor.r)*smoothstep(.135,.15,vAt.y);' : `bdPaint=smoothstep(.45,.78,diffuseColor.a);diffuseColor.a=1.;vec3 bdSkin=diffuseColor.rgb;float bdOwn=step(abs(vCrew-${own}.),.5);if(bdOwn<.5){diffuseColor.rgb=vec3(.02);bdPaint*=step(vAt.z,1.95);}`}bdTwill=bd_twill(vAt,vNo,bdFade);
        vec3 coal=min(diffuseColor.rgb,vec3(.05))*.5+.012;coal=mix(coal,coal*(.7+.65*bdTwill.z)+.004*bdTwill.z,bdFade);
        diffuseColor.rgb=mix(coal,livery(vAt,normalize(vNo),vCrew,vA,vB),bdPaint);
        ${own < 0 ? '' : 'if(bdOwn>.5)diffuseColor.rgb=mix(mix(coal,bdSkin,smoothstep(.02,.07,max(bdSkin.r,max(bdSkin.g,bdSkin.b)))),bdSkin,bdPaint);'}
        float hurt=max(max(smoothstep(1.2,2.6,-vAt.z)*(vAt.x<0.?vScar.x:vScar.y),smoothstep(1.2,2.2,vAt.z)*vHarm.z),smoothstep(.2,.55,abs(vAt.x))*(vAt.x<0.?vScar.z:vScar.w));hurt=clamp(hurt*1.15,0.,1.);
        float scrape=hurt>.02?bd_n(vec3(vAt.x*16.,vAt.z*3.2,vAt.y*95.))*.66+bd_n(vAt*vec3(70.,70.,40.))*.34:0.,chip=smoothstep(1.02-hurt*.72,1.07-hurt*.72,scrape)*step(.02,hurt);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02),chip);bdRough=max(chip,0.);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(.46,.33,bdPaint),.92,bdRough);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if(bdPaint<.5&&bdFade>.01){vec3 tu=normalize(dFdx(vViewPosition)),tv=normalize(cross(normal,tu));normal=normalize(normal+(tu*bdTwill.x+tv*bdTwill.y)*.3*bdFade);}`)
      .replace('#include <aomap_fragment>', `float bo=clamp(sqrt(vAo)*.9+.12,0.,1.);reflectedLight.indirectDiffuse*=bo;reflectedLight.indirectSpecular*=mix(bo*bo,1.,.1);
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect*=mix(smoothstep(.1,.6,bo),1.,.12);
        #endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat=mix(.35,1.,bdPaint)*(1.-bdRough);
        #endif`)
      .replace(/}\s*$/, 'gl_FragColor.a=0.;}')
    wetBody(s, { at: 'vAt', open: 'smoothstep(.12,.5,vAo)' })
  }
  m.customProgramCacheKey = () => 'carroceria' + instanced + level + cut + own
  return m
}
export { linear }
// Casco del piloto: calota, visera y franja del equipo.
export function helmetGeometry() {
  const g = new T.SphereGeometry(0.126, 40, 28); g.scale(0.94, 1.04, 1.14); const p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); if (y < -0.04) { p.setX(i, p.getX(i) * (1 - (-0.04 - y) * 1.6)); if (z < 0) p.setZ(i, z * 1.06) } }
  g.computeVertexNormals(); return g
}
export function helmetMaterial(level = 2) {
  const m = new T.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: level ? 1 : 0, clearcoatRoughness: 0.03 }); m.name = 'casco'
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec3 tintA,tintB;varying vec3 vH,vA,vB;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvH=position;vA=tintA;vB=tintB;')
    s.fragmentShader = 'varying vec3 vH,vA,vB;float visor;\n' + s.fragmentShader.replace('#include <map_fragment>', `float e=fwidth(vH.y)+.0006;visor=smoothstep(-.028-e,-.028+e,vH.y)*(1.-smoothstep(.044-e,.044+e,vH.y))*step(vH.z,-.02);
      float st=smoothstep(.03,.028,abs(vH.x))*step(.05,vH.y)+smoothstep(.006,.005,abs(vH.y+.045));diffuseColor.rgb=mix(mix(vB,vA,clamp(st,0.,1.)),vec3(.012,.013,.018),visor);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.06,visor);').replace(/}\s*$/, 'gl_FragColor.a=0.;}')
    wetBody(s, { at: 'vH' })
  }
  m.customProgramCacheKey = () => 'casco' + level; return m
}
