import { secret } from './remote.js'
// Récords por circuito: cada navegador tiene una identidad propia y una clave que sólo él conoce.
export function createRecords({ url = import.meta.env?.VITE_ROOMS_URL, store = localStorage, get = (...a) => fetch(...a) } = {}) {
  const base = url?.replace(/^ws/, 'http').replace(/\/+$/, '')
  const keep = (k, n) => { let v = store.getItem(k); if (!v) store.setItem(k, (v = secret(n))); return v }
  async function ask(path, options) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 9000)
    try { const r = await get(base + path, { ...options, signal: stop.signal }), m = await r.json().catch(() => ({})); if (!r.ok) throw Error(m.error || 'El servidor no respondió'); return m } catch (e) { throw Error(e.name === 'AbortError' || e instanceof TypeError ? 'No se pudo conectar con los récords' : e.message) } finally { clearTimeout(timer) }
  }
  const post = (path, method, body) => ask(path, { method, body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } })
  return {
    get on() { return !!base }, get id() { return keep('apex2.pid', 14) },
    list(track) { return ask(`/records/${track}?id=${this.id}`) }, ghost: (track, ref) => ask(`/records/${track}/${ref}`),
    send(track, lap) { return post(`/records/${track}`, 'POST', { id: this.id, key: keep('apex2.pkey', 28), ...lap }) },
    forget() { return post('/records', 'DELETE', { id: this.id, key: keep('apex2.pkey', 28) }) },
  }
}
