// Contrato de transporte. Todo lo que está arriba (salas, carrera) sólo usa esto:
//   id                      identificador único de este extremo
//   open(channel)           entra a un canal lógico ("lobby" o el código de una sala)
//   send(channel, msg)      difunde un mensaje serializable a los demás del canal
//   on(fn) -> off           recibe (channel, msg)
//   now()                   reloj compartido en ms (un servidor real debe corregir el desfase)
//   close()
// Para jugar por internet alcanza con otra clase que cumpla este contrato
// (WebSocket, WebRTC, etc.) y devolverla desde createTransport().
const uid = () => Math.random().toString(36).slice(2, 10)

// Pestañas o ventanas del mismo navegador. No sale ningún dato de la computadora.
export class LocalTransport {
  constructor(id = uid()) {
    this.id = id
    this.handlers = new Set()
    this.channels = new Map()
  }
  open(name) {
    if (this.channels.has(name)) return
    const ch = new BroadcastChannel('apex.' + name)
    ch.onmessage = (e) => this.handlers.forEach((f) => f(name, e.data))
    this.channels.set(name, ch)
  }
  leave(name) { this.channels.get(name)?.close(); this.channels.delete(name) }
  send(name, msg) { this.channels.get(name)?.postMessage(msg) }
  on(fn) { this.handlers.add(fn); return () => this.handlers.delete(fn) }
  now() { return Date.now() }
  close() { for (const k of [...this.channels.keys()]) this.leave(k) }
}

// Misma interfaz en memoria, para pruebas con latencia y pérdida controladas.
export function memoryHub({ drop = () => false } = {}) {
  const peers = new Set()
  let time = 0
  const queue = []
  class MemoryTransport {
    constructor(id = uid()) { this.id = id; this.handlers = new Set(); this.names = new Set(); peers.add(this) }
    open(n) { this.names.add(n) }
    leave(n) { this.names.delete(n) }
    send(n, msg) { if (this.names.has(n) && !drop(msg)) queue.push([this, n, structuredClone(msg)]) }
    on(fn) { this.handlers.add(fn); return () => this.handlers.delete(fn) }
    now() { return time }
    close() { peers.delete(this) }
  }
  return {
    create: (id) => new MemoryTransport(id),
    advance(ms) {
      time += ms
      for (const [from, n, msg] of queue.splice(0)) for (const p of peers) if (p !== from && p.names.has(n)) p.handlers.forEach((f) => f(n, structuredClone(msg)))
    },
  }
}
export const createTransport = (id) => new LocalTransport(id)
