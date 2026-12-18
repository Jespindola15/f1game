// Versión del protocolo: dos clientes con versiones distintas no se mezclan.
export const VERSION = 4
export const MAX_PLAYERS = 8
const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const makeCode = (random = Math.random) => Array.from({ length: 5 }, () => letters[Math.floor(random() * letters.length)]).join('')
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5)
export const cleanName = (s, fallback = 'Piloto') => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 18) || fallback
const num = (x, a, b, d) => (Number.isFinite(+x) ? Math.min(b, Math.max(a, +x)) : d)
export const defaults = { name: 'Sala de APEX', track: 'suzuka', laps: 3, rivals: 6, level: 'Profesional', damage: true, open: true, weather: 'dynamic', season: 0, quali: true }
export const KINDS = ['soft', 'medium', 'hard', 'inter', 'wet']
export function cleanConfig(c = {}, tracks = null) {
  const out = { ...defaults, ...c }
  return {
    name: cleanName(out.name, defaults.name), track: !tracks || tracks.includes(out.track) ? String(out.track) : defaults.track,
    laps: Math.round(num(out.laps, 1, 78, 3)), rivals: Math.round(num(out.rivals, 0, 14, 6)),
    level: ['Amateur', 'Profesional', 'Élite', 'Adaptable'].includes(out.level) ? out.level : defaults.level, damage: !!out.damage, open: !!out.open, quali: !!out.quali,
    weather: ['dry', 'dynamic', 'light', 'heavy'].includes(out.weather) ? out.weather : 'dynamic', season: [0, 3, 6, 12, 24].includes(+out.season) ? +out.season : 0,
  }
}
export const cleanPlayer = (p) => ({
  id: String(p?.id || '').slice(0, 24), name: cleanName(p?.name), team: Math.round(num(p?.team, 0, 10, 0)),
  compound: ['soft', 'medium', 'hard', 'inter', 'wet'].includes(p?.compound) ? p.compound : 'medium', ready: !!p?.ready, loaded: !!p?.loaded,
  // Tiempo de clasificación: null si todavía no salió, 0 si no marcó una vuelta válida.
  qt: p?.qt == null ? null : num(p.qt, 0, 900, 0),
})
// Estado de un auto en 16 números: lo mínimo para dibujarlo, interpolarlo y chocarlo.
const round = (x, k) => Math.round(x * k) / k
export const packCar = (c) => [round(c.s, 100), round(c.d, 100), round(c.e, 1000), round(c.u, 100), round(c.v, 100), round(c.r, 1000), round(c.steer, 1000), c.gear, Math.round(c.rpm), c.drs ? 1 : 0, round(c.damage.wl, 100), round(c.damage.wr, 100), round(c.damage.rear, 100), [0, 1, 2, 3].reduce((b, i) => b | (c.damage['w' + i] >= 1 ? 1 << i : 0), c.out ? 16 : 0), round((c.damage.left + c.damage.right) / 2, 100), Math.max(0, KINDS.indexOf(c.compound)) + (c.limiter ? 8 : 0) + (c.jack > 0 ? 16 : 0)]
export const validCar = (a) => Array.isArray(a) && a.length === 16 && a.every(Number.isFinite) && Math.abs(a[1]) < 200 && Math.abs(a[3]) < 120
