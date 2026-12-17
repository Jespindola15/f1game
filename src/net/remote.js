// Transporte por internet: un WebSocket por canal contra el servidor de /server.
const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
export const secret = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => letters[b % letters.length]).join('')
const LOSSY = new Set(['snap', 'beat', 'who', 'ping', 'room', 'state'])
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export class RemoteTransport {
  constructor(url, { id = secret(12), key = secret(24), Socket = globalThis.WebSocket } = {}) {
    Object.assign(this, { url: url.replace(/^http/, 'ws').replace(/\/+$/, ''), id, key, Socket, online: true })
    this.handlers = new Set(); this.links = new Map(); this.offset = 0; this.samples = []; this.syncing = null; this.onfail = null
  }
  clock() { return performance.timeOrigin + performance.now() }
  now() { return this.clock() + this.offset }
  on(fn) { this.handlers.add(fn); return () => this.handlers.delete(fn) }
  open(name) {
    if (this.links.has(name)) return
    const link = { name, ws: null, up: false, queue: [], tries: 0, timer: 0 }
    this.links.set(name, link); this.connect(link)
  }
  connect(link) {
    const ws = (link.ws = new this.Socket(`${this.url}/ws/${link.name}`))
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', id: this.id, key: this.key }))
    ws.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data) } catch { return }
      if (m.t === 'welcome') { link.up = true; link.tries = 0; for (const q of link.queue.splice(0)) ws.send(q); link.ready?.(); return }
      if (m.t === 'pong') return this.sample(m)
      this.handlers.forEach((f) => f(link.name, m))
    }
    ws.onclose = (e) => {
      if (link.ws !== ws) return
      link.up = false; link.ws = null
      if (this.links.get(link.name) !== link) return
      // Los códigos 4000 son decisiones del servidor: reintentar no las cambia.
      if (e.code >= 4000) { this.links.delete(link.name); this.onfail?.(link.name, e.reason || 'El servidor cerró la conexión'); return }
      link.timer = setTimeout(() => this.connect(link), Math.min(8000, 400 * 2 ** link.tries++) * (0.8 + Math.random() * 0.4))
    }
  }
  send(name, msg) {
    const link = this.links.get(name); if (!link) return
    const loose = LOSSY.has(msg.t)
    if (link.up && link.ws.readyState === 1) { if (!loose || link.ws.bufferedAmount < 65536) link.ws.send(JSON.stringify(msg)) }
    else if (!loose && link.queue.length < 20) link.queue.push(JSON.stringify(msg))
  }
  leave(name) {
    const link = this.links.get(name); if (!link) return
    this.links.delete(name); clearTimeout(link.timer); link.ws?.close()
  }
  close() { clearInterval(this.beat); this.syncing = null; for (const k of [...this.links.keys()]) this.leave(k) }
  // Reloj común: se queda con la medición de menor ida y vuelta, la menos contaminada por la red.
  sample({ c, s }) {
    const t = this.clock(), rtt = t - c
    if (!(rtt >= 0) || !Number.isFinite(s)) return
    this.samples.push({ rtt, offset: s + rtt / 2 - t }); if (this.samples.length > 8) this.samples.shift()
    this.arrived?.()
  }
  best() { return this.samples.reduce((a, b) => (b.rtt < a.rtt ? b : a)) }
  ping() { this.send('lobby', { t: 'ping', c: this.clock() }) }
  // Conecta y pone en hora. Hay que esperarla antes de crear una sala o entrar.
  sync() {
    return (this.syncing ??= this.start().catch((e) => { this.syncing = null; this.leave('lobby'); throw e }))
  }
  async start() {
    let timer
    const late = new Promise((_, no) => { timer = setTimeout(() => no(Error('No se pudo conectar con el servidor de salas. Revisá tu conexión y probá de nuevo.')), 12000) })
    const work = (async () => {
      this.open('lobby'); const link = this.links.get('lobby')
      if (!link.up) await new Promise((ok) => (link.ready = ok))
      this.samples = []
      // Seis medidas seguidas sin esperar cada respuesta: no se alarga si la página está ocupada.
      await new Promise((ok) => {
        this.arrived = () => this.samples.length >= 5 && ok()
        for (let i = 0; i < 6; i++) setTimeout(() => this.ping(), i * 40)
      })
      this.arrived = null; this.offset = this.best().offset
    })()
    try { await Promise.race([work, late]) } finally { clearTimeout(timer) }
    clearInterval(this.beat)
    // Sólo corrige mientras hay una sala: sin mensajes el servidor se duerme y no gasta.
    this.beat = setInterval(() => {
      if (this.links.size < 2) return
      this.ping(); const e = this.best().offset - this.offset; this.offset += Math.abs(e) > 1000 ? e : clamp(e, -5, 5)
    }, 10000)
    this.beat.unref?.()
  }
  get delay() { return this.samples.length ? Math.round(this.best().rtt) : 0 }
}
