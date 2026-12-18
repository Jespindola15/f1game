import * as T from 'three'
import { groundUniforms } from './planar.js'
import { MOODS, horizonTone } from './atmosphere.js'
import { createRain, createSplashes } from './rain.js'
import { waterUniforms } from './water.js'
import { Vector2 } from 'three'
// Lleva el clima de la simulación a la imagen: nubes, sol, niebla, agua en la pista y exposición.
export function createClimate({ scene, dome, sunlight, kind, quality, env, hemi, car, road, renderer }) {
  const rain = createRain(scene, quality), splashes = createSplashes(scene, car, quality), size = new Vector2(), base = MOODS[kind], grey = MOODS.overcast, night = kind === 'night' || kind === 'dusk'
  const fog0 = scene.fog.color.clone(), dens = scene.fog.density, fogGrey = night ? fog0.clone().multiplyScalar(1.25) : horizonTone('overcast').multiplyScalar(0.8), h0 = hemi.color.clone(), g0 = hemi.groundColor.clone(), hG = new T.Color(...grey.fill), gG = new T.Color(...grey.bounce)
  const envI = scene.environmentIntensity, key = base.key, clear = scene.environment
  let shown = 0, t = 0
  const C = { exposure: 1, cloud: 0, snap: true,
    update(sky, dt, cam, velocity, me) {
      t += dt; const c = kind === 'overcast' ? Math.max(0, sky.rain * 0.9) : Math.max(0, Math.min(1, (sky.cloud - 0.42) / 0.36)); shown += (c - shown) * Math.min(1, dt * 0.25 + (t < 0.2 ? 1 : 0)); C.cloud = shown
      const U = groundUniforms; U.wetness.value = sky.wet; U.dryline.value = sky.dryline; U.rainNow.value = sky.rain; U.rainTime.value = t
      const dim = 1 - (night ? 0.12 : 0.86) * shown; sunlight.near.intensity = key * dim
      dome.material.uniforms.cloudy.value = shown; dome.material.uniforms.gloom.value = sky.rain
      hemi.color.copy(h0).lerp(night ? h0 : hG, shown).multiplyScalar(1 - 0.22 * sky.rain); hemi.groundColor.copy(g0).lerp(night ? g0 : gG, shown)
      scene.fog.color.copy(fog0).lerp(fogGrey, shown).multiplyScalar(1 - 0.18 * sky.rain); scene.fog.density = dens * (1 + 0.5 * shown + 3.4 * sky.rain)
      dome.material.uniforms.fogTone.value.copy(scene.fog.color)
      U.skyTone.value.copy(scene.fog.color).lerp(hemi.color, 0.2).multiplyScalar(night ? 0.3 : 1)
      // El entorno de los materiales cambia cuando el cielo ya se parece: el salto no se nota.
      const want = !night && env && shown > 0.5 ? env : clear; if (scene.environment !== want) scene.environment = want
      scene.environmentIntensity = envI * (night ? 1 : 1 - 0.18 * sky.rain)
      C.exposure = night ? 1 : 1 + 0.16 * shown + 0.06 * sky.rain
      rain.update(sky, cam, velocity, renderer.getDrawingBufferSize(size))
      // El auto se moja en segundos y se seca más lento; a más velocidad, el aire se lleva el agua antes.
      const W = waterUniforms, u = velocity.length(), wet = Math.max(sky.rain > 0.03 ? 0.35 + 0.65 * sky.rain : 0, Math.min(0.5, sky.wet * 0.55 * Math.min(1, u / 40))), k = wet > W.wetSkin.value ? 0.5 : 0.07 + u * 0.002
      W.wetTime.value = t; W.wetRain.value = sky.rain; W.wetSkin.value += (wet - W.wetSkin.value) * (C.snap ? 1 : 1 - Math.exp(-k * dt)); W.wetWind.value += (Math.min(1, u / 55) - W.wetWind.value) * (C.snap ? 1 : 1 - Math.exp(-1.6 * dt)); W.wetFlow.value += dt * Math.max(0, u - 6) * 0.011
      C.snap = false; splashes.update(sky.rain, road, me, u)
    } }
  return C
}
