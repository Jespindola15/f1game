import { teams } from './teams.js'
import { levels, seats } from './session.js'
import { createSeason, standings, teamStandings, finished } from './season.js'
// ---------- Modo carrera ----------
// Módulo puro: guarda contrato, objetivos, mejoras y ofertas. El campeonato de cada temporada es el de season.js.
// Nivel de cada auto al empezar, de -1 (el peor) a 1 (el mejor). En el orden de teams.js.
const BASE = [0.55, 0.72, 0.9, 0.82, -0.5, 0.2, 0.05, -0.35, -0.1, -0.22, -0.8]
export const AREAS = { aero: { name: 'Aerodinámica', what: 'Más agarre en curvas rápidas' }, motor: { name: 'Motor', what: 'Más velocidad en las rectas' }, chasis: { name: 'Chasis', what: 'Más apoyo y menos desgaste de goma' } }
export const STEPS = 5, PRICE = [4, 6, 8, 10, 12], GAIN = 0.13
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const roll = (c) => { c.seed = (c.seed + 0x6d2b79f5) | 0; let t = Math.imul(c.seed ^ (c.seed >>> 15), 1 | c.seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const none = () => ({ aero: 0, motor: 0, chasis: 0 })
// Puesto de cada equipo según su auto, del mejor al peor, sobre la lista de niveles dada.
const order = (power) => power.map((p, t) => [p, t]).sort((a, b) => b[0] - a[0]).map((x) => x[1])
export const starters = () => order(BASE).slice(-3).reverse()
export function startCareer({ team, rounds, laps, level, seed = Math.floor(Math.random() * 1e9) }) {
  const c = { v: 1, year: 2026, team, seed, rep: 6, money: 6, parts: none(), power: [...BASE], grow: [], rounds: [...rounds], laps, level, past: [], offers: null, report: null, season: null, won: { races: 0, pods: 0, titles: 0 } }
  return open(c)
}
function open(c) {
  c.grow = c.power.map(() => 0.06 + roll(c) * 0.2); c.rank = order(c.power).indexOf(c.team) + 1
  c.season = createSeason({ rounds: c.rounds, laps: c.laps, level: c.level, weather: 'dynamic', name: 'Temporada ' + c.year }); c.offers = null
  // Objetivo del año: el puesto que le corresponde al equipo; los de atrás tienen que ganar uno.
  c.target = c.rank > 6 ? c.rank - 1 : c.rank; c.goal = raceGoal(c); return c
}
// Nivel actual de un auto: los rivales también traen mejoras a lo largo del año.
export function strength(c, t) {
  const at = c.season ? c.season.at / c.season.rounds.length : 0
  return t === c.team ? c.power[t] + (GAIN * (c.parts.aero + c.parts.motor + c.parts.chasis)) / 3 * 1.6 : c.power[t] + c.grow[t] * at
}
export const ranking = (c) => order(teams.map((_, t) => strength(c, t)))
// Lo que cambia en el auto del jugador. Con todo en 1 es cerca de 1,4 % más rápido por vuelta; con -1, lo mismo más lento.
export function perf(c) {
  const s = c.power[c.team], a = clamp(s + GAIN * 1.6 * c.parts.aero, -1.2, 1.5), m = clamp(s + GAIN * 1.6 * c.parts.motor, -1.2, 1.5), h = clamp(s + GAIN * 1.6 * c.parts.chasis, -1.2, 1.5)
  return { load: 1 + 0.034 * a + 0.012 * h, power: 1 + 0.033 * m, drag: -0.012 * m, wear: 1 - 0.12 * h }
}
// Ritmo de cada rival: el nivel elegido, el auto de su equipo y un poco de talento propio.
export function paces(c, n = 21) {
  const seat = seats([{ team: c.team }], n), base = levels[c.level] ?? 0.955
  return seat.map((t, i) => base * (1 + 0.027 * strength(c, t)) * (1.004 - 0.008 * (((i * 7 + 3) % 22) / 21)))
}
// ---------- Objetivos ----------
export function raceGoal(c) {
  const rank = ranking(c).indexOf(c.team) + 1, pos = rank === 1 ? 2 : clamp(rank * 2 - 1, 1, 19), extra = ['mate', 'quali', 'clean'][Math.floor(roll(c) * 3)]
  return { pos, extra, grid: clamp(pos + 1, 3, 18) }
}
export const goalText = (g) => [`Terminar entre los ${g.pos} primeros`, { mate: 'Llegar delante de tu compañero', quali: `Clasificar entre los ${g.grid} primeros`, clean: 'Terminar sin penalizaciones' }[g.extra]]
export const mateOf = (c, list) => list.find((e) => e.team === c.team && e.id !== 'me')
// list: clasificación final de la carrera ya puntuada. grid: puesto de largada. pens: segundos de penalización.
export function closeRace(c, list, { grid = 0, pens = 0 } = {}) {
  const i = list.findIndex((e) => e.id === 'me'), me = list[i], ok = !!me && !me.dnf && !me.dsq, pos = i + 1, mate = mateOf(c, list), g = c.goal
  const main = ok && pos <= g.pos, extra = g.extra === 'mate' ? ok && (!mate || mate.dnf || list.indexOf(mate) > i) : g.extra === 'quali' ? grid > 0 && grid <= g.grid : ok && !pens
  // El total del año rinde parecido con 6, 12 o 24 fechas.
  const k = 12 / c.season.rounds.length, cash = Math.max(1, Math.round((1.4 + (main ? 2 : 0) + (extra ? 1.1 : 0) + (ok ? Math.max(0, 11 - pos) * 0.12 : 0)) * k))
  const fame = Math.round(10 * k * ((ok ? clamp((g.pos - pos) * 0.45, -2, 3) : -1.5) + (main ? 0.9 : -0.4) + (extra ? 0.5 : 0) + (ok && pos === 1 ? 1.5 : ok && pos <= 3 ? 0.7 : 0))) / 10
  const was = c.rep; c.money += cash; c.rep = clamp(Math.round((c.rep + fame) * 10) / 10, 0, 100)
  if (ok && pos === 1) c.won.races++; if (ok && pos <= 3) c.won.pods++
  c.report = { track: c.season.rounds[c.season.at - 1], pos: ok ? pos : 0, goals: goalText(g).map((text, j) => ({ text, done: j ? extra : main })), cash, rep: Math.round((c.rep - was) * 10) / 10 }
  if (finished(c.season)) endSeason(c); else c.goal = raceGoal(c)
  return c.report
}
// ---------- Mejoras ----------
export const price = (c, area) => PRICE[c.parts[area]] ?? null
export function upgrade(c, area) { const p = price(c, area); if (p == null || p > c.money || c.offers) return false; c.money -= p; c.parts[area]++; return true }
// ---------- Contratos ----------
export const needs = (rank) => Math.round((teams.length - rank) * 8.2)
// Equipos que miran al piloto: mejores que el suyo y al alcance de su reputación.
export const suitors = (c) => { const r = ranking(c), mine = r.indexOf(c.team) + 1; return r.map((t, i) => ({ team: t, rank: i + 1 })).filter((q) => q.team !== c.team && q.rank < mine && needs(q.rank) <= c.rep).slice(0, 3) }
function endSeason(c) {
  const d = standings(c.season), t = teamStandings(c.season), pos = d.findIndex((x) => x.id === 'me') + 1, me = d[pos - 1], place = t.findIndex((x) => x.team === c.team) + 1, met = place <= c.target
  if (pos === 1) c.won.titles++
  c.rep = clamp(c.rep + (met ? 7 : -3) + (pos === 1 ? 12 : pos <= 3 ? 6 : 0), 0, 100); if (met) c.money += 6
  c.past.push({ year: c.year, team: c.team, pos, pts: me?.pts || 0, wins: me?.wins || 0, place, target: c.target, met })
  const r = ranking(c), mine = r.indexOf(c.team) + 1, list = suitors(c)
  // El equipo renueva si se cumplió el objetivo o si la reputación lo justifica.
  if (met || c.rep >= needs(mine)) list.push({ team: c.team, rank: mine, stay: true })
  // Siempre hay una salida: el equipo de más atrás que no sea el propio.
  if (list.length < 2) { const low = r.map((q, i) => ({ team: q, rank: i + 1 })).filter((q) => q.team !== c.team && !list.some((x) => x.team === q.team)); list.push(low.at(-1)) }
  c.offers = list.sort((a, b) => a.rank - b.rank)
}
export function sign(c, team) {
  if (!c.offers?.some((o) => o.team === team)) return false
  // Cada invierno los autos se acercan a su nivel histórico, con sorpresas. Lo desarrollado se hereda a medias si se renueva.
  const mine = strength(c, c.team), stay = team === c.team
  const next = c.power.map((p, t) => 0.6 * (t === c.team ? (stay ? mine + 0.1 : p) : p) + 0.4 * BASE[t] + (roll(c) - 0.5) * 0.34), mid = next.reduce((a, b) => a + b) / next.length, zero = BASE.reduce((a, b) => a + b) / BASE.length
  c.power = next.map((p) => Math.round(clamp(p - mid + zero, -1, 1) * 1000) / 1000)
  c.parts = none(); if (!stay) c.money = Math.min(c.money, 10); c.team = team; c.year++; c.report = null; open(c); return true
}
const KEY = 'apex.career'
export const loadCareer = (store = globalThis.localStorage) => { try { const c = JSON.parse(store.getItem(KEY)); return c?.v === 1 && c.season && Array.isArray(c.power) && c.power.length === teams.length ? c : null } catch { return null } }
export const saveCareer = (c, store = globalThis.localStorage) => { try { c ? store.setItem(KEY, JSON.stringify(c)) : store.removeItem(KEY) } catch {} }
