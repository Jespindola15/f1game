import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Sky } from 'three/addons/objects/Sky.js'

import { L } from './track.js'
import { canvas, random, material, mesh, vec, label } from './art.js'
const rand = random(8421)
function texture(color, noise, road = false) {
  const map = canvas(512, 512, (c, w, h) => {
    const im = c.createImageData(w, h)
    for (let i = 0; i < w * h; i++) {
      const x = i % w,
        j = i >> 9
      const n =
        (rand() + rand() - 1) * noise +
        4 * Math.sin(j * 0.061 + x * 0.098) +
        3 * Math.cos(x * 0.135 - j * 0.012)
      const wear = road ? 18 * Math.exp(-(((x - 211) / 92) ** 2)) + 9 * Math.sin(x * 0.085) ** 16 : 0
      for (let k = 0; k < 3; k++) im.data[i * 4 + k] = color[k] + n - wear
      im.data[i * 4 + 3] = 255
    }
    c.putImageData(im, 0, 0)
    if (road)
      for (let i = 0; i < 105; i++) {
        c.fillStyle = 'rgba(20,18,25,' + rand() * 0.16 + ')'
        c.fillRect(80 + rand() * 325, rand() * h, rand() * 3, 100 + rand() * 200)
      }
  })
  map.wrapT = map.wrapS = T.RepeatWrapping
  return map
}
function treeMap() {
  return canvas(512, 640, (c) => {
    const branch = (x, y, len, a, depth) => {
      const X = x + Math.sin(a) * len,
        Y = y - Math.cos(a) * len
      c.strokeStyle = '#473e30'
      c.lineWidth = depth * depth * 0.52
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(X, Y)
      c.stroke()
      if (depth > 1)
        for (const side of [-1, 1, 0])
          branch(X, Y, len * (0.56 + 0.16 * rand()), a * 0.7 + side * (0.45 + rand() * 0.67), depth - 1)
      else
        for (let i = 0; i < 95; i++) {
          const x1 = X + (rand() - 0.5) * 80,
            y1 = Y + (rand() - 0.5) * 90
          const light = 13 + rand() * 15 + (Y - y1) * 0.23
          c.fillStyle = 'hsl(' + (79 + rand() * 29) + ',36%,' + light + '%)'
          c.beginPath()
          c.arc(x1, y1, rand() * 9 + 2, 0, Math.PI * 2)
          c.fill()
        }
    }
    branch(256, 642, 176, 0, 6)
  })
}
export function world(scene, renderer, road, quality) {
  const sky = new Sky()
  sky.scale.setScalar(3200)
  scene.add(sky)
  const u = sky.material.uniforms
  u.turbidity.value = 5
  u.rayleigh.value = 1.69
  u.mieCoefficient.value = 0.004
  u.sunPosition.value.set(-0.6, 0.51, 0.54)
  scene.fog = new T.FogExp2(0xb8cfdf, 0.00165)
  const pm = new T.PMREMGenerator(renderer)
  const hd = new Float32Array(512 * 256 * 4)
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 512; x++) {
      const h = y / 256,
        phi = (x / 512) * 6.283
      const glint = Math.pow(Math.max(0, Math.cos(phi * 4)), 24)
      const daylight = h < 0.5 ? 0.43 : 0.95 + 2.6 * (1 - h)
      const env = daylight + Math.exp(-((h - 0.54) ** 2) * 920) * glint * 8
      hd.set([env * 0.97, env, env * (h > 0.5 ? 1.24 : 0.88), 1], (y * 512 + x) * 4)
    }
  const hdr = new T.DataTexture(hd, 512, 256, T.RGBAFormat, T.FloatType)
  hdr.mapping = T.EquirectangularReflectionMapping
  hdr.needsUpdate = true
  scene.environment = pm.fromEquirectangular(hdr).texture
  scene.environmentIntensity = 0.42
  pm.dispose()
  hdr.dispose()
  const sun = new T.DirectionalLight(0xffecd2, 2.45)
  scene.add(sun, sun.target, new T.HemisphereLight(0xf5f9ff, 0xcdb698, 1.37))
  sun.castShadow = quality > 0
  sun.shadow.mapSize.setScalar([512, 1536, 2048][quality])
  Object.assign(sun.shadow.camera, { left: -24, right: 24, bottom: -24, top: 24, near: 2, far: 170 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.024
  sun.shadow.bias = -0.00025
  const asphalt = texture([89, 90, 94], 38, true)
  const roadMat = new T.MeshStandardMaterial({
    map: asphalt,
    roughness: 0.83,
    bumpMap: asphalt,
    bumpScale: 0.013,
    roughnessMap: asphalt,
  })
  roadMat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\n roughnessFactor=0.67+0.29*roughnessFactor;',
    )
  }
  const green = new T.MeshStandardMaterial({ map: texture([103, 130, 65], 83), roughness: 1 })
  const gravel = new T.MeshStandardMaterial({ map: texture([176, 157, 132], 93), roughness: 1 })
  const white = material(0xf3f0dc),
    red = material(0xd32523),
    steel = material(0x9ba4ad, 0.44, 0.4),
    coal = material(0x343e4c),
    glass = material(0x32445a, 0.19, 0.69)
  const banner = new T.MeshBasicMaterial({
    map: label('A P E X     /     M O T O R S P O R T', '#e83223', 'white'),
  })
  const ads = new T.MeshBasicMaterial({ map: label('S U Z U K A   //   0 2', '#132031', 'white') })
  const crowd = new T.MeshLambertMaterial({
    map: canvas(1024, 256, (c) => {
      c.fillStyle = '#24232a'
      c.fillRect(0, 0, 1024, 256)
      for (let y = 0; y < 256; y += 15)
        for (let x = 0; x < 1024; x += 11) {
          if (rand() < 0.12) continue
          c.fillStyle = ['#ba2423', '#efefdc', '#303853', '#d64f24', '#5989a5', '#949491'][
            Math.floor(rand() * 6)
          ]
          c.fillRect(x, y + 3, 10, 11)
          c.fillStyle = '#bc896a'
          c.fillRect(x + 2, y, 6, 5)
        }
    }),
  })
  const fence = new T.MeshBasicMaterial({
    alphaTest: 0.42,
    side: T.DoubleSide,
    map: canvas(128, 128, (c) => {
      c.strokeStyle = '#606568'
      c.lineWidth = 1.6
      for (let i = -128; i <= 256; i += 16) {
        c.beginPath()
        c.moveTo(i, 0)
        c.lineTo(i + 128, 128)
        c.moveTo(i, 0)
        c.lineTo(i - 128, 128)
        c.stroke()
      }
    }),
  })
  fence.map.wrapS = fence.map.wrapT = T.RepeatWrapping
  const sample = road.sample,
    ds = road.ds
  const unit = new T.BoxGeometry(),
    batches = new Map(),
    dummy = new T.Object3D()
  function block(mat, s, d, y, w, h, l, tilt = 0, geo = unit) {
    const p = sample(s, d)
    dummy.position.set(p.x, p.y + y, p.z)
    dummy.rotation.set(0, -p.h, tilt, 'YXZ')
    dummy.scale.set(w, h, l)
    dummy.updateMatrix()
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat).push({ s, m: dummy.matrix.clone(), geo })
  }
  // Split mesh strips into cullable sectors. Use the distance coordinate for both layers of the bridge.
  for (let start = 0; start < road.pts.length; start += 120) {
    const buffers = new Map()
    function strip(mat, i, x1, x2, y1, y2, x3 = x1, x4 = x2, repeat = 8) {
      if (!buffers.has(mat)) buffers.set(mat, { p: [], uv: [], idx: [] })
      const { p, uv, idx } = buffers.get(mat),
        k = p.length / 3
      for (const [j, d, y, t] of [
        [i, x1, y1, 0],
        [i, x2, y2, 1],
        [i + 1, x3, y1, 0],
        [i + 1, x4, y2, 1],
      ]) {
        const a = sample(j * ds),
          b = sample(j * ds, d)
        p.push(b.x, a.y + a.bank * d + y, b.z)
        uv.push(t * (mat === green || mat === gravel ? Math.abs(x1 - x2) / 5 : 1), (j * ds) / repeat)
      }
      idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
    }
    for (let i = start; i < Math.min(start + 120, road.pts.length); i++) {
      const s = i * ds,
        p = sample(s),
        q = sample(s + ds),
        w = p.width,
        v = q.width
      const bridge = s > 4640 && s < 4740
      strip(roadMat, i, -w, w, 0, 0, -v, v, 17)
      if (i === 0) block(white, 0, 0, 0.012, 2 * w, 0.013, 0.34)
      if (bridge) strip(coal, i, -9, 9, -0.77, -0.77)
      for (const side of [-1, 1]) {
        const a = w * side,
          b = v * side,
          m = p.wall * side,
          n = q.wall * side
        strip(
          white,
          i,
          a - side * 0.22,
          a - side * 0.075,
          0.012,
          0.012,
          b - side * 0.22,
          b - side * 0.075,
        )
        strip(
          p.kerb === side ? (i % 2 ? red : white) : green,
          i,
          a,
          a + side * 1.05,
          p.kerb === side ? 0.046 : 0,
          p.kerb === side ? 0.046 : 0,
          b,
          b + side * 1.05,
        )
        strip(p.gravel === side ? gravel : green, i, a + side * 1.05, m, 0, 0, b + side * 1.05, n)
        if (!bridge && Math.abs(s - 2322) > 55) strip(green, i, m, side * 49, 0, -2, n, side * 49)
        strip(i % 24 < 12 ? white : red, i, m, m, -0.07, 0.94, n, n)
        strip(steel, i, m, m + side * 0.31, 0.95, 0.95, n, n + side * 0.31)
        strip(fence, i, m, m, 0.95, 3.55, n, n, 3)
        if (i % 3 === 0) block(steel, s, m, 1.76, 0.079, 3.55, 0.082)
        if (i % 43 === 0 && !bridge)
          block(i % 2 ? ads : banner, s, m + side * 0.18, 1.65, 0.11, 1.38, 10)
        if ((s < 304 || s > 5670) && i % 6 === 0) {
          block(white, s, side * 3, 0.018, 2, 0.012, 0.14)
          block(white, s + 0.57, side * 3.97, 0.018, 0.11, 0.012, 1.1)
        }
      }
    }
    for (const [mat, { p, uv, idx }] of buffers) {
      mat.side = T.DoubleSide
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      g.setIndex(idx)
      g.computeVertexNormals()
      const o = mesh(scene, g, mat)
      o.castShadow = false
    }
  }
  // Pit lane and covered grandstands
  for (let s = -160; s < 327; s += 12) {
    block(white, s, 24, 4, 13, 8, 11.99)
    block(glass, s, 17.45, 5.83, 0.15, 2.63, 11.87)
    block(coal, s, 17.41, 1.96, 0.16, 3.78, 10.76)
    block(steel, s, 23, 8.36, 16, 0.37, 12)
    block(s % 24 ? banner : ads, s, 16.95, 4.02, 0.45, 0.86, 11.95)
    block(roadMat, s, 14, -0.06, 7, 0.1, 12)
    block(crowd, s, -21, 5.05, 20, 0.47, 12, -0.42)
    block(coal, s, -30, 4.5, 0.29, 9, 12)
    block(white, s, -21, 4.9, 20, 0.15, 0.88, -0.42)
    block(steel, s, -21, 14.2, 15, 0.29, 0.26, -0.07)
    block(banner, s, -13.8, 14.72, 0.11, 0.81, 11.97)
    block(glass, s, 17.37, 1.91, 0.15, 3.61, 9.76)
    for (const j of [-4, -2, 0, 2, 4]) block(white, s + j, 17.3, 5.8, 0.11, 2.6, 0.085)
    block(white, s, -30, 7.9, 0.37, 15.8, 0.34)
    block(steel, s, -23, 15, 19, 0.44, 12, -0.06)
    block(coal, s, -14, 14.88, 0.18, 0.59, 12)
  }
  for (const s of [56, 815, 1390, 2120, 2890, 3320, 4500, 5090, 5690]) {
    for (const side of [-1, 1]) block(steel, s, side * (sample(s).wall - 0.3), 3.5, 0.38, 7, 0.38)
    block(s % 2 ? ads : banner, s, 0, 6.88, sample(s).wall * 2, 2.1, 0.51)
  }
  for (const s of [465, 1995, 2655, 3490, 4870, 5140])
    for (const d of [150, 100, 50]) {
      const sign = new T.MeshBasicMaterial({ map: label('' + d, '#fafafa', '#1a1d27', 256, 128) })
      block(sign, s - d, -sample(s - d).width - 2, 1.1, 2.1, 1, 0.09)
    }
  for (const off of [-17, 17])
    for (const side of [-1, 1]) block(steel, 4691 + off, side * 7, -5, 1.2, 9, 1.25)
  // Local landmark, stylized observation wheel beside the final complex.
  const ferris = new T.Group(),
    f = sample(5530, -72)
  ferris.position.set(f.x, f.y + 29, f.z)
  ferris.rotation.y = -f.h + 0.4
  scene.add(ferris)
  const wheel = new T.Group()
  ferris.add(wheel)
  for (const r of [23.5, 25]) mesh(wheel, new T.TorusGeometry(r, 0.21, 6, 64), white)
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16
    const spoke = mesh(
      wheel,
      new T.BoxGeometry(0.11, 25, 0.11),
      white,
      12.5 * Math.sin(a),
      12.5 * Math.cos(a),
      0,
    )
    spoke.rotation.z = -a
    mesh(
      wheel,
      new T.BoxGeometry(2.05, 1.82, 2.35),
      i % 2 ? red : steel,
      25 * Math.sin(a),
      25 * Math.cos(a) - 0.81,
      0,
    )
  }
  for (const side of [-1, 1]) {
    const pole = mesh(ferris, new T.BoxGeometry(1.24, 33, 1.24), red, side * 6, -14, 1.5)
    pole.rotation.z = side * 0.398
  }
  for (const mat of [white, red, steel]) {
    const items = wheel.children.filter((o) => o.material === mat)
    const grouped = mergeGeometries(
      items.map((o) => {
        o.updateMatrix()
        return o.geometry.clone().applyMatrix4(o.matrix)
      }),
    )
    for (const o of items) {
      wheel.remove(o)
      o.geometry.dispose()
    }
    mesh(wheel, grouped, mat)
  }
  const leaves = new T.MeshLambertMaterial({ map: treeMap(), alphaTest: 0.48, side: T.DoubleSide })
  const plane = new T.PlaneGeometry()
  for (let i = 0; i < (quality ? 1950 : 880); i++) {
    const s = rand() * L,
      side = rand() > 0.5 ? 1 : -1
    if (s < 370 || s > 5510 || Math.abs(s - 4691) < 110 || Math.abs(s - 2322) < 110) continue
    const d = side * (24 + rand() * 57),
      size = 7 + rand() * 13
    block(leaves, s, d, size * 0.44 - 1, size * 0.84, size, 1, 0, plane)
    dummy.rotateY(1.57)
    dummy.updateMatrix()
    batches.get(leaves).push({ s, m: dummy.matrix.clone(), geo: plane })
  }
  for (const [mat, items] of batches) {
    const chunks = new Map()
    for (const item of items) {
      const n = Math.floor(item.s / 380)
      if (!chunks.has(n)) chunks.set(n, [])
      chunks.get(n).push(item)
    }
    for (const list of chunks.values()) {
      const batch = new T.InstancedMesh(list[0].geo, mat, list.length)
      list.forEach(({ m }, i) => batch.setMatrixAt(i, m))
      batch.castShadow = mat !== leaves && mat !== crowd
      batch.receiveShadow = true
      scene.add(batch)
    }
  }
  const field = mesh(scene, new T.PlaneGeometry(7000, 7000), green, -650, -5, 0)
  field.rotation.x = -Math.PI / 2
  field.castShadow = false
  const mountain = new T.PlaneGeometry(6000, 6000, 112, 112)
  mountain.rotateX(-Math.PI / 2)
  const pos = mountain.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      dist = Math.max(0, Math.hypot(x, z) - 1130)
    pos.setY(
      i,
      -9 +
        Math.min(1, dist / 750) *
          (95 + 55 * Math.sin(x * 0.009) + 38 * Math.cos(z * 0.015) + rand() * 40),
    )
  }
  mountain.computeVertexNormals()
  mesh(scene, mountain, material(0x3c604d), -700, 0, 0).castShadow = false
  return (position) => {
    wheel.rotation.z = performance.now() * 0.000027
    sun.target.position.copy(position)
    sun.position.copy(position).add(vec(24, 84, 33))
    sky.position.copy(position)
  }
}
