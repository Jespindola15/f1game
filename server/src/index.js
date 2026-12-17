import { DurableObject } from 'cloudflare:workers'
import { Relay, allowed } from './relay.js'

export default {
  async fetch(request, env) {
    const channel = new URL(request.url).pathname.match(/^\/ws\/(lobby|[A-Z0-9]{5})$/)?.[1]
    if (!channel) return Response.json({ servicio: 'APEX, salas online', ok: true })
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Hace falta WebSocket', { status: 426 })
    if (!allowed(request.headers.get('Origin'), env.ORIGINS)) return new Response('Origen no permitido', { status: 403 })
    return env.ROOMS.get(env.ROOMS.idFromName(channel)).fetch(request)
  },
}
// Un objeto por sala, más uno para la lista de salas abiertas. No guarda nada en disco:
// los datos de cada conexión viajan pegados a ella y sobreviven si el objeto se duerme.
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.relay = new Relay({ sockets: () => ctx.getWebSockets(), read: (ws) => ws.deserializeAttachment(), write: (ws, a) => ws.serializeAttachment(a) })
  }
  fetch(request) {
    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ channel: new URL(request.url).pathname.split('/').pop() })
    return new Response(null, { status: 101, webSocket: client })
  }
  webSocketMessage(ws, raw) { this.relay.message(ws, raw) }
  webSocketClose(ws) { this.relay.close(ws) }
  webSocketError(ws) { this.relay.close(ws) }
}
