import { L, wrap, clamp } from './track.js'
export const dt = 1 / 120,
  mass = 802,
  base = 3.52
const mu = { asphalt: 1.61, kerb: 1.33, grass: 0.62, gravel: 0.79 },
  ratios = [13.8, 10.7, 8.6, 7.25, 6.34, 5.6, 5.05, 4.62]
export function vehicle(s = 0) {
  return {
    s,
    d: 0,
    e: 0,
    u: 0,
    v: 0,
    r: 0,
    ax: 0,
    ay: 0,
    steer: 0,
    gear: 1,
    rpm: 4200,
    shift: 0,
    ers: 100,
    drs: false,
    impact: 0,
    wheels: [-1, 1, -1, 1].map((side, i) => ({
      side,
      x: 0.81 * side,
      z: i < 2 ? 1.86 : -1.66,
      front: i < 2,
      angle: 0,
      spin: 0,
      omega: 0,
      slip: 0,
      alpha: 0,
      load: 0,
      travel: 0,
      rate: 0,
      temp: 81,
      wear: 0,
      surface: 'asphalt',
    })),
  }
}
export function copy(a, b) {
  const wheels = a.wheels
  Object.assign(a, b)
  a.wheels = wheels
  wheels.forEach((w, i) => Object.assign(w, b.wheels[i]))
}
export function step(c, input, road) {
  const p = road.sample(c.s, c.d),
    speed = Math.abs(c.u),
    assist = input.assist !== false
  const brake = clamp(input.brake || 0, 0, 1),
    gas = clamp(input.gas || 0, 0, 1) * (1 - brake)
  const maxLock = Math.min(
    0.46,
    Math.atan((base * (17 + 0.0046 * speed ** 2)) / (speed ** 2 + 4)) + 0.036,
  )
  const aim = clamp(input.turn || 0, -1, 1) * maxLock
  c.steer += clamp((aim - c.steer) * (aim ? 8 : 13) * dt, -0.024, 0.024)
  c.drs = !!input.drs && speed > 22 && !brake && Math.abs(p.k) < 0.0027
  c.boost = !!input.ers && c.ers > 0 && gas > 0.5
  c.ers = clamp(c.ers + dt * (brake * 6 - (c.boost ? 5 : 0)), 0, 100)
  c.shift = Math.max(0, c.shift - dt)
  const rear = (c.wheels[2].omega + c.wheels[3].omega) * 0.5
  c.rpm = clamp(rear * ratios[c.gear - 1] * 9.549, 4200, 15000)
  if (!c.shift) {
    const change = c.rpm > 13600 && c.gear < 8 ? 1 : c.rpm < 9200 && c.gear > 1 ? -1 : 0
    if (change) {
      c.gear += change
      c.shift = 0.079
    }
  }
  const engine =
    gas *
    (c.shift || c.rpm >= 14990 ? 0.14 : 1) *
    Math.min(15800, (620000 + (c.boost ? 118000 : 0)) / Math.max(speed, 12))
  const aero = speed ** 2 * (c.drs ? 2.86 : 3.48),
    weight = mass * 9.81
  let fx = -(c.drs ? 0.79 : 1.01) * speed * c.u - mass * 9.81 * p.grade - 118 * Math.tanh(c.u)
  let fy = -mass * 9.81 * p.bank,
    moment = 0
  for (const w of c.wheels) {
    const front = w.front,
      x = w.x,
      z = w.z
    const q = road.sample(
      c.s + z * Math.cos(c.e) - x * Math.sin(c.e),
      c.d + x * Math.cos(c.e) + z * Math.sin(c.e),
    )
    w.surface = q.surface
    const bump =
      q.surface === 'kerb'
        ? 0.035 + 0.009 * Math.sin(c.s * 5)
        : q.surface === 'gravel'
          ? 0.008 * Math.sin(c.s * 9 + x)
          : 0
    const transfer =
      ((front ? -1 : 1) * mass * c.ax * 0.31) / base / 2 - (w.side * mass * c.ay * 0.31) / 3.24
    const goal = clamp(transfer / 79000 + aero / 460000 + bump, -0.045, 0.072)
    w.rate += dt * (1150 * (goal - w.travel) - (w.rate > 0 ? 49 : 61) * w.rate)
    w.travel += w.rate * dt
    w.load = Math.max(
      75,
      (weight * (front ? 1.66 / base : 1.86 / base) + aero * (front ? 0.46 : 0.54)) * 0.5 +
        transfer +
        25000 * (goal - w.travel),
    )
    w.angle = front ? Math.atan2(base * Math.tan(c.steer), base - x * Math.tan(c.steer)) : 0
    const ca = Math.cos(w.angle),
      sa = Math.sin(w.angle),
      a = c.u - c.r * x,
      b = c.v + c.r * z
    const long = a * ca + b * sa,
      lat = b * ca - a * sa
    w.alpha = Math.atan2(lat, Math.max(5, Math.abs(long)))
    const cap =
      w.load * mu[w.surface] * clamp(1.09 - w.load * 0.000032, 0.78, 1.05) * (1 - w.wear * 0.28)
    const drive = front ? 0 : engine * 0.5 + clamp((rear - w.omega) * 38, -1600, 1600)
    const reserve = assist ? clamp(0.94 - 3.2 * Math.abs(w.alpha), 0.32, 0.94) : 1
    const demand = (assist ? Math.min(drive, cap * reserve) : drive) - brake * (front ? 8800 : 6700)
    const limit = assist ? -reserve * cap : -cap * 1.75
    const slip = clamp(Math.max(limit, demand) / cap, -1.75, 1.8)
    w.slip += (slip - w.slip) * (1 - Math.exp(-dt * 34))
    const locked = !assist && brake > 0.4 && w.slip < -1.14
    const ratio = locked
      ? -1
      : w.slip * 0.079 + Math.sign(w.slip) * Math.max(0, Math.abs(w.slip) - 1) * 0.51
    w.omega = Math.max(0, (long * (1 + ratio)) / 0.355)
    w.spin += w.omega * dt
    const lateral = -w.alpha * 10.4,
      mag = Math.hypot(w.slip, lateral)
    const factor =
      ((cap * Math.tanh(mag * 1.43)) / Math.max(0.0001, mag)) *
      (locked ? 0.71 : 1 - 0.13 * clamp(mag - 1, 0, 1))
    const tireX =
      factor * w.slip -
      (q.surface === 'gravel' ? 720 : q.surface === 'grass' ? 290 : 0) * Math.tanh(long)
    const tireY = factor * lateral
    const X = tireX * ca - tireY * sa,
      Y = tireY * ca + tireX * sa
    fx += X
    fy += Y
    moment += z * Y - x * X
    const scrub = Math.max(0, mag - 0.64) * speed
    w.temp += dt * (scrub * 0.058 + (72 + speed * 0.18 - w.temp) * 0.055)
    w.wear = clamp(w.wear + (speed * 0.0000017 + scrub * 0.000003) * dt, 0, 1)
  }
  c.ax += (fx / mass - c.ax) * 0.16
  c.ay += (fy / mass - c.ay) * 0.16
  if (assist) {
    const safe = (13 + 0.003 * speed ** 2) / Math.max(4, speed)
    moment += clamp(
      (clamp((speed * Math.tan(c.steer)) / base, -safe, safe) - c.r) * 5400 + c.v * 490,
      -4500,
      4500,
    )
  }
  c.r += (moment / 1150 - c.r * (assist ? 1.28 : 0.27)) * dt
  const u = c.u
  c.u = clamp(u + dt * (fx / mass + c.v * c.r), 0, 102)
  c.v += dt * (fy / mass - u * c.r)
  if (c.u < 4) {
    const blend = (1 - c.u / 4) * 0.28
    c.r += ((c.u * Math.tan(c.steer)) / base - c.r) * blend
    c.v += (1.66 * c.r - c.v) * blend
    if (!gas && c.u < 0.25) c.u = 0
  }
  const ds = ((c.u * Math.cos(c.e) - c.v * Math.sin(c.e)) * dt) / Math.max(0.55, 1 - p.k * c.d)
  c.s += ds
  c.d += (c.u * Math.sin(c.e) + c.v * Math.cos(c.e)) * dt
  const next = road.sample(c.s, c.d)
  c.e += c.r * dt - Math.atan2(Math.sin(next.h - p.h), Math.cos(next.h - p.h))
  c.impact *= 0.91
  if (Math.abs(c.d) > next.wall - 1.05) {
    const side = Math.sign(c.d)
    c.impact = Math.min(1, Math.abs(c.v + c.u * Math.sin(c.e)) / 10)
    c.d = side * (next.wall - 1.09)
    c.v = -side * 1.3
    c.r *= 0.18
    c.u *= 0.72
    c.e = -side * 0.055
  }
  if (assist && Math.abs(c.e) > 1.36 && c.u < 9) c.e *= 0.96
}
export function timer(length=L) {
  let origin = 0,
    lap = 0
  return {
    time: 0,
    best: 0,
    last: 0,
    splits: [],
    bestSplits: [],
    lastSplits: [],
    delta: 0,
    invalid: false,
    tick(c) {
      if (!this.time && c.u < 0.1) return
      this.time += dt
      const distance = c.s - origin
      if (distance >= (this.splits.length === 0 ? (length===L?1850:length/3) : (length===L?4100:2*length/3)) && this.splits.length < 2) {
        this.splits.push(this.time)
        this.delta = this.time - (this.bestSplits[this.splits.length - 1] ?? this.time)
      }
      if (distance >= length) {
        this.last = this.time
        this.lastSplits = [...this.splits, this.last]
        this.delta = this.best ? this.last - this.best : 0
        if (!this.invalid && (!this.best || this.last < this.best)) {
          this.best = this.last
          this.bestSplits = [...this.splits, this.last]
        }
        this.time = 0
        this.splits = []
        origin += length
        this.invalid = false
        lap++
      }
    },
    get lap() {
      return lap + 1
    },
  }
}
