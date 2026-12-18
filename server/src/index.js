import { DurableObject } from 'cloudflare:workers'
import { Relay, allowed } from './relay.js'
import { Board, MAX } from './board.js'

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if (path.startsWith('/records')) return records(request, env, path)
    const channel = path.match(/^\/ws\/(lobby|[A-Z0-9]{5})$/)?.[1]
    if (!channel) return Response.json({ servicio: 'APEX, salas online', ok: true })
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Hace falta WebSocket', { status: 426 })
    if (!allowed(request.headers.get('Origin'), env.ORIGINS)) return new Response('Origen no permitido', { status: 403 })
    return env.ROOMS.get(env.ROOMS.idFromName(channel)).fetch(request)
  },
}
// /records/<circuito>            GET: tabla. POST: manda una vuelta.
// /records/<circuito>/<piloto>   GET: su fantasma.
// /records                       DELETE: borra los tiempos propios.
async function records(request, env, path) {
  const origin = request.headers.get('Origin'), ok = allowed(origin, env.ORIGINS), head = { 'Access-Control-Allow-Origin': ok ? origin : 'null', 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' }
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: head })
  if (!ok) return Response.json({ error: 'Origen no permitido' }, { status: 403, headers: head })
  const [, , track = '', who = ''] = path.split('/'), say = (body, status = 200) => Response.json(body, { status, headers: { ...head, 'Cache-Control': 'no-store' } })
  const board = env.BOARD.get(env.BOARD.idFromName('laps'))
  try {
    if (request.method === 'GET') { const r = who ? await board.ghost(track, who) : await board.list(track, new URL(request.url).searchParams.get('id') || ''); return r ? say(r) : say({ error: 'No existe' }, 404) }
    if (Number(request.headers.get('Content-Length') || 0) > MAX.body) return say({ error: 'Demasiado grande' }, 413)
    const text = await request.text(); if (text.length > MAX.body) return say({ error: 'Demasiado grande' }, 413)
    const m = JSON.parse(text), r = request.method === 'DELETE' ? await board.drop(m.id, m.key) : await board.put(track, m); return say(r, r.status)
  } catch { return say({ error: 'Pedido inválido' }, 400) }
}
export class Records extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.board = new Board(ctx.storage.sql) }
  list(track, id) { return this.board.list(track, id) }
  ghost(track, id) { return this.board.ghost(track, id) }
  put(track, m) { return this.board.put(track, m) }
  drop(id, key) { return this.board.drop(id, key) }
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
