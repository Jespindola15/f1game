import { step, vehicle, timer, dt } from '../src/physics.js'
import { track } from '../src/track.js'
import fs from 'node:fs'
export const road = track(JSON.parse(fs.readFileSync('public/contact.json')))
export function lap(path=road) {
  const road = path
  const c = vehicle(),
    clock = timer(road.raw)
  let max = 0,
    top = 0,
    impacts = 0
  for (let i = 0; i < 35000 && clock.lap < 2; i++) {
    const q = road.sample(c.s),
      a = road.sample(c.s + 3 + c.u * 0.18)
    let target = 68
    for (let j = 0; j < 185; j += 8)
      target = Math.min(
        target,
        Math.sqrt(7 / Math.max(0.0001, Math.abs(road.sample(c.s + j).k)) + 16 * j),
      )
    const turn =
      (Math.atan(a.k * 3.52) - c.e * 0.81 - c.d * 0.025 - c.v * 0.009) /
      Math.min(0.46, Math.atan((3.52 * (17 + 0.0046 * c.u ** 2)) / (c.u ** 2 + 4)) + 0.036)
    step(
      c,
      { gas: Math.max(0, (target - c.u) * 0.44), brake: Math.max(0, (c.u - target) * 0.28), turn },
      road,
    )
    clock.tick(c)
    max = Math.max(max, Math.abs(c.d))
    top = Math.max(top, c.u * 3.6)
    if (c.impact > 0.1) impacts++
  }
  return { max, top, impacts, s: c.s, time: clock.last, sectors: clock.bestSplits }
}
