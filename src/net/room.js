import { VERSION, MAX_PLAYERS, cleanConfig, cleanPlayer, cleanName, makeCode, cleanCode } from './protocol.js'
const BEAT = 1000, LOST = 5000
// El anfitrión es la única autoridad sobre la sala. Los demás piden y él difunde el
// estado completo; si desaparece, lo reemplaza el jugador más antiguo.
export function createRoom(transport, { code = null, host = false, config = {}, player, resume = null } = {}) {
  const listeners = new Set(), me = cleanPlayer({ ...player, id: transport.id })
  code = cleanCode(code) || makeCode()
  const state = resume ? structuredClone(resume) : { v: VERSION, code, host: host ? me.id : null, phase: 'lobby', config: cleanConfig(config), players: host ? [me] : [], rev: 0 }
  if (resume) { const mine = state.players.find((p) => p.id === me.id); if (mine) Object.assign(mine, { loaded: false, qt: null }); state.phase = state.phase === 'race' ? 'loading' : state.phase }
  const seen = new Map(), chat = []
  let closed = false, lastBeat = 0, gone = 0, lastHost = transport.now(), joined = host || !!resume
  const isHost = () => state.host === me.id
  const emit = (type, data) => listeners.forEach((f) => f(type, data))
  const send = (t, data = {}) => transport.send(code, { t, v: VERSION, from: me.id, ...data })
  const publish = () => { state.rev++; send('state', { state }); announce(); emit('state', state) }
  const announce = () => { if (isHost() && state.config.open) transport.send('lobby', { t: 'room', v: VERSION, code, name: state.config.name, track: state.config.track, laps: state.config.laps, players: state.players.length, max: MAX_PLAYERS, phase: state.phase }) }
  // Mientras se carga el circuito la página se recarga: ahí se espera mucho más. En carrera se perdona un corte corto.
  const patience = () => LOST * ({ loading: 12, race: 2, quali: 2 }[state.phase] || 1)
  const started = (m) => { if (m.at === gone) return; gone = m.at; if (m.quali) me.qt = null; emit('go', m) }
  const find = (id) => state.players.find((p) => p.id === id)
  function drop(id) {
    const i = state.players.findIndex((p) => p.id === id)
    if (i < 0) return
    const [p] = state.players.splice(i, 1)
    seen.delete(id); emit('left', p)
    if (isHost()) publish()
  }
  const off = transport.on((channel, m) => {
    if (closed || !m || m.v !== VERSION) return
    if (channel === 'lobby') { if (m.t === 'who') announce(); return }
    if (channel !== code || m.from === me.id) return
    seen.set(m.from, transport.now())
    if (m.from === state.host) lastHost = transport.now()
    if (m.t === 'state') {
      // Ante dos anfitriones a la vez gana la revisión más nueva; a igual revisión, el id menor.
      const other = m.state
      if (!other || other.code !== code || (isHost() && (other.rev < state.rev || (other.rev === state.rev && other.host > me.id)))) return
      const before = state.phase
      Object.assign(state, other); lastHost = transport.now()
      if (find(me.id)) joined = true
      else if (joined) { emit('kicked'); return }
      if (before !== state.phase && state.phase === 'loading') { me.loaded = false; me.qt = null }
      emit('state', state)
      if (before !== state.phase) emit('phase', state.phase)
      // Por si el aviso de largada se perdió en un corte breve.
      if ((state.phase === 'race' || state.phase === 'quali') && state.go && transport.now() - state.go.at < 4000) started(state.go)
    } else if (m.t === 'join' && isHost()) {
      const p = cleanPlayer({ ...m.player, id: m.from }), known = find(p.id)
      if (known) Object.assign(known, { ...p, ready: known.ready, team: known.team })
      else if (state.players.length >= MAX_PLAYERS) return send('refused', { to: m.from, why: 'La sala está llena' })
      else if (state.phase !== 'lobby') return send('refused', { to: m.from, why: 'La carrera ya empezó' })
      else { while (state.players.some((q) => q.team === p.team) && state.players.length < 11) p.team = (p.team + 1) % 11; state.players.push(p); emit('joined', p) }
      publish()
    } else if (m.t === 'patch' && isHost() && find(m.from)) {
      const p = find(m.from); Object.assign(p, cleanPlayer({ ...p, ...m.player, id: p.id })); publish(); begin()
    } else if (m.t === 'beat' && isHost()) {
      // El pulso repite si ya cargó: el pedido original se pierde si el anfitrión estaba recargando.
      const p = find(m.from); if (p && m.loaded && !p.loaded && state.phase === 'loading') { p.loaded = true; publish(); begin() } else if (p && state.phase === 'quali' && m.go === state.go?.at && m.qt != null && p.qt == null) { p.qt = cleanPlayer({ qt: m.qt }).qt; publish(); begin() }
    } else if (m.t === 'refused' && m.to === me.id) emit('refused', m.why)
    else if (m.t === 'leave') { if (m.from === state.host) lastHost = -Infinity; drop(m.from); elect() }
    else if (m.t === 'chat' && find(m.from)) say(find(m.from).name, m.text)
    else if (m.t === 'go') { if (!Number.isFinite(m.at) || m.from !== state.host) return; state.phase = m.quali ? 'quali' : 'race'; started(m) }
    else if (m.t === 'snap') emit('snap', m)
    else if (m.t === 'finish') emit('finish', m)
  })
  function say(name, text) { const line = { name, text: cleanName(text, '').slice(0, 120) || '…' }; chat.push(line); if (chat.length > 40) chat.shift(); emit('chat', line) }
  function elect() {
    if (isHost() || !joined || transport.now() - lastHost < patience()) return
    drop(state.host)
    if (state.players[0]?.id === me.id) { state.host = me.id; publish(); emit('host') }
    else if (transport.now() - lastHost > patience() * 2) drop(state.players[0]?.id)
  }
  // Cuando todos cargaron el circuito, el anfitrión fija el instante común: primero la clasificación, si
  // la sala la tiene, y cuando terminaron todos los autos, la carrera.
  function begin() {
    if (!isHost()) return
    const quali = state.phase === 'loading' && !!state.config.quali, seed = 1 + Math.floor(Math.random() * 1e6); let m
    if (state.phase === 'loading' && state.players.every((p) => p.loaded)) m = quali ? { at: transport.now() + 1500, seed, quali: true } : { at: transport.now() + 1200, seed, order: null }
    else if (state.phase === 'quali' && state.players.every((p) => p.qt != null)) { const order = api.grid?.(); if (!order) return; m = { at: transport.now() + 7000, seed, order } }
    if (!m) return
    if (m.quali) state.players.forEach((p) => { p.qt = null })
    state.phase = m.quali ? 'quali' : 'race'; state.go = m; send('go', m); publish(); started(m)
  }
  transport.open('lobby'); transport.open(code)
  if (!host && !resume) send('join', { player: me })
  const api = {
    // La aplicación del anfitrión arma la parrilla con los tiempos de clasificación.
    grid: null,
    code, state, chat, me: () => find(me.id) || me, isHost,
    on: (f) => { listeners.add(f); return () => listeners.delete(f) },
    update() {
      const now = transport.now()
      if (closed || now - lastBeat < BEAT) return
      lastBeat = now
      if (!joined) return send('join', { player: me })
      if (isHost()) { send('state', { state }); announce(); for (const p of [...state.players]) if (p.id !== me.id && now - (seen.get(p.id) ?? (seen.set(p.id, now), now)) > patience()) drop(p.id); begin() }
      else { send('beat', { loaded: me.loaded, qt: me.qt, go: state.go?.at }); elect() }
    },
    patch(data) { if (isHost()) { Object.assign(find(me.id), cleanPlayer({ ...find(me.id), ...data, id: me.id })); publish(); begin() } else { Object.assign(me, data); const p = find(me.id); if (p) Object.assign(p, data); send('patch', { player: data }); emit('state', state) } },
    configure(c, tracks) { if (!isHost() || state.phase !== 'lobby') return; state.config = cleanConfig({ ...state.config, ...c }, tracks); state.players.forEach((p) => { if (p.id !== me.id) p.ready = false }); publish() },
    canStart: () => isHost() && state.phase === 'lobby' && state.players.every((p) => p.ready || p.id === state.host),
    start() { if (!this.canStart()) return false; state.players.forEach((p) => { p.loaded = false; p.qt = null }); state.phase = 'loading'; publish(); emit('phase', 'loading'); return true },
    lobby() { if (!isHost()) return; state.phase = 'lobby'; state.players.forEach((p) => { p.ready = p.loaded = false; p.qt = null }); publish(); emit('phase', 'lobby') },
    say(text) { send('chat', { text }); say(this.me().name, text) },
    snap(data) { send('snap', data) },
    // Campeonato de la sala: lo guarda el anfitrión y viaja con el estado, así sobrevive a un cambio de anfitrión.
    season(s) { if (!isHost()) return; state.season = s; publish() },
    finish(data) { send('finish', data) },
    leave() { if (closed) return; send('leave'); closed = true; off(); transport.leave?.(code) },
  }
  return api
}
// Lista de salas abiertas, armada con los anuncios que llegan al canal común.
export function browseRooms(transport, changed) {
  const rooms = new Map()
  transport.open('lobby')
  const off = transport.on((ch, m) => { if (ch === 'lobby' && m?.t === 'room' && m.v === VERSION) { rooms.set(m.code, { ...m, at: transport.now() }); changed(list()) } })
  const list = () => [...rooms.values()].filter((r) => transport.now() - r.at < 4000)
  const ask = () => { transport.send('lobby', { t: 'who', v: VERSION }); changed(list()) }
  ask()
  return { list, ask, stop: off }
}
