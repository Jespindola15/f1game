import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow-condensed/500.css'
import '@fontsource/barlow-condensed/600.css'
import '@fontsource/barlow-condensed/700.css'
import '@fontsource/barlow-condensed/700-italic.css'
import { compounds } from './physics.js'
import { fullLaps, label } from './rules.js'
import { repairs, estimate } from './pitstop.js'
import { standings, teamStandings, finished, cleanRounds, spread } from './season.js'
import { SEASON_ORDER } from './calendar.js'
import { teams, tint } from './teams.js'
import { PRESETS, summary } from './setup.js'
import { outlinePath } from './outline.js'
import { THEMES } from './world/themes.js'
import { PROFILES, FIELDS, saveOptions } from './gfx/options.js'
export const $ = (id) => document.getElementById(id)
export const fmt = (t) => Math.floor(t / 60) + ':' + (Math.floor((t % 60) * 1000 + 1e-6) / 1000).toFixed(3).padStart(6, '0')
export const text = (el, s) => { if (el.textContent !== s) el.textContent = s }
export const node = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }

// ---------- Controles del menú ----------
// Cada control propio refleja un campo nativo, que sigue guardando el valor: botones en lugar de
// listas cortas, − y + para los números, y el valor a la vista en los deslizantes.
const mirrors = []
export const refresh = () => mirrors.forEach((f) => f())
const fire = (el) => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })) }
function enhance() {
  for (const s of document.querySelectorAll('select[data-seg]')) {
    const box = node('span', { className: 'seg' }), hint = node('small', { className: 'hint' }), hints = [...s.options].some((o) => o.dataset.hint)
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', s.parentElement.firstChild.textContent.trim())
    const list = [...s.options].map((o) => { const b = node('button', { type: 'button', textContent: o.textContent }); b.onclick = (e) => { e.preventDefault(); if (s.value !== o.value) { s.value = o.value; fire(s) } }; return b })
    box.append(...list); s.classList.add('native'); s.tabIndex = -1; s.setAttribute('aria-hidden', 'true'); s.after(box, ...(hints ? [hint] : []))
    mirrors.push(() => { list.forEach((b, i) => { b.setAttribute('aria-pressed', i === s.selectedIndex); b.disabled = s.disabled }); if (hints) text(hint, s.selectedOptions[0]?.dataset.hint || '') })
  }
  for (const n of document.querySelectorAll('#menu input[type=number]')) {
    const box = node('span', { className: 'step' }), name = n.parentElement.firstChild.textContent.trim().toLowerCase()
    const move = (d, title) => { const b = node('button', { type: 'button', textContent: d < 0 ? '−' : '+' }); b.setAttribute('aria-label', title); b.onclick = (e) => { e.preventDefault(); n.value = Math.min(Number(n.max), Math.max(Number(n.min), (Number(n.value) || 0) + d)); fire(n) }; return b }
    const less = move(-1, 'Menos ' + name), more = move(1, 'Más ' + name); n.replaceWith(box); box.append(n, less, more)
    mirrors.push(() => { less.disabled = n.disabled || Number(n.value) <= Number(n.min); more.disabled = n.disabled || Number(n.value) >= Number(n.max) })
  }
  for (const n of document.querySelectorAll('#menu input[type=range]')) {
    const out = node('output'); n.after(out)
    mirrors.push(() => { text(out, n.dataset.sign === undefined ? n.value + ' %' : (n.value > 0 ? '+' : n.value < 0 ? '−' : '') + Math.abs(n.value)); n.style.setProperty('--v', ((n.value - (n.min || 0)) / ((n.max || 100) - (n.min || 0))) * 100 + '%') })
  }
  $('menu').addEventListener('input', refresh); $('menu').addEventListener('change', refresh)
}
export const portrait = (team) => `/cars/${((team % teams.length) + teams.length) % teams.length}.webp`
const bestOf = (v) => Number(localStorage.getItem('apex2.' + (v.file ? v.id : '2001') + '.best')) || 0

// ---------- Menú ----------
const prefs = ['aids', 'pitassist', 'guide', 'ghost', 'volume', 'motion', 'sensitivity', 'hudsize', 'laps', 'rivals', 'level', 'gridpos', 'damage', 'rules', 'safety', 'weather', 'quali', 'name', 'team', 'radioshow', 'rumble', 'setpreset', 'setfront', 'setrear', 'setstiff', 'setbias', 'sharelaps']
export function createMenu({ venues, venue, outlines, onPanel, onPlay, onRace, onResume, onRestart, onQuit, gfx, onGraphics, onAgain, onMenu }) {
  const value = (k) => ($(k).type === 'checkbox' ? $(k).checked : $(k).value)
  teams.forEach((t, i) => $('team').add(new Option(t.name, i)))
  for (const k of prefs) { const v = localStorage.getItem('apex2.' + k); if (v != null && $(k)) $(k).type === 'checkbox' ? ($(k).checked = v === 'true') : ($(k).value = v) }
  let compound = localStorage.getItem('apex2.compound') || 'medium'
  const save = () => { for (const k of prefs) localStorage.setItem('apex2.' + k, value(k)); localStorage.setItem('apex2.compound', compound); hud(); pilot() }
  const hud = () => $('hud').style.setProperty('--s', $('hudsize').value / 100)
  const pilot = () => {
    const i = Number($('team').value) || 0, t = teams[i]
    text($('pilot'), $('name').value.trim() || 'Vos'); text($('cardteam'), t.name); text($('cardnum'), String(t.number)); if ($('cardcar').dataset.t !== String(i)) { $('cardcar').dataset.t = i; $('cardcar').src = portrait(i) }
    $('card').style.setProperty('--c', tint(i)); text($('navtyre'), compounds[compound].name); text($('navrace'), `${$('laps').value} vueltas`)
    for (const b of $('grid').children) b.setAttribute('aria-pressed', b.dataset.team === String(i))
  }
  teams.forEach((t, i) => {
    const b = node('button', { type: 'button' }, node('img', { src: portrait(i), alt: '', width: 900, height: 218, loading: 'lazy' }), node('span', { textContent: t.name }))
    b.dataset.team = i; b.style.setProperty('--c', tint(i)); b.onclick = () => { $('team').value = i; fire($('team')) }; $('grid').append(b)
  })
  graphics(gfx, onGraphics); enhance()
  const KNOBS = ['front', 'rear', 'stiff', 'bias'], setup = () => Object.fromEntries(KNOBS.map((k) => [k, Number($('set' + k).value)])), tuned = () => text($('setinfo'), summary(setup()))
  $('setpreset').onchange = () => { const p = PRESETS[$('setpreset').value]; if (p) for (const k of KNOBS) $('set' + k).value = p[k]; tuned(); save(); onPanel('setup') }
  for (const k of KNOBS) $('set' + k).onchange = $('set' + k).oninput = () => { const now = setup(), hit = Object.keys(PRESETS).find((id) => KNOBS.every((q) => PRESETS[id][q] === now[q])); $('setpreset').value = hit || 'propio'; tuned(); save() }
  for (const k of KNOBS) $('set' + k).addEventListener('change', () => onPanel('setup'))
  for (const [id, c] of Object.entries(compounds)) {
    const i = node('i', { className: c.rain || '' }); i.style.setProperty('--c', c.color)
    const input = node('input', { type: 'radio', name: 'compound', value: id, checked: id === compound })
    input.onchange = () => { compound = id; info(); save(); onPanel('compound') }
    $('compound').append(node('label', {}, input, i, c.name))
  }
  const info = () => text($('compoundinfo'), { soft: 'Agarra más y se gasta rápido. Ideal para una vuelta.', medium: 'Equilibrio entre ritmo y duración.', hard: 'Aguanta carreras largas, tarda en dar ritmo.', inter: 'Para pista húmeda o llovizna. En seco agarra menos y se recalienta.', wet: 'Para lluvia fuerte. Sus surcos sacan el agua. En seco agarra mucho menos y se recalienta.' }[compound])
  info(); tuned(); hud(); pilot()
  const full = fullLaps(venue.id, venue.length), far = () => { const n = Number($('laps').value) || 1; text($('distance'), `${Math.round((n / full) * 100)} % de la distancia oficial (${full} vueltas).${n >= 8 ? ' Dos compuestos obligatorios.' : ' Desde 8 vueltas, dos compuestos obligatorios.'}`) }
  far(); $('laps').oninput = () => { far(); pilot() }; refresh()
  const colors = THEMES[venue.id].kerb; ['--k1', '--k2', '--k3'].forEach((k, i) => document.documentElement.style.setProperty(k, colors[i % colors.length]))
  text($('trackname'), venue.name); text($('navtrack'), venue.name); $('plano').firstElementChild.setAttribute('d', outlines[venue.id] || ''); const record = () => text($('trackbest'), bestOf(venue) ? fmt(bestOf(venue)) : 'Sin tiempo'); record(); text($('trackinfo'), `${venue.country}, ${(venue.length / 1000).toFixed(3).replace('.', ',')} km${THEMES[venue.id].night ? ', carrera nocturna' : ''}`)
  for (const v of venues) {
    const b = node('button', { type: 'button' }); b.dataset.track = v.id; b.setAttribute('aria-pressed', v === venue)
    b.innerHTML = `<svg viewBox="0 0 430 215" aria-hidden="true"><path d="${outlines[v.id] || ''}"/></svg>`; { const f = node('img', { src: `/flags/${THEMES[v.id].flag}.svg`, alt: '', width: 20, height: 15 }); b.append(node('span', {}, f, v.name), node('small', { textContent: (v.length / 1000).toFixed(2).replace('.', ',') + ' km' + (THEMES[v.id].night ? ', noche' : '') }), node('small', { className: 'mark', textContent: bestOf(v) ? fmt(bestOf(v)) : '' })) }
    b.onclick = () => { if (v !== venue) { save(); location.assign('?track=' + v.id) } }
    $('venues').append(b); $('roomtrack').add(new Option(v.name, v.id))
  }
  let open = null, width = 0
  const measure = () => (width = innerWidth < 760 || $('menu').hidden ? 0 : $('rail').offsetWidth + (open ? $(open).offsetWidth : 0)); addEventListener('resize', measure)
  function panel(id) {
    open = id === open ? null : id
    for (const s of ['tracks', 'race', 'career', 'season', 'records', 'rooms', 'garage', 'settings', 'keys']) $(s).hidden = s !== open
    document.querySelectorAll('[data-panel]').forEach((b) => b.setAttribute('aria-expanded', b.dataset.panel === open))
    if (open) $(open).scrollTop = 0; refresh(); record(); measure(); onPanel(open)
  }
  document.querySelectorAll('[data-panel]').forEach((b) => (b.onclick = () => { save(); panel(b.dataset.panel) }))
  $('card').onclick = () => { save(); if (open !== 'garage') panel('garage') }
  $('play').onclick = () => { save(); onPlay() }
  $('startrace').onclick = () => { save(); onRace() }
  $('resume').onclick = onResume; $('restart').onclick = onRestart; $('quit').onclick = onQuit; $('again').onclick = onAgain; $('tomenu').onclick = onMenu
  $('apply').onclick = () => { save(); panel(null) }
  $('name').onchange = $('team').onchange = () => { save(); onPanel('identity') }
  // Navegación con mando: cruceta para moverse, A para elegir, B para volver.
  const held = {}
  function pad(gp) {
    const hit = (i) => { const d = (gp?.buttons[i]?.value || 0) > 0.5, was = held[i]; held[i] = d; return d && !was }
    const down = hit(13) || hit(15), up = hit(12) || hit(14), a = hit(0), b = hit(1)
    if (!down && !up && !a && !b) return
    const list = [...document.querySelectorAll('#menu button, #menu input, #menu select, #results button')].filter((e) => e.offsetParent && !e.disabled && !e.classList.contains('native')), i = list.indexOf(document.activeElement)
    if (a) document.activeElement?.click?.()
    else if (b && open) panel(open)
    else list[(i + (down ? 1 : -1) + list.length) % list.length]?.focus()
  }
  return { panel, save, pad, get open() { return open }, get width() { return width || measure() }, record, get compound() { return compound }, get setup() { return setup() }, value, num: (k) => Number(value(k)),
    paused(on) { $('home').hidden = on; $('paused').hidden = !on; $('where').hidden = on; $('card').disabled = on; record(); if (open) panel(open); measure() } }
}

// ---------- Gráficos ----------
// Casi todo se aplica en el momento. Lo que cambia la construcción del mundo pide recargar.
function graphics(gfx, apply) {
  const v = gfx.values, started = { ...v }, box = $('gfxfields'), picks = {}
  for (const name in PROFILES) $('profile').add(new Option(name, name))
  const show = () => {
    const extra = saveOptions(gfx.profile, v); $('profile').value = gfx.profile; queueMicrotask(refresh)
    for (const [k, , list] of FIELDS) picks[k].selectedIndex = list.findIndex((o) => o[0] === v[k])
    text($('gfxstate'), Object.keys(extra).length ? 'Perfil con cambios propios' : ''); $('reload').hidden = !FIELDS.some(([k, , , heavy]) => heavy && started[k] !== v[k])
  }
  for (const [k, title, list] of FIELDS) {
    const s = node('select'); list.forEach((o, i) => s.add(new Option(o[1], i))); picks[k] = s
    s.onchange = () => { v[k] = list[s.selectedIndex][0]; show(); apply(v) }
    box.append(node('label', {}, title, s))
  }
  $('profile').onchange = () => { gfx.profile = $('profile').value; Object.assign(v, PROFILES[gfx.profile]); show(); apply(v) }
  $('reload').onclick = () => location.reload()
  show()
}

// ---------- Información en pista ----------
const heat = (t, c) => (t < c.low ? '#5cb8ff' : t < c.high ? '#14c46b' : t < c.high + 14 ? '#ffd21f' : '#ff4b3e')
const FLAGS = { amarilla: ['Bandera amarilla: prohibido adelantar', '#ffd21f', '#14181d'], sc: ['Auto de seguridad', '#ffd21f', '#14181d'], vsc: ['Auto de seguridad virtual', '#ffd21f', '#14181d'], azul: ['Bandera azul: dejá pasar', '#1d6fe0', '#fff'], cuadros: ['Final', '#fff', '#111'], verde: ['Bandera verde', '#12a85c', '#fff'] }
export function createHud(track) {
  const map = $('map').getContext('2d'), { at, d } = outlinePath(track.pts), line = new Path2D(d), leds = $('leds'), lights = [...$('lights').children], tyres = [...$('tyres').querySelectorAll('span')], sectors = [...$('sectors').children]
  for (let i = 0; i < 15; i++) leds.append(node('i'))
  const ledColor = (i) => (i < 5 ? '#14c46b' : i < 10 ? '#ff4b3e' : '#a259ff')
  const chips = Object.fromEntries(Object.entries(compounds).map(([k, c]) => { const i = node('i', { textContent: c.tag }); i.style.setProperty('--t', c.color); $('boxtyres').append(i); return [k, i] }))
  let until = 0, lastTower = '', green = 0, was = 'verde', logged = null
  const damageColor = (x) => (x < 0.06 ? '#6f7c88' : x < 0.35 ? '#ffd21f' : x < 0.7 ? '#ff9233' : '#ff3b30')
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  const minutes = (s) => (s < 60 ? `${s} s` : `${Math.round(s / 60)} min`)
  function flags(R) {
    const f = R.flag; if (f === 'verde' && was !== 'verde' && was !== 'azul') green = performance.now() + 3500; was = f
    const show = f !== 'verde' ? f : performance.now() < green ? 'verde' : null, bar = $('flagbar'); bar.hidden = !show; if (!show) return
    const [t, bg, ink] = FLAGS[show]; bar.dataset.f = show; text(bar, show === 'sc' && R.sc?.phase === 'in' ? 'El auto de seguridad vuelve a boxes' : show === 'amarilla' && R.yellow?.double ? 'Doble amarilla: peligro en pista' : t); bar.style.setProperty('--f', bg); bar.style.setProperty('--i', ink)
  }
  function weather(sky) {
    text($('skynow'), sky.rain > 0.55 ? 'Lluvia fuerte' : sky.rain > 0.04 ? 'Llueve' : sky.wet > 0.17 ? 'Pista mojada' : sky.wet > 0.05 ? 'Pista húmeda' : sky.cloud > 0.6 ? 'Nublado' : 'Seco')
    const f = sky.forecast?.(); text($('skynext'), f ? (f.rain ? `Lluvia en ${minutes(f.in)}` : `Para en ${minutes(f.in)}`) : `Pista ${Math.round(sky.track)}°`); $('water').style.width = sky.wet * 100 + '%'
  }
  function box(S, e) {
    const p = e.pit; $('box').hidden = S.mode === 'quali' || (S.mode === 'trial' && !e.boxIn && !p); if ($('box').hidden) return
    $('box').classList.toggle('on', !!e.boxIn || !!p); const pend = e.pens.filter((q) => !q.done)
    text($('boxstate'), p?.stopped && !p.done ? (p.t < p.hold ? `Penalización ${Math.max(0, p.hold - p.t).toFixed(1)} s` : `Parada ${Math.max(0, p.t - p.hold).toFixed(1)} de ${p.need.toFixed(1)} s`) : p ? (p.done ? 'Salida de boxes' : 'En boxes') : e.boxIn ? 'Entrás en esta vuelta' : 'Boxes'); text($('boxkey'), p ? '' : e.boxIn ? 'P cancela' : 'P entra, T goma')
    for (const [k, el] of Object.entries(chips)) { el.classList.toggle('on', e.next === k); el.classList.toggle('none', !e.sets.some((q) => q.kind === k && !q.used)) }
    const c = e.car, fixes = p ? [] : repairs(c.damage), need = S.must && e.used.size < 2 && ![...e.used].some((k) => k === 'inter' || k === 'wet')
    text($('boxinfo'), [...pend.map((q) => `${label(q)}: ${q.why}`), ...(p?.jobs ? p.jobs.map((j) => `${j.done ? 'Listo' : 'Reparando'}: ${j.name.toLowerCase()}, ${j.sec.toFixed(1)} s`) : fixes.length ? [`Reparar todo: ${estimate(c.damage).toFixed(0)} s`, fixes.map((j) => j.name.toLowerCase()).join(', ')] : []), need ? 'Falta usar otro compuesto' : '', S.race.strikes ? `Límites de pista: ${S.race.strikes}` : ''].filter(Boolean).slice(0, 6).join('\n'))
  }
  return {
    note(s, ms = 1700, flag = false) { text($('notice'), s); $('notice').classList.toggle('flag', flag); until = performance.now() + ms },
    radio(t, me) { const r = $('radio'); r.hidden = !t; if (!t) return; const [head, , p] = r.children; text(head.firstChild, String(me?.name || '').split(' ').at(-1)); text(head.lastChild, 'Radio del equipo'); r.style.setProperty('--c', tint(me?.team || 0)); text(p, `“${t}”`); r.classList.remove('in'); void r.offsetWidth; r.classList.add('in') },
    lights(n, show) { $('lights').hidden = !show; lights.forEach((l, i) => l.classList.toggle('on', i < n)) },
    update(S, input, now, road) {
      const e = S.player, c = e.car, k = e.clock, race = S.mode === 'race', kind = compounds[c.compound]
      if (now > until) text($('notice'), '')
      $('speed').innerHTML = `<b>${c.u < -0.3 ? 'R' : c.gear}</b>${Math.abs(Math.round(c.u * 3.6))} <small>${c.limiter ? 'límite' : 'km/h'}</small>`
      const lit = Math.max(0, Math.round(((c.rpm - 8600) / 5200) * 15));[...leds.children].forEach((l, i) => (l.style.background = i < lit ? ledColor(i) : ''))
      $('ers').style.width = c.ers + '%'; $('ers').style.background = c.boost ? '#fff' : ''
      $('drs').classList.toggle('on', c.drs); $('over').classList.toggle('on', !!c.over); $('gas').style.height = (input.gas || 0) * 100 + '%'; $('brake').style.height = (input.brake || 0) * 100 + '%'
      text($('lap'), race ? `Vuelta ${Math.min(S.laps, e.done + 1)} de ${S.laps}` : S.quali ? `${S.quali.label().slice(0, 6)}${S.quali.label().length > 6 ? '.' : ''}   ${clock(S.quali.remain())}` : 'Vuelta ' + k.lap)
      text($('position'), race ? `P${e.pos} de ${S.entries.length}` : S.quali ? (S.quali.left === 1 ? 'Último intento' : `${S.quali.left} intentos`) : k.invalid ? 'No cuenta' : '')
      text($('time'), S.quali && S.t < e.leave ? 'Salís en ' + Math.ceil(e.leave - S.t) : S.quali && (c.s < 0 || e.outlap) ? 'De salida' : fmt(k.time)); $('time').classList.toggle('bad', k.invalid)
      const D = k.live ?? (k.best ? k.delta : null), bar = $('delta').firstChild
      text($('delta').lastChild, D == null ? '' : (D >= 0 ? '+' : '−') + Math.abs(D).toFixed(3))
      if (D != null) { const w = Math.min(50, Math.abs(D) * 40); bar.style.width = w + '%'; bar.style.left = D > 0 ? '50%' : 50 - w + '%'; bar.style.right = 'auto'; bar.style.background = D > 0 ? '#c22a22' : '#0c9a52' }
      const done = k.time < 8 && k.last ? k.lastSplits : k.splits
      sectors.forEach((el, i) => {
        const t = done[i] ? done[i] - (done[i - 1] || 0) : 0, b = k.bestSplits[i] ? k.bestSplits[i] - (k.bestSplits[i - 1] || 0) : 0
        text(el, t ? t.toFixed(2) : 'S' + (i + 1)); el.className = t ? (!b || t <= b + 1e-6 ? 'best' : t < b * 1.004 ? 'up' : 'down') : i === done.length ? 'now' : ''
      })
      text($('best'), k.best ? 'Mejor ' + fmt(k.best) : 'Sin mejor vuelta'); text($('lastlap'), k.last ? 'Última ' + fmt(k.last) : '')
      c.wheels.forEach((w, i) => { const t = w.core * 0.6 + w.temp * 0.4, h = `${Math.round(t)}°<small>${Math.round(100 - w.wear * 100)} %</small>`; if (tyres[i].dataset.h !== h) { tyres[i].innerHTML = h; tyres[i].dataset.h = h; tyres[i].style.setProperty('--t', heat(t, kind)) } })
      $('dwl').style.fill = damageColor(c.damage.wl); $('dwr').style.fill = damageColor(c.damage.wr); for (let i = 0; i < 4; i++) { const w = $('dw' + i), x = c.damage['w' + i]; w.style.fill = x < 0.06 ? kind.color : damageColor(x); w.style.opacity = x >= 1 ? 0.15 : 1 } $('dtail').style.fill = damageColor(Math.max(c.damage.rear, c.damage.engine)); $('dleft').style.fill = damageColor(c.damage.left * 0.8); $('dright').style.fill = damageColor(c.damage.right * 0.8)
      flags(S.race); weather(S.sky); box(S, e)
      const top = S.race.log[0]; if (top !== logged || S.race.log.length === 0) { logged = top; $('control').replaceChildren() }
      const recent = S.race.log.filter((q) => S.t - q.t < 11).slice(0, 3), key = recent.map((q) => q.text).join(); if ($('control').dataset.k !== key) { $('control').dataset.k = key; $('control').replaceChildren(...recent.map((q) => node('li', { className: q.tone, textContent: q.text }))) }
      // Autos al costado que no se ven en los espejos.
      let L = 0, R = 0
      for (const o of S.entries) { if (o === e || o.out || o.car.out) continue; let g = o.car.s - c.s; g -= Math.round(g / road.raw) * road.raw; const q = o.car.d - c.d; if (Math.abs(g) < 7 && Math.abs(q) < 5.5) q < 0 ? (L = 1) : (R = 1) }
      $('sideL').style.opacity = L; $('sideR').style.opacity = R
      map.clearRect(0, 0, 430, 215); map.lineJoin = 'round'; map.lineWidth = 9; map.strokeStyle = '#10161dcc'; map.stroke(line); map.lineWidth = 5; map.strokeStyle = S.race.sc || S.race.vsc ? '#ffd21f' : '#fff'; map.stroke(line)
      if (S.race.yellow) { map.beginPath(); for (let q = -240; q <= 60; q += 20) { const p = road.sample(S.race.yellow.s + q), [x, y] = at(p.x, p.z); q === -240 ? map.moveTo(x, y) : map.lineTo(x, y) } map.strokeStyle = '#ffd21f'; map.lineWidth = 8; map.stroke() }
      const dot = (o, r, color) => { const p = road.sample(o.s, o.d), [x, y] = at(p.x, p.z); map.beginPath(); map.arc(x, y, r, 0, 7); map.fillStyle = color; map.fill(); map.lineWidth = 2; map.strokeStyle = '#10161d'; map.stroke() }
      for (const o of S.entries) if (o !== e && !o.out && !o.car.out) dot(o.car, 6, tint(o.team))
      if (S.race.sc) dot(S.race.sc, 7, '#ff9d1f')
      dot(c, 9, '#ffd21f')
    },
    tower(S) {
      const show = S.mode === 'race' || !!S.quali; $('tower').hidden = !show
      if (!show) return
      const rows = S.quali ? S.quali.board().map((e, i) => [i + 1, e.name, e.time ? (i ? '+' + (e.time - S.quali.board()[0].time).toFixed(3) : fmt(e.time)) : e.done ? 'Sin tiempo' : '', tint(e.team), e.me, null, i === S.quali.limit()])
        : S.order.filter((e) => !e.out).map((e, i) => [e.pos, e.name, e.retired ? 'DNF' : e.dsq ? 'DSQ' : e.pit ? 'Boxes' : i ? (e.finish ? 'Llegó' : '+' + e.gap.toFixed(1)) : e.finish ? 'Llegó' : 'Líder', tint(e.team), e.player, compounds[e.car.compound].color, false, e.retired]), key = JSON.stringify(rows)
      if (key === lastTower) return rows
      lastTower = key
      const mine = rows.findIndex((r) => r[4]), room_ = Math.max(6, Math.min(14, Math.floor((innerHeight - 250) / 25))), shown = rows.length > room_ ? (() => { const top = Math.min(3, room_ - 3), rest = room_ - top, from = Math.max(top, Math.min(rows.length - rest, mine - Math.floor(rest / 2))); return rows.filter((_, i) => i < top || (i >= from && i < from + rest)) })() : rows
      $('tower').replaceChildren(...shown.map(([p, n, g, c, me, t, cut, out]) => { const i = node('i'), dot = node('em'); i.style.setProperty('--c', c); t ? dot.style.setProperty('--t', t) : (dot.style.visibility = 'hidden'); const li = node('li', { className: [me ? 'me' : '', out ? 'in' : ''].join(' ') }, String(p), i, node('span', { textContent: n }), dot, node('span', { textContent: g })); if (cut) li.style.borderTop = '3px solid #ff3b30'; return li }))
      return rows
    },
  }
}
// Nombre con la franja de su escudería, y el auto de quien encabeza arriba de la tabla.
export const who = (name, team) => { const i = node('i'); i.style.setProperty('--c', tint(team ?? 0)); return node('td', { className: 'who' }, i, name) }
function crown(team, line) { $('resultcar').hidden = team == null; if (team != null) $('resultcar').src = portrait(team); text($('resultwho'), line) }
export const cells = (tag, list) => list.map((v) => (v instanceof Node ? v : node(tag, { textContent: v })))
export const raceTime = (e, first, laps = 0) => (e.dsq ? 'Descalificado' : e.retired ? 'DNF' : e.finish ? (e.pos === 1 || !first ? fmt(e.finish) : laps > e.done ? `+${laps - e.done} ${laps - e.done === 1 ? 'vuelta' : 'vueltas'}` : '+' + (e.finish - first).toFixed(3)) + (e.penalty ? ` (+${e.penalty} s)` : '') : 'En pista')
export function showResults(S, { room, season, points, me = 'me', next, extra = [] } = {}) {
  const list = S.order.filter((e) => !e.out), first = list[0]?.finish, mine = S.player
  text($('resulttitle'), mine.dsq ? 'Descalificado: ' + mine.dsq : mine.retired ? 'Abandono' : mine.pos === 1 ? 'Ganaste la carrera' : `Terminaste ${mine.pos}.º`)
  crown(list[0]?.team, list[0] && !list[0].player && list[0].finish ? `Ganó ${list[0].name}, ${teams[list[0].team % teams.length].name}` : teams[mine.team % teams.length].name)
  $('resulthead').replaceChildren(...cells('th', ['Pos.', 'Piloto', 'Tiempo', 'Mejor vuelta', 'Paradas', ...(points ? ['Puntos'] : [])]))
  $('results').querySelector('tbody').replaceChildren(...list.map((e) => node('tr', { className: e.player ? 'me' : '' }, ...cells('td', [e.retired ? '' : e.pos, who(e.name, e.team), raceTime(e, first, list[0].done), e.bestLap ? fmt(e.bestLap) : '', e.stops || '', ...(points ? [points[e.id] || ''] : [])]))))
  $('resultextra').replaceChildren(...extra); $('resultseason').replaceChildren(...(season ? [node('h3', { textContent: finished(season) ? `${standings(season)[0].name} es campeón` : `Campeonato, fecha ${season.at} de ${season.rounds.length}` }), table(season, me, 8)] : []))
  buttons(next, room ? 'Volver a la sala' : 'Correr otra vez', !!season && !room)
}
function buttons(next, again, hide = false) { $('replay').hidden = $('podiumgo').hidden = true; $('nextstep').hidden = !next; if (next) { $('nextstep').textContent = next[0]; $('nextstep').onclick = next[1] } $('again').hidden = hide || !again; $('again').textContent = again || ''; $('results').hidden = false }
export function showQuali(Q, board, keep, next) {
  const mine = board.findIndex((r) => r.me), first = board[0]?.time
  if (Q.phase === 'done') text($('resulttitle'), Q.part === 3 || Q.over ? (Q.order[0] === board[mine]?.id ? 'Pole position' : `Largás ${Q.order.indexOf(board[mine].id) + 1}.º`) : `Q${Q.part}: pasaste a la siguiente parte`)
  const lead = board[0]?.time ? board[0] : null; crown(lead?.team, lead ? `Más rápido: ${lead.name}, ${fmt(lead.time)}` : 'Todavía no hay tiempos')
  $('resulthead').replaceChildren(...cells('th', ['Pos.', 'Piloto', 'Tiempo', 'Diferencia', ...(Q.phase === 'run' ? ['Vueltas'] : [])]))
  $('results').querySelector('tbody').replaceChildren(...board.map((r, i) => node('tr', { className: [r.me ? 'me' : '', i === keep ? 'cut' : ''].join(' ') }, ...cells('td', [i + 1, who(r.name, r.team), r.time ? fmt(r.time) : 'Sin tiempo', r.time && i ? '+' + (r.time - first).toFixed(3) : '', ...(Q.phase === 'run' ? [r.done ? 'Terminó' : r.laps] : [])]))))
  $('resultextra').replaceChildren(); $('resultseason').replaceChildren(); buttons(next, null)
}
// ---------- Campeonato ----------
export function table(season, me, limit = 99) {
  const rows = standings(season), list = rows.filter((d, i) => i < limit || d.id === me)
  return node('table', {}, node('thead', {}, node('tr', {}, ...cells('th', ['Pos.', 'Piloto', 'Victorias', 'Podios', 'Puntos']))), node('tbody', {}, ...list.map((d) => node('tr', { className: d.id === me ? 'me' : '' }, ...cells('td', [rows.indexOf(d) + 1, who(d.name, d.team), d.wins, d.pods, d.pts])))))
}
// Lista de fechas con su bandera: las corridas, la que sigue y las que faltan.
export const roundList = (s, name) => node('div', { className: 'rounds' }, ...s.rounds.map((r, i) => node('i', { className: i < s.at ? 'past' : i === s.at ? 'now' : '', title: name(r) }, node('img', { src: `/flags/${THEMES[r]?.flag}.svg`, alt: '', width: 20, height: 15 }), name(r))))
// Elegir circuitos: se tocan en el orden en que se van a correr. Los dos modos comparten la última elección.
function roundPicker(box, venues, onChange) {
  const all = [...venues].sort((a, b) => SEASON_ORDER.indexOf(a.id) - SEASON_ORDER.indexOf(b.id)), ids = all.map((v) => v.id), KEEP = 'apex2.rounds'; let list = []
  const load = () => { try { list = cleanRounds(JSON.parse(localStorage.getItem(KEEP)), ids) } catch { list = [] } if (!list.length) list = spread(6, ids) }
  const info = node('b'), grid = node('div', { className: 'picks' }); grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', 'Circuitos del campeonato')
  const tiles = all.map((v) => { const b = node('button', { type: 'button', title: v.name }, node('i'), node('img', { src: `/flags/${THEMES[v.id].flag}.svg`, alt: '', width: 24, height: 18 }), node('span', { textContent: v.name })); b.dataset.round = v.id; b.onclick = () => set(list.includes(v.id) ? list.filter((r) => r !== v.id) : [...list, v.id]); return b })
  const quick = (label, make) => { const b = node('button', { type: 'button', textContent: label }); b.onclick = () => set(make()); return b }
  const mix = () => { const a = [...(list.length ? list : ids)]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
  function draw() { tiles.forEach((b, i) => { const k = list.indexOf(ids[i]); b.setAttribute('aria-pressed', k >= 0); text(b.firstChild, k >= 0 ? String(k + 1) : '') }); text(info, list.length ? `${list.length} ${list.length === 1 ? 'fecha' : 'fechas'}` : 'Ninguna fecha'); onChange(list) }
  function set(next) { list = next; if (list.length) localStorage.setItem(KEEP, JSON.stringify(list)); draw() }
  grid.append(...tiles); box.replaceChildren(node('header', {}, node('span', { textContent: 'Circuitos' }), info), node('p', { className: 'hint', textContent: 'Tocalos en el orden en que los querés correr.' }), node('div', { className: 'quick' }, quick('3', () => spread(3, ids)), quick('6', () => spread(6, ids)), quick('12', () => spread(12, ids)), quick('Todos', () => [...ids]), quick('Ninguno', () => []), quick('Ordenar', () => ids.filter((r) => list.includes(r))), quick('Mezclar', mix)), grid)
  load(); draw(); return { get list() { return [...list] }, load() { load(); draw() } }
}
export function seasonView({ venues, onCreate, onGo, onDrop }) {
  const picker = roundPicker($('seasonpick'), venues, (l) => { $('createseason').disabled = !l.length })
  $('createseason').onclick = () => onCreate({ rounds: picker.list, part: Number($('seasondist').value), level: $('seasonlevel').value }); $('goseason').onclick = onGo; $('dropseason').onclick = onDrop
  const name = (id) => venues.find((v) => v.id === id)?.name || id
  return (s) => {
    text($('navseason'), s ? (finished(s) ? 'Terminado' : `Fecha ${s.at + 1} de ${s.rounds.length}`) : ''); $('newseason').hidden = !!s; $('runseason').hidden = !s; if (!s) return picker.load()
    const over = finished(s), top = standings(s); text($('seasonnext'), over ? `${top[0]?.name} es campeón con ${top[0]?.pts} puntos.` : `Fecha ${s.at + 1} de ${s.rounds.length}: ${name(s.rounds[s.at])}.`); $('goseason').hidden = over; text($('goseason'), over ? '' : 'Ir a la clasificación')
    const rounds = roundList(s, name)
    const t = teamStandings(s), box = node('table', {}, node('thead', {}, node('tr', {}, ...cells('th', ['Pos.', 'Equipo', 'Victorias', 'Puntos']))), node('tbody', {}, ...t.map((q, i) => node('tr', {}, ...cells('td', [i + 1, who(teams[q.team].name, q.team), q.wins, q.pts])))))
    $('seasontables').replaceChildren(rounds, ...(top.length ? [node('h3', { textContent: 'Pilotos' }), table(s, 'me'), node('h3', { textContent: 'Equipos' }), box] : []))
  }
}

// ---------- Récords ----------
export function recordsView({ venue, records, local, onRace, onFoe }) {
  let data = null, busy = false, foe = null
  const note = (s) => text($('recordnote'), s || '')
  function draw() {
    const mine = local(); text($('recordtitle'), 'Récords de ' + venue.name); text($('recordbest'), mine.time ? fmt(mine.time) : 'Sin tiempo'); text($('recordpos'), data?.mine ? `Puesto ${data.mine.pos} de ${data.total}` : data ? (data.total ? `${data.total} ${data.total === 1 ? 'piloto' : 'pilotos'} en la tabla` : '') : '')
    text($('navrecord'), data?.mine ? `${data.mine.pos}.º` : ''); const fresh = mine.ready && (!data?.mine || mine.time < data.mine.time - 0.0005); $('recordsend').disabled = !fresh || busy; text($('recordsend'), data?.mine && !fresh ? 'Ya está en la tabla' : mine.ready ? 'Subir mi vuelta' : 'Hacé una vuelta en pista para subirla')
    $('recordlink').hidden = $('recordforget').hidden = !data?.mine; $('foe').hidden = !foe; if (foe) text($('foe').firstElementChild, `Corrés contra ${foe.name}, ${fmt(foe.time)}`)
    const rows = data?.rows || []; $('recordtable').hidden = !rows.length
    $('recordtable').querySelector('tbody').replaceChildren(...rows.map((r) => { const me = r.ref === records.id, b = node('button', { type: 'button', textContent: foe?.ref === r.ref ? 'Elegido' : 'Correr contra', disabled: foe?.ref === r.ref }); b.onclick = () => pick(r.ref); return node('tr', { className: me ? 'me' : '' }, ...cells('td', [r.pos, who(r.name, r.team), node('td', {}, fmt(r.time), node('small', { textContent: r.pos > 1 ? ' +' + (r.time - rows[0].time).toFixed(3) : '' }))]), node('td', {}, me ? '' : b)) }))
  }
  async function load() { if (!records.on) return note('Los récords online funcionan en la página publicada.'); if (!data) note('Buscando los tiempos…'); try { data = await records.list(venue.id); note(data.rows.length ? '' : 'Todavía no hay tiempos en este circuito. El primero puede ser tuyo.') } catch (e) { note(e.message) } draw() }
  async function send(quiet) { const m = local(); if (!m.ready || busy || !records.on) return null; busy = true; draw(); let r = null; try { if (!quiet) note('Subiendo tu vuelta…'); r = data = await records.send(venue.id, { name: m.name, team: m.team, time: m.time, splits: m.splits, ghost: m.ghost }); note(''); if (!quiet) { $('sharelaps').checked = true; fire($('sharelaps')) } } catch (e) { note(e.message) } busy = false; draw(); return r }
  async function pick(ref, go = true) { note('Trayendo la vuelta…'); try { const g = await records.ghost(venue.id, ref); foe = { ref, ...g }; note(''); onFoe(foe); draw(); if (go) onRace() } catch (e) { note(e.message) } }
  $('recordsend').onclick = () => send(); $('foeoff').onclick = () => { foe = null; onFoe(null); draw() }
  $('recordlink').onclick = () => navigator.clipboard?.writeText(`${location.origin}/?track=${venue.id}&rival=${records.id}`).then(() => note('Enlace copiado. Quien lo abra corre contra tu fantasma.')).catch(() => {})
  $('recordforget').onclick = async () => { if ($('recordforget').dataset.sure) { try { await records.forget(); data = null; $('sharelaps').checked = false; fire($('sharelaps')); note('Listo: se borraron tus tiempos de todos los circuitos.'); await load() } catch (e) { note(e.message) } delete $('recordforget').dataset.sure; text($('recordforget'), 'Borrar mis tiempos') } else { $('recordforget').dataset.sure = 1; text($('recordforget'), '¿Seguro? Se borran en todos los circuitos') } }
  draw(); return { load, send, pick, draw }
}

// ---------- Salas ----------
export function lobbyView({ venues, onCreate, onJoin, onReady, onLeave, onConfig, onChat, onSeason, online }) {
  const name = (id) => venues.find((v) => v.id === id)?.name || id, picker = roundPicker($('roompick'), venues, (l) => { $('roomstart').disabled = !l.length; text($('roomstart'), l.length ? `Empezar campeonato de ${l.length} ${l.length === 1 ? 'fecha' : 'fechas'}` : 'Elegí al menos un circuito') })
  let cup = null, sure = 0
  $('roomcup').onclick = () => { if (cup && !finished(cup) && cup.at && !sure) { sure = setTimeout(() => { sure = 0; text($('roomcup'), 'Terminar el campeonato') }, 4000); return text($('roomcup'), '¿Seguro? Se pierden los puntos') } clearTimeout(sure); sure = 0; if (cup) return onSeason(null); $('roomnew').hidden = !$('roomnew').hidden; if (!$('roomnew').hidden) picker.load(); text($('roomcup'), $('roomnew').hidden ? 'Armar un campeonato' : 'Cancelar') }
  $('roomstart').onclick = () => { $('roomnew').hidden = true; onSeason(picker.list) }
  $('createroom').onclick = () => onCreate($('roomname').value)
  $('joinform').onsubmit = (e) => { e.preventDefault(); onJoin($('roomcode').value) }
  $('ready').onclick = onReady; $('leaveroom').onclick = onLeave
  const copy = (b, value, done) => navigator.clipboard?.writeText(value).then(() => { const was = b.textContent; if (was === done) return; b.textContent = done; setTimeout(() => { if (b.textContent === done) b.textContent = was }, 1400) }).catch(() => {})
  $('copycode').onclick = () => navigator.clipboard?.writeText($('copycode').textContent).catch(() => {})
  $('copylink').hidden = !online; $('copylink').onclick = () => copy($('copylink'), `${location.origin}/?sala=${$('copycode').textContent}`, 'Enlace copiado')
  if (online) text($('roomhelp'), 'Creá una sala y mandales el enlace a tus amigos, o entrá con un código.')
  $('chat').querySelector('form').onsubmit = (e) => { e.preventDefault(); const i = e.target.querySelector('input'); if (i.value.trim()) onChat(i.value); i.value = '' }
  document.querySelectorAll('[data-cfg]').forEach((el) => (el.onchange = () => onConfig({ [el.dataset.cfg]: el.type === 'checkbox' ? el.checked : el.value })))
  return {
    error: (s) => text($('roomerror'), s || ''),
    rooms(list, names) {
      $('roomlist').replaceChildren(...(list.length ? list.map((r) => { const b = node('button', { textContent: r.phase === 'lobby' ? 'Entrar' : 'En carrera', disabled: r.phase !== 'lobby' }); b.onclick = () => onJoin(r.code); return node('li', {}, node('span', {}, node('b', { textContent: r.name }), node('small', { textContent: `${names[r.track] || r.track}, ${r.laps} vueltas, ${r.players} de ${r.max} pilotos` })), b) }) : [node('li', { className: 'empty', textContent: 'No hay salas abiertas. Creá una y compartí el código.' })]))
    },
    show(room) {
      $('browse').hidden = !!room; $('lobby').hidden = !room
      if (!room) return text($('navroom'), '')
      const { state } = room, host = room.isHost(), me = room.me()
      $('roomseason').replaceChildren(...(state.season ? [node('h3', { textContent: finished(state.season) ? 'Campeonato terminado' : `Campeonato, fecha ${state.season.at + 1} de ${state.season.rounds.length}` }), roundList(state.season, name), ...(state.season.at ? [table(state.season, me.id, 12)] : [])] : []));
      cup = state.season; const free = host && state.phase === 'lobby'; $('roomcup').hidden = !free; if (!free || cup) $('roomnew').hidden = true; if (!sure) text($('roomcup'), cup ? (finished(cup) ? 'Cerrar el campeonato' : 'Terminar el campeonato') : $('roomnew').hidden ? 'Armar un campeonato' : 'Cancelar'); text($('lobbyname'), state.config.name); text($('copycode'), state.code); text($('navroom'), state.code)
      $('players').replaceChildren(...state.players.map((p) => { const i = node('i'); i.style.setProperty('--c', tint(p.team)); return node('li', { className: p.id === me?.id ? 'me' : '' }, i, node('img', { src: portrait(p.team), alt: '', width: 900, height: 218 }), node('span', {}, node('b', { textContent: p.name }), node('small', { textContent: teams[p.team % teams.length].name })), node('small', { className: p.ready || p.id === state.host ? 'ok' : '', textContent: p.id === state.host ? 'Anfitrión' : p.ready ? 'Listo' : 'Esperando' })) }))
      document.querySelectorAll('[data-cfg]').forEach((el) => { el.disabled = !host || (!!state.season && !finished(state.season) && el.dataset.cfg === 'track'); const v = state.config[el.dataset.cfg]; if (document.activeElement !== el) el.type === 'checkbox' ? (el.checked = v) : (el.value = v) })
      refresh()
      $('ready').textContent = host ? 'Largar carrera' : me.ready ? 'No estoy listo' : 'Estoy listo'; $('ready').disabled = host && !room.canStart()
      $('chat').querySelector('ol').replaceChildren(...room.chat.map((m) => node('li', {}, node('b', { textContent: m.name + ': ' }), m.text))); $('chat').querySelector('ol').scrollTop = 1e6
    },
  }
}
