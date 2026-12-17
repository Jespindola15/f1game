import '@fontsource/barlow/500.css'
import '@fontsource/barlow/600.css'
import '@fontsource/barlow-condensed/500.css'
import '@fontsource/barlow-condensed/600.css'
import '@fontsource/barlow-condensed/700.css'
import '@fontsource/barlow-condensed/700-italic.css'
import { compounds } from './physics.js'
import { teams } from './session.js'
import { outlinePath } from './outline.js'
import { THEMES } from './world/themes.js'
import { PROFILES, FIELDS, saveOptions } from './gfx/options.js'
export const $ = (id) => document.getElementById(id)
export const fmt = (t) => Math.floor(t / 60) + ':' + (Math.floor((t % 60) * 1000 + 1e-6) / 1000).toFixed(3).padStart(6, '0')
const text = (el, s) => { if (el.textContent !== s) el.textContent = s }
const node = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }

// ---------- Menú ----------
const prefs = ['assist', 'ghost', 'volume', 'motion', 'sensitivity', 'hudsize', 'laps', 'rivals', 'level', 'gridpos', 'damage', 'name', 'team']
export function createMenu({ venues, venue, outlines, onPanel, onPlay, onRace, onResume, onRestart, onQuit, gfx, onGraphics, onAgain, onMenu }) {
  const value = (k) => ($(k).type === 'checkbox' ? $(k).checked : $(k).value)
  teams.forEach((t, i) => $('team').add(new Option(t.name, i)))
  for (const k of prefs) { const v = localStorage.getItem('apex2.' + k); if (v != null && $(k)) $(k).type === 'checkbox' ? ($(k).checked = v === 'true') : ($(k).value = v) }
  let compound = localStorage.getItem('apex2.compound') || 'medium'
  const save = () => { for (const k of prefs) localStorage.setItem('apex2.' + k, value(k)); localStorage.setItem('apex2.compound', compound); hud(); pilot() }
  const hud = () => $('hud').style.setProperty('--s', $('hudsize').value / 100)
  const pilot = () => text($('pilot'), ($('name').value || 'Vos') + ', con neumático ' + compounds[compound].name.toLowerCase())
  graphics(gfx, onGraphics)
  for (const [id, c] of Object.entries(compounds)) {
    const i = node('i'); i.style.setProperty('--c', c.color)
    const input = node('input', { type: 'radio', name: 'compound', value: id, checked: id === compound })
    input.onchange = () => { compound = id; info(); save(); onPanel('compound') }
    $('compound').append(node('label', {}, input, i, c.name))
  }
  const info = () => text($('compoundinfo'), { soft: 'Agarra más y se gasta rápido. Ideal para una vuelta.', medium: 'Equilibrio entre ritmo y duración.', hard: 'Aguanta carreras largas, tarda en dar ritmo.' }[compound])
  info(); hud(); pilot()
  const colors = THEMES[venue.id].kerb; ['--k1', '--k2', '--k3'].forEach((k, i) => document.documentElement.style.setProperty(k, colors[i % colors.length]))
  text($('trackname'), venue.name); text($('trackinfo'), `${venue.country}, ${(venue.length / 1000).toFixed(3).replace('.', ',')} km${THEMES[venue.id].night ? ', carrera nocturna' : ''}`)
  for (const v of venues) {
    const b = node('button', { type: 'button' }); b.dataset.track = v.id; b.setAttribute('aria-pressed', v === venue)
    b.innerHTML = `<svg viewBox="0 0 430 215" aria-hidden="true"><path d="${outlines[v.id] || ''}"/></svg>`; { const f = node('img', { src: `/flags/${THEMES[v.id].flag}.svg`, alt: '', width: 20, height: 15 }); b.append(node('span', {}, f, v.name), node('small', { textContent: (v.length / 1000).toFixed(2).replace('.', ',') + ' km' + (THEMES[v.id].night ? ', noche' : '') })) }
    b.onclick = () => { if (v !== venue) { save(); location.assign('?track=' + v.id) } }
    $('venues').append(b); $('roomtrack').add(new Option(v.name, v.id))
  }
  let open = null
  function panel(id) {
    open = id === open ? null : id
    for (const s of ['tracks', 'race', 'rooms', 'garage', 'settings', 'keys']) $(s).hidden = s !== open
    document.querySelectorAll('[data-panel]').forEach((b) => b.setAttribute('aria-expanded', b.dataset.panel === open))
    onPanel(open)
  }
  document.querySelectorAll('[data-panel]').forEach((b) => (b.onclick = () => { save(); panel(b.dataset.panel) }))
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
    const list = [...document.querySelectorAll('#menu button, #menu input, #menu select, #results button')].filter((e) => e.offsetParent && !e.disabled), i = list.indexOf(document.activeElement)
    if (a) document.activeElement?.click?.()
    else if (b && open) panel(open)
    else list[(i + (down ? 1 : -1) + list.length) % list.length]?.focus()
  }
  return { panel, save, pad, get open() { return open }, get compound() { return compound }, value, num: (k) => Number(value(k)),
    paused(on) { $('home').hidden = on; $('paused').hidden = !on; $('where').hidden = on; if (open) panel(open) } }
}

// ---------- Gráficos ----------
// Casi todo se aplica en el momento. Lo que cambia la construcción del mundo pide recargar.
function graphics(gfx, apply) {
  const v = gfx.values, started = { ...v }, box = $('gfxfields'), picks = {}
  for (const name in PROFILES) $('profile').add(new Option(name, name))
  const show = () => {
    const extra = saveOptions(gfx.profile, v); $('profile').value = gfx.profile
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
const heat = (t) => (t < 72 ? '#5cb8ff' : t < 108 ? '#14c46b' : t < 122 ? '#ffd21f' : '#ff4b3e')
export function createHud(track) {
  const map = $('map').getContext('2d'), { at, d } = outlinePath(track.pts), line = new Path2D(d), leds = $('leds'), lights = [...$('lights').children], tyres = [...$('tyres').querySelectorAll('span')], sectors = [...$('sectors').children]
  for (let i = 0; i < 15; i++) leds.append(node('i'))
  const ledColor = (i) => (i < 5 ? '#14c46b' : i < 10 ? '#ff4b3e' : '#a259ff')
  let until = 0, lastTower = ''
  const damageColor = (x) => (x < 0.06 ? '#6f7c88' : x < 0.35 ? '#ffd21f' : x < 0.7 ? '#ff9233' : '#ff3b30')
  return {
    note(s, ms = 1700, flag = false) { text($('notice'), s); $('notice').classList.toggle('flag', flag); until = performance.now() + ms },
    lights(n, show) { $('lights').hidden = !show; lights.forEach((l, i) => l.classList.toggle('on', i < n)) },
    update(S, input, now, road, player) {
      const e = S.player, c = e.car, k = e.clock, race = S.mode === 'race'
      if (now > until) text($('notice'), '')
      $('speed').innerHTML = `<b>${c.u < -0.3 ? 'R' : c.gear}</b>${Math.abs(Math.round(c.u * 3.6))} <small>km/h</small>`
      const lit = Math.max(0, Math.round(((c.rpm - 8600) / 5200) * 15));[...leds.children].forEach((l, i) => (l.style.background = i < lit ? ledColor(i) : ''))
      $('ers').style.width = c.ers + '%'; $('ers').style.background = c.boost ? '#fff' : ''
      $('drs').classList.toggle('on', c.drs); $('gas').style.height = (input.gas || 0) * 100 + '%'; $('brake').style.height = (input.brake || 0) * 100 + '%'
      text($('lap'), race ? `Vuelta ${Math.min(S.laps, e.done + 1)} de ${S.laps}` : 'Vuelta ' + k.lap)
      text($('position'), race ? `P${e.pos} de ${S.entries.length}` : k.invalid ? 'No cuenta' : '')
      text($('time'), fmt(k.time)); $('time').classList.toggle('bad', k.invalid)
      const D = k.live ?? (k.best ? k.delta : null), bar = $('delta').firstChild
      text($('delta').lastChild, D == null ? '' : (D >= 0 ? '+' : '−') + Math.abs(D).toFixed(3))
      if (D != null) { const w = Math.min(50, Math.abs(D) * 40); bar.style.width = w + '%'; bar.style.left = D > 0 ? '50%' : 50 - w + '%'; bar.style.right = 'auto'; bar.style.background = D > 0 ? '#c22a22' : '#0c9a52' }
      const done = k.time < 8 && k.last ? k.lastSplits : k.splits
      sectors.forEach((el, i) => {
        const t = done[i] ? done[i] - (done[i - 1] || 0) : 0, b = k.bestSplits[i] ? k.bestSplits[i] - (k.bestSplits[i - 1] || 0) : 0
        text(el, t ? t.toFixed(2) : 'S' + (i + 1)); el.className = t ? (!b || t <= b + 1e-6 ? 'best' : t < b * 1.004 ? 'up' : 'down') : i === done.length ? 'now' : ''
      })
      text($('best'), k.best ? 'Mejor ' + fmt(k.best) : 'Sin mejor vuelta'); text($('lastlap'), k.last ? 'Última ' + fmt(k.last) : '')
      c.wheels.forEach((w, i) => { const h = `${Math.round(w.temp)}°<small>${Math.round(100 - w.wear * 100)} %</small>`; if (tyres[i].dataset.h !== h) { tyres[i].innerHTML = h; tyres[i].dataset.h = h; tyres[i].style.setProperty('--t', heat(w.temp)) } })
      $('dwl').style.fill = damageColor(c.damage.wl); $('dwr').style.fill = damageColor(c.damage.wr); for (let i = 0; i < 4; i++) { const w = $('dw' + i), x = c.damage['w' + i]; w.style.fill = damageColor(x); w.style.opacity = x >= 1 ? 0.15 : 1 } $('dtail').style.fill = damageColor(Math.max(c.damage.rear, c.damage.engine)); $('dleft').style.fill = damageColor(c.damage.left * 0.8); $('dright').style.fill = damageColor(c.damage.right * 0.8)
      // Autos al costado que no se ven en los espejos.
      let L = 0, R = 0
      for (const o of S.entries) { if (o === e || o.out) continue; let g = o.car.s - c.s; g -= Math.round(g / road.raw) * road.raw; const q = o.car.d - c.d; if (Math.abs(g) < 7 && Math.abs(q) < 5.5) q < 0 ? (L = 1) : (R = 1) }
      $('sideL').style.opacity = L; $('sideR').style.opacity = R
      map.clearRect(0, 0, 430, 215); map.lineJoin = 'round'; map.lineWidth = 9; map.strokeStyle = '#10161dcc'; map.stroke(line); map.lineWidth = 5; map.strokeStyle = '#fff'; map.stroke(line)
      const dot = (o, r, color) => { const p = road.sample(o.s, o.d), [x, y] = at(p.x, p.z); map.beginPath(); map.arc(x, y, r, 0, 7); map.fillStyle = color; map.fill(); map.lineWidth = 2; map.strokeStyle = '#10161d'; map.stroke() }
      for (const o of S.entries) if (o !== e && !o.out) dot(o.car, 6, teams[o.team % 10].colors[0])
      dot(c, 9, '#ffd21f')
    },
    tower(S) {
      const show = S.mode === 'race'; $('tower').hidden = !show
      if (!show) return
      const rows = S.order.filter((e) => !e.out).map((e, i) => [e.pos, e.name, i ? (e.finish ? 'Llegó' : '+' + e.gap.toFixed(1)) : e.finish ? 'Llegó' : 'Líder', teams[e.team % 10].colors[0], e.player]), key = JSON.stringify(rows)
      if (key === lastTower) return rows
      lastTower = key
      $('tower').replaceChildren(...rows.map(([p, n, g, c, me]) => { const i = node('i'); i.style.setProperty('--c', c); return node('li', { className: me ? 'me' : '' }, String(p), i, node('span', { textContent: n }), node('span', { textContent: g })) }))
      return rows
    },
  }
}
export function showResults(S, room) {
  const list = S.order.filter((e) => !e.out), first = list[0]?.finish, me = S.player
  text($('resulttitle'), me.pos === 1 ? 'Ganaste la carrera' : `Terminaste ${me.pos}.º`)
  $('results').querySelector('tbody').replaceChildren(...list.map((e) => node('tr', { className: e.player ? 'me' : '' }, ...[e.pos, e.name, e.finish ? (e.pos === 1 || !first ? fmt(e.finish) : '+' + (e.finish - first).toFixed(3)) + (e.penalty ? ` (+${e.penalty} s)` : '') : 'En pista', e.clock.best ? fmt(e.clock.best) : ''].map((v) => node('td', { textContent: v })))))
  $('again').textContent = room ? 'Volver a la sala' : 'Correr otra vez'; $('results').hidden = false
}

// ---------- Salas ----------
export function lobbyView({ onCreate, onJoin, onReady, onLeave, onConfig, onChat, online }) {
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
      $('roomlist').replaceChildren(...(list.length ? list.map((r) => { const b = node('button', { textContent: r.phase === 'lobby' ? 'Entrar' : 'En carrera', disabled: r.phase !== 'lobby' }); b.onclick = () => onJoin(r.code); return node('li', {}, node('span', { textContent: `${r.name}: ${names[r.track] || r.track}, ${r.laps} vueltas, ${r.players} de ${r.max}` }), b) }) : [node('li', { textContent: 'No hay salas abiertas. Creá una y compartí el código.' })]))
    },
    show(room) {
      $('browse').hidden = !!room; $('lobby').hidden = !room
      if (!room) return
      const { state } = room, host = room.isHost(), me = room.me()
      text($('lobbyname'), state.config.name); text($('copycode'), state.code)
      $('players').replaceChildren(...state.players.map((p) => { const i = node('i'); i.style.setProperty('--c', teams[p.team].colors[0]); return node('li', {}, i, node('span', {}, p.name + ' ', node('small', { textContent: teams[p.team].name })), node('small', { className: p.ready || p.id === state.host ? 'ok' : '', textContent: p.id === state.host ? 'Anfitrión' : p.ready ? 'Listo' : 'Esperando' })) }))
      document.querySelectorAll('[data-cfg]').forEach((el) => { el.disabled = !host; const v = state.config[el.dataset.cfg]; if (document.activeElement !== el) el.type === 'checkbox' ? (el.checked = v) : (el.value = v) })
      $('ready').textContent = host ? 'Largar carrera' : me.ready ? 'No estoy listo' : 'Estoy listo'; $('ready').disabled = host && !room.canStart()
      $('chat').querySelector('ol').replaceChildren(...room.chat.map((m) => node('li', {}, node('b', { textContent: m.name + ': ' }), m.text))); $('chat').querySelector('ol').scrollTop = 1e6
    },
  }
}
