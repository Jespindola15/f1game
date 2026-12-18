import { vehicle, step, copy, timer, dt } from './physics.js'
import { collide, blow, wake, freshDamage } from './collision.js'
import { racingLine, driver } from './ai.js'
import { compounds } from './physics.js'
import { createWeather, DRY, bestFor } from './weather.js'
import { pitControl, inLane, boxOf, startingSets } from './pitstop.js'
import { createSteward, fullLaps } from './rules.js'
import { clamp } from './clamp.js'
import { traits, develop, NEUTRAL } from './setup.js'

export { teams } from './teams.js'
import { teams } from './teams.js'
// Pilotos ficticios.
const names = ['M. Arrieta', 'L. Conti', 'J. Whitlock', 'K. Tanabe', 'S. Brandt', 'D. Okafor', 'P. Lacroix', 'N. Salvi', 'E. Haugen', 'R. Duarte', 'T. Moreau', 'B. Kessler', 'I. Novak', 'G. Sato', 'A. Ferreyra', 'O. Lindqvist', 'C. Villalba', 'H. Nakano', 'W. Doyle', 'V. Petrescu', 'Z. Bakker']
export const rivalName = (i) => names[i % names.length]
export const levels = { Amateur: 0.9, Profesional: 0.955, Élite: 1, Adaptable: 0.94 }
export const gridSlot = (i) => ({ s: -8 - 8 * i, d: i % 2 ? 2.9 : -2.9 })

// Reparte los asientos libres: dos autos por equipo, contando a las personas.
export function seats(people, n) {
  const count = teams.map((_, t) => people.filter((p) => p.team === t).length), out = []
  for (let round = 1; round <= 2; round++) for (let t = 1; t <= teams.length; t++) { const k = t % teams.length; if (count[k] < round && out.length < n) { count[k]++; out.push(k) } }
  while (out.length < n) out.push(out.length % teams.length)
  return out
}
export const gridMax = teams.length * 2

// Una sesión contiene a todos los autos. "trial" corre solo, "quali" busca tiempo y "race" larga con semáforo.
export function createSession(road, { mode = 'trial', laps = 3, rivals = 0, level = 'Profesional', start = null, compound = 'medium', humans = null, me = 0, simulateAI = true, damage = true, seed = 7, venue = null, weather = 'dry', rules = true, safety = true, pitAssist = true, order = null, wear = 'auto', air = null, quali = null, carry = null, name = 'Vos', team = 0, setup = null, car = null, paces = null } = {}) {
  const race = mode === 'race', timed = mode === 'quali', entries = [], pit = road.pit, raw = road.raw
  const line = race || timed ? racingLine(road, 1) : null
  let rnd = seed
  const random = () => ((rnd = (Math.imul(1664525, rnd) + 1013904223) | 0) >>> 0) / 4294967296
  const full = fullLaps(venue?.id, raw), must = race && rules && !!pit && laps >= 8
  // En carreras cortas la goma y el combustible se gastan en proporción a una carrera completa.
  const scale = mode === 'trial' || wear === 'no' ? (wear === 'no' ? 0 : 1) : wear === 'real' || mode === 'quali' ? 1 : must ? full / laps : Math.min(full / laps, 145000 / (raw * laps * 1.2))
  const fuel = race ? 70 * Math.min(1, laps / full) : mode === 'quali' ? 8 : 12, burn = race ? fuel / ((laps * raw) / 62 * 0.66) : 0
  const sky = carry?.sky || createWeather({ mode: weather, seed, venue: venue?.id, length: (laps * raw) / 62 })
  road.best = line ? (s) => line.d(s) : null
  function outfit(c) { c.fuel = fuel; c.burn = burn; c.wearRate = scale }
  function enter(e) {
    const c = vehicle(), clock = timer(raw)
    c.compound = e.compound || 'medium'
    c.noDamage = !damage; outfit(c)
    const entry = { car: c, old: vehicle(), clock, done: 0, finish: 0, gap: 0, pos: 1, pens: [], stops: 0, used: new Set([c.compound]), sets: startingSets(), next: null, pit: null, ...e }
    c.remote = !!e.remote
    entries.push(entry)
    return entry
  }
  const wetStart = bestFor(sky.wet), fit = (k) => (wetStart === 'dry' ? k || 'medium' : wetStart)
  // Si el piloto eligió goma de lluvia se respeta, haga el tiempo que haga.
  const choice = (k) => (compounds[k]?.rain ? k : fit(k))
  const people = timed ? [] : humans || [{ id: 'me', name, team }]
  people.forEach((h, i) => enter({ ...h, human: true, player: i === me, remote: i !== me, compound: choice(i === me ? compound : h.compound), auto: i === me && pitAssist }))
  const places = seats(people, race ? rivals : 0)
  for (let i = 0; i < (race ? rivals : 0); i++) {
    const own = (levels[level] ?? 0.955) * (1 - 0.0022 * i) - 0.004 * random(), skill = paces?.[i] ?? own
    const e = enter({ id: 'ai' + i, name: names[i % names.length], team: places[i], ai: true, skill, remote: !simulateAI, compound: fit(['soft', 'medium', 'hard'][Math.floor(random() * 3)]), think: simulateAI ? driver(line, { skill, seed: i + 1 }) : null })
    e.plan = 0.6 + random() * 0.09
  }
  // En clasificación los participantes vienen dados: una persona acá, quizás otras en la sala, y la IA.
  if (timed) quali.field().forEach((f, i) => {
    const mine = f.id === quali.me, ai = !mine && !f.guest
    enter({ id: f.id, name: f.name, team: f.team, human: !ai, player: mine, ai, remote: ai ? !simulateAI : !mine, skill: f.skill, compound: mine && compounds[compound]?.rain ? compound : fit('soft'), auto: mine && pitAssist, think: ai && simulateAI ? driver(line, { skill: f.skill, seed: i + 1 }) : null })
  })
  const player = entries.find((e) => e.player); const tuned = setup || car ? develop(traits(setup || NEUTRAL), car) : null; player.car.set = tuned
  player.next = fit('hard') === 'hard' && player.car.compound === 'hard' ? 'medium' : fit('hard')
  const S = { mode, laps, entries, player, line, phase: race ? 'grid' : 'run', t: carry?.t || 0, lights: 0, order: [...entries], events: [], best: 0, road, sky, full, must, scale, random, sent: new Map(), blows: [] }
  const R = (S.race = createSteward(S, { road, on: race && rules, neutral: safety, authority: simulateAI, must, random }))
  const marks = []
  let tuneIn = 8, shift = 0
  const hold = 5.4 + random() * 1.6
  // Parrilla: la que dejó la clasificación, o la IA más rápida adelante y las personas en el medio.
  if (race) {
    const ai = entries.filter((e) => e.ai); let grid = [...ai]
    people.forEach((_, i) => grid.splice(Math.min(grid.length, (start ?? Math.ceil(ai.length / 2)) + i), 0, entries[i]))
    if (order) grid.sort((a, b) => (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99))
    grid.forEach((e, i) => { Object.assign(e.car, gridSlot(i)); e.grid = i + 1; copy(e.old, e.car) })
    S.order = grid
  }
  const idle = { gas: 0, brake: 1, turn: 0 }
  S.reset = () => {
    const c = player.car, best = player.clock
    const clean = vehicle()
    clean.compound = choice(compound); clean.noDamage = c.noDamage; clean.set = tuned; outfit(clean)
    copy(c, clean); c.out = false; player.retired = player.dead = false; copy(player.old, c); player.pit = null; player.boxIn = false; c.limiter = 0; c.jack = 0
    c.wheels.forEach((w, i) => Object.assign(w, clean.wheels[i]))
    player.clock = timer(raw)
    Object.assign(player.clock, { best: best.best, bestSplits: best.bestSplits })
    if (timed) lineUp(player, 0, S.t + 1.5)
  }
  // Fila en la calle de boxes, con la salida escalonada. La vuelta de salida corre de −raw a 0: ahí recién arranca el reloj.
  function lineUp(e, i, leave) {
    const c = e.car, n = entries.length, gap = pit ? clamp((pit.hi - pit.lo - 14) / n, 6.6, 8.5) : 9, at = (pit ? pit.hi - 8 : -30) - i * gap
    Object.assign(c, { s: at - raw, d: pit ? pit.side * pit.at(at).d : 0, e: 0, u: 0, ers: 100, warm: true }); for (const w of c.wheels) w.temp = w.core = compounds[c.compound].low + 2
    e.leave = leave; e.outlap = false; e.pit = pit && !e.remote ? { stop: false, t: 0, manual: e.human && !e.auto, exit: true } : null; copy(e.old, c)
  }
  // Vuelve a la pista sin borrar el tiempo de carrera: cuesta 5 s de penalización en carrera.
  S.recover = () => {
    const c = player.car
    Object.assign(c, { d: 0, e: 0, u: 0, v: 0, r: 0, steer: 0, gear: 1, impact: 0, limiter: 0, jack: 0 }); player.pit = null
    c.wheels.forEach((w) => Object.assign(w, { omega: 0, slip: 0, alpha: 0, relax: 0, surface: 'asphalt' }))
    Object.assign(c.damage, freshDamage())
    copy(player.old, c)
    if (race) player.penalty = (player.penalty || 0) + 5
    if (timed && c.s >= 0) player.clock.invalid = true
  }
  // ---------- Clasificación ----------
  if (timed) {
    S.quali = quali; quali.attach(S)
    // Los más rápidos salen primero; las personas, detrás de los dos primeros autos de la IA.
    const ai = entries.filter((e) => e.ai).sort((a, b) => b.skill - a.skill); ai.splice(Math.min(2, ai.length), 0, ...entries.filter((e) => e.human))
    let wait = S.t + 4; ai.forEach((e, i) => { lineUp(e, i, wait); wait += e.human ? 2.5 : 3 }); S.order = ai; S.green = S.t + 4
  }
  // Si se va el anfitrión, quien lo reemplaza sigue manejando los autos de la IA desde donde estaban.
  S.takeover = () => { entries.forEach((e, i) => { if (!e.ai || !e.remote) return; e.remote = e.car.remote = false; e.sync = null; e.pit = null; e.think = driver(line, { skill: e.skill, seed: i + 1 }); if (race && e.finish) e.think.skill *= 0.8 }); R.lead?.() }
  // Guarda el auto: deja de estar en pista.
  S.park = (e) => { e.retired = e.car.out = true; e.pit = null; e.car.u = e.car.v = e.car.r = 0 }
  // ---------- Boxes ----------
  S.callBox = (on = !player.boxIn) => { player.boxIn = on && !player.finish; return player.boxIn }
  const order5 = ['soft', 'medium', 'hard', 'inter', 'wet']
  S.pickTyre = (k) => { const i = order5.indexOf(player.next); player.next = typeof k === 'string' ? k : order5[(i + (k || 1) + 5) % 5]; return player.next }
  const left = (e) => S.laps - e.done
  // Estrategia de la IA: desgaste, dos compuestos, clima y penalizaciones pendientes.
  function strategy(e) {
    const c = e.car, use = c.wheels.reduce((a, w) => a + w.wear, 0) / 4, lap = raw / 62, ahead = Math.max(0, sky.wet + (sky.rain * 1.12 - sky.wet) * (sky.rain > 0.1 ? 1 - Math.exp(-0.03 * lap * 0.6) : 0)), want = bestFor(Math.max(sky.wet, ahead)), kind = compounds[c.compound].rain || 'dry', remain = left(e)
    if (remain <= 1 && kind === want) return false
    const life = (k) => (compounds[k].life * 1000) / (raw * Math.max(0.01, scale))
    const slick = () => { const fresh = ['soft', 'medium', 'hard'].filter((k) => !e.used.has(k) || e.used.size > 1), fit = fresh.filter((k) => life(k) * 0.95 >= remain); return (fit.length ? fit : fresh).sort((a, b) => (fit.length ? life(a) - life(b) : life(b) - life(a)))[0] || 'hard' }
    const choose = () => (want === 'dry' ? slick() : want)
    if (want !== kind && (want === 'dry' ? sky.wet < 0.13 : kind === 'dry' ? Math.max(sky.wet, ahead) > 0.2 : Math.abs(sky.wet - 0.62) > 0.06)) { e.next = choose(); return true }
    if (use > e.plan && remain > 1) { e.next = choose(); return true }
    if ((R.sc || R.vsc) && use > 0.34 && remain > 2) { e.next = choose(); return true }
    if (must && e.used.size < 2 && kind === 'dry' && remain <= Math.max(2, laps * 0.28)) { e.next = choose(); return true }
    if (Math.max(c.damage.wl, c.damage.wr) > 0.45 && remain > 2) { e.next = choose(); return true }
    if (e.pens.some((p) => !p.done && p.type !== 'time') && !R.sc && !R.vsc) { e.only = true; e.next = c.compound; return true }
    return false
  }
  function boxes(e, input) {
    if (!pit) return null
    const c = e.car, s = pit.local(c.s)
    if (!e.pit) {
      if (e.ai && race && !e.finish && s > pit.from - 430 && s < pit.from - 120 && e.asked !== e.done) { e.asked = e.done; e.boxIn = S.phase === 'race' && strategy(e) }
      c.toPit = e.ai && e.boxIn && s > pit.approach ? pit.side : 0
      const auto = e.ai || e.auto, inside = s > pit.from + 20 && s < pit.b && inLane(road, c)
      if ((auto && e.boxIn && s > Math.max(pit.from - 105, pit.approach) && s < pit.from + 40 && c.u > 3) || (inside && s < pit.a + 60 && c.u > 2)) { e.next ??= c.compound; e.pit = { stop: e.boxIn || !e.ai, only: !!e.only && e.ai, t: 0, manual: !auto }; e.boxIn = false; e.only = false; if (e.pens.some((p) => !p.done && p.type === 'drive') && (e.ai || e.auto)) { e.pit.stop = false; e.pens.find((p) => !p.done && p.type === 'drive').done = true } S.events.push({ type: 'pit', entry: e }) }
      else return null
    }
    const p = e.pit
    if (timed && S.t < (e.leave || 0)) { c.u = c.v = c.r = 0; return { freeze: true } }
    if (s > pit.to - 10 || s < pit.from - 130 || (s > pit.b + 30 && Math.abs(c.d) < road.sample(c.s, c.d).width - 0.5)) { e.pit = null; c.limiter = 0; c.jack = 0; return null }
    const near = entries.filter((o) => o !== e && !o.retired && !o.out && Math.abs(pit.local(o.car.s) - s) < 60).map((o) => o.car)
    // Dos autos del mismo equipo: el segundo espera detrás.
    if (!p.manual) return pitControl(e, road, near, S.events, random, S.t)
    const B = boxOf(road, e); c.limiter = input.limiter || (p.exit && s < pit.hi) ? pit.limit - 0.1 : 0
    if (!p.exit && !p.stopped && Math.abs(s - B.s) < 1.9 && Math.abs(c.d - B.d) < 1.7 && c.u < 0.7) return pitControl(Object.assign(e, { pit: Object.assign(p, { stop: true }) }), road, near, S.events, random, S.t)
    if (p.stopped && !p.done) return pitControl(e, road, near, S.events, random, S.t)
    return input
  }
  // Ritmo de la IA en clasificación: cuida la vuelta de salida, va a fondo en el intento y al terminar se corre y guarda el auto.
  function quick(e) {
    const c = e.car, over = quali.done[e.id], slow = over || c.s < -450
    c.cap = over ? Math.max(14, line.v(c.s) * 0.72) : slow ? line.v(c.s) * e.skill * 0.9 : undefined
    c.yield = slow && entries.some((o) => { if (o === e || o.retired || o.car.out || o.pit || o.car.s < 0 || quali.done[o.id]) return false; const g = c.s - o.car.s, q = g - Math.round(g / raw) * raw; return q > 0 && q < 160 && o.car.u > c.u - 4 })
    if (over) { const s = pit?.local(c.s); e.boxIn = !!pit && !e.pit && s > pit.from - 430 && s < pit.from - 20; if (!pit || e.pit?.stopped || S.t - (e.over ??= S.t) > 240) S.park(e) }
  }
  // Completa la carrera sin dibujar, cuando el jugador ya terminó o abandonó.
  S.resolve = (steps = 4000) => { for (let i = 0; i < steps && !S.over(); i++) { S.tick({}); S.events.length = 0 } return S.over() }
  S.over = () => entries.every((e) => e.finish || e.retired || e.out)
  S.tick = (input) => {
    S.t += dt
    if (S.phase !== 'grid' || !S.skyAt) { S.skyAt = 1; sky.tick(Math.max(0, S.t)) }
    if (S.phase === 'grid') {
      const lit = Math.min(5, Math.floor(S.t))
      if (lit !== S.lights) { S.lights = lit; S.events.push({ type: 'light', n: lit }) }
      if (S.t >= hold) { S.phase = 'race'; S.lights = 0; S.start = S.t; S.events.push({ type: 'go' }) }
    }
    const cars = entries.map((e) => e.car), frozen = S.phase === 'grid', running = cars.filter((_, i) => !entries[i].pit)
    for (const e of entries) {
      const c = e.car
      copy(e.old, c)
      if (e.remote) { e.sync?.(dt); continue }
      if (race) wake(c, cars, road)
      if (e.retired) continue
      // Sin una rueda o con el motor roto no se sigue: el auto se detiene y queda fuera de carrera.
      const d = c.damage, wreck = d.w0 >= 1 || d.w1 >= 1 || d.w2 >= 1 || d.w3 >= 1 || d.engine > 0.95
      if (wreck && e.human && !e.dead) { e.dead = S.t; e.pit = null; S.events.push({ type: 'dnf', entry: e, why: d.engine > 0.95 ? 'motor roto' : 'rueda perdida' }) }
      if (e.dead) {
        step(c, { gas: 0, brake: S.t - e.dead > 1.2 ? 0.4 : 0.05, turn: 0, assist: true }, road, sky)
        if (race && (c.u < 0.6 && S.t - e.dead > 2.5 || S.t - e.dead > 9)) { e.retired = true; e.car.out = true; S.events.push({ type: 'out', entry: e }); R.incident(e, true) }
        continue
      }
      if (e.ai && (race ? S.phase !== 'grid' : timed)) { e.stuck = c.u < 2.5 && !e.pit ? (e.stuck || 0) + dt : 0; if (e.stuck > 16) { e.retired = c.out = true; S.events.push({ type: 'retire', name: e.name }); if (race) R.incident(e, true); continue } }
      if (timed && e.ai) quick(e)
      let cmd = boxes(e, input)
      if (cmd?.freeze) continue
      if (!cmd) {
        if (e.ai) {
          if (race && !frozen && line) { const free = line.v(c.s) * (e.skill || 1); c.cap = R.cap(e, free); c.still = c.cap < Infinity && R.hold(e); c.yield = S.order.length > 2 && S.order.some((o) => o !== e && !o.pit && !o.retired && o.car.s - c.s > raw * 0.6 && ((o.car.s - c.s) % raw) > raw - 38) }
          cmd = frozen ? idle : e.finish ? { ...e.think(c, running, road, dt), ers: 0 } : e.think(c, running, road, dt)
        } else {
          // Sin ayudas se puede salir antes de tiempo; con ayudas el embrague espera al semáforo.
          const jump = frozen && input.assist === false && (input.gas || 0) > 0.15 && S.lights > 0
          if (jump && !e.jumped) { e.jumped = true; R.give(e, 'time5', 'salida falsa') }
          cmd = frozen && !jump ? idle : e.finish ? { ...input, gas: Math.min(input.gas || 0, 0.35) } : input
          c.limiter = !frozen && input.limiter && pit ? pit.limit - 0.1 : 0
        }
      }
      step(c, cmd, road, sky)
    }
    for (const e of entries) if (e.ai && e.think?.retired && !e.retired) { e.retired = e.car.out = true; S.events.push({ type: 'retire', name: e.name }); if (race) R.incident(e, true) }
    if (level === 'Adaptable' && S.phase === 'race' && (tuneIn -= dt) < 0) {
      // Busca que la carrera se pelee: mide contra el rival que va a mitad del pelotón.
      tuneIn = 4
      const ai = S.order.filter((e) => e.ai && !e.retired), mid = ai[Math.floor(ai.length / 2)]
      if (mid?.think) { const push = Math.max(-1, Math.min(1, (player.car.s - mid.car.s) / 250)); shift = Math.max(-0.1, Math.min(0.075, shift + push * 0.006)); for (const e of ai) e.think.skill = e.skill + shift }
    }
    if (entries.length > 1)
      for (let i = 0; i < entries.length; i++)
        for (let j = i + 1; j < entries.length; j++) {
          const A = entries[i], B = entries[j]
          if (A.retired || B.retired || A.car.jack > 0 || B.car.jack > 0) continue
          const hit = collide(A.car, B.car, road, S.t, A.remote || B.remote ? (c, k) => {
            const to = c === A.car ? A : B, by = to === A ? B : A, key = by.id + '>' + to.id, m = S.sent.get(key)
            if (m) { m.q += k.q; m.w += k.w; if (k.dv > m.dv) Object.assign(m, { z: k.z, x: k.x, dv: k.dv }) } else S.sent.set(key, { by: by.id, to: to.id, ...k })
          } : null)
          if (hit > 2.5) { if (A.player || B.player) S.events.push({ type: 'contact', with: A.player ? B.name : A.name, v: hit }); if (race) { R.contact(A, B, hit); if (hit > 9) R.incident(A, hit > 14) } }
        }
    // Golpes que avisaron los demás jugadores.
    for (const { e, o, k } of S.blows.splice(0)) if (!e.remote && !e.retired && !(e.car.jack > 0) && blow(e.car, o.car, k, S.t) > 2.5 && e.player) S.events.push({ type: 'contact', with: o.name, v: k.dv })
    if (race) for (const e of entries) if (!e.remote && !e.retired && e.car.hit > 9) { if (S.t > (e.crashed ?? -20) + 12) { e.crashed = S.t; R.incident(e, e.car.hit > 15) } }
    for (const e of entries) {
      const lap = e.clock.lap
      if (e.car.s >= 0 || race) e.clock.tick(e.car)
      if (race && e.car.s >= (e.done + 1) * raw) {
        e.done++; R.lap(e)
        if (e.clock.last && !e.pit) { if (!e.bestLap || e.clock.last < e.bestLap) e.bestLap = e.clock.last; if (!S.best || e.clock.last < S.best) { S.best = e.clock.last; S.bestBy = e.name } }
        if (!e.finish && !(e.ai && e.remote) && (e.done >= laps || S.phase === 'flag')) {
          const extra = R.close(e)
          e.finish = S.t - S.start + (e.penalty || 0) + extra; e.penalty = (e.penalty || 0) + extra
          if (S.phase === 'race') { S.phase = 'flag'; S.events.push({ type: 'flag', name: e.name }) }
          if (e.player) S.events.push({ type: 'finish' })
        }
      } else if (!race && e.clock.lap !== lap) { const counts = S.quali ? S.quali.lap(e) : true; if (counts) S.events.push({ type: 'lap', entry: e }) }
    }
    if (race) {
      S.order.sort((a, b) => (!!a.retired - !!b.retired) || (!!a.dsq - !!b.dsq) || (a.finish && b.finish ? (b.done - a.done) || a.finish - b.finish : a.finish ? -1 : b.finish ? 1 : b.car.s - a.car.s))
      // Intervalo real: cuánto hace que el primero pasó por este mismo punto.
      S.order.forEach((e, i) => { e.pos = i + 1; const k = Math.floor((e.car.s + 400) / 10); if (marks[k] === undefined) marks[k] = S.t; e.gap = i && S.phase !== 'grid' ? S.t - marks[k] : 0 })
      R.tick(dt)
    } else if (mode === 'trial') { R.flag = 'verde' }
    S.quali?.tick(dt)
  }
  return S
}
