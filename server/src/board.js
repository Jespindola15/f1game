// Mejores vueltas de cada circuito. No depende de Cloudflare: recibe una base con exec() y se prueba en Node.
// Lo que controla: que la vuelta sea posible, que el fantasma la respalde y que nadie pise el tiempo de otro.
export const LENGTH = {"suzuka": 5862, "melbourne": 5278, "shanghai": 5451, "sakhir": 5412, "jeddah": 6174, "miami": 5412, "montreal": 4361, "monaco": 3337, "barcelona": 4657, "spielberg": 4318, "spa": 7004, "silverstone": 5891, "budapest": 4381, "zandvoort": 4259, "monza": 5793, "madrid": 5416, "baku": 6003, "singapore": 4940, "austin": 5513, "mexico": 4304, "interlagos": 4309, "lasvegas": 6201, "lusail": 5419, "yasmarina": 5281}
export const MAX = { rows: 200, top: 50, body: 90000, wait: 4000 }
const word = (s, a, b) => typeof s === 'string' && s.length >= a && s.length <= b && /^[A-Za-z0-9_-]+$/.test(s)
const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18) || 'Piloto'
// El fantasma trae diez posiciones por segundo: [distancia, lateral, ángulo]. Se tolera algún tirón del navegador.
export function checkGhost(ghost, time, length) {
  if (!Array.isArray(ghost) || Math.abs(ghost.length - time * 10) > 15) return 'El fantasma no coincide con el tiempo'
  let gone = 0, fastest = 0
  for (let i = 0; i < ghost.length; i++) {
    const g = ghost[i]; if (!Array.isArray(g) || g.length !== 3 || !g.every(Number.isFinite) || g[0] < -1 || g[0] > length + 1 || Math.abs(g[1]) > 60 || Math.abs(g[2]) > 7) return 'Fantasma inválido'
    if (i) { let d = g[0] - ghost[i - 1][0]; if (d < -length / 2) d += length; if (d < -2 || d > 45) return 'El fantasma salta'; gone += d; fastest = Math.max(fastest, d) }
  }
  return Math.abs(gone - length) < 45 ? null : 'El fantasma no da la vuelta completa'
}
export class Board {
  constructor(sql, now = Date.now) {
    this.sql = sql; this.now = now; this.last = new Map()
    sql.exec('CREATE TABLE IF NOT EXISTS laps (track TEXT, id TEXT, key TEXT, name TEXT, team INTEGER, time REAL, splits TEXT, at INTEGER, ghost TEXT, PRIMARY KEY (track, id))')
    sql.exec('CREATE INDEX IF NOT EXISTS fast ON laps (track, time)')
  }
  all(q, ...a) { return this.sql.exec(q, ...a).toArray() }
  list(track, id = '') {
    if (!LENGTH[track]) return null
    const rows = this.all('SELECT id, name, team, time, at FROM laps WHERE track = ? ORDER BY time, at LIMIT ?', track, MAX.top), out = rows.map((r, i) => ({ pos: i + 1, ref: r.id, name: r.name, team: r.team, time: r.time, at: r.at }))
    const mine = this.all('SELECT time, at FROM laps WHERE track = ? AND id = ?', track, String(id))[0]
    const pos = mine ? this.all('SELECT COUNT(*) AS n FROM laps WHERE track = ? AND (time < ? OR (time = ? AND at < ?))', track, mine.time, mine.time, mine.at)[0].n + 1 : 0
    return { track, total: this.all('SELECT COUNT(*) AS n FROM laps WHERE track = ?', track)[0].n, rows: out, mine: mine ? { pos, time: mine.time } : null }
  }
  ghost(track, id) { const r = this.all('SELECT name, team, time, ghost FROM laps WHERE track = ? AND id = ?', track, String(id))[0]; return r ? { name: r.name, team: r.team, time: r.time, ghost: JSON.parse(r.ghost) } : null }
  put(track, m) {
    const length = LENGTH[track]; if (!length) return { status: 404, error: 'Circuito desconocido' }
    if (!word(m?.id, 8, 24) || !word(m?.key, 16, 64)) return { status: 400, error: 'Identidad inválida' }
    const t = this.now(); if (t - (this.last.get(m.id) ?? -1e9) < MAX.wait) return { status: 429, error: 'Esperá unos segundos' }
    this.last.set(m.id, t); if (this.last.size > 2000) this.last.delete(this.last.keys().next().value)
    const time = Math.round(Number(m.time) * 1000) / 1000
    // Ningún auto puede promediar más de 82 m/s en una vuelta completa.
    if (!Number.isFinite(time) || time < length / 82 || time > 400) return { status: 422, error: 'Tiempo imposible' }
    const why = checkGhost(m.ghost, time, length); if (why) return { status: 422, error: why }
    const old = this.all('SELECT key, time FROM laps WHERE track = ? AND id = ?', track, m.id)[0]
    if (old && old.key !== m.key) return { status: 403, error: 'Ese piloto es de otra persona' }
    const name = clean(m.name), team = Math.max(0, Math.min(30, Math.floor(Number(m.team) || 0))), splits = JSON.stringify((Array.isArray(m.splits) ? m.splits : []).slice(0, 3).map((x) => Math.round(Number(x) * 1000) / 1000 || 0))
    if (old && old.time <= time) { this.sql.exec('UPDATE laps SET name = ?, team = ? WHERE track = ? AND id = ?', name, team, track, m.id); return { status: 200, better: false, ...this.list(track, m.id) } }
    this.sql.exec('INSERT OR REPLACE INTO laps (track, id, key, name, team, time, splits, at, ghost) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', track, m.id, m.key, name, team, time, splits, t, JSON.stringify(m.ghost))
    this.sql.exec('DELETE FROM laps WHERE track = ? AND id NOT IN (SELECT id FROM laps WHERE track = ? ORDER BY time, at LIMIT ?)', track, track, MAX.rows)
    return { status: 200, better: true, ...this.list(track, m.id) }
  }
  // Cada uno puede borrar sus propios tiempos.
  drop(id, key) { const n = this.all('SELECT COUNT(*) AS n FROM laps WHERE id = ? AND key = ?', String(id), String(key))[0].n; this.sql.exec('DELETE FROM laps WHERE id = ? AND key = ?', String(id), String(key)); return { status: 200, gone: n } }
}
