import { vehicle, step, copy, timer, dt } from './physics.js'
import { collide, wake, freshDamage } from './collision.js'
import { racingLine, driver } from './ai.js'

export const teams = [
  { id: 'bulls', name: 'Oracle RB', colors: ['#0d1b4c', '#e8202c'] },
  { id: 'scuderia', name: 'Scuderia Rossa', colors: ['#c8101c', '#f6d33c'] },
  { id: 'argento', name: 'Argento GP', colors: ['#b9c2c6', '#00b8a5'] },
  { id: 'papaya', name: 'Papaya Racing', colors: ['#f2750f', '#15181d'] },
  { id: 'verde', name: 'British Verde', colors: ['#0b5c4a', '#c9e24a'] },
  { id: 'azur', name: 'Azur Alpine', colors: ['#1466c9', '#f08ac0'] },
  { id: 'grove', name: 'Grove 1977', colors: ['#12357d', '#49c3f2'] },
  { id: 'nordwand', name: 'Nordwand', colors: ['#15181c', '#3ee06a'] },
  { id: 'kanto', name: 'Kanto Works', colors: ['#eef1f4', '#d3172e'] },
  { id: 'pampa', name: 'Pampa Motorsport', colors: ['#7cc4ee', '#f7f7f2'] },
]
// Pilotos ficticios.
const names = ['M. Arrieta', 'L. Conti', 'J. Whitlock', 'K. Tanabe', 'S. Brandt', 'D. Okafor', 'P. Lacroix', 'N. Salvi', 'E. Haugen', 'R. Duarte', 'T. Moreau', 'B. Kessler', 'I. Novak', 'G. Sato', 'A. Ferreyra']
export const levels = { Amateur: 0.9, Profesional: 0.955, Élite: 1, Adaptable: 0.94 }
export const gridSlot = (i) => ({ s: -8 - 8 * i, d: i % 2 ? 2.9 : -2.9 })

// Una sesión contiene a todos los autos. "trial" corre solo; "race" larga con semáforo.
export function createSession(road, { mode = 'trial', laps = 3, rivals = 0, level = 'Profesional', start = null, compound = 'medium', humans = null, me = 0, simulateAI = true, damage = true, seed = 7 } = {}) {
  const race = mode === 'race', entries = []
  const line = race && rivals && simulateAI ? racingLine(road, 1) : null
  let rnd = seed
  const random = () => ((rnd = (Math.imul(1664525, rnd) + 1013904223) | 0) >>> 0) / 4294967296
  function enter(e) {
    const c = vehicle(), clock = timer(road.raw)
    c.compound = e.compound || 'medium'
    c.noDamage = !damage
    const entry = { car: c, old: vehicle(), clock, done: 0, finish: 0, gap: 0, pos: 1, ...e }
    c.remote = !!e.remote
    entries.push(entry)
    return entry
  }
  const people = humans || [{ id: 'me', name: 'Vos', team: 0 }]
  people.forEach((h, i) => enter({ ...h, human: true, player: i === me, remote: i !== me, compound: i === me ? compound : h.compound }))
  const used = new Set(people.map((p) => p.team))
  for (let i = 0; i < (race ? rivals : 0); i++) {
    let team = (i + 1) % teams.length
    while (used.size < teams.length && used.has(team)) team = (team + 1) % teams.length
    used.add(team)
    const skill = (levels[level] ?? 0.955) * (1 - 0.0035 * i) - 0.004 * random()
    enter({ id: 'ai' + i, name: names[i % names.length], team, ai: true, skill, remote: !simulateAI, compound: ['soft', 'medium', 'hard'][Math.floor(random() * 3)], think: simulateAI ? driver(line, { skill, seed: i + 1 }) : null })
  }
  const player = entries.find((e) => e.player)
  const S = { mode, laps, entries, player, line, phase: race ? 'grid' : 'run', t: 0, lights: 0, order: [...entries], events: [], best: 0, road }
  const marks = []
  let tuneIn = 8, shift = 0
  const hold = 5.4 + random() * 1.6
  // Orden de parrilla: la IA más rápida adelante y las personas en el medio, salvo que se pida otro puesto.
  if (race) {
    const ai = entries.filter((e) => e.ai), grid = [...ai]
    people.forEach((_, i) => grid.splice(Math.min(grid.length, (start ?? Math.ceil(ai.length / 2)) + i), 0, entries[i]))
    grid.forEach((e, i) => { Object.assign(e.car, gridSlot(i)); e.grid = i + 1; copy(e.old, e.car) })
    S.order = grid
  }
  const idle = { gas: 0, brake: 1, turn: 0 }
  S.reset = () => {
    const c = player.car, best = player.clock
    const clean = vehicle()
    clean.compound = compound; clean.noDamage = c.noDamage
    copy(c, clean); copy(player.old, c)
    c.wheels.forEach((w, i) => Object.assign(w, clean.wheels[i]))
    player.clock = timer(road.raw)
    Object.assign(player.clock, { best: best.best, bestSplits: best.bestSplits })
  }
  // Vuelve a la pista sin borrar el tiempo de carrera: cuesta 5 s de penalización en carrera.
  S.recover = () => {
    const c = player.car
    Object.assign(c, { d: 0, e: 0, u: 0, v: 0, r: 0, steer: 0, gear: 1, impact: 0 })
    c.wheels.forEach((w) => Object.assign(w, { omega: 0, slip: 0, alpha: 0, relax: 0, surface: 'asphalt' }))
    Object.assign(c.damage, freshDamage())
    copy(player.old, c)
    if (race) player.penalty = (player.penalty || 0) + 5
  }
  S.tick = (input) => {
    S.t += dt
    if (S.phase === 'grid') {
      const lit = Math.min(5, Math.floor(S.t))
      if (lit !== S.lights) { S.lights = lit; S.events.push({ type: 'light', n: lit }) }
      if (S.t >= hold) { S.phase = 'race'; S.lights = 0; S.start = S.t; S.events.push({ type: 'go' }) }
    }
    const cars = entries.map((e) => e.car), frozen = S.phase === 'grid'
    for (const e of entries) {
      const c = e.car
      copy(e.old, c)
      if (e.remote) { e.sync?.(dt); continue }
      if (race) wake(c, cars, road)
      if (e.retired) continue
      const cmd = frozen ? idle : e.finish && e.player ? { ...input, gas: Math.min(input.gas || 0, 0.35) } : e.ai ? e.think(c, cars, road, dt) : input
      step(c, cmd, road)
    }
    for (const e of entries) if (e.ai && e.think?.retired && !e.retired) { e.retired = e.car.out = true; S.events.push({ type: 'retire', name: e.name }) }
    if (level === 'Adaptable' && S.phase === 'race' && (tuneIn -= dt) < 0) {
      // Busca que la carrera se pelee: mide contra el rival que va a mitad del pelotón.
      tuneIn = 4
      const ai = S.order.filter((e) => e.ai && !e.retired), mid = ai[Math.floor(ai.length / 2)]
      if (mid?.think) { const push = Math.max(-1, Math.min(1, (player.car.s - mid.car.s) / 250)); shift = Math.max(-0.1, Math.min(0.075, shift + push * 0.006)); for (const e of ai) e.think.skill = e.skill + shift }
    }
    if (entries.length > 1)
      for (let i = 0; i < entries.length; i++)
        for (let j = i + 1; j < entries.length; j++) {
          if (entries[i].retired || entries[j].retired) continue
          const hit = collide(entries[i].car, entries[j].car, road)
          if (hit > 2.5 && (entries[i].player || entries[j].player)) S.events.push({ type: 'contact', with: entries[i].player ? entries[j].name : entries[i].name, v: hit })
        }
    for (const e of entries) {
      const lap = e.clock.lap
      e.clock.tick(e.car)
      if (race && e.car.s >= (e.done + 1) * road.raw) {
        e.done++
        if (e.clock.last && (!S.best || e.clock.last < S.best)) { S.best = e.clock.last; S.bestBy = e.name }
        if (!e.finish && (e.done >= laps || S.phase === 'flag')) {
          e.finish = S.t - S.start + (e.penalty || 0)
          if (S.phase === 'race') { S.phase = 'flag'; S.events.push({ type: 'flag', name: e.name }) }
          if (e.player) S.events.push({ type: 'finish' })
        }
      } else if (!race && e.clock.lap !== lap) S.events.push({ type: 'lap', entry: e })
    }
    if (race) {
      S.order.sort((a, b) => (!!a.retired - !!b.retired) || (a.finish && b.finish ? (b.done - a.done) || a.finish - b.finish : a.finish ? -1 : b.finish ? 1 : b.car.s - a.car.s))
      // Intervalo real: cuánto hace que el primero pasó por este mismo punto.
      S.order.forEach((e, i) => { e.pos = i + 1; const k = Math.floor((e.car.s + 400) / 10); if (marks[k] === undefined) marks[k] = S.t; e.gap = i && S.phase !== 'grid' ? S.t - marks[k] : 0 })
    }
  }
  return S
}
