import * as T from 'three'
import { venues, roadOf, SEASON_ORDER } from './calendar.js'
import { loadModels } from './models.js'
import { step, dt, copy, vehicle } from './physics.js'
import { clamp } from './track.js'
import { world } from './world.js'
import { createCar } from './car.js'
import { createRivals, createGhost } from './rivals.js'
import { createEffects } from './effects.js'
import { loadOptions } from './gfx/options.js'
import { createPipeline } from './gfx/pipeline.js'
import { finishCar, occlude } from './gfx/finish.js'
import { moodOf, MOODS } from './gfx/atmosphere.js'
import { THEMES } from './world/themes.js'
import { createDebris, createWreckage } from './debris.js'
import { createAssets } from './world/assets.js'
import { dressWorld } from './world/dress.js'
import { createSession, teams } from './session.js'
import { driver, racingLine } from './ai.js'
import { createTransport } from './net/transport.js'
import { createRoom, browseRooms } from './net/room.js'
import { linkRace } from './net/sync.js'
import { createRecords } from './net/records.js'
import { audio } from './sound/audio.js'
import { createEngineer } from './engineer.js'
import { createRadio } from './radio.js'
import { createHaptics } from './haptics.js'
import { createTape, cameraSpots, pickSpot } from './replay.js'
import { createPodium } from './podium.js'
import { vec } from './art.js'
import { loadSurround, createSurround } from './world/surround.js'
import { careerView, reportView } from './careerui.js'
import { startCareer, closeRace, upgrade, sign, perf, paces, loadCareer, saveCareer } from './career.js'
import { $, fmt, createMenu, createHud, showResults, showQuali, seasonView, lobbyView, recordsView } from './ui.js'
import { loadDetails } from './gfx/ground.js'
import { createArms } from './driver.js'
import { BODIES } from './bodies.js'
import { waterUniforms } from './gfx/water.js'
import { createGuide } from './gfx/guide.js'
import { createClimate } from './gfx/climate.js'
import { MOVER } from './gfx/layers.js'
import { POINTS, fullLaps } from './rules.js'
import { createSeason, scoreRace, loadSeason, saveSeason, createQuali, finished, standings, cleanRounds } from './season.js'
import { rivalName, levels, seats } from './session.js'
import outlines from './outlines.json'

const query = new URLSearchParams(location.search), venue = venues.find((v) => v.id === query.get('track')) || venues[0]
const record = 'apex2.' + (venue.file ? (venue.id === 'monaco' ? 'monaco.b' : venue.id) : '2001'), names = Object.fromEntries(venues.map((v) => [v.id, v.name]))
const frame = () => new Promise((r) => requestAnimationFrame(r)), gfx = loadOptions(), quality = gfx.values.vegetation, sky = moodOf(THEMES[venue.id])
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }
document.title = 'APEX: ' + venue.name

let road, scene, renderer, pipe, cam, car, scenery, dressing, rivals, ghost, effects, wreckage, sound, menu, hud, S, lap = null
let climate, season = loadSeason(), event_ = null, pole = null, scored = false, safetyCar = null, worn = '', seasonPanel, career = loadCareer(), careerPanel, grid_ = 0
let raced = 0, rescale = false, playing = false, acc = 0, prev = 0, stats = false, camIndex = 0, crowd = 0, ready = false, shown = false
const keys = new Set(), pads = [], input = {}, visual = {}, offset = vec(), target = vec()
const views = [
  ['T-CAM', 0, 1.245, 0.032, 70, 0.258], ['COCKPIT', 0, 0.822, -0.29, 68, 0.075], ['HALO', 0, 1.1, -0.54, 79, 0.119],
  ['CHASE', 0, 2.28, 5.75, 60, 0.191], ['EXTERIOR', 0.89, 0.68, 4.23, 74, 0.074],
]
const isReady = () => ready && $('loading').hidden

// ---------- Salas ----------
const saved = (() => { try { return JSON.parse(sessionStorage.getItem('apex.room')) } catch { return null } })()
const transport = createTransport(sessionStorage)
let room = null, link = null, startAt = 0, browser = null, lobby
const keep = () => room && sessionStorage.setItem('apex.room', JSON.stringify(room.state))
const identity = () => ({ name: transport.online && /^vos$/i.test(menu.value('name').trim()) ? 'Piloto ' + transport.id.slice(0, 3).toUpperCase() : menu.value('name'), team: menu.num('team'), compound: menu.compound })
function attach(r) {
  room = r; heartbeat(true); browser?.stop(); browser = null; lobby.error(); keep()
  r.on((type, data) => {
    if (type === 'state') { keep(); lobby.show(r); if (S.quali?.room === r) { for (const p of r.state.players) if (p.qt != null) S.quali.mark(p.id, p.qt, 1, true) } }
    if (type === 'chat') lobby.show(r)
    if (type === 'phase' && data === 'loading') prepare()
    if (type === 'phase' && data === 'lobby') { finishRace(); openLobby() }
    if (type === 'host' && ((S.quali?.room === r && !S.quali.over) || (S.mode === 'race' && link))) S.takeover()
    if (type === 'go') {
      if (data.quali) return roomQualify(data)
      // Antes de la carrera queda a la vista la parrilla que dejó la clasificación.
      const wait = data.at - transport.now() - 1600; if (wait < 100) return begin(data)
      showGrid(data.order); setTimeout(() => { if (room === r && r.state.phase === 'race') begin(data) }, wait)
    }
    if (type === 'refused' || type === 'kicked') { leave(); lobby.error(data || 'Saliste de la sala') }
    if (type === 'left' && playing) hud.note(data.name + ' salió de la sala')
    if (type === 'finish') { const e = S.entries.find((x) => x.id === data.from); if (e) { if (data.dnf) e.told = e.retired = e.car.out = true; else { e.told = true; e.finish = data.time; e.done = S.laps; if (data.dsq) e.dsq = String(data.dsq).slice(0, 60) } } }
  })
  lobby.show(r)
}
function prepare() {
  keep()
  if (room.state.config.track !== venue.id) return location.assign('?track=' + room.state.config.track + (query.has('test') ? '&test=1' : ''))
  if (!ready) return
  room.patch({ loaded: true })
}
const roll = (n) => { let a = n >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
// Clasificación de la sala: todos en la misma pista. Cada uno simula su auto y el anfitrión, la IA.
function roomQualify({ at, seed }) {
  const { config, players } = room.state, mine = room.me().id, team = seats(players, config.rivals)
  const field = [...players.map((p) => ({ id: p.id, name: p.name, team: p.team, skill: 1, guest: p.id !== mine })), ...team.map((t, i) => ({ id: 'ai' + i, name: rivalName(i), team: t, skill: (levels[config.level] ?? 0.955) * (1 - 0.0022 * i) }))]
  const quali = createQuali({ field, me: mine, road, random: roll(seed), single: true }); quali.room = room
  setSession({ mode: 'quali', quali, weather: config.weather, seed, damage: config.damage, simulateAI: room.isHost(), pitAssist: menu.value('pitassist') })
  S.t = (transport.now() - at) / 1000; startAt = at; link = linkRace(room, S, transport)
  room.grid = () => (quali.over ? quali.order : null); drive(); hud.note('Clasificación: dos intentos', 3000, true)
}
// Mientras los demás siguen en pista: tiempos en vivo y la cámara detrás de otro auto.
function qualiWait() {
  const Q = S.quali; if (!Q || Q.phase !== 'run') return
  const left = Q.waiting(), mine = Q.board().findIndex((r) => r.me) + 1
  showQuali(Q, Q.board(), Q.part < 3 ? Q.limit() : 99, room ? null : [rush ? 'Adelantando…' : 'Adelantar', () => { rush = true; qualiWait() }])
  $('resulttitle').textContent = `Vas ${mine}.º` + (left ? `. ${left === 1 ? 'Falta' : 'Faltan'} ${left} en pista` : ''); $('results').classList.add('aside')
}
function showGrid(order) {
  const Q = S.quali; if (!Q) return
  if (Q.phase === 'run') { for (const r of Q.board()) if (!r.done) Q.mark(r.id, r.time, r.laps, true); Q.finish(); S.events.length = 0 }
  if (Array.isArray(order)) Q.order = order.map(String); stopDriving(); waiting = true
  showQuali(Q, Q.results.slice().sort((a, b) => Q.order.indexOf(a.id) - Q.order.indexOf(b.id)), 99, null); $('resulttitle').textContent += '. La carrera larga enseguida'; $('results').classList.add('aside')
}
// Guarda el auto y pasa a esperar a los demás.
function leaveTrack() {
  if (!S.quali || S.quali.phase !== 'run') return
  if (!S.quali.leave()) return hud.note('Primero completá una vuelta', 3500); menu.paused(false)
}
function begin({ at, seed, order: grid }) {
  const { config, players } = room.state, me = players.findIndex((p) => p.id === room.me().id)
  const s = room.state.season, order = Array.isArray(grid) ? grid.map(String).slice(0, 24) : null
  setSession({ mode: 'race', laps: config.laps, rivals: config.rivals, level: config.level, damage: config.damage, humans: players, me, simulateAI: room.isHost(), seed, start: Math.ceil(config.rivals / 2), compound: menu.compound, weather: config.weather, order, pitAssist: menu.value('pitassist') })
  // Todos empiezan la cuenta en el mismo instante del reloj compartido.
  S.t = (transport.now() - at) / 1000
  startAt = at; link = linkRace(room, S, transport); drive()
}
// El navegador frena los cuadros de una pestaña oculta. Un reloj aparte mantiene viva la sala
// (y la carrera) mientras, por ejemplo, se pasa el código por chat.
let metronome = null
function heartbeat(on) {
  if (!on) { metronome?.terminate(); metronome = null; return }
  if (metronome) return
  metronome = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' })))
  metronome.onmessage = () => {
    // Chrome también frena los cuadros de una ventana tapada por otra, sin marcarla como oculta.
    if (!document.hidden && performance.now() - prev < 400) return
    room?.update(); if (!playing && !waiting) return
    const now = performance.now(), gap = Math.min(0.25, (now - prev) / 1000); prev = now; keys.clear(); playing ? simulate(gap) : idle(gap)
  }
}
async function connect() {
  if (transport.online) lobby.error('Conectando…')
  try { await transport.sync(); lobby.error(); return !room } catch (e) { lobby.error(e.message); return false }
}
transport.onfail = (channel, why) => { if (room?.code !== channel) return; const racing = playing || S.mode === 'race'; leave(); if (racing) finishRace(); openLobby(); lobby.error(why) }
function leave() { heartbeat(false); room?.leave(); room = null; sessionStorage.removeItem('apex.room'); lobby.show(null); browse() }
function browse() {
  if (room) return
  if (browser) return browser.ask()
  transport.sync().then(() => { if (!room && !browser) browser = browseRooms(transport, (l) => lobby.rooms(l, names)) }).catch((e) => lobby.error(e.message))
}
function openLobby() { if (menu.open !== 'rooms') menu.panel('rooms') }
const lobbyActions = {
  onCreate: async (name) => (await connect()) && attach(createRoom(transport, { host: true, config: { name, track: venue.id, laps: menu.num('laps'), rivals: Math.min(14, menu.num('rivals')), level: menu.value('level'), damage: menu.value('damage'), weather: menu.value('weather'), quali: menu.value('quali') }, player: identity() })),
  onJoin: async (code) => { if (String(code).trim().length !== 5) return lobby.error('El código tiene 5 letras o números.'); if (!(await connect())) return; attach(createRoom(transport, { code, player: identity() })); const r = room; setTimeout(() => { if (room === r && !r.state.players.length) { leave(); lobby.error('No encontramos esa sala. Revisá el código y que el anfitrión siga conectado.') } }, transport.online ? 7000 : 3500) },
  onReady: () => (room.isHost() ? room.start() : room.patch({ ready: !room.me().ready })),
  onLeave: () => leave(), onConfig: (c) => room.configure(c, official), onSeason: (list) => { const rounds = cleanRounds(list, official); if (!rounds.length) return room.season(null); room.season(createSeason({ rounds, laps: 0, level: room.state.config.level })); room.configure({ track: rounds[0] }, official) }, onChat: (t) => room.say(t),
}

// ---------- Sesión ----------
function setSession(options) {
  radio?.clear()
  S = createSession(road, { venue, name: menu.value('name').trim() || 'Vos', team: menu.num('team'), setup: menu.setup, ...options }); pole = options.order?.[0] || null; grid_ = S.mode === 'race' ? S.order.indexOf(S.player) + 1 : 0; dressing.entries = S.entries; repaint(); scored = false; raced = room?.state.season?.races.length || 0; tape = S.mode === 'race' ? createTape(S) : null; $('nextstep').hidden = true
  const k = S.player.clock
  k.best = Number(localStorage.getItem(record + '.best')) || 0; k.bestSplits = read(record + '.splits') || []
  lap = []; shown = waiting = rush = false; watched = null; acc = 0; $('results').classList.remove('aside'); link?.stop(); link = null
  $('results').hidden = true; ghost?.hide(); wreckage?.reset(); if (car.shed) car.shed.length = 0; hud.lights(0, S.mode === 'race')
}
const ayudas = () => ({ full: { assist: true, tc: 2, abs: 2, stab: 1 }, mid: { assist: true, tc: 1, abs: 1, stab: 0.5 }, none: { assist: false, tc: 0, abs: 0, stab: 0 } })[menu.value('aids')]
const trial = () => setSession({ mode: 'trial', compound: menu.compound, damage: menu.value('damage'), weather: 'dry', pitAssist: menu.value('pitassist') })
const people = () => [{ id: 'me', name: menu.value('name').trim() || 'Vos', team: event_?.career ? career.team : menu.num('team') }]
// En una fecha del modo carrera mandan el equipo del contrato y el desarrollo de su auto.
const job = () => !!event_?.career && !!career && S?.mode !== 'trial'
const works = () => (event_?.career ? { team: career.team, car: perf(career), paces: paces(career) } : {})
// Parámetros de la próxima carrera: los del panel o los del campeonato en curso.
function plan() {
  const n = clamp(menu.num('rivals') || 9, 1, 21), pos = menu.value('gridpos')
  return { laps: clamp(menu.num('laps') || 3, 1, 78), rivals: n, level: menu.value('level'), damage: menu.value('damage'), rules: menu.value('rules'), safety: menu.value('safety'), weather: menu.value('weather'), start: pos === 'mid' ? Math.ceil(n / 2) : pos === 'last' ? n : 0, seed: 1 + Math.floor(Math.random() * 1e6) }
}
function race() { event_ = plan(); if (menu.value('quali')) return qualify(); launch() }
function launch(order = null) { setSession({ mode: 'race', ...event_, ...works(), order, compound: menu.compound, pitAssist: menu.value('pitassist') }); drive() }
function qualify() {
  const me = people(), team = seats(me, event_.rivals), pace = event_.career ? paces(career) : null, field = [{ ...me[0], skill: 1 }, ...team.map((t, i) => ({ id: 'ai' + i, name: rivalName(i), team: t, skill: pace?.[i] ?? (levels[event_.level] ?? 0.955) * (1 - 0.0022 * i) }))]
  hud.note('Calculando el ritmo de la pista'); const quali = createQuali({ field, me: 'me', road })
  qualiStart(quali)
}
// Cada parte arranca con los que siguen, en la calle de boxes y con el mismo clima que venía.
function qualiStart(quali, carry = null) {
  setSession({ mode: 'quali', quali, carry, ...(event_.career ? { team: career.team, car: perf(career) } : {}), weather: event_.weather, seed: event_.seed + 7, damage: event_.damage, pitAssist: menu.value('pitassist') }); drive(); hud.note(quali.label() + ': dos intentos', 3000, true)
}
function qualiPart(e) {
  stopDriving(); rush = false; const Q = S.quali
  if (Q.room && room) { room.patch({ qt: Q.times[room.me().id] || 0 }); waiting = true; showQuali(Q, e.board, 99, null); $('resulttitle').textContent += '. Se arma la parrilla'; $('results').classList.add('aside'); return }
  waiting = true; const go = () => { $('results').hidden = true; if (Q.over) return launch(Q.order); Q.next(); qualiStart(Q, { sky: S.sky, t: S.t }) }
  $('results').classList.add('aside'); showQuali(Q, e.board, e.keep, [Q.over ? 'Ir a la parrilla' : `Seguir a Q${Q.part + 1}`, go])
}
// ---------- Campeonato ----------
const official = SEASON_ORDER
function newSeason({ rounds, part, level }) {
  const list = cleanRounds(rounds, official); if (!list.length) return
  season = createSeason({ rounds: list, laps: part, level, weather: 'dynamic' }); saveSeason(season); seasonPanel(season)
}
function goSeason() { go(season, false) }
function goCareer() { if (career && !career.offers) go(career.season, true) }
function go(cup, mine) {
  if (!cup || finished(cup)) return
  const id = cup.rounds[cup.at]; if (id !== venue.id) { menu.save(); sessionStorage.setItem('apex.go', mine ? 'career' : '1'); return location.assign('?track=' + id + (query.has('test') ? '&test=1' : '')) }
  event_ = { laps: Math.max(3, Math.round(fullLaps(venue.id, road.raw) * cup.laps)), rivals: cup.rivals, level: cup.level, damage: true, rules: true, safety: true, weather: cup.weather, start: 10, seed: 1 + Math.floor(Math.random() * 1e6), season: true, career: mine }
  cup.quali ? qualify() : launch()
}
const cup = () => (event_?.career ? career?.season : season)
const keepCup = () => { if (event_.career) { saveCareer(career); careerPanel(career) } else { saveSeason(season); seasonPanel(season) } }
// Reparte los puntos cuando ya se conoce la clasificación completa.
function settle() {
  if (scored || S.mode !== 'race') return null
  const online = room?.state.season, list = S.order.filter((e) => !e.out || e.finish).map((e) => ({ id: e.id, name: e.name, team: e.team, human: e.human, dnf: !!e.retired && !e.finish, dsq: !!e.dsq }))
  if (event_?.season && cup() && !room) { if (!S.resolve(1500)) return null; scored = true; const fresh = S.order.filter((e) => !e.out || e.finish).map((e) => ({ id: e.id, name: e.name, team: e.team, human: e.human, dnf: !!e.retired && !e.finish, dsq: !!e.dsq })); scoreRace(cup(), fresh, { pole }); if (event_.career) closeRace(career, fresh, { grid: grid_, pens: S.player.penalty || 0 }); keepCup() }
  else if (online && room.isHost()) { // Espera el aviso de cada piloto conectado para no repartir puntos con tiempos estimados.
    const here = new Set(room.state.players.map((p) => p.id)); if (!S.over() || S.entries.some((e) => e.human && e.remote && here.has(e.id) && !e.told && !e.retired)) return null; scored = true; const next = structuredClone(online); scoreRace(next, list, { pole }); room.season(next) }
}
function outcome() {
  settle(); const s = room ? room.state.season : event_?.season ? cup() : null, last = s?.races.at(-1), points = last && (scored || (room && s.races.length > raced)) ? Object.fromEntries(last.rows) : !s && event_?.rules !== false ? Object.fromEntries(S.order.slice(0, 10).map((e, i) => [e.id, !e.retired && !e.dsq ? POINTS[i] : 0])) : null
  const next = s && !room && scored ? event_.career ? [finished(s) ? 'Ver las ofertas' : 'Seguir la carrera', () => { finishRace(); if (menu.open !== 'career') menu.panel('career') }] : [finished(s) ? 'Ver el campeonato' : 'Siguiente fecha', () => { if (finished(s)) { finishRace(); menu.panel('season') } else goSeason() }] : null
  showResults(S, { room, season: s && (scored || room) ? s : null, points, me: room ? room.me().id : 'me', next, extra: event_?.career && !room && scored && career.report ? reportView(career.report) : [] }); const free = !room || !room.isHost() || S.over(); $('replay').hidden = !free || !tape || tape.length < 60; $('podiumgo').hidden = !free || S.order.slice(0, 3).filter((e) => e.finish && !e.dsq).length < 3
}
function stopDriving() { playing = false; setTimeout(() => !playing && sound?.stop(), 2600); $('hud').hidden = true; $('menu').hidden = true }
function drive() {
  playing = true; keys.clear(); acc = 0; prev = performance.now()
  $('menu').hidden = true; $('hud').hidden = false
  sound ??= audio(); sound.start(); hud.note(views[camIndex][0])
}
function pause() {
  if (!playing) return
  // En una sala los demás siguen: el auto frena solo y la pista no se detiene.
  playing = false; waiting = !!room; $('restart').textContent = S.quali ? 'Dejar el auto y esperar' : 'Reiniciar'; $('restart').disabled = !!S.quali && !S.quali.canLeave(); sound?.stop(); radio.clear(); haptics(padNow, S.player.car, input, false); $('menu').hidden = false; $('hud').hidden = true; menu.paused(true); $('resume').focus()
}
function resume() { waiting = false; if (S.mode === 'race' || S.player.clock.time || S.player.car.u) menu.paused(false); drive() }
function finishRace() { playing = waiting = false; sound?.stop(); $('hud').hidden = true; $('menu').hidden = false; $('results').hidden = true; menu.paused(false); link?.stop(); link = null; trial() }
function restart() { if (S.quali) { resume(); return leaveTrack() } menu.paused(false); if (room) return resume(); if (S.mode === 'race') return event_ ? launch() : race(); S.reset(); lap = []; drive(); hud.note('Vuelta reiniciada') }
function again() { if (event_?.season && !room) return event_.career ? goCareer() : goSeason(); if (room) { if (room.isHost()) { room.lobby(); const s = room.state.season; if (s && !finished(s)) room.configure({ track: s.rounds[s.at] }, official) } else { finishRace(); openLobby() } } else race() }
function quit() { if (room) leave(); finishRace() }
function recover() { if (S.player.dead || S.player.pit) return; if (S.quali) { if (car.shed) car.shed.length = 0; S.recover(); return hud.note('De vuelta en pista: la vuelta no cuenta') } if (car.shed) car.shed.length = 0; if (S.mode === 'race') { S.recover(); hud.note('De vuelta en pista: 5 s de penalización') } else { S.reset(); lap = []; hud.note('Vuelta reiniciada') } }

// ---------- Entrada ----------
const typing = (e) => /INPUT|SELECT|TEXTAREA/.test(e.target?.tagName)
addEventListener('keydown', (e) => {
  if (show && (e.code === 'Escape' || (e.code === 'Space' && show.stage))) { e.preventDefault(); return backStage() }
  if (show && !show.stage && tapeKeys[e.code] && e.target.tagName !== 'INPUT') { e.preventDefault(); return tapeKeys[e.code]() }
  if (e.repeat || !isReady() || typing(e)) return
  keys.add(e.code); if (playing) sound?.start()
  if (!playing && waiting && e.code === 'KeyC' && S.quali) { const on = S.entries.filter((x) => !x.player && !x.out && !x.retired && !x.car.out); watched = on[(on.indexOf(watched) + 1) % on.length] || null }
  if (e.code === 'Escape') { if (playing) pause(); else if (!$('paused').hidden) resume() }
  if (!playing) return
  if (e.code === 'KeyC') change()
  if (e.code === 'KeyR') recover()
  if (e.code === 'KeyP') callBox()
  if (e.code === 'KeyT') pickTyre(1)
  if (e.code === 'KeyL') limiter = !limiter
  if (/^Digit[1-5]$/.test(e.code)) pickTyre(['soft', 'medium', 'hard', 'inter', 'wet'][e.code.slice(-1) - 1])
  if (/^Arrow|Space/.test(e.code)) e.preventDefault()
  if (e.code === 'F2') { e.preventDefault(); stats = !stats; $('debug').hidden = !stats; pipe.profile(stats) }
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => { keys.clear(); if (playing && !room) pause() })
addEventListener('pagehide', () => { keep(); transport.close() })
function change() { camIndex = (camIndex + 1) % views.length; hud.note(views[camIndex][0]) }
let armed = false, limiter = false, flat = false
function callBox() { if (S.mode === 'quali') return leaveTrack(); if (S.player.pit) return; hud.note(S.callBox() ? `Boxes en esta vuelta: entrada por la ${road.pit.side > 0 ? 'derecha' : 'izquierda'}` : 'Parada cancelada') }
function pickTyre(k) { if (S.mode !== 'quali') S.pickTyre(k) }
function controls() {
  const pad = (padNow = Array.from(navigator.getGamepads?.() || []).find(Boolean)), button = (i) => pad?.buttons[i]?.value || 0
  const edge = (i) => { const on = button(i) > 0.5, hit = on && !pads[i]; pads[i] = on; return hit }
  if (edge(9) && ready) playing ? pause() : !$('paused').hidden && resume()
  if (!playing) return menu.pad(pad)
  if (edge(3)) change()
  if (edge(12)) callBox(); if (edge(13)) limiter = !limiter; if (edge(14)) pickTyre(-1); if (edge(15)) pickTyre(1)
  if (edge(2)) recover()
  const axis = pad?.axes[0] || 0, key = (...c) => Number(c.some((k) => keys.has(k)))
  input.turn = clamp(((key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft') || Math.sign(axis) * Math.max(0, (Math.abs(axis) - 0.085) / 0.915) ** 1.45) * menu.num('sensitivity')) / 100, -1, 1)
  input.gas = key('KeyW', 'ArrowUp') || button(7); input.brake = key('KeyS', 'ArrowDown', 'Space') || button(6)
  input.ers = key('ShiftLeft', 'ShiftRight') || button(0); const aid = ayudas(); Object.assign(input, aid); input.limiter = limiter
  // Con ayudas los alerones se aplanan solos en las zonas de recta; sin ayudas, con el botón.
  input.drs = aid.assist ? (input.gas > 0.6 && road.zone(S.player.car.s) ? 1 : 0) : key('KeyE') || button(5); input.back = key('KeyB') || button(4)
  // Marcha atrás: soltar el freno una vez detenido y volver a pisarlo.
  if (!input.brake) armed = S.player.car.u < 0.8
  input.reverse = armed && input.brake > 0.2
}

// ---------- Cuadro ----------
// El auto toma la carrocería y los colores de la escudería elegida.
let shelf = null
const repaint = () => car && shelf && car.dress((room || job()) && S ? S.player.team : menu?.num('team') || 0, menu?.value('body'), shelf)
let dx = 0, dy = 0, shake = 0, orbit = 0, gaze = 0
const spots = { garage: [-4.6, 1.25, -5.6, 0, 0.36, -0.25, 37], tyre: [-2.7, 0.62, -3.3, -0.75, 0.36, -1.72, 30], null: [4.3, 1.35, -6.4, 0.2, 0.42, 0.2, 35] }
let closeup = 0
const focus = { p: vec(4.3, 1.35, -6.4), t: vec(0.2, 0.42, 0.2), f: 35 }
function place(alpha, elapsed, now) {
  const e = S.player, c = e.car, o = e.old, mix = (f) => o[f] + (c[f] - o[f]) * alpha
  Object.assign(visual, c); for (const k of ['s', 'd', 'e', 'steer', 'ax', 'ay']) visual[k] = mix(k)
  visual.wheels = c.wheels.map((w, i) => { const q = o.wheels[i], m = (k) => q[k] + (w[k] - q[k]) * alpha; return { ...w, spin: m('spin'), angle: m('angle'), travel: m('travel') } })
  const p = road.sample(visual.s, visual.d), root = car.root
  root.position.set(p.x, p.y + 0.009 + (c.jack || 0) * 0.1, p.z); root.rotation.set(Math.atan(p.grade), -p.h - visual.e, Math.atan(p.bank), 'YXZ')
  $('hud').classList.toggle('cabina', camIndex === 1)
  if (worn !== c.compound) { worn = c.compound; car.setCompound(worn) }
  car.view(playing && camIndex > 0 && camIndex < 3 && !input.back); car.animate(visual); crowd = scenery.tick(root.position, now, visual.s)
  if (show) { cam.clearViewOffset(); tapeCam(elapsed, now); return cam.updateProjectionMatrix() }
  const seen = !playing && waiting && S.player.retired && follow()
  if (seen) {
    const a = seen.old, b = seen.car, m = (f) => a[f] + (b[f] - a[f]) * alpha, q = road.sample(m('s'), m('d')), h = q.h + m('e') * 0.6; cam.clearViewOffset()
    offset.set(q.x - Math.sin(h) * 7.4, q.y + 2.5, q.z + Math.cos(h) * 7.4)
    // Al cambiar de auto salta; siguiendo al mismo, acompaña con suavidad.
    if (cam.position.distanceTo(offset) > 25) cam.position.copy(offset); else cam.position.lerp(offset, 1 - Math.exp(-12 * elapsed))
    cam.lookAt(q.x + Math.sin(h) * 5, q.y + 0.75, q.z - Math.cos(h) * 5); cam.fov = 58
    if (innerWidth > 760) cam.setViewOffset(innerWidth, innerHeight, 250, 0, innerWidth, innerHeight)
  } else if (!playing) {
    const near = menu?.open === 'garage' && now < closeup, [x, y, z, a, b, g, lens] = spots[near ? 'tyre' : menu?.open] || spots.null, k = elapsed ? 1 - Math.exp(-4 * elapsed) : 1
    // El panel blanco ocupa la izquierda: la escena se corre para dejar el auto a la vista.
    const left = $('menu').hidden || innerWidth < 760 ? 0 : menu?.width || 0
    // Si queda poco lugar, la lente se abre para que el auto entre completo.
    const room_ = (innerWidth - left) / innerHeight, f = near ? lens : T.MathUtils.radToDeg(2 * Math.atan(Math.tan(T.MathUtils.degToRad(lens / 2)) * clamp(1.72 / room_, 1, 2.6)))
    cam.setViewOffset(innerWidth, innerHeight, -left / 2, 0, innerWidth, innerHeight)
    focus.p.lerp(offset.set(x, y, z), k); focus.t.lerp(offset.set(a, b, g), k); focus.f += (f - focus.f) * k; orbit = Math.sin(now * 0.00017) * 0.1
    cam.position.copy(root.localToWorld(offset.copy(focus.p).applyAxisAngle(T.Object3D.DEFAULT_UP, orbit))); cam.lookAt(root.localToWorld(target.copy(focus.t))); cam.fov = focus.f
  } else {
    cam.clearViewOffset()
    const tv = camIndex === 0 && BODIES[car.body].tv, [, x, y, z, fov, pitch] = tv ? ['', 0, tv[0], tv[1], views[0][4], tv[2]] : views[camIndex], motion = menu.num('motion') / 100
    dx += (c.ay - dx) * (1 - Math.exp(-7 * elapsed)); dy += (c.ax - dy) * (1 - Math.exp(-9 * elapsed))
    shake += (c.wheels.reduce((sum, w) => sum + w.travel, 0) * 0.25 - shake) * (1 - Math.exp(-18 * elapsed))
    const jolt = c.impact * motion
    offset.set(x - dx * 0.0018 * motion + jolt * 0.03 * Math.sin(now * 0.11), y + motion * (shake + c.impact * 0.02 * Math.sin(now * 0.077)), (input.back ? -z * 0.6 - 1 : z) + dy * 0.0035 * motion)
    cam.position.copy(root.localToWorld(offset)); cam.quaternion.copy(root.quaternion)
    // En cabina la cabeza busca la curva que viene, como hace un piloto.
    const turn = road.sample(visual.s + 10 + Math.max(0, c.u) * 0.55).k, seek = camIndex === 1 && !input.back ? clamp(Math.atan(turn * 13), -0.24, 0.24) * motion : 0
    gaze += (seek - gaze) * (1 - Math.exp(-3.2 * elapsed)); cam.rotateY(-gaze)
    if (input.back) cam.rotateY(Math.PI)
    cam.rotateY(-c.r * 0.083 * motion); cam.rotateX(-pitch + dy * 0.0017 * motion); cam.rotateZ(dx * 0.0011 * motion + jolt * 0.02 * Math.sin(now * 0.09))
    cam.fov = fov + Math.min(7, Math.abs(c.u) * 0.074) * motion
  }
  cam.updateProjectionMatrix()
}
// Agua en el lente de la cámara de TV o en el visor. Seguir de cerca a otro auto la multiplica.
let lensWet = 0
const LENS = [0.85, 0.5, 0.7, 0.3, 0.55]
function soak(elapsed) {
  const c = S.player.car, sky = S.sky; let trail = 0
  if (playing && sky.wet > 0.1) for (const o of S.entries) { if (o.player || o.out || o.car.out) continue; let g = o.car.s - c.s; g -= Math.round(g / road.raw) * road.raw; if (g > 3 && g < 60 && Math.abs(o.car.d - c.d) < 3.2) trail = Math.max(trail, (1 - g / 60) * Math.min(1, o.car.u / 55) * Math.min(1, sky.wet * 1.4)) }
  const want = playing && !S.player.pit ? Math.min(1, sky.rain * 0.8 + trail * 0.7) * LENS[camIndex] : 0
  lensWet += (want - lensWet) * (1 - Math.exp(-(want > lensWet ? 1.1 : 0.35) * elapsed)); if (!playing) lensWet = 0
  const W = waterUniforms; pipe.post.glass(lensWet, W.wetTime.value, W.wetFlow.value, W.wetWind.value)
}
// ---------- Repetición y podio ----------
// La grabación sigue unos segundos después de la bandera a cuadros y ahí se cierra.
let tape = null, show = null, spots_ = null
function film() { if (!tape || tape.done) return; tape.tick(); const p = S.player; if ((p.finish && S.t > S.start + p.finish + 9) || (p.retired && S.t > (p.dead || 0) + 14)) tape.done = true }
const CAMS = ['Cámara de TV', 'Persecución', 'A bordo', 'Helicóptero'], RATES = [1, 0.5, 0.25, 2, 4]
function leaveStage() { // Guarda cómo estaban los autos y apaga lo que corría.
  const was = { playing, waiting, cars: S.entries.map((e) => { const a = vehicle(), b = vehicle(); copy(a, e.car); copy(b, e.old); return [a, b, e.car.out] }), sky: { rain: S.sky.rain, wet: S.sky.wet, cloud: S.sky.cloud, dryline: S.sky.dryline } }
  playing = waiting = false; radio.clear(); haptics(padNow, S.player.car, input, false); $('results').hidden = $('hud').hidden = $('menu').hidden = true; $('tape').hidden = false; sound ??= audio(); sound.start(); return was
}
function backStage() {
  const { was } = show; S.entries.forEach((e, i) => { copy(e.car, was.cars[i][0]); copy(e.old, was.cars[i][1]); e.car.out = was.cars[i][2] }); Object.assign(S.sky, was.sky); if (car.shed) car.shed.length = 0
  show.podium?.dispose(); show = null; $('tape').hidden = true; $('tape').classList.remove('podio'); $('results').hidden = false; playing = was.playing; waiting = was.waiting; acc = 0; prev = performance.now(); $('hud').hidden = !playing; if (!playing && !waiting) sound.stop(); pipe.jump(); climate.snap = true
}
function startReplay() {
  if (!tape || tape.length < 24 || show) return
  spots_ ??= cameraSpots(road); const was = leaveStage(); show = { was, t: tape.from, rate: 0, paused: false, cam: 0, who: S.player, list: null, k: 0, spot: null, aim: vec() }
  const span = tape.to - tape.from, seen = []; $('tapemarks').replaceChildren(...tape.marks.filter((m) => !seen.includes(Math.round(m.t / 3)) && seen.push(Math.round(m.t / 3))).map((m) => { const i = document.createElement('i'); i.className = m.type; i.style.left = ((m.t - tape.from) / span) * 100 + '%'; i.title = m.text; return i })); effects.clear?.(); pipe.jump(); climate.snap = true
  if (tape.highlights().length > 1) best(true)
}
function best(on) { show.list = on ? tape.highlights() : null; show.k = 0; if (on && show.list.length) { seek(show.list[0].a); focusOn(show.list[0].m) } $('tapebest').setAttribute('aria-pressed', !!show.list) }
const focusOn = (m) => { const e = S.entries.find((x) => x.id === m.ids?.[0]); show.who = e || S.player; show.spot = null }
function seek(t) { show.t = clamp(t, tape.from, tape.to); show.spot = null; pipe.post.cut(); climate.snap = true }
async function startPodium() {
  if (show) return; const names = S.order.slice(0, 3).map((e) => ({ name: e.name, team: e.team })); if (names.length < 3) return
  const was = leaveStage(); $('tape').classList.add('podio'); show = { was, stage: true, t: 0 }; S.entries.forEach((e) => { if (!e.player) e.car.out = true }); Object.assign(S.player.car, { s: road.raw * 0.5, d: 0, u: 0 }); copy(S.player.old, S.player.car)
  $('tapenote').textContent = ''; const mine = show, P = await createPodium({ scene, road, assets: shelf, names, venue: venue.name, kerb: THEMES[venue.id].kerb }); if (show !== mine) return P.dispose()
  show.podium = P; pipe.jump(); sound.fanfare(); $('tapenote').textContent = `1. ${names[0].name}   2. ${names[1].name}   3. ${names[2].name}`
}
function playTape(elapsed) {
  if (show.stage) { if (show.podium) { show.t += elapsed; if (Math.floor(show.t / 6) !== show.claps) { show.claps = Math.floor(show.t / 6); sound.cheer(1.2) } } sound.update({ car: S.player.car, gas: 0, volume: menu.num('volume') / 100, crowd: 1, inside: false, rain: S.sky.rain || 0, wet: 0, own: { near: 0, closing: 0, pan: 0 }, others: [] }); return }
  const cut = show.list?.[show.k], slow = cut && cut.m.type === 'hit' && Math.abs(show.t - cut.m.t) < 0.9 ? 0.3 : 1
  if (!show.paused) show.t += elapsed * RATES[show.rate] * slow
  if (cut && show.t >= cut.b) { const next = show.list[++show.k]; if (next) { seek(next.a); focusOn(next.m) } else { best(false); show.paused = true } } else if (show.t >= tape.to) { show.t = tape.to; show.paused = true }
  tape.read(show.t); for (const e of S.entries) copy(e.old, e.car); if (car.shed) car.shed.length = 0; if (show.who.car.out && show.who !== S.player) show.who = S.player
  listen(true); if (show.paused) sound.update({ car: S.player.car, gas: 0, volume: 0, own: { near: 0 }, others: [] })
  const f = (show.t - tape.from) / (tape.to - tape.from), at = $('tapeat'), clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; if (document.activeElement !== at || !show.drag) at.value = f * 1000; at.style.setProperty('--v', f * 100 + '%')
  const set = (id, s) => { const el = $(id); if (el.textContent !== s) el.textContent = s }, now = tape.marks.findLast((m) => show.t > m.t - 1.2 && show.t < m.t + 4.2); set('tapenote', now?.text || ''); set('tapewho', show.who.name); set('tapecam', CAMS[show.cam]); set('tapeplay', show.paused ? 'Seguir' : 'Pausa'); set('tapespeed', String(RATES[show.rate]).replace('.', ',') + 'x'); set('tapetime', `${clock(show.t - tape.from)} de ${clock(tape.to - tape.from)}`)
}
// Cámaras de la repetición. La de TV salta de puesto en puesto y acerca la imagen según la distancia.
function tapeCam(elapsed, now) {
  if (show.stage) { if (show.podium) show.podium.update(show.t, elapsed, cam, effects.emit); else { const p = road.sample(60, 0); cam.position.set(p.x, p.y + 3, p.z); const q = road.sample(30, 0); cam.lookAt(q.x, q.y + 2, q.z); cam.fov = 44 } return }
  const c = show.who.car, p = road.sample(c.s, c.d), h = p.h + c.e, sx = Math.sin(h), cz = Math.cos(h); target.set(p.x + sx * 0.3, p.y + 0.55, p.z - cz * 0.3)
  if (show.cam === 0) {
    const spot = pickSpot(spots_, c.s, road.raw), cut = spot !== show.spot; show.spot = spot; cam.position.set(spot.x, spot.y, spot.z); const dist = cam.position.distanceTo(target); if (cut) { show.aim.copy(target); pipe.post.cut() } else show.aim.lerp(target, 1 - Math.exp(-16 * elapsed * Math.max(0.3, RATES[show.rate])))
    const t = now * 0.001; cam.lookAt(show.aim); cam.rotateX(Math.sin(t * 1.9) * 0.0011 + Math.sin(t * 4.3) * 0.0005); cam.rotateY(Math.sin(t * 1.5) * 0.0013); const f = clamp(T.MathUtils.radToDeg(2 * Math.atan(4.1 / dist)), 5, 52); cam.fov = cut ? f : cam.fov + (f - cam.fov) * (1 - Math.exp(-7 * elapsed))
  } else if (show.cam === 1) { cam.position.set(p.x - sx * 7.2, p.y + 2.3, p.z + cz * 7.2); cam.lookAt(p.x + sx * 6, p.y + 0.7, p.z - cz * 6); cam.fov = 52 } else if (show.cam === 2) { cam.position.set(p.x - sx * 0.05, p.y + 1.31, p.z + cz * 0.05); cam.lookAt(p.x + sx * 12, p.y - 1.4 + p.grade * 12, p.z - cz * 12); cam.fov = 72 } else { const t = now * 0.00008; cam.position.set(p.x - sx * 30 + Math.cos(t) * 8, p.y + 26, p.z + cz * 30 + Math.sin(t) * 8); cam.lookAt(p.x + sx * 8, p.y, p.z - cz * 8); cam.fov = 34 }
}
const tapeKeys = { Space: () => (show.paused = !show.paused), KeyC: () => { show.cam = (show.cam + 1) % CAMS.length; show.spot = null; pipe.post.cut() }, ArrowLeft: () => { best(false); seek(show.t - 5) }, ArrowRight: () => { best(false); seek(show.t + 5) }, ArrowUp: () => hop(-1), ArrowDown: () => hop(1), KeyV: () => (show.rate = (show.rate + 1) % RATES.length) }
function hop(k) { const on = S.entries.filter((e) => e.player || !e.car.out), i = on.indexOf(show.who); show.who = on[(i + k + on.length) % on.length]; show.spot = null; pipe.post.cut() }
function tapeUI() {
  $('replay').onclick = startReplay; $('podiumgo').onclick = startPodium; $('tapeexit').onclick = backStage; $('tapeplay').onclick = () => { if (show.t >= tape.to) seek(tape.from); tapeKeys.Space() }; $('tapecam').onclick = tapeKeys.KeyC; $('tapespeed').onclick = tapeKeys.KeyV; $('tapeprev').onclick = () => hop(-1); $('tapenext').onclick = () => hop(1)
  $('tapebest').onclick = () => { best(!show.list); show.paused = false }; const at = $('tapeat'); at.oninput = () => { show.drag = true; if (show.list) best(false); seek(tape.from + (at.value / 1000) * (tape.to - tape.from)) }; at.onchange = () => { show.drag = false; at.blur() }
}
function events() {
  for (const e of S.events.splice(0)) {
    if (e.type === 'go') tape?.mark('go', 'Largada', [S.player.id], 6)
    if (e.type === 'contact') tape?.mark('hit', 'Toque con ' + e.with, [S.player.id], 4 + Math.min(6, e.v || 0))
    if (e.type === 'retire') tape?.mark('out', `${e.name} abandona`, [S.entries.find((x) => x.name === e.name)?.id], 5)
    if (e.type === 'dnf') tape?.mark('hit', `${e.entry.player ? 'Abandonás' : e.entry.name + ' abandona'}: ${e.why}`, [e.entry.id], 9)
    if (e.type === 'released' && e.entry.player) tape?.mark('pit', `Parada de ${e.time.toFixed(1)} s`, [S.player.id], 2)
    if (e.type === 'finish') tape?.mark('finish', `Bandera a cuadros: terminás ${S.player.pos}.º`, [S.player.id], 7)
    if (e.type === 'light') hud.lights(e.n, true)
    if (e.type === 'go') { sound?.cheer(); hud.lights(0, false); hud.note('¡Largada!', 1500, true) }
    if (e.type === 'contact') { hud.note('Contacto con ' + e.with); sound?.crash(e.v || 4) }
    if (e.type === 'over') hud.note('Modo adelantamiento', 1600)
    if (e.type === 'pit' && e.entry.player) hud.note(e.entry.pit.manual ? `Boxes: límite ${road.pit.kmh} km/h` : 'El equipo toma el control', 2200)
    if (e.type === 'released' && e.entry.player) hud.note(`Parada de ${e.time.toFixed(1)} s`, 3000, true)
    if (e.type === 'dnf' && e.entry.player) { hud.note('Abandono: ' + e.why, 5000, true); engineer.dnf(e.why) }
    if (e.type === 'dnf' && e.entry.player && S.mode !== 'race') { const was = S; setTimeout(() => { if (S !== was) return; if (S.quali && (S.quali.phase !== 'run' || S.quali.leave())) return; S.player.dead = 0; S.reset(); if (car.shed) car.shed.length = 0; if (S.quali) hud.note('Auto reparado: salís de boxes otra vez', 3000) }, 3200) }
    if (e.type === 'out' && e.entry.player) { if (room) room.finish({ dnf: true }); stopDriving(); garage(); waiting = !!room; outcome(); shown = true }
    if (e.type === 'qdone') { S.park(S.player); garage(); stopDriving(); waiting = true; if (room) room.patch({ qt: S.quali.times[room.me().id] || 0 }); qualiWait() }
    if (e.type === 'part') qualiPart(e)
    if (e.type === 'retire') hud.note(e.name + ' abandonó', 2500)
    if (e.type === 'flag') hud.note('Bandera a cuadros para ' + e.name, 3000, true)
    if (e.type === 'finish') { engineer.finish(); sound?.cheer(1.4); if (room) room.finish({ time: S.player.finish, dsq: S.player.dsq }); hud.note('Terminaste ' + S.player.pos + '.º', 4000, true); setTimeout(() => { if (S.player.finish) { outcome(); shown = true } }, 2600) }
    if (e.type === 'lap' && e.entry.player) {
      const k = e.entry.clock; engineer.lap(e.entry)
      if (k.last && k.best === k.last) { localStorage.setItem(record + '.best', k.best); localStorage.setItem(record + '.splits', JSON.stringify(k.bestSplits)); if (lap.length > 60) try { localStorage.setItem(record + '.ghost', JSON.stringify(lap)); ghostLap = lap } catch {} hud.note('Mejor vuelta: ' + fmt(k.best), 3500, true); if (S.mode === 'trial' && menu.value('sharelaps')) board_.send(true).then((r) => r?.better && playing && hud.note(`Récords: quedaste ${r.mine.pos}.º de ${r.total}`, 4500, true)); else board_.draw() }
      else if (foe && S.mode === 'trial' && k.lastValid) hud.note(`${fmt(k.last)}, ${k.last < foe.time ? 'le ganaste a' : 'a ' + (k.last - foe.time).toFixed(3) + ' de'} ${foe.name}`, 4500, true)
      else hud.note(fmt(k.last), 2500)
      if (S.quali?.canLeave()) hud.note(`${fmt(k.last)}${k.lastValid ? '' : ', no cuenta'}. P deja el auto y espera a los demás`, 6000)
      lap = []
    }
  }
}
let ghostLap = read(record + '.ghost'), foe = null, board_ = null
const records = createRecords()
// Una vuelta se puede subir si su fantasma es de esa misma vuelta.
const local = () => { const time = Number(localStorage.getItem(record + '.best')) || 0; return { time, ready: !!time && !!ghostLap && Math.abs(ghostLap.length - time * 10) <= 15, ghost: ghostLap, splits: read(record + '.splits') || [], team: menu?.num('team') || 0, name: menu && !/^vos$/i.test(menu.value('name').trim()) && menu.value('name').trim() || 'Piloto ' + records.id.slice(0, 3).toUpperCase() } }
// Guarda la vuelta a 10 Hz y compara en vivo contra la mejor a igual distancia.
function telemetry() {
  const k = S.player.clock, c = S.player.car
  if (S.mode !== 'trial') return
  const at = ((c.s % road.raw) + road.raw) % road.raw, i = Math.floor(k.time * 10)
  while (lap.length <= i && lap.length < 4000) lap.push([+at.toFixed(1), +c.d.toFixed(2), +c.e.toFixed(3)])
  if (menu.value('ghost')) ghost?.show(foe?.ghost || ghostLap, k.time, road); else ghost?.hide()
  k.live = null
  const ref = foe?.ghost || ghostLap
  if (ref && k.time > 1 && (k.best || foe)) { let a = 0, b = ref.length - 1; while (b - a > 1) { const m = (a + b) >> 1; ref[m][0] < at ? (a = m) : (b = m) } const p = ref[a], q = ref[b], f = q[0] > p[0] ? (at - p[0]) / (q[0] - p[0]) : 0; k.live = k.time - (a + clamp(f, 0, 1)) / 10 }
}
// El auto destruido vuelve al garaje: deja de estar en pista y la cámara queda en su puesto.
function garage() { const B = road.pit.boxes[S.player.team % road.pit.boxes.length], c = S.player.car; Object.assign(c, { s: B.s + Math.floor(c.s / road.raw) * road.raw, d: Math.sign(B.d) * (road.pit.out + 4.4), e: 0, u: 0, v: 0, r: 0 }); Object.assign(S.player.old, { s: c.s, d: c.d, e: 0 }) }
// ---------- Lo que se oye y lo que se siente ----------
const radio = createRadio({ show: (t) => hud?.radio(t, S?.player), tone: () => sound?.radio(), on: () => menu?.value('radioshow') !== false }), haptics = createHaptics()
const engineer = createEngineer((text, level) => playing && radio.say(text, level))
let padNow = null, thud = 0, guns = null
// Cada auto suena desde su lugar: distancia, lado y si se acerca o se aleja de la cámara.
const ear = vec(), side = vec(), spotNow = vec()
function heard(e, inside) {
  const c = e.car, p = road.sample(c.s, c.d); spotNow.set(p.x, p.y + 0.6, p.z).sub(cam.position); const dist = Math.max(0.5, spotNow.length()), vx = Math.sin(p.h + c.e) * c.u, vz = -Math.cos(p.h + c.e) * c.u
  const rel = inside ? 0 : 1, closing = -((vx - ear.x) * spotNow.x + (vz - ear.z) * spotNow.z) / dist * rel
  return { id: e.id, rpm: c.rpm || 9000, gas: e.remote ? clamp((c.rpm - 6000) / 7000, 0.2, 1) : clamp(0.55 + c.ax * 0.06, 0.05, 1), u: Math.abs(c.u), dist, pan: spotNow.dot(side) / dist, closing }
}
function listen(still = false) {
  if (!sound) return
  const inside = !still && camIndex > 0 && camIndex < 3, aboard = !still
  if (aboard) ear.copy(pipe.velocity); else ear.set(0, 0, 0)
  side.set(1, 0, 0).applyQuaternion(cam.quaternion); const me = heard(S.player, false), others = S.entries.filter((e) => e !== S.player && !e.out && !e.retired && !e.car.out && Math.abs(e.car.u) > 1).map((e) => heard(e, false)).filter((n) => n.dist < 260).sort((a, b) => a.dist - b.dist)
  sound.update({ car: S.player.car, gas: still ? me.gas : input.gas || 0, volume: menu.num('volume') / 100, crowd, inside, rain: S.sky.rain || 0, wet: S.sky.wet || 0, own: aboard ? { near: 1, closing: 0, pan: 0 } : { near: 1 / (1 + me.dist / 8), closing: me.closing, pan: me.pan }, others })
}
function simulate(elapsed) {
  const t = performance.now()
  acc += elapsed
  if (room && S.phase === 'grid') S.t = Math.max(S.t, (transport.now() - startAt) / 1000)
  while (acc >= dt) { if (pilot) Object.assign(input, pilot(S.player.car, S.entries.map((e) => e.car), road, dt)); S.tick(input); film(); acc -= dt; if (S.player.car.hit > 1.4) { effects.hit(car.root, S.player.car, S.player.car.hit); if (performance.now() > thud) { thud = performance.now() + 140; sound?.crash(S.player.car.hit) } } }
  simMs += performance.now() - t
  link?.update(); events(); telemetry(); engineer.update(S); listen(); crewSound(); haptics(padNow, S.player.car, input, menu.value('rumble'))
}
// La pista sigue sin el jugador: en pausa dentro de una sala, o después de dejar el auto.
let waiting = false, rush = false, watched = null
const coast = { gas: 0, brake: 0.3, turn: 0, assist: true }
function idle(elapsed) {
  acc += elapsed; if (room && S.phase === 'grid') S.t = Math.max(S.t, (transport.now() - startAt) / 1000)
  while (acc >= dt) { S.tick(coast); film(); acc -= dt }
  // Adelantar: simula todo lo que entra en una parte del cuadro, sin dibujarlo.
  if (rush && !room) { const end = performance.now() + 22; while (performance.now() < end && S.quali?.phase === 'run') for (let i = 0; i < 24; i++) S.tick(coast) }
  link?.update(); events()
}
// Pistolas de boxes: cuatro ruedas cuando el auto se detiene y otra vez al apretarlas.
function crewSound() { const p = S.player.pit, at = p?.stopped && !p.done ? p.t - p.hold : -1; if (at < 0) { guns = null; return } guns ??= new Set(); for (const [k, t] of [[0, 0.25], [1, 1.35]]) if (at > t && !guns.has(k)) { guns.add(k); for (let i = 0; i < 4; i++) sound.gun(Math.random() * 0.22) } }
// Auto que se sigue mientras se espera: el que va en un intento, y si no cualquiera en pista.
function follow() {
  const on = S.entries.filter((e) => !e.player && !e.out && !e.retired && !e.car.out); if (on.includes(watched)) return watched
  return (watched = on.find((e) => !S.quali?.done[e.id] && e.car.s > 0) || on.find((e) => !S.quali?.done[e.id]) || on[0] || (S.quali?.phase === 'done' ? watched : null))
}
const pace = new Float32Array(600)
let beat = 0
// Percentiles de los últimos cuadros: muestran los tirones que el promedio esconde.
function rhythm() { const a = [...pace.subarray(0, Math.min(beat, pace.length))].sort((x, y) => x - y), n = a.length, q = (f) => a[Math.min(n - 1, Math.floor(n * f))] || 0, worst = a.slice(Math.floor(n * 0.99)); return { fps: n ? (1000 * n) / a.reduce((x, y) => x + y, 0) : 0, p50: q(0.5), p95: q(0.95), p99: q(0.99), low: worst.length ? (1000 * worst.length) / worst.reduce((x, y) => x + y, 0) : 0, max: a[n - 1] || 0 } }
// La trazada se calcula una vez por circuito y se actualiza en cada cuadro según la velocidad.
let guide = null
function showGuide(on = playing) {
  const mode = menu.value('guide')
  if (!guide) { if (!on) return; guide = createGuide(scene, road, racingLine(road, 1), venue.file ? 0.035 : 0.09) }
  if (!on || S.player.finish) guide.mesh.visible = false; else guide.update(S.player, mode, sky === 'night' ? 0.55 : 1)
}
function showSafety() {
  const sc = S.race.sc
  if (sc && !safetyCar) { safetyCar = new T.Group(); scene.add(safetyCar); dressing.assets.model('safety_car').then((a) => { if (!a) return; for (const [x, c] of [[-0.4, '#ff8a1c'], [0.4, '#ff8a1c']]) { const l = new T.Mesh(new T.BoxGeometry(0.34, 0.1, 0.16), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(9), toneMapped: false })); l.position.set(x, 1.36, 0.1); l.name = 'baliza'; safetyCar.add(l) } const m = new T.Mesh(a.lods[0], a.material); m.castShadow = true; safetyCar.add(m); safetyCar.traverse((o) => o.layers.set(MOVER)) }) }
  if (!safetyCar) return; safetyCar.visible = !!sc; if (!sc) return
  const p = road.sample(sc.s, sc.d); safetyCar.position.set(p.x, p.y, p.z); safetyCar.rotation.set(Math.atan(p.grade), Math.PI - p.h, 0, 'YXZ'); safetyCar.children.forEach((o, i) => { if (o.name) o.visible = Math.floor(performance.now() / 130) % 2 === i % 2 })
}
let since = 0, frames = 0, simMs = 0, ui = 0, slow = 0, board = 0, scale = 1
function animate(now) {
  requestAnimationFrame(animate)
  const gap = now - prev, elapsed = Math.min(0.1, gap * 0.001); prev = now
  controls(); room?.update(); if (browser && menu.open === 'rooms' && now - ui > 1500) { ui = now; browser.ask() }
  if (show) playTape(elapsed); else if (playing) simulate(elapsed); else if (waiting) idle(elapsed)
  place(playing || waiting ? acc / dt : 1, elapsed, now)
  if (!show && !playing && !waiting && S.mode === 'race' && S.player.retired && !$('results').hidden) { for (let i = 0; i < 12 && !S.over(); i++) S.tick({}); S.events.length = 0 }
  if (playing) { effects.wheels(car.root, S.player.car, car.axle, S.sky); effects.spray(S.entries, road, cam, S.sky, elapsed); wreckage.update(S.entries, road, car, elapsed) }
  if (show && !show.stage && !show.paused) effects.spray(S.entries, road, cam, S.sky, elapsed)
  if (!show?.paused) effects.update(elapsed, renderer.domElement.height); rivals?.update(S.entries, road, cam, playing || waiting ? acc / dt : 1)
  dressing.update(cam, now, elapsed, crowd, S.player.car)
  if (playing && now - ui > 33) { hud.update(S, input, now, road); ui = now }
  if (now - board > 500) { board = now; const rows = hud.tower(S), k = S.player.clock; if (!rows) dressing.board([['', 'Vuelta ' + k.lap, fmt(k.time)], ['', 'Última', k.last ? fmt(k.last) : 'Sin tiempo'], ['', 'Mejor', k.best ? fmt(k.best) : 'Sin tiempo']], venue.name); else dressing.board(rows.map((r) => [r[0], r[1], r[2], r[3]]), S.quali ? S.quali.label() : `Vuelta ${Math.min(S.laps, S.order[0].done + 1)} de ${S.laps}`); if (shown && !show && !$('results').hidden) outcome(); if (waiting && S.quali && S.quali.done[S.player.id]) qualiWait() }
  // Cambiar el tamaño borra el lienzo: se hace justo antes de dibujar para que no parpadee.
  if (rescale) { rescale = false; resize() }
  showGuide(); showSafety(); climate.update(S.sky, elapsed, cam, pipe.velocity, S.player.car); soak(elapsed); pipe.light(climate.exposure); pipe.rearOn = playing && !input.back; dressing.lanes?.light(S.phase === 'grid' || S.t < S.green || S.race.sc?.phase === 'in')
  pipe.render(elapsed, S.player.car, playing || !!show); frames++; pace[beat++ % pace.length] = gap
  if (measuring) { measuring.frames++; measuring.calls += pipe.total.calls; measuring.triangles += pipe.total.triangles; measuring.sim = simMs; measuring.cpu += performance.now() - now; return }
  if (now - since < 700) return
  const ms = (now - since) / frames, info = pipe.total, report = pipe.report(frames)
  // Resolución dinámica: baja de a poco si no llega a 60 y la recupera cuando sobra.
  if (playing && document.hasFocus()) { slow = ms > 18.5 ? slow + 1 : ms < 16.9 ? slow - 0.5 : slow; if (slow > 3 && scale > 0.65) { scale -= 0.1; slow = 0; rescale = true } else if (slow < -14 && scale < 1) { scale = Math.min(1, scale + 0.1); slow = 0; rescale = true } slow = clamp(slow, -15, 4) }
  if (stats) { const c = S.player.car, f = dressing.field.stats
    $('debug').textContent = [`${(1000 / ms).toFixed(1)} FPS   ${ms.toFixed(2)} ms   escala ${Math.round(scale * 100)} %`, ((r) => `P95 ${r.p95.toFixed(1)}   P99 ${r.p99.toFixed(1)}   1 % bajo ${r.low.toFixed(0)} FPS`)(rhythm()), `${info.calls} draws   ${(info.triangles / 1e6).toFixed(2)} M tris (todos los pases)`, `Sim ${(simMs / frames).toFixed(2)} ms/cuadro   ${renderer.info.memory.textures} tex   ${pipe.memory().toFixed(0)} MB en buffers`, ...Object.entries(report).map(([k, p]) => `${k.padEnd(13)} CPU ${p.cpu.toFixed(2)}  GPU ${p.gpu == null ? 'sin dato' : p.gpu.toFixed(2)}  ${p.calls.toFixed(0)} draws`), `${f.models} modelos   ${f.visible}/${f.instances} objetos`, `${dressing.people.near} personas 3D   ${dressing.people.count} en total`, `${(c.u * 3.6).toFixed(1)} km/h   ${(c.steer * 57.296).toFixed(1)}°   s ${c.s.toFixed(0)}   d ${c.d.toFixed(2)}`, `daño ${c.damage.front.toFixed(2)} ${c.damage.rear.toFixed(2)}   rebufo ${c.tow.toFixed(2)}`, ...c.wheels.map((w, i) => `${['DI', 'DD', 'TI', 'TD'][i]} ${Math.round(w.load)} N   ${(w.alpha * 57.296).toFixed(1)}°   ${w.slip.toFixed(2)}   ${w.surface}`)].join('\n') }
  since = now; frames = simMs = 0
}
let pilot = null
const autopilot = (on = true) => { pilot = on ? driver(racingLine(road), { skill: 0.9, seed: 3 }) : null }
// Medición reproducible: conduce la IA por el circuito y separa CPU y GPU de cada pase.
async function bench(seconds = 8, values = null) {
  if (values) { Object.assign(gfx.values, values); pipe.apply(gfx.values); resize() }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  scale = 1; resize(); await wait(1500); pipe.profile(true); beat = 0; measuring = { frames: 0, calls: 0, triangles: 0, sim: 0, cpu: 0 }
  await wait(seconds * 1000)
  const m = measuring, n = m.frames || 1, passes = pipe.report(n); measuring = null; pipe.profile(stats)
  const gpu = Object.values(passes).reduce((a, p) => a + (p.gpu || 0), 0)
  return { ...rhythm(), gpu: pipe.timer ? gpu : null, cpu: m.cpu / n, sim: m.sim / n, calls: m.calls / n, triangles: m.triangles / n, passes, memory: pipe.memory(), textures: renderer.info.memory.textures, size: renderer.domElement.width + 'x' + renderer.domElement.height, focus: document.hasFocus(), hidden: document.hidden }
}
let measuring = null
function resize() { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); pipe.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 1.5) * pipe.options.scale * scale) }

async function init() {
  const get = async (v) => { const r = await fetch(v.file ? '/layouts/' + v.file + '.geojson' : '/contact.json'); if (!r.ok) throw Error('No se pudo leer el trazado de ' + v.name); const data = await r.json(); return roadOf(v, data) }
  const pending = get(venue)
  const paths = $('loadmap').querySelectorAll('path'); paths.forEach((p) => p.setAttribute('d', outlines[venue.id]))
  const length = paths[1].getTotalLength(); paths[1].style.strokeDasharray = length
  const report = (n, s) => { document.querySelector('progress').value = n; paths[1].style.strokeDashoffset = length * (1 - n / 100); if (s) $('stage').textContent = s }
  report(2, 'Cargando ' + venue.name); road = await pending
  scene = new T.Scene(); cam = new T.PerspectiveCamera(60, innerWidth / innerHeight, 0.08, 4800)
  const surface = document.createElement('canvas'), context = surface.getContext('webgl2', { antialias: false, powerPreference: 'high-performance', alpha: true })
  if (!context) throw Error('WebGL 2 no está disponible. Activá la aceleración gráfica de Chrome y reiniciá el navegador.')
  renderer = new T.WebGLRenderer({ canvas: surface, context })
  renderer.shadowMap.enabled = gfx.values.shadow > 0; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.NoToneMapping; renderer.setSize(innerWidth, innerHeight)
  document.body.append(renderer.domElement); await frame()
  const surveyed = loadSurround(venue.id)
  const fine = loadDetails(gfx.values.materials, renderer.capabilities.getMaxAnisotropy())
  const models = await loadModels((n) => report(2 + n * 0.66), !!venue.file, sky, true)
  const survey = await surveyed, town = survey && createSurround(survey, road, THEMES[venue.id], venue, quality)
  scenery = world(scene, renderer, road, gfx.values, models, venue, town); car = createCar(scene, models); effects = createEffects(scene, quality, MOODS[sky].basic)
  await occlude(car.root); finishCar(car.root, gfx.values.materials)
  pipe = createPipeline({ renderer, scene, cam, car, road, options: gfx.values, mood: sky, sunlight: scenery.sunlight, dome: scenery.dome, climate: null, field: { round: (c) => dressing?.field.round(c) } }); addEventListener('resize', resize); resize()
  climate = createClimate({ scene, dome: scenery.dome, sunlight: scenery.sunlight, kind: sky, quality, env: scenery.env2, hemi: scenery.hemi, car, road, renderer })
  report(72, 'Armando el paddock y las tribunas'); await frame()
  const assets = createAssets(renderer)
  shelf = assets; repaint(); await fine; await car.crew(createArms).catch((e) => console.warn('Piloto no disponible:', e.message))
  ;[dressing, rivals, ghost] = await Promise.all([dressWorld({ scene, road, venue, circuit: models.circuit, quality, distance: gfx.values.distance, assets, land: scenery.land, surfaces: scenery.surfaces, town }), createRivals(scene, assets, quality, gfx.values.materials), createGhost(scene, assets)])
  menu = createMenu({ venues, venue, outlines, onPlay: () => { trial(); drive() }, onRace: race, onResume: resume, onRestart: restart, onQuit: quit, onAgain: again, onMenu: quit, gfx, onGraphics: (values) => { scale = 1; pipe.apply(values); resize() }, onPanel: (p) => { if (p === 'records') board_.load(); if (p === 'setup' && !playing && S.mode === 'trial' && !room) trial(); if (p === 'identity') repaint(); if (p === 'rooms') { lobby.show(room); browse() } if (p === 'compound') { closeup = performance.now() + 2600; car.setCompound(menu.compound); room?.patch({ compound: menu.compound }) } if (p === 'identity') room?.patch(identity()) } })
  wreckage = createWreckage(createDebris(scene, road, quality), effects, rivals?.body)
  tapeUI(); board_ = recordsView({ venue, records, local, onRace: () => { if (room) return lobby.error('Salí de la sala para correr contra un fantasma'); trial(); drive(); hud.note(`Contra ${foe.name}: ${fmt(foe.time)}`, 3500, true) }, onFoe: (g) => (foe = g) })
  if (/^[A-Za-z0-9_-]{8,24}$/.test(query.get('rival') || '') && records.on) board_.pick(query.get('rival'), false).then(() => foe && menu.open !== 'records' && menu.panel('records'))
  hud = createHud(road); seasonPanel = seasonView({ venues, onCreate: newSeason, onGo: goSeason, onDrop: () => { season = null; saveSeason(null); seasonPanel(null) } }); seasonPanel(season); const keepJob = () => { saveCareer(career); careerPanel(career) }; careerPanel = careerView({ venues, onSign: (o) => { career = startCareer(o); keepJob() }, onGo: goCareer, onUpgrade: (k) => { upgrade(career, k); keepJob() }, onOffer: (t) => { sign(career, t); keepJob(); $('career').scrollTop = 0 }, onDrop: () => { career = null; keepJob() } }); careerPanel(career); lobby = lobbyView({ venues, ...lobbyActions, online: transport.online }); trial()
  place(1, 0, 0)
  // Primer sector: se esperan los modelos visibles; el resto llega mientras se maneja.
  const t0 = performance.now(); let most = 1
  do { dressing.update(cam, performance.now(), 0.016, 0, S.player.car); most = Math.max(most, assets.pending); report(74 + 20 * (1 - assets.pending / most)); await new Promise((r) => setTimeout(r, 60)) } while ((assets.pending || performance.now() - t0 < 400) && performance.now() - t0 < 15000)
  dressing.field.update(cam, true); report(96, 'Compilando materiales'); await frame()
  renderer.setRenderTarget(pipe.post.target)
  if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, cam); else renderer.compile(scene, cam)
  pipe.settle(S.player.car); report(100); await frame()
  ready = true; $('loading').hidden = true; $('menu').hidden = false; since = prev = performance.now()
  // Vuelve a la sala si el cambio de circuito recargó la página.
  const invite = query.get('sala')
  if (invite) history.replaceState(null, '', '?track=' + venue.id)
  if (saved?.players?.some((p) => p.id === transport.id) && (openLobby(), await connect())) { const host = saved.host === transport.id; attach(createRoom(transport, { code: saved.code, host, player: saved.players.find((p) => p.id === transport.id), resume: saved })); openLobby(); if (saved.phase === 'loading') prepare(); else if (saved.phase === 'quali' && saved.go?.quali) roomQualify(saved.go); else if (saved.phase !== 'lobby') room.patch({ loaded: true }) }
  else if (invite) { openLobby(); lobbyActions.onJoin(invite.toUpperCase()) }
  if (sessionStorage.getItem('apex.go') && !room) { const to = sessionStorage.getItem('apex.go'); sessionStorage.removeItem('apex.go'); to === 'career' ? goCareer() : goSeason() }
  // Acceso de prueba para las capturas automáticas.
  if (query.has('test')) window.apex = { T, get tape() { return tape }, get show() { return show }, startReplay, startPodium, backStage, playTape, best, seek, get S() { return S }, assets, dressing, renderer, scene, cam, car, road, pipe, rhythm, bench, input, climate, setSession, launch, qualify, goSeason, newSeason, goCareer, get career() { return career }, outcome, ui: hud, menu, autopilot, pilotNow: () => pilot, gfx, race, trial, drive, step, views: (i) => (camIndex = i), frame: (now = performance.now()) => { place(1, 0.05, now); dressing.update(cam, now, 0.05, crowd, S.player.car); rivals?.update(S.entries, road, cam, 1); wreckage.update(S.entries, road, car, 0.03); effects.update(0.016, renderer.domElement.height); climate.update(S.sky, 0.05, cam, pipe.velocity, S.player.car); soak(0.05); pipe.light(climate.exposure); pipe.rearOn = true; showGuide(true); showSafety(); pipe.post.cut(); pipe.render(0.016, S.player.car, true) },
    settle: () => pipe.settle(S.player.car),
    // Avanza la carrera un tiempo exacto y dibuja: sirve para filmar cuadro a cuadro.
    // Avanza sólo la simulación, sin dibujar, hasta t segundos o hasta que se cumpla la condición.
    skip: (t, until) => { for (let i = Math.round(t / dt); i > 0 && !until?.(S); i--) { S.tick(pilot ? pilot(S.player.car, S.entries.map((e) => e.car), road, dt) : input); S.events.length = 0 } },
    advance: (t, now = performance.now()) => { for (let i = Math.round(t / dt); i > 0; i--) S.tick(pilot ? pilot(S.player.car, S.entries.map((e) => e.car), road, dt) : input); S.events.length = 0; place(1, t, now); effects.wheels(car.root, S.player.car, car.axle, S.sky); wreckage.update(S.entries, road, car, t); effects.update(t, renderer.domElement.height); rivals?.update(S.entries, road, cam, 1); dressing.update(cam, now, t, crowd, S.player.car); effects.spray(S.entries, road, cam, S.sky, t); climate.update(S.sky, t, cam, pipe.velocity, S.player.car); soak(t); pipe.light(climate.exposure); pipe.rearOn = true; showGuide(true); showSafety(); pipe.render(t, S.player.car, true); hud.update(S, input, now, road); hud.tower(S) },
    shoot: (v) => { const r = car.root; place(1, 0.05, 5000); cam.clearViewOffset(); cam.fov = v[6]; cam.updateProjectionMatrix(); cam.position.copy(r.localToWorld(vec(v[0], v[1], v[2]))); cam.lookAt(r.localToWorld(vec(v[3], v[4], v[5]))); cam.updateMatrixWorld(); dressing.update(cam, 5000, 0.05, crowd, S.player.car); dressing.field.update(cam, true); pipe.post.cut(); pipe.render(0.016, S.player.car, true) } }
  if (!query.has('still')) requestAnimationFrame(animate)
}
init().catch((e) => { $('stage').textContent = 'No se pudo iniciar. ' + e.message; console.error(e) })
