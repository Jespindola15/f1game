import { POINTS, SHORT, cut } from './rules.js'
import { vehicle, step, dt, compounds } from './physics.js'
import { racingLine, driver } from './ai.js'
import { wetGrip, DRY } from './weather.js'
// ---------- Campeonato ----------
// El mismo objeto sirve sin conexión (navegador) y en una sala (lo administra el anfitrión).
export const CALENDARS = { full: 24, half: 12, short: 6, mini: 3 }
export function createSeason({ rounds, laps, level, weather, quali = true, rivals = 21, name = 'Campeonato 2026' }) { return { v: 1, name, rounds: [...rounds], at: 0, laps, level, weather, quali, rivals, drivers: {}, races: [] } }
// Fechas válidas, sin repetir y en el orden elegido. ids: circuitos que existen, en orden de calendario.
export const cleanRounds = (list, ids) => [...new Set(Array.isArray(list) ? list : [])].filter((r) => ids.includes(r))
// n fechas repartidas a lo largo del calendario.
export const spread = (n, ids) => Array.from({ length: Math.min(n, ids.length) }, (_, i) => ids[Math.floor((i * ids.length) / Math.min(n, ids.length))])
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
// Todos salen a la misma pista desde la calle de boxes: vuelta de salida y hasta dos intentos. Cada tiempo
// es el de una vuelta realmente recorrida. field: participantes; guest: los maneja otra computadora.
export function createQuali({ field, me, road, random = Math.random, tries = 2, single = false }) {
  const n = field.length, drop = cut(n), parts = drop && !single ? [1, 2, 3] : [3]
  const Q = { part: parts[0], tries, left: tries, alive: field.map((e) => e.id), times: {}, laps: {}, done: {}, out: [], phase: 'run', base: 0, clock: 0, limitTime: 0, closed: false, results: [], over: false, me, label: () => (parts.length > 1 ? 'Q' + Q.part : 'Clasificación') }
  let S = null
  const by = Object.fromEntries(field.map((e) => [e.id, e])), gauss = () => random() + random() + random() - 1.5
  Q.field = () => Q.alive.map((id) => by[id])
  Q.attach = (s) => {
    S = s; Q.base ||= referenceLap(road, DRY); Object.assign(Q, { left: tries, phase: 'run', times: {}, laps: {}, done: {}, clock: 0, closed: false })
    // Alcanza para la salida escalonada, la vuelta de salida y los dos intentos.
    Q.limitTime = Q.base * wetPace(S.sky.wet) * (tries + 1.9) + Q.alive.length * 3
  }
  Q.board = () => Q.alive.map((id) => ({ id, name: by[id].name, team: by[id].team, time: Q.times[id] || 0, me: id === me, laps: Q.laps[id] || 0, done: !!Q.done[id] })).sort((a, b) => (a.time || 1e9) - (b.time || 1e9))
  Q.limit = () => (Q.part < 3 ? Q.alive.length - drop : Q.alive.length)
  Q.remain = () => Math.max(0, Q.limitTime - Q.clock)
  Q.waiting = () => Q.alive.filter((id) => !Q.done[id]).length
  const set = (id, t) => { if (t > 0 && (!Q.times[id] || t < Q.times[id])) Q.times[id] = t }
  const stop = (e) => { if (Q.done[e.id]) return; Q.done[e.id] = true; if (e.player) { Q.left = 0; S.events.push({ type: 'qdone', entry: e }) } }
  // Vuelta completa de un auto propio. La que pasa por boxes no es un intento.
  Q.lap = (e) => {
    if (e.remote || Q.phase !== 'run' || Q.done[e.id]) return false
    const skip = e.outlap || e.pit; e.outlap = !!e.pit
    if (!skip) { if (e.clock.lastValid) set(e.id, e.clock.last); Q.laps[e.id] = (Q.laps[e.id] || 0) + 1; if (e.player) Q.left = tries - Q.laps[e.id] }
    if (Q.laps[e.id] >= tries || Q.closed) stop(e)
    return !skip
  }
  // Dejar el auto y esperar: hace falta haber completado una vuelta.
  Q.canLeave = () => Q.phase === 'run' && !Q.done[me] && (Q.laps[me] || 0) > 0
  Q.leave = () => { if (!Q.canLeave()) return false; stop(S.player); return true }
  Q.tick = (h) => {
    if (Q.phase !== 'run') return; Q.clock += h
    // Con el reloj en cero se puede terminar la vuelta empezada, pero no arrancar otra.
    if (!Q.closed && Q.clock > Q.limitTime) { Q.closed = true; for (const e of S.entries) if (!e.remote && !Q.done[e.id] && (e.car.s < 0 || e.outlap || e.pit)) stop(e) }
    for (const e of S.entries) if (!Q.done[e.id] && (e.out || (!e.remote && e.retired) || Q.clock > Q.limitTime + Q.base * 2)) stop(e)
    if (!Q.waiting()) Q.finish()
  }
  // Termina la parte: se ordena por tiempo y quedan afuera los últimos.
  Q.finish = () => {
    if (Q.phase !== 'run') return
    const board = Q.board(), keep = Q.limit(), gone = board.slice(keep); Q.out = [...gone, ...Q.out]; Q.results = board; Q.phase = 'done'
    const mine = board.findIndex((r) => r.me), last = Q.part === 3, gone_ = !last && mine >= keep
    Q.alive = board.slice(0, keep).map((r) => r.id)
    if (gone_) { // El resto de la clasificación se completa sin vos, a partir del ritmo que mostró cada uno.
      let pace = Object.fromEntries(board.map((r) => [r.id, r.time || Q.base * 1.1]))
      while (Q.part < 3) { Q.part++; const rows = Q.alive.map((id) => ({ ...by[id], time: pace[id] * (0.998 + gauss() * 0.003) })).sort((a, b) => a.time - b.time), k = Q.part < 3 ? rows.length - drop : rows.length; Q.out = [...rows.slice(k), ...Q.out]; Q.alive = rows.slice(0, k).map((r) => r.id); if (Q.part === 3) Q.out = [...rows, ...Q.out.filter((r) => !rows.some((x) => x.id === r.id))] }
      Q.order = Q.out.map((r) => r.id); Q.over = true
    } else if (last) { Q.order = [...board, ...Q.out].map((r) => r.id); Q.over = true }
    S.events.push({ type: 'part', board, keep, over: Q.over, mine: mine + 1 })
  }
  // Lo que informa otra computadora sobre sus autos.
  Q.mark = (id, t, laps = 0, done = false) => { if (!by[id] || Q.phase !== 'run') return; const e = S?.entries.find((x) => x.id === id); if (e && !e.remote) return; set(id, t); Q.laps[id] = Math.max(Q.laps[id] || 0, laps); if (done) Q.done[id] = true }
  Q.next = () => { if (Q.over || Q.phase !== 'done') return false; Q.part++; return true }
  return Q
}
