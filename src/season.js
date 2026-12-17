import { POINTS, SHORT, cut } from './rules.js'
import { vehicle, step, dt, compounds } from './physics.js'
import { racingLine, driver } from './ai.js'
import { wetGrip, DRY } from './weather.js'
// ---------- Campeonato ----------
// El mismo objeto sirve sin conexión (navegador) y en una sala (lo administra el anfitrión).
export const CALENDARS = { full: 24, half: 12, short: 6, mini: 3 }
export function createSeason({ rounds, laps, level, weather, quali = true, rivals = 21, name = 'Campeonato 2026' }) { return { v: 1, name, rounds: [...rounds], at: 0, laps, level, weather, quali, rivals, drivers: {}, races: [] } }
const blank = (e) => ({ name: e.name, team: e.team, human: !!e.human, pts: 0, wins: 0, pods: 0, poles: 0, dnf: 0, at: [] })
// list: clasificación final, del primero al último. part: fracción de la distancia corrida.
export function scoreRace(season, list, { pole = null, part = 1, track = season.rounds[season.at] } = {}) {
  const scale = part >= 0.75 ? POINTS : part >= 0.5 ? SHORT[2] : part >= 0.25 ? SHORT[1] : SHORT[0], rows = []
  list.forEach((e, i) => {
    const d = (season.drivers[e.id] ??= blank(e)); d.name = e.name; d.team = e.team
    const ok = !e.dnf && !e.dsq, pts = ok ? scale[i] || 0 : 0
    d.pts += pts; if (ok && i === 0) d.wins++; if (ok && i < 3) d.pods++; if (!ok) d.dnf++; if (pole === e.id) d.poles++
    d.at.push(ok ? i + 1 : 0); rows.push([e.id, pts])
  })
  season.races.push({ track, win: list[0] && !list[0].dnf ? list[0].id : null, pole, rows: rows.filter((r) => r[1]) }); season.at++
  return season
}
// Desempate oficial: más victorias, después más segundos puestos, y así.
const better = (a, b) => { if (b.pts !== a.pts) return b.pts - a.pts; for (let p = 1; p <= 22; p++) { const d = b.at.filter((x) => x === p).length - a.at.filter((x) => x === p).length; if (d) return d } return 0 }
export const standings = (season) => Object.entries(season.drivers).map(([id, d]) => ({ id, ...d })).sort(better)
export function teamStandings(season) { const t = {}; for (const d of Object.values(season.drivers)) { const q = (t[d.team] ??= { team: d.team, pts: 0, wins: 0, at: [] }); q.pts += d.pts; q.wins += d.wins; q.at.push(...d.at) } return Object.values(t).sort(better) }
export const finished = (s) => s.at >= s.rounds.length
const KEY = 'apex.season'
export const loadSeason = (store = globalThis.localStorage) => { try { const s = JSON.parse(store.getItem(KEY)); return s?.v === 1 && Array.isArray(s.rounds) ? s : null } catch { return null } }
export const saveSeason = (s, store = globalThis.localStorage) => { try { s ? store.setItem(KEY, JSON.stringify(s)) : store.removeItem(KEY) } catch {} }
// ---------- Clasificación ----------
// Vuelta de referencia con blandos y poco combustible, simulada con la misma física que usa el jugador.
export function referenceLap(road, sky) {
  const line = racingLine(road, 1), c = vehicle(), kind = sky.wet > 0.62 ? 'wet' : sky.wet > 0.17 ? 'inter' : 'soft', think = driver(line, { skill: 0.985, seed: 9, character: { aggr: 0.5, calm: 99, start: 0.5 } })
  Object.assign(c, { s: -500, u: 60, gear: 6, compound: kind, fuel: 8, noDamage: true }); c.wheels.forEach((w) => { w.temp = w.core = compounds[kind].low + 10; w.omega = 60 / 0.355 })
  let t = 0, from = 0; for (let i = 0; i < 120 * 260 && c.s < road.raw; i++) { const was = c.s; step(c, think(c, [c], road, dt), road, { ...sky, rain: 0 }); t += dt; if (was < 0 && c.s >= 0) { from = t; think.skill = 0.985 } }
  return c.s >= road.raw ? t - from : road.raw / (52 * Math.sqrt(wetGrip('dry', sky.wet)))
}
// Q1, Q2 y Q3 como en 2026: con 22 autos quedan afuera seis y seis, y los diez mejores pelean la pole.
// Cuánto más lenta es una vuelta con la pista así, con el neumático adecuado.
export const wetPace = (wet) => 1 + (wet < 0.05 ? 0 : 0.012 + 0.2 * Math.min(1, wet))
export function createQuali({ field, me, road, random = Math.random, tries = 2, single = false }) {
  const n = field.length, drop = cut(n), parts = drop && !single ? [1, 2, 3] : [3], Q = { part: parts[0], tries, left: tries, alive: field.map((e) => e.id), times: {}, out: [], phase: 'run', base: 0, clock: 0, results: [], over: false }
  let S = null, pending = []
  const by = Object.fromEntries(field.map((e) => [e.id, e])), gauss = () => random() + random() + random() - 1.5
  Q.attach = (s) => { S = s; Q.base ||= referenceLap(road, DRY); open() }
  function open() {
    Q.left = tries; Q.phase = 'run'; Q.times = {}; Q.clock = 0; pending = []
    for (const id of Q.alive) { if (id === me || by[id].guest) continue; const e = by[id], t = Q.base * (1 + (1 - e.skill) * 0.8) * (1 + gauss() * 0.0034) * (1 - 0.0016 * (Q.part - 1)); pending.push({ id, t: t * (1.002 + random() * 0.004), at: 25 + random() * Q.base }, { id, t, at: Q.base * (1.1 + random() * 0.9) }) }
  }
  Q.board = () => Q.alive.map((id) => ({ id, name: by[id].name, team: by[id].team, time: Q.times[id] || 0, me: id === me })).sort((a, b) => (a.time || 1e9) - (b.time || 1e9))
  Q.limit = () => (Q.part < 3 ? Q.alive.length - drop : Q.alive.length)
  const set = (id, t) => { if (!Q.times[id] || t < Q.times[id]) Q.times[id] = t }
  Q.tick = (h) => { if (Q.phase !== 'run') return; Q.clock += h; if (Q.limitTime && Q.clock > Q.limitTime) return Q.finish(); for (const p of pending) if (!p.done && Q.clock >= p.at) { p.done = true; set(p.id, p.t * wetPace(S.sky.wet)) } }
  Q.lap = (e) => { if (!e.player || Q.phase !== 'run') return; if (e.clock.lastValid) set(me, e.clock.last); if (--Q.left <= 0) Q.finish() }
  // Termina la parte: los que faltaban marcan su tiempo y se elimina a los últimos.
  Q.finish = () => {
    if (Q.phase !== 'run') return; for (const p of pending) if (!p.done) { p.done = true; set(p.id, p.t * wetPace(S.sky.wet)) }
    const board = Q.board(), keep = Q.limit(), gone = board.slice(keep); Q.out = [...gone, ...Q.out]; Q.results = board; Q.phase = 'done'
    const mine = board.findIndex((r) => r.me), last = Q.part === 3, gone_ = !last && mine >= keep
    Q.alive = board.slice(0, keep).map((r) => r.id)
    if (gone_) { // El resto de la clasificación se completa sin vos.
      while (Q.part < 3) { Q.part++; const rows = Q.alive.map((id) => ({ ...by[id], time: Q.base * (1 + (1 - by[id].skill) * 0.8) * (1 + gauss() * 0.0034) })).sort((a, b) => a.time - b.time), k = Q.part < 3 ? rows.length - drop : rows.length; Q.out = [...rows.slice(k), ...Q.out]; Q.alive = rows.slice(0, k).map((r) => r.id); if (Q.part === 3) Q.out = [...rows, ...Q.out.filter((r) => !rows.some((x) => x.id === r.id))] }
      Q.order = Q.out.map((r) => r.id); Q.over = true
    } else if (last) { Q.order = [...board, ...Q.out].map((r) => r.id); Q.over = true }
    S.events.push({ type: 'part', board, keep, over: Q.over, mine: mine + 1 })
  }
  // Tiempo de otro jugador de la sala.
  Q.mark = (id, t) => { if (by[id]?.guest && t > 0) Q.times[id] = t }
  Q.next = () => { if (Q.over || Q.phase !== 'done') return false; Q.part++; open(); S.reset(); return true }
  return Q
}
