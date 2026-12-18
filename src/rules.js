import { clamp } from './clamp.js'
// Reglamento deportivo 2026 de la FIA, llevado a la duración de cada carrera.
export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
// Carreras interrumpidas: menos del 25, 50 y 75 % de la distancia.
export const SHORT = [[6, 4, 3, 2, 1], [13, 10, 8, 6, 5, 4, 3, 2, 1], [19, 14, 12, 10, 8, 6, 4, 3, 2, 1]]
export const fullLaps = (id, length) => Math.ceil((id === 'monaco' ? 260000 : 305000) / length)
export const COST = { time5: 5, time10: 10, drive: 20, stop: 30 }
export const pen = (kind, why) => ({ kind, why, type: kind.startsWith('time') ? 'time' : kind, sec: kind === 'time5' ? 5 : kind === 'drive' ? 0 : 10, cost: COST[kind], done: false, crossed: 0 })
export const label = (p) => ({ time5: '5 segundos', time10: '10 segundos', drive: 'Paso por boxes', stop: 'Parada de 10 segundos' })[p.kind]
// Cuántos se van en cada parte de la clasificación: con 22 autos, seis y seis.
export const cut = (n) => (n > 10 ? Math.ceil((n - 10) / 2) : 0)
const off = (w) => w.surface !== 'asphalt'
export function createSteward(S, { road, on = true, neutral = true, authority: first = true, must = false, random }) {
  let authority = first
  const R = { flag: 'verde', sector: null, sc: null, vsc: 0, blue: false, strikes: 0, log: [], overtake: false }
  const say = (text, tone = '') => { R.log.unshift({ text, tone, t: S.t }); if (R.log.length > 12) R.log.pop(); S.events.push({ type: 'race', text, tone }) }
  const give = (e, kind, why) => { if (!on || e.finish) return; const p = pen(kind, why); e.pens.push(p); say(`${label(p)} para ${e.player ? 'vos' : e.name}: ${why}`, 'bad') }
  R.give = give; R.say = say
  const raw = road.raw, P = road.pit, detect = raw - 260
  const gapOf = (a, b) => { let g = b.car.s - a.car.s; return g - Math.round(g / raw) * raw }
  const alive = (e) => !e.retired && !e.out && !e.finish
  // ---------- Neutralizaciones ----------
  function incident(e, hard) {
    if (!on || !authority) return
    const s = ((e.car.s % raw) + raw) % raw, mine = { s, until: S.t + (hard ? 22 : 11), by: e }
    const onTrack = Math.abs(e.car.d) < road.sample(s, e.car.d).width + 1.5
    if (!R.yellow || R.yellow.until < mine.until) { if (!R.yellow) say(`Bandera amarilla${onTrack ? ' doble' : ''} en el sector ${1 + Math.floor((s / raw) * 3)}`, 'yellow'); R.yellow = { ...mine, double: onTrack } }
    if (!neutral || !hard || R.sc || R.vsc || S.phase !== 'race' || S.laps - Math.max(...S.entries.map((x) => x.done)) < 2) return
    if (onTrack || random() < 0.4) deploy(); else if (random() < 0.75) { R.vsc = S.t + 24 + random() * 16; R.ending = 0; say('Auto de seguridad virtual', 'yellow') }
  }
  R.incident = incident
  function deploy() { const lead = S.order.find(alive); if (!lead) return; R.vsc = 0; R.sc = { s: lead.car.s + 160, d: 0, u: 30, laps: 0, out: S.t, phase: 'out', from: lead.done }; say('Auto de seguridad en pista', 'yellow') }
  R.deploy = deploy
  const speedAt = (s) => Math.min(58, 26 + 30 * Math.min(1, 0.006 / Math.max(0.0006, Math.abs(road.sample(s + 30).k)))) * (S.sky.wet > 0.3 ? 0.82 : 1)
  function pace(dt) {
    const sc = R.sc; if (!sc) return
    const lead = S.order.find(alive); if (!lead) { R.sc = null; return }
    const gap = sc.s - lead.car.s, want = sc.phase === 'in' ? 62 : speedAt(sc.s) * (gap > 260 ? 0.55 : gap < 25 ? 1.08 : 1)
    sc.u += clamp(want - sc.u, -14 * dt, 7 * dt); sc.s += sc.u * dt; sc.d += ((S.line ? S.line.d(sc.s) : 0) - sc.d) * Math.min(1, dt)
    // Vuelve a boxes cuando el pelotón está agrupado y pasó al menos una vuelta.
    const pack = S.order.filter((e) => alive(e) && !e.pit && e.car.u > 8), spread = pack.at(-1) ? Math.abs(gapOf(pack.at(-1), lead)) : 0, left = raw - (((sc.s % raw) + raw) % raw)
    if (sc.phase === 'out' && S.t - sc.out > 40 && (spread < pack.length * 30 + 60 || S.t - sc.out > 260) && left < 900 && left > 700) { sc.phase = 'last'; say('El auto de seguridad entra en esta vuelta', 'yellow') }
    if (sc.phase === 'last' && P && P.local(sc.s) > P.from - 10 && P.local(sc.s) < 0) sc.phase = 'in'
    if (sc.phase === 'in' && lead.car.s > Math.ceil((sc.s - raw * 0.3) / raw) * raw - 4 && P.local(sc.s) > P.from + 60) { R.sc = null; R.overtake = false; R.restart = S.t; say('Bandera verde', 'green') }
  }
  // Velocidad máxima permitida a cada auto mientras rige una neutralización.
  R.cap = (e, free) => {
    if (S.phase !== 'race') return Infinity
    if (R.vsc) return free * 0.66
    if (R.sc) {
      const i = S.order.indexOf(e), front = S.order.slice(0, i).filter((x) => alive(x) && !x.pit && x.car.u > 5).at(-1), g = front ? (((front.car.s - e.car.s) % raw) + raw) % raw : R.sc.s - e.car.s, v = front ? front.car.u : R.sc.u
      if (R.sc.phase === 'in' && !front) return 60
      return Math.min(free * 0.86, Math.max(0, v + (g - (front ? 13 : 22)) * 0.35))
    }
    if (R.yellow) { let g = R.yellow.s - ((e.car.s % raw) + raw) % raw; g -= Math.round(g / raw) * raw; if (g > -40 && g < 260) return free * (R.yellow.double ? 0.72 : 0.88) }
    return Infinity
  }
  R.hold = (e) => !!(R.vsc || R.sc || (R.yellow && (() => { let g = R.yellow.s - ((e.car.s % raw) + raw) % raw; g -= Math.round(g / raw) * raw; return g > -40 && g < 260 })()))
  // ---------- Cada auto ----------
  function drive(e, dt, input) {
    const c = e.car, human = !!e.human, m = (e.m ??= { off: 0, still: 0, blue: 0, over: 0, free: 1 })
    const out = c.wheels.every(off), lane = road.sample(c.s, c.d).lane
    // Un auto parado en zona de riesgo saca bandera amarilla.
    if (S.phase === 'race' && S.t - S.start > 9 && c.u < 3 && !e.pit && !lane) { m.still += dt; if (m.still > 2.2 && !m.told) { m.told = true; incident(e, false) } if (m.still > 9 && !m.hard) { m.hard = true; incident(e, true) } } else if (c.u > 9) { m.still = 0; m.told = m.hard = false }
    if (!human || e.remote) return
    if (S.phase === 'race') {
      // Límites de pista: cuentan cuando ninguna rueda toca el asfalto, incluidas las líneas blancas.
      if (out && !lane) { m.off += dt; if (m.off > 0.12 && !m.counted) { m.counted = true; m.rank = e.pos; m.cause = c.impact > 0.15 || S.t - (m.bumped ?? -9) < 1.6 } } else if (m.counted) {
        if (!m.cause && c.u > 14 && m.off > 0.12) strike(e, m); if (e.pos < m.rank && !R.hold(e)) { m.owe = { pos: m.rank, until: S.t + 9 }; say('Ganaste una posición por fuera de la pista: devolvela', 'yellow') }
        m.counted = false; m.off = 0
      } else m.off = 0
      if (m.owe) { if (e.pos >= m.owe.pos) m.owe = null; else if (S.t > m.owe.until) { m.owe = null; give(e, 'time5', 'ventaja fuera de la pista') } }
      // Bandera azul: el que viene una vuelta adelante pide paso.
      const chaser = S.order.find((o) => o !== e && alive(o) && !o.pit && o.car.s - c.s > raw * 0.6 && -gapOf(e, o) > 0 && -gapOf(e, o) < 45)
      R.blue = !!chaser; if (chaser && !R.sc && !R.vsc) { m.blue += dt; if (m.blue > 16) { m.blue = 0; give(e, 'time5', 'ignorar bandera azul') } } else m.blue = Math.max(0, m.blue - dt)
      // Con bandera amarilla o neutralización no se adelanta ni se corre a fondo.
      if (R.hold(e)) { if (m.rankY === undefined) m.rankY = e.pos; const ahead = S.order[m.rankY - 2]; if (e.pos < m.rankY && ahead && alive(ahead) && !ahead.pit && ahead.car.u > 12) { m.over += dt; if (m.over > 5) { m.over = -60; give(e, R.sc || R.vsc ? 'time10' : 'time5', 'adelantar con bandera amarilla') } } } else { m.rankY = undefined; if (m.over > 0) m.over = 0 }
      if (R.vsc && S.line) { const free = S.line.v(c.s); m.fast = c.u > free * 0.82 + 4 ? (m.fast || 0) + dt : Math.max(0, (m.fast || 0) - dt * 0.5); if (m.fast > 3.5) { m.fast = -20; give(e, 'time5', 'exceso de velocidad con VSC') } }
    } else R.blue = false
    if (P && lane && !e.auto) { const s = P.local(c.s); if (s > P.lo + 2 && s < P.hi - 2 && c.u > P.limit + 0.35 && !m.sped) { m.sped = true; give(e, 'time5', 'exceso de velocidad en boxes') } if (s > P.hi + 20) m.sped = false }
  }
  function strike(e) {
    e.strikes = (e.strikes || 0) + 1; R.strikes = e.strikes
    if (e.strikes < 3) say(`Límites de pista: aviso ${e.strikes} de 3`, 'yellow')
    else if (e.strikes === 3) say('Bandera negra y blanca: la próxima es penalización', 'yellow')
    else if (e.strikes < 7 || e.strikes % 3 === 0) give(e, e.strikes === 5 ? 'time10' : e.strikes === 6 ? 'drive' : 'time5', 'límites de pista')
  }
  // Toque: paga el que llega de atrás con más velocidad y sin estar a la par.
  R.contact = (a, b, v) => {
    for (const e of [a, b]) if (e.m) e.m.bumped = S.t
    if (v < 4 || S.phase !== 'race' || S.t - S.start < 12) return
    const g = gapOf(a, b), [back, front] = g > 0 ? [a, b] : [b, a]
    if (Math.abs(g) < 3.4 || back.remote) return
    if ((back.blame ?? -99) > S.t - 12) return; back.blame = S.t
    if (back.human || v > 7) give(back, v > 8 ? 'time10' : 'time5', `causar una colisión con ${front.player ? 'vos' : front.name}`)
  }
  // Estado para la sala: lo decide el anfitrión y los demás lo copian.
  const ended = () => S.entries.filter((e) => e.ai && (e.finish || e.retired)).map((e) => [e.id, e.retired ? 0 : +e.finish.toFixed(3)])
  R.pack = () => (R.sc || R.vsc || R.yellow || S.entries.some((e) => e.ai && (e.finish || e.retired)) ? { f: ended(), sc: R.sc && [Math.round(R.sc.s), +R.sc.d.toFixed(1), +R.sc.u.toFixed(1), R.sc.phase], vsc: R.vsc && +R.vsc.toFixed(1), y: R.yellow && [Math.round(R.yellow.s), +R.yellow.until.toFixed(1), R.yellow.double ? 1 : 0] } : null)
  R.remote = (m) => {
    if (authority) return; const n = (x) => (Number.isFinite(+x) ? +x : 0)
    // Los tiempos de la IA los define el anfitrión: todos ven la misma clasificación.
    if (Array.isArray(m?.f)) for (const row of m.f.slice(0, 24)) { const e = S.entries.find((x) => x.ai && x.id === row?.[0]); if (e) { if (n(row[1]) > 0) { e.finish = n(row[1]); e.done = S.laps; e.retired = false } else e.retired = true } }
    const was = R.sc ? 'sc' : R.vsc ? 'vsc' : R.yellow ? 'y' : ''
    R.sc = m?.sc ? Object.assign(R.sc || { out: S.t }, { s: n(m.sc[0]), d: n(m.sc[1]), u: n(m.sc[2]), phase: String(m.sc[3]).slice(0, 4) }) : null; R.vsc = m?.vsc ? n(m.vsc) : 0; R.yellow = m?.y ? { s: n(m.y[0]), until: n(m.y[1]), double: !!m.y[2], by: { retired: true, car: { u: 0 } } } : null
    const is = R.sc ? 'sc' : R.vsc ? 'vsc' : R.yellow ? 'y' : ''
    if (is !== was) say({ sc: 'Auto de seguridad en pista', vsc: 'Auto de seguridad virtual', y: 'Bandera amarilla' }[is] || 'Bandera verde', is ? 'yellow' : 'green')
  }
  R.tick = (dt) => {
    if (!on) return
    if (authority && R.vsc && S.t > R.vsc) { if (!R.ending) { R.ending = S.t + 8; R.vsc += 8; say('Termina el auto de seguridad virtual', 'yellow') } else { R.vsc = 0; R.restart = S.t; say('Bandera verde', 'green') } }
    if (authority && R.yellow && S.t > R.yellow.until && (R.yellow.by.retired || R.yellow.by.car.u > 8)) { R.yellow = null; if (!R.sc && !R.vsc) say('Pista libre', 'green') }
    if (authority) pace(dt)
    for (const e of S.entries) if (alive(e)) drive(e, dt)
    R.flag = S.phase === 'flag' ? 'cuadros' : R.sc ? 'sc' : R.vsc ? 'vsc' : R.yellow ? 'amarilla' : R.blue ? 'azul' : 'verde'
    // Modo adelantamiento: se mide la diferencia en una línea antes de la última curva.
    for (const e of S.entries) {
      const at = Math.floor((e.car.s - detect) / raw); if (e.at === undefined) e.at = at
      if (at === e.at) continue
      e.at = at; const i = S.order.indexOf(e), front = S.order[i - 1]
      const allowed = S.phase === 'race' && e.car.s > raw * 0.5 && !R.sc && !R.vsc && S.sky.wet < 0.25
      e.car.over = !!(allowed && front && alive(front) && !front.pit && e.gap - front.gap < 1 && e.gap - front.gap >= 0)
      if (e.car.over) { e.car.ers = Math.min(100, e.car.ers + 12.5); if (e.player) S.events.push({ type: 'over' }) }
    }
  }
  // Cada paso por meta: penalizaciones que había que cumplir en pista.
  R.lap = (e) => { for (const p of e.pens) if (!p.done && p.type !== 'time' && ++p.crossed > 2 && !e.pit && !(R.sc || R.vsc)) { p.done = true; e.dsq = 'no cumplir una penalización'; if (e.player) say('Bandera negra: descalificado', 'bad') } }
  // Al terminar: suma lo no cumplido y controla los compuestos obligatorios.
  R.close = (e) => {
    let extra = 0; for (const p of e.pens) if (!p.done) { extra += p.cost; p.done = true }
    if (on && must && !e.dsq && ![...e.used].some((k) => k === 'inter' || k === 'wet') && new Set(e.used).size < 2) e.dsq = 'no usar dos compuestos'
    return extra
  }
  R.must = must
  // Quien reemplaza al anfitrión pasa a decidir banderas y autos de seguridad desde donde estaban.
  R.lead = () => { authority = true; if (R.sc) R.sc.from ??= 0; if (R.yellow) R.yellow.by = { retired: true, car: { u: 0 } } }
  return R
}
