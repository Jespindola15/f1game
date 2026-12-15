import * as T from 'three'
export const vec = (...p) => new T.Vector3(...p)
export function canvas(w, h, paint) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  paint(el.getContext('2d'), w, h)
  const m = new T.CanvasTexture(el)
  m.colorSpace = T.SRGBColorSpace
  m.anisotropy = 4
  return m
}
export function random(seed) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296
}
export function material(color, roughness = 0.5, metalness = 0) {
  return new T.MeshStandardMaterial({ color, roughness, metalness })
}
export function mesh(parent, g, m, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(g, m)
  o.position.set(x, y, z)
  o.castShadow = true
  o.receiveShadow = true
  parent.add(o)
  return o
}
export function group(parent, name, x = 0, y = 0, z = 0) {
  const o = new T.Group()
  o.name = name
  o.position.set(x, y, z)
  parent.add(o)
  return o
}
export function box(p, m, x, y, z, w, h, d) {
  return mesh(p, new T.BoxGeometry(w, h, d), m, x, y, z)
}
export function rod(p, m, a, b, r) {
  const v = vec(...b).sub(vec(...a)),
    center = vec(...a).addScaledVector(v, 0.5)
  const o = mesh(p, new T.CylinderGeometry(r, r, v.length(), 10), m, ...center.toArray())
  o.quaternion.setFromUnitVectors(vec(0, 1, 0), v.normalize())
  return o
}
export function label(text, bg, fg, w = 1024, h = 128) {
  return canvas(w, h, (ctx, w, h) => {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = fg
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'italic 1000 ' + h * 0.73 + 'px Arial'
    ctx.fillText(text, w / 2, h * 0.54, w * 0.94)
  })
}
