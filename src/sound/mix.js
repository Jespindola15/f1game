const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const C = 340 // velocidad del sonido
// Reparte los rivales más cercanos entre las voces sin saltar de una a otra en cada cuadro.
export function assign(slots, near) {
  const ids = new Set(near.map((n) => n.id)), free = []
  slots.forEach((s, i) => { if (!ids.has(s)) { slots[i] = null; free.push(i) } })
  for (const n of near) if (!slots.includes(n.id) && free.length) slots[free.shift()] = n.id
  return slots
}
// Tono por efecto Doppler. closing: metros por segundo a los que se acerca.
export const doppler = (closing) => C / (C - clamp(closing, -160, 160))
