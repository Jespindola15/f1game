import { CatmullRomCurve3, Vector3 } from 'three'
export const L = 5807,
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  wrap = (s) => ((s % L) + L) % L
const N = 2904,
  ds = L / N
// Hand-authored approximation, metres above the local datum.
const relief = [
  [0, 9],
  [480, 1],
  [730, 2],
  [1380, 18],
  [1770, 29],
  [2100, 22],
  [2350, 16],
  [2640, 17],
  [2800, 23],
  [3160, 29],
  [3600, 40],
  [3900, 37],
  [4360, 28],
  [4700, 26],
  [5000, 25],
  [5350, 20],
  [5620, 13],
  [5807, 9],
]
function height(s) {
  const i = relief.findIndex(([x]) => x > s) - 1,
    [a, y] = relief[i],
    [b, z] = relief[i + 1]
  return y + (z - y) * (0.5 - 0.5 * Math.cos((Math.PI * (s - a)) / (b - a)))
}
export function track(data) {
  const coords = data.features[0].geometry.coordinates,
    [lon, lat] = coords[0]
  const curve = new CatmullRomCurve3(
    coords
      .slice(0, -1)
      .map(
        ([x, y]) =>
          new Vector3((x - lon) * 111320 * Math.cos((lat * Math.PI) / 180), 0, (lat - y) * 110940),
      ),
    true,
  )
  curve.arcLengthDivisions = 10000
  const raw = curve.getLength(),
    pts = curve
      .getSpacedPoints(N)
      .slice(0, N)
      .map((v) => v.multiplyScalar(L / raw))
  const at = (i) => pts[(i + N) % N],
    ang = (i, h = 3) => Math.atan2(at(i + h).x - at(i - h).x, at(i - h).z - at(i + h).z)
  const delta = (x) => Math.atan2(Math.sin(x), Math.cos(x))
  for (let i = 0; i < N; i++) {
    const a = at(i),
      s = i * ds
    a.y = height(s)
    a.h = ang(i)
    a.k = delta(ang(i + 7) - ang(i - 7)) / (14 * ds)
    a.bank = clamp(-a.k * 3, -0.067, 0.067)
    a.width = 6 + 1.5 * Math.exp(-((Math.min(s, L - s) / 390) ** 2)) + 0.35 * Math.sin(s * 0.005)
    a.wall = s > 2280 && s < 2410 ? 11 : s > 4620 && s < 4780 ? 8.8 : s < 380 || s > 5490 ? 10.5 : 18
  }
  // Gradually taper the walls before the bridge and pit straight.
  for (let j = 0; j < 60; j++)
    for (let i = 0; i < N; i++)
      at(i).wall = Math.min(at(i).wall, at(i - 1).wall + 0.22, at(i + 1).wall + 0.22)
  for (let i = 0; i < N; i++) {
    const a = at(i)
    a.grade = (at(i + 1).y - at(i - 1).y) / (2 * ds)
    let k = at(i).k
    a.kerb = Math.abs(k) > 0.004 ? Math.sign(k) : 0
    a.gravel = Math.abs(k) > 0.0025 ? -Math.sign(k) : 0
  }
  function sample(s, d = 0) {
    const f = wrap(s) / ds,
      i = Math.floor(f),
      a = at(i),
      b = at(i + 1),
      t = f - i
    const mix = (k) => a[k] + (b[k] - a[k]) * t,
      h = a.h + delta(b.h - a.h) * t,
      bank = mix('bank'),
      width = mix('width')
    const wall = mix('wall')
    const edge = Math.abs(d) - width,
      side = Math.sign(d)
    const surface =
      edge <= 0
        ? 'asphalt'
        : edge < 1.05 && a.kerb === side
          ? 'kerb'
          : edge > 1.05 && a.gravel === side
            ? 'gravel'
            : 'grass'
    return {
      x: mix('x') + Math.cos(h) * d,
      z: mix('z') + Math.sin(h) * d,
      y: mix('y') + bank * d + (surface === 'kerb' ? 0.046 : 0),
      h,
      bank,
      width,
      k: mix('k'),
      grade: mix('grade'),
      wall,
      surface,
      kerb: a.kerb,
      gravel: a.gravel,
    }
  }
  return { sample, pts, raw, ds }
}
