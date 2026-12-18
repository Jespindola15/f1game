import { bestFor } from './weather.js'
import { compounds } from './physics.js'
// Ingeniero de pista. Mira la sesión y decide qué vale la pena decir, cuándo y con qué urgencia.
// No habla solo: entrega frases a quien lo use (voz, texto o las pruebas).
const ORD = ['', 'primero', 'segundo', 'tercero', 'cuarto', 'quinto', 'sexto', 'séptimo', 'octavo', 'noveno', 'décimo']
const place = (n) => ORD[n] || `en el puesto ${n}`
const gap = (g) => (g < 0.95 ? g < 0.15 ? 'a una décima' : `a ${Math.round(g * 10)} décimas` : g < 1.25 ? 'a un segundo' : `a ${g.toFixed(1).replace('.', ' coma ').replace(' coma 0', '')} segundos`)
const last = (n) => String(n).split(' ').at(-1)
export const spoken = (t) => { const m = Math.floor(t / 60), s = Math.floor(t % 60), d = Math.floor((t * 10) % 10); return `${m ? (m === 1 ? 'uno ' : m + ' ') : ''}${String(s).padStart(m ? 2 : 1, '0')} coma ${d}` }
export function createEngineer(say) {
  let S = null, seen = null, M = {}
  // Cada tema tiene su propia pausa: no repite lo mismo en pocos segundos.
  const tell = (key, text, level = 1, pause = 30) => { if (S.t < (M.until?.[key] ?? -99)) return false; (M.until ??= {})[key] = S.t + pause; say(text, level); return true }
  function fresh(session) { S = session; seen = null; M = { pens: 0, log: S.race?.log[0] } }
  function race() {
    const me = S.player, c = me.car, i = S.order.indexOf(me), up = S.order[i - 1], down = S.order[i + 1], R = S.race, left = S.laps - me.done
    if (me.finish || me.retired || me.out) return
    if (S.phase === 'race' && M.phase !== 'race') { M.phase = 'race'; M.grid = me.grid; M.mark = me.done }
    if (S.phase !== 'race') return
    const on = S.t - S.start
    if (on > 22 && !M.opening) { M.opening = true; const k = (me.grid || me.pos) - me.pos; tell('start', k > 0 ? `Gran largada, ganaste ${k === 1 ? 'una posición' : k + ' posiciones'}. Vas ${place(me.pos)}.` : k < 0 ? `Perdimos ${k === -1 ? 'un lugar' : -k + ' lugares'} en la largada. Tranquilo, hay carrera.` : `Bien la largada. Seguís ${place(me.pos)}.`, 1) }
    // Al pasar por meta: posición y diferencias.
    if (me.done !== M.mark) {
      M.mark = me.done
      if (left === 1) tell('last', `Última vuelta. ${me.pos === 1 ? 'Vas primero, traelo a casa.' : `Vas ${place(me.pos)}.`}`, 2)
      else if (left > 1 && me.done > 0) { const a = up && !up.retired ? `Adelante, ${last(up.name)} ${gap(me.gap - up.gap)}.` : '', b = down && !down.retired ? `Atrás, ${last(down.name)} ${gap(down.gap - me.gap)}.` : ''; tell('lap', `Vas ${place(me.pos)}. ${a} ${b} ${left <= 5 ? `Quedan ${left} vueltas.` : ''}`.replace(/\s+/g, ' ').trim(), 0, 20) }
      if (S.best && S.bestBy === me.name && me.bestLap === S.best && me.done > 1 && M.best !== S.best) { M.best = S.best; tell('fast', `Vuelta más rápida de la carrera: ${spoken(S.best)}.`, 1) }
    }
    if (down && !down.retired && !down.pit && !me.pit && on > 25 && !R.sc && !R.vsc) { const g = down.gap - me.gap; if (g < 0.7 && g >= 0 && (M.chase ?? 9) >= 0.7) tell('behind', `${last(down.name)} te viene encima, ${gap(g)}. Defendé el lado de adentro.`, 1, 50); M.chase = g }
    // Banderas y sanciones.
    const f = R.flag; if (f !== M.flag) { const was = M.flag; M.flag = f; if (f === 'sc') tell('flag', 'Auto de seguridad. No adelantes y mantené la distancia.', 3, 5); else if (f === 'vsc') tell('flag', 'Auto de seguridad virtual. Bajá el ritmo.', 3, 5); else if (f === 'amarilla') tell('flag', 'Bandera amarilla adelante. Levantá y no adelantes.', 3, 12); else if (f === 'azul') tell('blue', 'Bandera azul. Dejalo pasar.', 2, 25); else if (f === 'verde' && /sc|amarilla/.test(was || '')) tell('green', 'Pista libre. A fondo.', 2, 12) }
    if (me.pens.length > M.pens) { const p = me.pens.at(-1); M.pens = me.pens.length; tell('pen' + M.pens, `Nos dieron ${{ time5: 'cinco segundos', time10: 'diez segundos', drive: 'un paso por boxes', stop: 'una parada de diez segundos' }[p.kind] || 'una penalización'} por ${p.why}.`, 3, 1) }
    if ((me.strikes || 0) !== (M.strikes || 0)) { M.strikes = me.strikes; if (me.strikes === 2) tell('limits', 'Cuidado con los límites de pista. Una más y hay sanción.', 2, 10) }
    if (c.over && !M.over) tell('over', up ? `Estás a menos de un segundo de ${last(up.name)}. Tenés modo adelantamiento.` : 'Tenés modo adelantamiento.', 1, 70); M.over = c.over
    // Gomas, daños y boxes.
    const kind = compounds[c.compound].rain || 'dry', want = bestFor(S.sky.wet), use = c.wheels.reduce((a, w) => a + w.wear, 0) / 4, name = { inter: 'intermedias', wet: 'gomas de lluvia', dry: 'gomas lisas' }
    if (!me.pit && !me.boxIn && left > 1) {
      if (want !== kind) { M.wrong = (M.wrong || 0) + 1; if (M.wrong > 14) tell('tyre' + want, `La pista pide ${name[want]}. Boxes en esta vuelta.`, 2, 75) } else M.wrong = 0
      if (use > 0.62 && want === kind) tell('wear', 'Las gomas están llegando al final. Pensá en entrar a boxes.', 1, 110)
      else if (use > 0.8) tell('dead', 'Esas gomas no dan más. Boxes, boxes.', 2, 60)
      if (S.must && me.used.size < 2 && left <= Math.max(2, Math.round(S.laps * 0.3)) && ![...me.used].some((k) => compounds[k].rain)) tell('must', 'Todavía falta usar otro compuesto. Hay que parar antes del final.', 2, 80)
    }
    const d = c.damage, wing = Math.max(d.wl, d.wr); if (wing > 0.35 && (M.wing || 0) <= 0.35) tell('wing', `Tenés daño en el alerón delantero. ${left > 2 ? 'Si entrás lo cambiamos.' : 'Aguantá hasta el final.'}`, 2, 10); M.wing = wing
    if (d.engine > 0.4 && !M.engine) { M.engine = true; tell('engine', 'Perdemos potencia. El motor está dañado.', 2) }
    if (me.boxIn !== M.box) { M.box = me.boxIn; if (me.boxIn && !me.pit) tell('box', `Copiado, boxes en esta vuelta. Te esperamos con ${{ soft: 'blandas', medium: 'medias', hard: 'duras', inter: 'intermedias', wet: 'lluvia' }[me.next] || 'gomas nuevas'}.`, 2, 3) }
    if (!!me.pit !== !!M.pit) { M.pit = !!me.pit; if (!me.pit && me.stops > (M.stops || 0)) { M.stops = me.stops; tell('exit', `Estás en pista, ${place(me.pos)}. Gomas nuevas, cuidado en la primera curva.`, 1, 5) } }
  }
  function weather() {
    const sky = S.sky, f = sky.forecast?.(); if (!f) return
    if (f.rain && f.in <= 125 && f.in > 70) tell('soon', 'Esperamos lluvia en dos minutos.', 2, 200); else if (f.rain && f.in <= 65) tell('now', 'Lluvia en un minuto.', 2, 150); else if (!f.rain && f.in <= 65 && sky.rain > 0.05) tell('dry', 'La lluvia para en un minuto. Atento a la pista.', 1, 200)
    if (sky.rain > 0.05 && M.rain === false && !(f.in > 0 && f.rain)) tell('started', 'Empezó a llover. Con cuidado en los pianos.', 2, 90); M.rain = sky.rain > 0.05
  }
  return {
    lap(e) { // Vuelta completada en contrarreloj o clasificación.
      if (!S || S.mode === 'race' || !e.player) return; const k = e.clock
      if (!k.lastValid) return tell('void', 'Esa vuelta no cuenta: te fuiste de la pista.', 1, 3)
      if (S.quali) { const i = S.quali.board().findIndex((r) => r.me); return tell('time', `${spoken(k.last)}. Estás ${place(i + 1)}.`, 1, 3) }
      const best = k.best === k.last, d = Math.abs(k.delta); tell('time', best ? (d > 0.005 && d < 20 ? `${spoken(k.last)}. Mejoraste ${d < 0.95 ? (d < 0.15 ? 'una décima' : Math.round(d * 10) + ' décimas') : d.toFixed(1).replace('.', ' coma ') + ' segundos'}.` : `${spoken(k.last)}. Buen primer tiempo.`) : `${spoken(k.last)}. ${d < 0.95 ? `${d < 0.15 ? 'A una décima' : `A ${Math.round(d * 10)} décimas`} de tu mejor vuelta.` : 'Se puede más.'}`, 1, 3)
    },
    finish() { const n = S?.player.pos; if (S) say(S.player.dsq ? 'Nos descalificaron. Lo hablamos en el box.' : n === 1 ? '¡Ganaste la carrera! ¡Trabajo increíble!' : n <= 3 ? `¡Podio! Terminaste ${place(n)}. Gran carrera.` : `Bandera a cuadros. Terminaste ${place(n)}.`, 3) },
    dnf(why) { if (S) say(`Se terminó: ${why}. Pará el auto en un lugar seguro.`, 3) },
    update(session) { if (session !== S) fresh(session); if (S.t < (seen ?? -99) + 0.25 && S.t >= (seen ?? -99)) return; seen = S.t; if (S.mode === 'race') race(); if (S.mode !== 'trial') weather() },
  }
}
