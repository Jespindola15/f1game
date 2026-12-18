// Panel de la carrera: contrato nuevo, temporada en curso y ofertas de fin de año.
import { $, node, text, cells, who, portrait, table, roundList } from './ui.js'
import { teams } from './teams.js'
import { SEASON_ORDER } from './calendar.js'
import { spread, teamStandings, standings, finished } from './season.js'
import { AREAS, STEPS, starters, goalText, price, ranking, suitors } from './career.js'
const tag = (t) => { const b = node('b', { textContent: teams[t].name }); return b }
const fig = (t) => node('img', { src: portrait(t), alt: '', width: 900, height: 218 })
const goals = (list) => node('ul', { className: 'goals' }, ...list.map((g) => node('li', { className: g.done == null ? '' : g.done ? 'done' : 'miss' }, g.text)))
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + String(Math.abs(n)).replace('.', ',')
export const reportView = (r) => [node('h3', { textContent: 'Tu contrato' }), goals(r.goals), node('p', { className: 'gain', textContent: `Presupuesto +${r.cash} M, reputación ${signed(r.rep)}` })]
export function careerView({ venues, onSign, onGo, onUpgrade, onOffer, onDrop }) {
  const name = (id) => venues.find((v) => v.id === id)?.name || id, first = starters(), ids = SEASON_ORDER; let pick = first[0], sure = 0
  const cards = first.map((t, i) => { const b = node('button', { type: 'button', className: 'deal' }, fig(t), node('span', {}, tag(t), node('small', { textContent: ['El peor auto de la parrilla, la menor presión', 'Auto chico con algo de margen', 'El más competitivo de los tres'][i] }))); b.onclick = () => { pick = t; mark() }; return b })
  const mark = () => cards.forEach((b, i) => b.setAttribute('aria-pressed', first[i] === pick))
  $('careerteams').replaceChildren(...cards); mark()
  $('careersign').onclick = () => onSign({ team: pick, rounds: spread(Number($('careerlength').value), ids), laps: Number($('careerdist').value), level: $('careerlevel').value })
  $('careergo').onclick = onGo
  $('careerdrop').onclick = () => { if (sure) { clearTimeout(sure); sure = 0; text($('careerdrop'), 'Terminar la carrera'); return onDrop() } text($('careerdrop'), '¿Seguro? Se borra todo lo logrado'); sure = setTimeout(() => { sure = 0; text($('careerdrop'), 'Terminar la carrera') }, 4000) }
  function part(c, k) {
    const a = AREAS[k], p = price(c, k), b = node('button', { type: 'button', textContent: p == null ? 'Completo' : `Mejorar por ${p} M`, disabled: p == null || p > c.money }); b.onclick = () => onUpgrade(k)
    const pips = node('i', { className: 'pips', title: `${c.parts[k]} de ${STEPS}` }, ...Array.from({ length: STEPS }, (_, i) => node('i', { className: i < c.parts[k] ? 'on' : '' })))
    return node('div', { className: 'part' }, node('span', {}, node('b', { textContent: a.name }), node('small', { textContent: a.what })), pips, b)
  }
  function offers(c) {
    const p = c.past.at(-1); text($('careernow'), `Temporada ${p.year} terminada: ${p.pos}.º entre los pilotos con ${p.pts} puntos. ${teams[p.team].name} quedó ${p.place}.º y el objetivo era ser ${p.target}.º${p.met ? ': cumplido.' : ': no se cumplió.'}`)
    return [node('h3', { textContent: `Ofertas para ${c.year + 1}` }), ...c.offers.map((o) => { const b = node('button', { type: 'button', className: 'deal' }, fig(o.team), node('span', {}, tag(o.team), node('small', { textContent: `${o.rank}.º auto de la parrilla. ${o.stay ? 'Renovar: conservás parte de las mejoras.' : 'Contrato nuevo.'}` })), node('em', { textContent: o.stay ? 'Renovar' : 'Firmar' })); b.onclick = () => onOffer(o.team); return b })]
  }
  function year(c) {
    const s = c.season, next = suitors(c), rank = ranking(c).indexOf(c.team) + 1; text($('careernow'), `Temporada ${c.year}, fecha ${s.at + 1} de ${s.rounds.length}: ${name(s.rounds[s.at])}.`)
    const bar = node('i', { className: 'bar' }, node('i')); bar.firstChild.style.width = c.rep + '%'
    const rep = node('div', { className: 'fame' }, node('span', {}, 'Reputación', node('b', { textContent: Math.round(c.rep) })), bar, node('small', { textContent: next.length ? `Te siguen de cerca: ${next.map((q) => teams[q.team].name).join(', ')}.` : 'Todavía no hay equipos mejores interesados.' }))
    return [
      node('h3', { textContent: 'Objetivos de la fecha' }), goals(goalText(c.goal).map((t) => ({ text: t }))), node('p', { className: 'hint', textContent: `En el año: terminar ${c.target}.º o mejor con el equipo. Hoy tu auto es el ${rank}.º de la parrilla.` }),
      node('h3', {}, 'Mejoras del auto', node('b', { textContent: `${c.money} M` })), ...Object.keys(AREAS).map((k) => part(c, k)), rep,
    ]
  }
  return (c) => {
    text($('navcareer'), c ? (c.offers ? 'Ofertas' : `${c.year}, fecha ${c.season.at + 1}`) : ''); $('newcareer').hidden = !!c; $('runcareer').hidden = !c; if (!c) return
    $('careercar').src = portrait(c.team); text($('careerteam'), teams[c.team].name); $('careergo').hidden = !!c.offers; text($('careergo'), 'Ir a la clasificación')
    const s = c.season, t = teamStandings(s), past = c.past.length ? [node('h3', { textContent: 'Trayectoria' }), node('p', { className: 'hint', textContent: `${c.won.races} victorias, ${c.won.pods} podios, ${c.won.titles} títulos.` }), node('table', {}, node('thead', {}, node('tr', {}, ...cells('th', ['Año', 'Equipo', 'Puesto', 'Puntos']))), node('tbody', {}, ...[...c.past].reverse().map((p) => node('tr', {}, ...cells('td', [p.year, who(teams[p.team].name, p.team), p.pos + '.º', p.pts])))))] : []
    $('careerbody').replaceChildren(...(c.offers ? offers(c) : year(c)))
    $('careertables').replaceChildren(roundList(s, name), ...(standings(s).length ? [node('h3', { textContent: 'Pilotos' }), table(s, 'me', finished(s) ? 99 : 10), node('h3', { textContent: 'Equipos' }), node('table', {}, node('thead', {}, node('tr', {}, ...cells('th', ['Pos.', 'Equipo', 'Victorias', 'Puntos']))), node('tbody', {}, ...t.map((q, i) => node('tr', { className: q.team === c.team ? 'me' : '' }, ...cells('td', [i + 1, who(teams[q.team].name, q.team), q.wins, q.pts])))))] : []), ...past)
  }
}
