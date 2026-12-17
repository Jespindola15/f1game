// Reparte mensajes entre los jugadores de un canal. No depende de Cloudflare: se prueba en Node.
// Lo que garantiza: nadie puede hablar en nombre de otro, sólo el anfitrión cambia la sala o
// larga la carrera, y nadie puede inundar a los demás.
export const LIMITS = { size: 16384, rate: 45, burst: 90, strikes: 600, room: 10, lobby: 300, silent: 6000 }
const ROOM = new Set(['state', 'join', 'patch', 'refused', 'leave', 'chat', 'go', 'snap', 'finish', 'beat'])
const HOST = new Set(['state', 'go', 'refused'])
const word = (s, a, b) => typeof s === 'string' && s.length >= a && s.length <= b && /^[A-Za-z0-9_-]+$/.test(s)

export class Relay {
  // sockets() devuelve las conexiones vivas. read y write guardan los datos de cada una.
  constructor({ sockets, read, write, now = Date.now }) {
    Object.assign(this, { sockets, read, write, now })
    this.flow = new WeakMap(); this.heard = new Map(); this.host = null; this.asked = -Infinity
    for (const ws of sockets()) { const a = read(ws); if (a?.host) this.host = a.id }
  }
  peers() { return this.sockets().filter((ws) => this.read(ws)?.id && ws.readyState === 1) }
  close(ws, code, why) { try { ws.close(code, why) } catch {} }
  allow(ws) {
    const t = this.now(), f = this.flow.get(ws) || { n: LIMITS.burst, t, bad: 0, chat: 5 }
    const dt = Math.max(0, t - f.t) / 1000
    f.n = Math.min(LIMITS.burst, f.n + dt * LIMITS.rate); f.chat = Math.min(5, f.chat + dt); f.t = t; this.flow.set(ws, f)
    if (f.n >= 1) { f.n--; return f }
    if (++f.bad > LIMITS.strikes) this.close(ws, 4029, 'Demasiados mensajes')
    return null
  }
  message(ws, raw) {
    if (typeof raw !== 'string' || raw.length > LIMITS.size) return this.close(ws, 4400, 'Mensaje inválido')
    const flow = this.allow(ws); if (!flow) return
    let m; try { m = JSON.parse(raw) } catch { return this.close(ws, 4400, 'Mensaje inválido') }
    if (!m || typeof m !== 'object' || Array.isArray(m)) return
    const me = this.read(ws) || {}
    if (!me.id) return this.hello(ws, me, m)
    if (m.t === 'ping') return ws.send(JSON.stringify({ t: 'pong', c: m.c, s: this.now() }))
    this.heard.set(me.id, this.now())
    if (me.channel === 'lobby') {
      if (m.t === 'who') { if (this.now() - this.asked < 900) return; this.asked = this.now() }
      else if (m.t !== 'room' || !/^[A-Z0-9]{5}$/.test(m.code)) return
    } else {
      if (!ROOM.has(m.t)) return
      if (m.t === 'chat' && flow.chat-- < 1) { flow.chat = 0; return }
      if (m.t === 'state' && this.host !== me.id) { if (this.hosted()) return; this.crown(ws, me) }
      if (HOST.has(m.t) && this.host !== me.id) return
      if (m.t === 'leave' && this.host === me.id) { this.host = null; this.write(ws, { ...me, host: false }) }
    }
    m.from = me.id
    const text = JSON.stringify(m)
    for (const p of this.peers()) if (p !== ws) try { p.send(text) } catch {}
  }
  hello(ws, me, m) {
    if (m.t !== 'hello' || !word(m.id, 4, 24) || !word(m.key, 16, 64)) return this.close(ws, 4400, 'Saludo inválido')
    const others = this.peers(), twin = others.find((p) => this.read(p).id === m.id), before = twin && this.read(twin)
    // La clave la inventa cada navegador: sin ella no se puede tomar el lugar de otro jugador.
    if (twin && before.key !== m.key) return this.close(ws, 4003, 'Ese jugador ya está conectado')
    if (!twin && others.length >= (me.channel === 'lobby' ? LIMITS.lobby : LIMITS.room)) return this.close(ws, 4004, 'La sala está llena')
    this.write(ws, { ...me, id: m.id, key: m.key, host: !!before?.host })
    if (twin) { this.write(twin, { channel: me.channel }); this.close(twin, 4001, 'Abriste la sala en otra ventana') }
    this.heard.set(m.id, this.now())
    ws.send(JSON.stringify({ t: 'welcome', s: this.now() }))
  }
  hosted() { return !!this.host && this.peers().some((p) => this.read(p).id === this.host) && this.now() - (this.heard.get(this.host) ?? 0) < LIMITS.silent }
  crown(ws, me) {
    for (const p of this.peers()) { const a = this.read(p); if (a.host) this.write(p, { ...a, host: false }) }
    this.host = me.id; this.write(ws, { ...me, host: true })
  }
}
export function allowed(origin, list) {
  return String(list || '').split(',').some((rule) => {
    const re = '^' + rule.trim().split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[A-Za-z0-9-]+') + '$'
    return rule.trim() && new RegExp(re).test(origin || '')
  })
}
