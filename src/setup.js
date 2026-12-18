// Puesta a punto. Cada valor va de -5 a 5 alrededor del auto equilibrado, salvo el reparto de frenos.
const clamp = (x, a, b) => Math.min(b, Math.max(a, Number.isFinite(x) ? x : 0))
export const NEUTRAL = { front: 0, rear: 0, stiff: 0, bias: 56 }
export const PRESETS = {
  base: { name: 'Equilibrado', ...NEUTRAL },
  recta: { name: 'Más recta', front: -4, rear: -5, stiff: 1, bias: 56 },
  curva: { name: 'Más curva', front: 4, rear: 5, stiff: 2, bias: 57 },
  lluvia: { name: 'Lluvia', front: 3, rear: 4, stiff: -4, bias: 54 },
}
export const tidy = (s) => ({ front: clamp(+s?.front, -5, 5), rear: clamp(+s?.rear, -5, 5), stiff: clamp(+s?.stiff, -5, 5), bias: clamp(+s?.bias || 56, 50, 62) })
// Lo que cambia en la física. Más alerón: más carga y más freno al aire. Suspensión dura: la
// carga trabaja mejor y el auto responde antes, pero salta en los pianos, pierde en mojado y gasta más goma.
export function traits(setup) {
  const { front, rear, stiff, bias } = tidy(setup)
  return { front: (1 + 0.026 * front) * (1 + 0.005 * stiff), rear: (1 + 0.026 * rear) * (1 + 0.005 * stiff), drag: 0.0082 * (0.7 * front + 1.3 * rear), hand: 1 + 0.022 * stiff, kerb: 1 - 0.018 * stiff, wet: 0.014 * stiff, wear: 1 + 0.022 * stiff, bias: bias / 100, power: 1 }
}
// Auto más o menos desarrollado (modo carrera): carga, potencia, arrastre y cuidado de la goma sobre la misma puesta a punto.
export const develop = (t, car) => (car ? { ...t, front: t.front * car.load, rear: t.rear * car.load, drag: t.drag + car.drag, power: t.power * car.power, wear: t.wear * car.wear } : t)
// Resumen para el menú: cuánto cambia la velocidad final y la carga respecto del equilibrado.
export function summary(setup) {
  const t = traits(setup), load = (0.46 * t.front + 0.54 * t.rear - 1) * 100, top = 342 * ((0.5 / (0.5 + t.drag)) ** 0.145 - 1), lean = t.front - t.rear
  const n = (x, u) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(Math.round(x))} ${u}`
  return `Velocidad final ${n(top, 'km/h')}, carga en curva ${n(load, '%')}. ${lean > 0.03 ? 'Dobla más de trompa: puede irse de cola.' : lean < -0.03 ? 'Cola firme: cuesta más doblar.' : 'Balance neutro.'}`
}
