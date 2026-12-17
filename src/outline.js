// Dibujo en planta del circuito, girado para ocupar el ancho.
export function outlinePath(pts, w = 430, h = 215, pad = 15, count = 260) {
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z), ax = (Math.max(...xs) + Math.min(...xs)) / 2, az = (Math.max(...zs) + Math.min(...zs)) / 2
  const k = Math.min((w - 2 * pad) / (Math.max(...zs) - Math.min(...zs)), (h - 2 * pad) / (Math.max(...xs) - Math.min(...xs)))
  const at = (x, z) => [w / 2 + (z - az) * k, h / 2 - (x - ax) * k], step = Math.ceil(pts.length / count)
  return { at, d: 'M' + pts.filter((_, i) => i % step === 0).map((p) => at(p.x, p.z).map((v) => v.toFixed(1)).join(' ')).join('L') + 'Z' }
}

