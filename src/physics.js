import { L } from './track.js'
import { clamp } from './clamp.js'
import { DRY, filmAt, wetGrip } from './weather.js'
import { hitWall, freshDamage, LOOSE } from './collision.js'
import { traits, NEUTRAL } from './setup.js'
const PLAIN = traits(NEUTRAL)
export const dt = 1 / 120,
  mass = 768, // mínimo reglamentario de 2026, sin combustible
  base = 3.52
const mu = { asphalt: 1.98, kerb: 1.78, grass: 0.66, gravel: 0.8, runoff: 1.82 },
  ratios = [13.8, 10.7, 8.6, 7.25, 6.34, 5.6, 5.05, 4.62]
// life: kilómetros hasta la caída de rendimiento. low y high: ventana térmica en grados.
export const compounds = {
  soft: { name: 'Blando', tag: 'S', color: '#ff3b3b', grip: 1.026, wear: 1.75, heat: 1.12, life: 85, low: 78, high: 108 },
  medium: { name: 'Medio', tag: 'M', color: '#ffd23c', grip: 1.008, wear: 1, heat: 1, life: 145, low: 84, high: 116 },
  hard: { name: 'Duro', tag: 'H', color: '#f4f6f8', grip: 0.992, wear: 0.68, heat: 0.92, life: 215, low: 90, high: 124 },
  inter: { name: 'Intermedio', tag: 'I', color: '#35c45a', grip: 1, wear: 1.1, heat: 1.15, life: 130, low: 52, high: 92, rain: 'inter' },
  wet: { name: 'Lluvia', tag: 'W', color: '#2f7be0', grip: 1, wear: 1, heat: 1.05, life: 150, low: 42, high: 80, rain: 'wet' },
}
// Fuera de la ventana el compuesto patina (frío) o se vuelve grasoso (recalentado).
const heatGrip = (t, c) => 1 - 0.2 * clamp((c.low - t) / 42, 0, 1) - 0.17 * clamp((t - c.high) / 40, 0, 1)
// El rendimiento baja de a poco y se desploma pasado el 68 % de uso.
export const wearGrip = (w) => 1 - 0.05 * w - 1.35 * Math.max(0, w - 0.68) ** 1.6
// Motor-generador eléctrico 2026: 350 kW que se apagan con la velocidad. En modo adelantamiento duran más.
export const electric = (kmh, over) => 1000 * clamp(over ? Math.min(350, 7100 - 20 * kmh) : kmh < 340 ? Math.min(350, 1800 - 5 * kmh) : 6900 - 20 * kmh, 0, 350)
const BATTERY = 4e6, RECHARGE = 8.5e6, COMBUSTION = 400000
// Ayudas como en los juegos oficiales: control de tracción y ABS en 0 (no), 1 (medio) y 2 (completo).
export const aids = (input) => (input.assist === false ? { tc: input.tc ?? 0, abs: input.abs ?? 0, stab: input.stab ?? 0 } : { tc: input.tc ?? 2, abs: input.abs ?? 2, stab: input.stab ?? 1 })
// Deslizamiento que necesita el neumático para entregar una fracción de su agarre máximo.
const grip2slip = (x) => { const a = Math.abs(x); return Math.sign(x) * (a < 0.985 ? Math.tan(Math.asin(a) / 1.5) / 1.25 : 1.28 + (a - 0.985) * 1.1) }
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
    hit: 0,
    hits: 0,
    fuel: 0,
    lapEnergy: 0,
    energyLap: 0,
    over: false,
    wearRate: 1,
    bias: 0.56,
    set: null, // puesta a punto ya traducida a física
    tow: 0,
    dirty: 0,
    compound: 'medium',
    damage: freshDamage(),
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
      relax: 0,
      load: 0,
      travel: 0,
      rate: 0,
      temp: 88,
      core: 88,
      dirt: 0,
      flat: 0,
      brake: 320,
      wear: 0,
      surface: 'asphalt',
    })),
  }
}
export function copy(a, b) {
  const wheels = a.wheels,
    damage = a.damage
  Object.assign(a, b)
  a.wheels = wheels
  a.damage = Object.assign(damage, b.damage)
  wheels.forEach((w, i) => Object.assign(w, b.wheels[i]))
}
// Dirección progresiva: el tope permite llegar al pico de deriva y, sin asistencias, pasarlo.
export const lockAt = (u, assist = true) =>
  Math.min(0.46, Math.atan((base * (20.5 + 0.0072 * u * u)) / (u * u + 4)) + (assist ? 0.05 : 0.066))
export function step(c, input, road, sky = DRY) {
  const p = road.sample(c.s, c.d),
    speed = Math.abs(c.u),
    { tc, abs, stab } = aids(input),
    assist = stab > 0,
    M = mass + c.fuel,
    dmg = c.damage,
    tyre = compounds[c.compound] || compounds.medium,
    film = filmAt(sky, c.d - (road.best ? road.best(c.s) : 0)),
    set = c.set || PLAIN,
    hold = wetGrip(tyre.rain || 'dry', film) * (1 - set.wet * film)
  c.hold = hold
  const brake = clamp(input.brake || 0, 0, 1),
    gas = clamp(input.gas || 0, 0, 1) * (1 - brake)
  const maxLock = lockAt(speed, assist)
  const aim = clamp(input.turn || 0, -1, 1) * maxLock + dmg.steer
  // La mano del piloto: rápida a baja velocidad, más firme a fondo, y siempre veloz para volver o contravolantear.
  const back_ = Math.abs(aim) < Math.abs(c.steer) || aim * c.steer < 0
  c.steer += clamp((aim - c.steer) * (back_ ? 13 : 9.5 - Math.min(3.2, speed * 0.036)) * set.hand * dt, -0.024, 0.024)
  // Aerodinámica activa: en recta los alerones se aplanan y vuelven al frenar o doblar.
  c.drs = !!input.drs && speed > 22 && !brake && Math.abs(p.k) < 0.0027 && Math.abs(c.ay) < 7 && !p.lane && sky.wet < 0.25
  c.aero = (c.aero ?? 0) + ((c.drs ? 1 : 0) - (c.aero ?? 0)) * (1 - Math.exp(-dt * 9))
  // Batería de 4 MJ. El auto reparte solo y el piloto puede pedir toda la potencia.
  const lapNow = Math.floor(c.s / (road.raw || 1e9))
  if (lapNow !== c.energyLap) { c.energyLap = lapNow; c.lapEnergy = 0 }
  c.boost = !!input.ers && c.ers > 0 && gas > 0.5
  const ceiling = electric(speed * 3.6, c.over && c.boost), share = c.boost ? 1 : gas > 0.92 ? 0.56 * clamp((c.ers - 8) / 34, 0, 1) : 0
  let motor = c.ers > 0 && !c.limiter ? Math.min(ceiling * share * gas, ceiling) : 0
  const recover = c.lapEnergy < RECHARGE ? Math.min(350000, brake * 420000 * Math.min(1, speed / 25) + (gas < 0.04 && !brake ? 120000 * Math.min(1, speed / 40) : 0)) : 0
  c.lapEnergy += recover * dt
  c.ers = clamp(c.ers + (dt * 100 * (recover * 0.92 - motor)) / BATTERY, 0, 100)
  c.fuel = Math.max(0, c.fuel - dt * gas * (c.burn || 0))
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
  const back = input.reverse && c.u < 3 ? 1 : 0
  if (back) c.gear = 1
  const engine = back ? -5200 * clamp((c.u + 9) / 3, 0, 1) :
    gas *
    (c.shift || c.rpm >= 14990 ? 0.14 : 1) *
    (1 - dmg.engine * 0.35) * Math.min(15800, set.power * (COMBUSTION + motor) / Math.max(speed, 12)) * (c.limiter ? clamp((c.limiter - speed) * 1.4, 0, 1) : 1)
  // Aire sucio de otro auto y alerones rotos quitan carga; el rebufo quita arrastre.
  const q2 = speed ** 2 * (3.25 - 1.7 * c.aero),
    aeroF = q2 * 0.46 * set.front * (1 - 0.3 * c.dirty) * (1 - 0.55 * dmg.front),
    aeroR = q2 * 0.54 * set.rear * (1 - 0.12 * c.dirty) * (1 - 0.5 * dmg.rear),
    aero = aeroF + aeroR,
    weight = M * 9.81
  let fx = -(0.87 - 0.37 * c.aero + set.drag) * (1 - 0.28 * c.tow) * (1 + 0.16 * (dmg.front + dmg.rear)) * speed * c.u - weight * p.grade - 118 * Math.tanh(c.u) - (c.limiter && speed > c.limiter ? 5200 : 0)
  let fy = -weight * p.bank,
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
    // Sin rueda, esa esquina apoya en el fondo plano: roza, no tracciona ni gira.
    const lost = dmg['w' + ((front ? 0 : 2) + (w.side > 0 ? 1 : 0))] >= LOOSE.wheel
    const bump =
      q.surface === 'kerb'
        ? 0.035 + 0.009 * Math.sin(c.s * 5)
        : q.surface === 'gravel'
          ? 0.008 * Math.sin(c.s * 9 + x)
          : 0
    const transfer =
      ((front ? -1 : 1) * M * c.ax * 0.31) / base / 2 - (w.side * M * c.ay * 0.31) / 3.24
    const goal = clamp(transfer / 79000 + aero / 460000 + bump, -0.045, 0.072)
    w.rate += dt * (1150 * (goal - w.travel) - (w.rate > 0 ? 49 : 61) * w.rate)
    w.travel += w.rate * dt
    w.load = Math.max(
      75,
      (weight * (front ? 1.66 / base : 1.86 / base) + (front ? aeroF : aeroR)) * 0.5 +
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
    // La carcasa necesita rodar unos 30 cm para deformarse y generar fuerza lateral.
    w.relax += (w.alpha - w.relax) * (1 - Math.exp((-dt * Math.max(6, Math.abs(long))) / 0.3))
    const cap =
      w.load * mu[w.surface] * hold * (w.surface === 'kerb' ? set.kerb * (film > 0.05 ? 1 - 0.3 * film : 1) : 1) * (film > 0.62 && speed > 55 ? 1 - (tyre.rain === 'wet' ? 0.12 : 0.4) * (film - 0.62) * ((speed - 55) / 25) : 1) * (front ? 1 : 1.055) * (lost ? 0.2 : 1) * tyre.grip * heatGrip(w.core * 0.6 + w.temp * 0.4, tyre) * clamp(1.09 - w.load * 0.000032, 0.78, 1.05) * wearGrip(w.wear) * (1 - 0.16 * w.dirt) * (1 - 0.05 * w.flat)
    // Freno motor: sólo en el eje trasero y proporcional al régimen.
    const coast = front || gas > 0.04 || back ? 0 : -0.095 * c.rpm * clamp(speed / 14, 0, 1)
    const drive = front ? 0 : engine * 0.5 + coast + clamp((rear - w.omega) * 38, -1600, 1600)
    // TC completo no deja patinar; el medio permite deslizar un poco y pide dosificar; sin TC depende del pie.
    const corner = Math.abs(w.alpha), reserve = clamp(0.95 - 3.1 * corner, 0.34, 0.95)
    const push = tc === 2 ? reserve : tc === 1 ? clamp(1.12 - 2.2 * corner, 0.55, 1.12) : 1.8
    const squeeze = 24500 * brake * (front ? set.bias : 1 - set.bias)
    const demand = lost ? -0.9 * cap * Math.sign(long) * Math.min(1, Math.abs(long)) : drive - squeeze
    const limit = lost || back ? -1 : abs === 2 ? -reserve : abs === 1 ? -clamp(1.06 - 1.6 * corner, 0.6, 1.06) : -1.75
    const slip = clamp(grip2slip(demand / cap), limit, push)
    w.slip += (slip - w.slip) * (1 - Math.exp(-dt * 34))
    const locked = !abs && brake > 0.4 && w.slip < -1.14
    const ratio = locked
      ? -1
      : w.slip * 0.079 + Math.sign(w.slip) * Math.max(0, Math.abs(w.slip) - 1) * 0.51
    w.omega = Math.max(0, (long * (1 + ratio)) / 0.355)
    w.spin += w.omega * dt
    // Las traseras son más anchas y rígidas: el límite llega primero adelante.
    const lateral = -w.relax * (front ? 9.9 : 12.2),
      mag = Math.hypot(w.slip, lateral)
    const factor =
      // Curva con pico cerca de 7,5° y caída progresiva: avisa antes de soltarse.
      ((cap * Math.sin(1.5 * Math.atan(mag * 1.25))) / Math.max(0.0001, mag)) * (locked ? 0.74 : 1)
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
    // Una rueda bloqueada se aplana; el pasto y la tierra ensucian la goma hasta que se limpia rodando.
    if (locked && speed > 14) w.flat = Math.min(1, w.flat + dt * 0.5)
    w.dirt = clamp(w.dirt + dt * (w.surface === 'grass' || w.surface === 'gravel' ? 1.6 * Math.min(1, speed / 12) : -0.0055 * speed), 0, 1)
    w.brake += dt * (brake * speed * (front ? 13 : 8) - (w.brake - 290) * (0.16 + speed * 0.006))
    // Superficie: reacciona en segundos. Carcasa: guarda el calor de varias vueltas.
    w.temp += dt * (scrub * 0.2 * tyre.heat + Math.abs(lateral) * speed * 0.21 * tyre.heat + speed * 0.03 + w.brake * 0.0022 + (w.core - w.temp) * 0.34 + (10 + sky.track - w.temp) * (0.05 + speed * 0.0008 + film * (0.05 + speed * 0.0016)))
    w.core += dt * (w.temp - w.core) * 0.05
    // Desgaste por distancia, más lo que se arrastra y lo que se recalienta.
    const hot = 1 + clamp((w.temp - tyre.high) / 30, 0, 1.5) + (tyre.rain ? 2.2 * Math.max(0, 1 - film / 0.18) : 0)
    w.wear = clamp(w.wear + ((speed * 0.68) / (tyre.life * 1000)) * (0.5 + scrub * 0.02 + Math.abs(lateral) * 0.62) * hot * c.wearRate * set.wear * dt, 0, 1)
  }
  c.ax += (fx / M - c.ax) * 0.16
  c.ay += (fy / M - c.ay) * 0.16
  if (assist) {
    const safe = (20.5 + 0.0066 * speed ** 2) / Math.max(4, speed)
    moment += clamp(
      // Al levantar el pie o frenar el auto cierra la trazada: la ayuda acompaña, no lo impide.
      (clamp((speed * Math.tan(c.steer)) / base, -safe, safe) * (1 + 0.07 * (1 - gas) * clamp(speed / 30, 0, 1)) - c.r) * 2700 * stab + c.v * 250 * stab,
      -2300 * stab,
      2300 * stab,
    )
  }
  c.r += (moment / 1150 - c.r * (assist ? 1.28 : 0.95)) * dt
  const u = c.u
  c.u = clamp(u + dt * (fx / M + c.v * c.r), back || u < 0 ? -8 : 0, 102)
  c.v += dt * (fy / M - u * c.r)
  if (Math.abs(c.u) < 4 || c.u < 0) {
    const blend = clamp(1 - Math.abs(c.u) / 4, 0.3, 1) * 0.28
    c.r += ((c.u * Math.tan(c.steer)) / base - c.r) * blend
    c.v += (1.66 * c.r - c.v) * blend
    if (!gas && !back && Math.abs(c.u) < 0.25) c.u = 0
    else if (brake && c.u < 0) c.u = Math.min(0, c.u + 9 * dt)
  }
  const ds = ((c.u * Math.cos(c.e) - c.v * Math.sin(c.e)) * dt) / Math.max(0.55, 1 - p.k * c.d)
  c.s += ds
  c.d += (c.u * Math.sin(c.e) + c.v * Math.cos(c.e)) * dt
  const next = road.sample(c.s, c.d)
  c.e += c.r * dt - Math.atan2(Math.sin(next.h - p.h), Math.cos(next.h - p.h))
  c.impact *= 0.91
  c.hit = 0
  hitWall(c, next)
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
    lastValid: true,
    tick(c) {
      if (!this.time && c.u < 0.1) return
      this.time += dt
      // Las cuatro ruedas fuera de la pista anulan la vuelta.
      if (c.wheels?.every((w) => w.surface === 'grass' || w.surface === 'gravel' || w.surface === 'runoff')) this.invalid = true
      const distance = c.s - origin
      if (distance >= (this.splits.length === 0 ? (length===L?1850:length/3) : (length===L?4100:2*length/3)) && this.splits.length < 2) {
        this.splits.push(this.time)
        this.delta = this.time - (this.bestSplits[this.splits.length - 1] ?? this.time)
      }
      if (distance >= length) {
        this.last = this.time
        this.lastValid = !this.invalid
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
