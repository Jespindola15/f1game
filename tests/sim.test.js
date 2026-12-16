import test from 'node:test'
import assert from 'node:assert/strict'
import { road, lap } from './run.js'
import { vehicle, step, copy, timer, dt } from '../src/physics.js'
import { L } from '../src/track.js'
import * as T from 'three'
import { createCar } from '../src/car.js'
import { hardwareFixture } from './fixture.js'
function drive(c, n, input) {
  for (let i = 0; i < n; i++) step(c, input, road)
}
test('circuit scale, closure, clearance and surface transitions', () => {
  assert.ok(Math.abs(road.raw / L - 1) < 0.003)
  assert.deepEqual(road.sample(0), road.sample(L))
  const a = road.sample(1196 * road.ds),
    b = road.sample(2386 * road.ds)
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1 && b.y - a.y > 7)
  const surfaces = new Set()
  for (let s = 0; s < L; s += 2) {
    const p = road.sample(s)
    assert.ok(p.wall > 5)
    for (let d of [0, p.width + 0.5, p.width + 1.4, -p.width - 0.5, -p.width - 1.4])
      surfaces.add(road.sample(s, d).surface)
  }
  assert.equal(surfaces.size, 4)
})
test('acceleration, gears, ERS, DRS, braking', () => {
  const c = vehicle()
  drive(c, 600, { gas: 1, ers: true, drs: true })
  assert.ok(c.u > 40 && c.gear > 1 && c.ers < 100 && c.drs)
  drive(c, 480, { brake: 1 })
  assert.equal(c.u, 0)
  assert.equal(c.drs, false)
})
test('yaw, Ackermann, lateral load, independent rotation', () => {
  const c = vehicle()
  drive(c, 274, { gas: 1 })
  drive(c, 51, { turn: 0.53 })
  const [l, r, rl, rr] = c.wheels
  assert.ok(c.r > 0 && c.d > 0 && r.angle > l.angle && l.angle > 0)
  assert.ok(rl.angle === 0 && rr.angle === 0 && l.spin > r.spin && l.load > r.load)
  const old = vehicle()
  copy(old, c)
  drive(c, 2, { gas: 1 })
  assert.notEqual(old.wheels[0].spin, c.wheels[0].spin)
})
test('unassisted lock and release on grass', () => {
  const c = vehicle()
  c.d = 8.9
  c.u = 20
  drive(c, 17, { brake: 1, assist: false })
  assert.ok(c.wheels.some((w) => w.omega === 0) && c.u > 12)
  drive(c, 46, { gas: 0.1 })
  assert.ok(c.wheels.every((w) => w.omega > 1))
})
test('barrier response and recovery from lateral slip', () => {
  const c = vehicle()
  c.d = road.sample(0,1).wall-1.06
  c.e = 0.5
  c.u = 21
  drive(c, 3, {})
  assert.ok(c.impact > 0.2 && c.u < 18 && c.d < road.sample(c.s,c.d).wall-1)
  c.v = 3
  drive(c, 120, {})
  assert.ok(Math.abs(c.v) < 0.5)
})
test('render cadence does not change physics for equal tick sequences', () => {
  function sim(hz) {
    let acc = 0
    const c = vehicle()
    for (let j = 0; j < 4 * hz; j++) {
      acc += 1 / hz
      while (acc + 1e-10 >= dt) {
        step(c, { gas: 1 }, road)
        acc -= dt
      }
    }
    return c
  }
  assert.deepEqual(sim(30), sim(144))
})
test('complete lap without wall contact, sectors in order', () => {
  const r = lap()
  console.log(r)
  assert.ok(r.max < 4 && r.impacts === 0 && r.s >= L && r.time > 100)
  assert.ok(r.sectors[0] < r.sectors[1] && r.sectors[1] < r.sectors[2])
})
test('actual Three.js wheel transforms stay concentric over many rotations', () => {
  const context = {
    createRadialGradient() {
      return { addColorStop() {} }
    },
    translate() {},
    fillRect() {},
    beginPath() {},
    arc() {},
    stroke() {},
    rotate() {},
    fillText() {},
  }
  globalThis.document = { createElement: () => ({ getContext: () => context }) }
  const scene = new T.Scene(),
    car = createCar(scene,hardwareFixture()),
    c = vehicle()
  c.steer = 0.23
  for (let j = 0; j < 200; j++) {
    c.wheels.forEach((w, i) => {
      w.angle = i < 2 ? 0.24 : 0
      w.spin = j * (1 + i * 0.08)
      w.travel = 0.03 * Math.sin(j * 0.1)
    })
    car.animate(c)
    scene.updateMatrixWorld()
    for (const { hub, rack, spin } of car.axle) {
      const centre = new T.Vector3().setFromMatrixPosition(hub.matrixWorld)
      assert.ok(centre.distanceTo(new T.Vector3().setFromMatrixPosition(spin.matrixWorld)) < 1e-9)
      const tire = spin.children[0]
      tire.geometry.computeBoundingBox()
      const midpoint = tire.localToWorld(tire.geometry.boundingBox.getCenter(new T.Vector3()))
      assert.ok(centre.distanceTo(midpoint) < 1e-6)
    }
  }
  assert.ok(car.dashboard.rotation.z < -0.5)
  delete globalThis.document
})
test('finish records a third sector and the improvement against the previous best', () => {
  const clock = timer()
  clock.best = 124
  clock.time = 118
  for (const s of [1900, 4200, L + 0.1]) clock.tick({ s, u: 38 })
  assert.equal(clock.lap, 2)
  assert.equal(clock.lastSplits.length, 3)
  assert.equal(clock.best, clock.last)
  assert.ok(clock.delta < 0)
})
