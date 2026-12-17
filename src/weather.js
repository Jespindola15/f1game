import { clamp } from './clamp.js'
// Clima determinista: con la misma semilla todos los jugadores de una sala ven la misma lluvia.
export const MODES = { dry: 'Seco', dynamic: 'Variable', light: 'Llovizna', heavy: 'Lluvia fuerte' }
// Probabilidad de lluvia en la semana de carrera y temperatura del aire, aproximadas por sede.
export const CLIMATE = { suzuka: [0.35, 17], melbourne: [0.25, 20], shanghai: [0.3, 18], sakhir: [0.02, 24], jeddah: [0.01, 27], miami: [0.35, 29], montreal: [0.4, 21], monaco: [0.2, 21], barcelona: [0.15, 24], spielberg: [0.4, 22], spa: [0.55, 19], silverstone: [0.4, 20], budapest: [0.25, 28], zandvoort: [0.4, 19], monza: [0.2, 26], madrid: [0.12, 27], baku: [0.08, 25], singapore: [0.4, 29], austin: [0.18, 25], mexico: [0.12, 20], interlagos: [0.5, 23], lasvegas: [0.03, 14], lusail: [0.01, 25], yasmarina: [0.01, 26] }
export function createWeather({ mode = 'dry', seed = 1, venue = 'spa', length = 600 } = {}) {
  const hash = (n) => { const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x) }
  const noise = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return hash(i) * (1 - u) + hash(i + 1) * u }
  const [chance, air] = CLIMATE[venue] || [0.3, 22], span = clamp(length / 3.2, 110, 900), shift = hash(99) * 50
  // Nubes en dos escalas: el frente grande y los chaparrones dentro de él.
  const cloudAt = (t) => { if (mode === 'dry') return 0.28 * noise(t / 500 + shift); const front = noise(t / span + shift) * 0.72 + noise((t / span) * 2.7 + shift * 2) * 0.28; return mode === 'dynamic' ? front : mode === 'light' ? 0.66 + 0.2 * front : 0.86 + 0.14 * front }
  const gate = mode === 'dynamic' ? 0.74 - 0.42 * Math.max(chance, 0.22) : 0.6
  const rainAt = (t) => { if (mode === 'dry') return 0; const c = cloudAt(t), k = clamp((c - gate) / (1 - gate), 0, 1); return mode === 'heavy' ? 0.7 + 0.3 * k : mode === 'light' ? 0.16 + 0.22 * k : clamp(k * 1.9, 0, 1) }
  const W = { mode, air, rain: 0, wet: mode === 'heavy' ? 0.82 : mode === 'light' ? 0.32 : 0, dryline: 0, cloud: 0, track: air + 12, t: 0, rainAt,
    // Pronóstico: cuánto falta para que cambie, en segundos, hasta diez minutos.
    forecast() { const now = rainAt(W.t) > 0.04; for (let q = 20; q <= 600; q += 20) if (rainAt(W.t + q) > 0.04 !== now) return { in: q, rain: !now, hard: rainAt(W.t + q + 60) > 0.55 }; return null },
    tick(to) {
      while (W.t < to) {
        const h = 0.25; W.t += h; W.rain = rainAt(W.t); W.cloud = clamp(Math.max(cloudAt(W.t), W.rain * 0.9), 0, 1)
        // El agua se acumula según la lluvia y se evapora con calor, sol y el paso de los autos.
        const level = clamp(W.rain * 1.12, 0, 1)
        W.wet += h * (W.rain > 0.03 && level > W.wet ? (level - W.wet) * 0.03 + 0.0012 : -(0.0016 + 0.0021 * (1 - W.cloud) + air * 0.00003)); W.wet = clamp(W.wet, 0, 1)
        W.dryline += h * (W.rain < 0.12 ? 0.012 : -0.06); W.dryline = clamp(W.dryline, 0, 1)
        W.track += h * 0.01 * (air + 16 * (1 - W.cloud) - 9 * W.wet - W.track)
      }
      return W
    },
  }
  W.rain = rainAt(0); W.cloud = cloudAt(0)
  return W
}
export const DRY = { wet: 0, rain: 0, dryline: 0, track: 34 }
// Agua que encuentra una rueda: la trazada se seca primero.
export const filmAt = (sky, off) => sky.wet * (1 - 0.55 * sky.dryline * Math.exp(-((off / 2.2) ** 2)))
const curve = (pts, x) => { for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, p] = pts[i - 1], [b, q] = pts[i]; return p + ((q - p) * (x - a)) / (b - a) } return pts.at(-1)[1] }
const HOLD = { dry: [[0, 1], [0.06, 0.96], [0.2, 0.78], [0.45, 0.56], [1, 0.36]], inter: [[0, 0.9], [0.1, 0.9], [0.3, 0.87], [0.55, 0.76], [1, 0.53]], wet: [[0, 0.83], [0.3, 0.81], [0.6, 0.76], [1, 0.66]] }
export const wetGrip = (kind, film) => curve(HOLD[kind] || HOLD.dry, film)
// Compuesto más rápido para el agua que hay.
export const bestFor = (wet) => (wet < 0.17 ? 'dry' : wet < 0.62 ? 'inter' : 'wet')
