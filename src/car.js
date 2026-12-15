import * as T from 'three'
import { vec, mesh, box, rod, group, canvas, label, material } from './art.js'
// Local -Z is forward. Hubs stay in chassis space. Positive rack turns right.
export function createCar(scene) {
  const root = group(scene, 'Apex 02'),
    body = group(root, 'Monocoque')
  const paint = new T.MeshPhysicalMaterial({
    color: 0xf63416,
    roughness: 0.21,
    metalness: 0.28,
    clearcoat: 1,
    clearcoatRoughness: 0.18,
  })
  const black = material(0x292e3d, 0.36, 0.39),
    carbon = material(0x222632, 0.47, 0.24),
    gold = material(0xfbb536, 0.29, 0.38),
    rim = material(0x383942, 0.27, 0.76),
    rubber = material(0x313238, 0.62),
    white = material(0xf4f4ef)
  const axle = [],
    arms = [],
    sleeves = []
  // Tapered, rounded superellipse sections [z, half width, centre height, half height].
  function shell(parent, mat, rows, x = 0) {
    const pts = [],
      idx = [],
      n = 32,
      f = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.68)
    rows.forEach(([z, w, h, r], j) => {
      for (let i = 0; i < n; i++) {
        const a = (i * 2 * Math.PI) / n
        pts.push(x + w * f(Math.cos(a)), h + r * f(Math.sin(a)), z)
        if (j) {
          let k = j * n + i,
            b = j * n + ((i + 1) % n)
          idx.push(k - n, b - n, k, k, b - n, b)
        }
      }
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    return mesh(parent, g, mat)
  }
  shell(body, paint, [
    [-2.73, 0.025, 0.234, 0.035],
    [-2.66, 0.104, 0.25, 0.074],
    [-2.2, 0.135, 0.346, 0.104],
    [-1.45, 0.192, 0.454, 0.151],
    [-0.87, 0.265, 0.47, 0.226],
    [-0.53, 0.35, 0.422, 0.319],
    [-0.43, 0.345, 0.312, 0.18],
    [0.32, 0.294, 0.277, 0.166],
    [0.9, 0.294, 0.343, 0.26],
    [1.83, 0.17, 0.257, 0.196],
    [2, 0.11, 0.24, 0.12],
  ])
  shell(body, black, [
    [0.38, 0.32, 0.61, 0.29],
    [0.58, 0.34, 0.64, 0.38],
    [0.9, 0.288, 0.64, 0.315],
    [1.66, 0.11, 0.51, 0.16],
    [1.99, 0.07, 0.49, 0.08],
  ])
  shell(body, paint, [
    [0.45, 0.112, 1.043, 0.11],
    [0.55, 0.143, 1.04, 0.151],
    [0.82, 0.102, 1, 0.12],
    [1.72, 0.02, 0.78, 0.035],
  ])
  box(body, carbon, 0, 0.108, 0.56, 1.62, 0.05, 2.74)
  const brand = new T.MeshBasicMaterial({ map: label('A P E X   /   02', '#10121a', '#ffffff') })
  const topLogo = new T.MeshBasicMaterial({ map: label('A P E X', '#111927', '#ffdc51', 512, 172) })
  const logo = mesh(body, new T.PlaneGeometry(0.233, 0.091), topLogo, 0, 0.722, -0.707)
  logo.rotation.x = -1.235
  const stripe = mesh(
    body,
    new T.PlaneGeometry(0.23, 0.42),
    new T.MeshBasicMaterial({ map: label('02', '#d32417', '#ffffff', 256, 256) }),
    0,
    0.619,
    -1.38,
  )
  stripe.rotation.x = -1.48
  for (const side of [-1, 1]) {
    shell(
      body,
      paint,
      [
        [-0.57, 0.047, 0.475, 0.19],
        [-0.4, 0.084, 0.459, 0.293],
        [0.25, 0.09, 0.455, 0.315],
        [0.63, 0.131, 0.45, 0.298],
        [1.15, 0.05, 0.36, 0.2],
      ],
      side * 0.341,
    )
    shell(
      body,
      paint,
      [
        [-0.34, 0.23, 0.48, 0.09],
        [-0.26, 0.297, 0.461, 0.168],
        [0.15, 0.316, 0.439, 0.23],
        [0.81, 0.247, 0.313, 0.164],
        [1.44, 0.103, 0.217, 0.103],
      ],
      side * 0.558,
    )
    const foil = mesh(body, new T.PlaneGeometry(0.77, 0.18), topLogo, side * 0.868, 0.449, 0.14)
    foil.rotation.y = side * 1.571
    rod(body, gold, [side * 0.335, 0.741, -0.496], [side * 0.342, 0.771, 0.289], 0.012)
    box(body, carbon, side * 0.586, 0.464, -0.346, 0.4, 0.114, 0.04)
    rod(body, carbon, [side * 0.3, 0.654, -0.525], [side * 0.66, 0.715, -0.64], 0.018)
    box(body, paint, side * 0.668, 0.728, -0.65, 0.21, 0.089, 0.096)
    box(body, rim, side * 0.668, 0.728, -0.6, 0.184, 0.066, 0.008)
    box(body, carbon, side * 0.916, 0.198, -2.43, 0.031, 0.253, 0.496)
    box(body, black, side * 0.565, 0.696, 1.997, 0.032, 0.605, 0.504)
    rod(body, black, [side * 0.13, 0.252, 1.73], [side * 0.13, 0.855, 1.93], 0.035)
  }
  for (let i = 0; i < 4; i++) {
    const o = box(
      body,
      i === 3 ? paint : carbon,
      0,
      0.114 + i * 0.046,
      -2.66 + i * 0.129,
      1.84,
      0.037,
      0.158,
    )
    o.rotation.x = -0.19
  }
  box(body, carbon, 0, 0.795, 1.95, 1.14, 0.067, 0.373)
  const drs = group(body, 'DRS', 0, 0.944, 2.116)
  box(drs, paint, 0, 0, -0.076, 1.11, 0.105, 0.171)
  mesh(drs, new T.PlaneGeometry(1.033, 0.1), brand, 0, 0, 0.012)
  const halo = group(body, 'Halo')
  const arc = [
    [-0.318, 0.723, 0.42],
    [-0.345, 0.934, 0.2],
    [-0.305, 0.979, -0.274],
    [-0.2, 0.969, -0.53],
    [0, 0.957, -0.61],
    [0.2, 0.969, -0.53],
    [0.305, 0.979, -0.274],
    [0.345, 0.934, 0.2],
    [0.318, 0.723, 0.42],
  ]
  mesh(halo, new T.TubeGeometry(new T.CatmullRomCurve3(arc.map((a) => vec(...a))), 64, 0.03, 12), black)
  mesh(
    halo,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(arc.map(([x, y, z]) => vec(x, y + 0.025, z))),
      64,
      0.009,
      8,
    ),
    paint,
  )
  rod(halo, black, [0, 0.716, -0.66], [0, 0.963, -0.611], 0.018)
  box(body, carbon, 0, 0.447, 0.031, 0.56, 0.054, 0.68)
  rod(body, black, [0, 0.472, -0.475], [0, 0.751, -0.377], 0.033)
  const dashboard = group(body, 'Steering', 0, 0.771, -0.326)
  dashboard.rotation.x = -0.25
  box(dashboard, black, 0, 0, 0, 0.274, 0.15, 0.052)
  for (const side of [-1, 1]) {
    rod(dashboard, carbon, [side * 0.146, -0.075, 0], [side * 0.146, 0.078, 0], 0.028)
    for (let i = 0; i < 3; i++)
      mesh(
        dashboard,
        new T.SphereGeometry(0.011, 10, 8),
        [gold, paint, white][i],
        side * 0.111,
        0.046 - i * 0.043,
        0.028,
      )
  }
  // Padded grips and glove cuffs turn with the physical steering wheel.
  for (const side of [-1, 1]) {
    const elbow = vec(side * 0.226, 0.518, 0.189)
    const sleeve = rod(body, black, elbow.toArray(), [side * 0.2, 0.67, -0.23], 0.053)
    sleeves.push({ elbow, sleeve, wrist: vec(side * 0.212, -0.108, 0.101) })
    const hand = mesh(dashboard, new T.SphereGeometry(1, 20, 14), carbon, side * 0.16, 0.003, 0.015)
    hand.scale.set(0.044, 0.063, 0.043)
    rod(dashboard, black, [side * 0.163, -0.016, 0.023], [side * 0.212, -0.108, 0.101], 0.042)
    rod(dashboard, paint, [side * 0.184, -0.058, 0.059], [side * 0.19, -0.07, 0.07], 0.044)
    rod(dashboard, white, [side * 0.192, -0.073, 0.072], [side * 0.194, -0.078, 0.077], 0.044)
    for (let j = 0; j < 4; j++)
      rod(
        dashboard,
        black,
        [side * 0.15, 0.035 - 0.02 * j, 0.047],
        [side * 0.183, 0.036 - 0.02 * j, 0.039],
        0.009,
      )
  }
  const display = canvas(384, 256, () => {})
  display.generateMipmaps = false
  display.minFilter = T.LinearFilter
  mesh(
    dashboard,
    new T.PlaneGeometry(0.182, 0.122),
    new T.MeshBasicMaterial({ map: display, toneMapped: false }),
    0,
    0,
    0.028,
  )
  const ctx = display.image.getContext('2d')
  const sideMap = canvas(512, 512, (c) => {
    c.translate(256, 256)
    c.fillStyle = '#292a30'
    c.fillRect(-256, -256, 512, 512)
    for (const r of [181, 224, 233]) {
      c.strokeStyle = r === 224 ? '#fbbc30' : '#34353a'
      c.lineWidth = r === 224 ? 7 : 3
      c.beginPath()
      c.arc(0, 0, r, 0, 7)
      c.stroke()
    }
    c.font = 'italic 900 27px Arial'
    c.textAlign = 'center'
    c.fillStyle = '#ffce49'
    for (let i = 0; i < 2; i++) {
      c.fillText('APEX   //   SOFT', 0, -190)
      c.rotate(Math.PI)
    }
  })
  const wall = new T.MeshStandardMaterial({ map: sideMap, roughness: 0.68, side: T.DoubleSide })
  const treadShape = [
    [-0.5, 0.235],
    [-0.5, 0.312],
    [-0.475, 0.34],
    [-0.417, 0.353],
    [-0.35, 0.355],
    [0.35, 0.355],
    [0.417, 0.353],
    [0.475, 0.34],
    [0.5, 0.312],
    [0.5, 0.235],
  ]
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1,
      z = i < 2 ? -1.86 : 1.66,
      width = i < 2 ? 0.302 : 0.398
    const hub = group(root, ['FL', 'FR', 'RL', 'RR'][i], side * 0.81, 0.355, z)
    const rack = group(hub, 'Rack'),
      spin = group(rack, 'Axle')
    const tire = mesh(
      spin,
      new T.LatheGeometry(
        treadShape.map(([x, r]) => new T.Vector2(r, x * width)),
        64,
      ),
      rubber,
    )
    tire.rotation.z = Math.PI / 2
    const sideMat = wall.clone()
    sideMat.onBeforeCompile = (shader) => {
      shader.uniforms.blurAmount = { value: 0 }
      sideMat.userData.motion = shader.uniforms.blurAmount
      shader.fragmentShader =
        'uniform float blurAmount;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
   float radius=length(vMapUv-.5);
   vec3 band=mix(vec3(.023,.024,.031),vec3(.76,.41,.016),1.0-smoothstep(.004,.009,abs(radius-.437)));
   diffuseColor.rgb=mix(diffuseColor.rgb,band,blurAmount);`,
        )
    }
    const disc = mesh(spin, new T.CylinderGeometry(0.24, 0.24, width + 0.002, 48), rim)
    disc.rotation.z = Math.PI / 2
    for (const face of [-1, 1]) {
      const sidewall = mesh(
        spin,
        new T.RingGeometry(0.236, 0.321, 64),
        sideMat,
        face * (width / 2 + 0.003),
        0,
        0,
      )
      sidewall.rotation.y = (face * Math.PI) / 2
      const uv = sidewall.geometry.attributes.uv
      for (let j = 0; j < uv.count; j++)
        uv.setXY(j, (uv.getX(j) - 0.5) / 0.355 + 0.5, (uv.getY(j) - 0.5) / 0.355 + 0.5)
      const lip = mesh(
        spin,
        new T.TorusGeometry(0.222, 0.006, 6, 48),
        rim,
        face * (width / 2 + 0.01),
        0,
        0,
      )
      lip.rotation.y = 1.571
      const cover = mesh(
        spin,
        new T.CylinderGeometry(0.219, 0.219, 0.01, 48),
        carbon,
        face * (width / 2 + 0.005),
        0,
        0,
      )
      cover.rotation.z = Math.PI / 2
      const nut = mesh(
        spin,
        new T.CylinderGeometry(0.057, 0.057, 0.022, 8),
        gold,
        face * (width / 2 + 0.01),
        0,
        0,
      )
      nut.rotation.z = Math.PI / 2
    }
    for (const h of [0.23, 0.472])
      for (const shift of [-0.35, 0.49]) {
        const a = vec(side * 0.075, i < 2 && shift < 0 ? 0.29 + (h - 0.23) * 0.49 : h + 0.082, z + shift),
          b = vec(side * 0.735, h, z)
        const arm = rod(root, black, a.toArray(), b.toArray(), 0.021)
        arms.push({ arm, a, b, i })
      }
    axle.push({ hub, rack, spin, sideMat })
  }
  const shadow = canvas(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 8, 64, 64, 63)
    g.addColorStop(0, '#000b')
    g.addColorStop(1, '#0000')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
  const ao = mesh(
    root,
    new T.PlaneGeometry(2.65, 5.9),
    new T.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false }),
    0,
    0.024,
    0,
  )
  ao.castShadow = false
  ao.rotation.x = -Math.PI / 2
  const axis = vec(0, 1, 0),
    end = vec(),
    dir = vec()
  let last = ''
  function animate(c) {
    dashboard.rotation.z = -Math.atan(c.steer * 7) * 1.4
    dashboard.updateMatrix()
    for (const { elbow, sleeve, wrist } of sleeves) {
      end.copy(wrist).applyMatrix4(dashboard.matrix)
      dir.subVectors(end, elbow)
      sleeve.position.lerpVectors(elbow, end, 0.5)
      sleeve.scale.y = dir.length() / sleeve.geometry.parameters.height
      sleeve.quaternion.setFromUnitVectors(axis, dir.normalize())
    }
    drs.rotation.x = c.drs ? 0.63 : 0
    body.position.y = -Math.min(0.026, c.u * c.u * 0.000003)
    body.rotation.x = -c.ax * 0.00082
    body.rotation.z = c.ay * 0.0009
    for (let i = 0; i < 4; i++) {
      const w = c.wheels[i],
        { hub, rack, spin } = axle[i]
      hub.position.y = 0.355 + Math.max(0, w.travel - w.load / 110000)
      rack.rotation.y = -w.angle
      spin.rotation.x = -w.spin
      const blur = axle[i].sideMat.userData.motion
      if (blur) blur.value = T.MathUtils.smoothstep(w.omega, 25, 107)
    }
    for (const { arm, a, b, i } of arms) {
      end.copy(b)
      end.y += axle[i].hub.position.y - 0.355
      dir.subVectors(end, a)
      arm.position.lerpVectors(a, end, 0.5)
      arm.scale.y = dir.length() / a.distanceTo(b)
      arm.quaternion.setFromUnitVectors(axis, dir.normalize())
    }
    const km = Math.round(c.u * 3.6),
      rpm = Math.round(c.rpm / 100),
      key = [km, c.gear, rpm].join()
    if (key === last) return
    last = key
    ctx.fillStyle = '#050910'
    ctx.fillRect(0, 0, 384, 256)
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = i > rpm / 10 ? '#262934' : i < 6 ? '#54ec92' : i < 11 ? '#ff3b21' : '#58bdff'
      ctx.fillRect(9 + 26 * i, 9, 21, 18)
    }
    ctx.fillStyle = 'white'
    ctx.font = 'bold 168px Arial'
    ctx.fillText(c.gear, 14, 193)
    ctx.font = 'bold 82px Arial'
    ctx.fillText(km, 143, 145)
    ctx.fillStyle = '#6ffad6'
    ctx.font = 'bold 32px Arial'
    ctx.fillText(rpm * 100 + ' RPM', 143, 203)
    display.needsUpdate = true
  }
  return { root, axle, dashboard, animate }
}
