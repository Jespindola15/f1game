import {detail} from './detail.js'
import {autopilot,benchmark} from './tour.js'
import {places} from './locations.js'
const query=new URLSearchParams(location.search)
const tour=[1,4,8].includes(+query.get('tour'))?+query.get('tour'):0
const inspect=query.has('inspect')
const measure=benchmark()
let extras,look=0
import {venues,layout} from './calendar.js'
import {loadModels} from './models.js'
import * as T from 'three'
import { vehicle, step, copy, timer, dt } from './physics.js'
import { track, clamp, L } from './track.js'
import { world } from './world.js'
import { createCar } from './car.js'
import { audio } from './audio.js'
import { vec } from './art.js'
const $ = (id) => document.getElementById(id),
  progress = document.querySelector('progress')
const venue=venues.find(v=>v.id===new URLSearchParams(location.search).get('track'))||venues[0]
const record='apex2.'+(venue.file?venue.id:'2001')
for(const v of venues)$('venue').add(new Option(v.name,v.id,false,v===venue))
$('venue').onchange=()=>location.assign('?track='+$('venue').value)
document.title='APEX — '+venue.name
const heading=document.querySelector('h1')
heading.textContent=venue.name.toUpperCase()
if(venue.name.length>7)heading.classList.add('long')
if(venue.file){
 document.querySelector('#home small').textContent=venue.flag+'  '+venue.country.toUpperCase()+'  /  CONTRARRELOJ'
 document.querySelector('.car').textContent='RB22  ●  SECO  /  '+(venue.length/1000).toFixed(3).replace('.',',')+' KM'
 document.querySelector('footer').textContent=venue.title.toUpperCase()+'  /  PRUEBA'
}
let mapX,mapZ,mapScale
const frame = () => new Promise((r) => requestAnimationFrame(r))
const prefs = ['quality', 'assist', 'volume', 'motion', 'sensitivity']
for (const key of prefs) {
  const v = localStorage.getItem('apex2.' + key)
  if (v != null) {
    if (key === 'assist') $(key).checked = v === 'true'
    else $(key).value = v
  }
}
const quality = $('quality').selectedIndex
let crowdVolume=0,road,
  scene,
  renderer,
  cam,
  car,
  light,
  sound,
  camIndex = 0,
  playing = false,
  acc = 0,
  prevTime = 0,
  stats = false
let c = vehicle(),
  old = vehicle(),
  visual = vehicle(),
  clock = timer(venue.length)
const keys = new Set(),
  padButtons = [],
  input = {},
  names = ['T-CAM', 'COCKPIT', 'HALO', 'CHASE', 'EXTERIOR']
const views = [
  [0, 1.245, .032, 70, .258],
  [0, 0.854, -.31, 78, .124],
  [0, 1.1, -0.54, 79, 0.119],
  [0, 2.28, 5.75, 60, 0.191],
  [0.89, 0.68, 4.23, 74, 0.074],
]
const offset = vec()
let noticeUntil = 0,
  dx = 0,
  dy = 0,
  shake = 0
function note(message) {
  $('notice').textContent = message
  noticeUntil = performance.now() + 1650
}
function change() {
  camIndex = (camIndex + 1) % views.length
  note(names[camIndex])
}
function reset() {
  const best = clock.best,
    bestSplits = clock.bestSplits
  clock = timer(venue.length)
  Object.assign(clock, { best, bestSplits })
  c = vehicle()
  copy(old, c)
  acc = 0
  note('Vuelta reiniciada')
}
function toggle() {
  playing = !playing
  keys.clear()
  acc = 0
  prevTime = performance.now()
  $('menu').hidden = playing
  $('hud').hidden = !playing
  if (playing) {
    sound ??= audio()
    sound.start()
    note(names[camIndex])
  } else {
    sound?.stop()
    $('play').innerHTML = 'Continuar <b>↗</b>'
    panel('home')
  }
}
function panel(id) {
  for (const k of ['home', 'keys', 'settings']) $(k).hidden = k !== id
}
$('play').onclick = toggle
$('help').onclick = () => panel('keys')
$('config').onclick = () => panel('settings')
$('back').onclick = () => panel('home')
$('apply').onclick = () => {
  for (const k of prefs) localStorage.setItem('apex2.' + k, k === 'assist' ? $(k).checked : $(k).value)
  if (quality !== $('quality').selectedIndex) location.reload()
  panel('home')
}
addEventListener('keydown', (e) => {
  if (e.repeat || !car || !$('loading').hidden) return
  keys.add(e.code)
  if (e.code === 'Escape' && playing) toggle()
  if (!playing) return
  if(inspect&&/^Digit[12345678]$/.test(e.code)){
    look=Number(e.key)
    reset()
    const site=places[venue.id]
    c.s=[0,site.posts[2]-48,site.screens.at(-1)-58,site.bridge[0]?site.bridge[0]-80:road.raw-340,12,venue.file?156:244,site.posts[0]-7,{silverstone:2998,spielberg:526,suzuka:5480,monza:70}[venue.id]][Number(e.key)-1]
    copy(old,c)
  }
  if (e.code === 'KeyC') change()
  if (e.code === 'KeyR') reset()
  if (e.code === 'F2') {
    e.preventDefault()
    stats = !stats
    $('debug').hidden = !stats
  }
})
addEventListener('keyup', (e) => keys.delete(e.code))
addEventListener('blur', () => {
  keys.clear()
  if (playing && !tour) toggle()
})
function controls() {
  const pad = Array.from(navigator.getGamepads?.() || []).find(Boolean)
  const button = (i) => pad?.buttons[i]?.value || 0
  const edge = (i) => {
    const state = button(i) > 0.5,
      down = state && !padButtons[i]
    padButtons[i] = state
    return down
  }
  if (edge(9) && car) toggle()
  if (!playing) return
  if (edge(3)) change()
  if (edge(2)) reset()
  const axis = pad?.axes[0] || 0
  const key = (...codes) => Number(codes.some((k) => keys.has(k)))
  input.turn = clamp(
    ((key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft') ||
      Math.sign(axis) * Math.max(0, (Math.abs(axis) - 0.085) / 0.915) ** 1.45) *
      $('sensitivity').value) /
      100,
    -1,
    1,
  )
  input.gas = key('KeyW', 'ArrowUp') || button(7)
  input.brake = key('KeyS', 'ArrowDown', 'Space') || button(6)
  input.ers = key('ShiftLeft', 'ShiftRight') || button(0)
  input.drs = key('KeyE') || button(5)
  input.assist = $('assist').checked
}
function place(alpha, elapsed, now) {
  const mix = (a, b, f) => a[f] + (b[f] - a[f]) * alpha
  copy(visual, c)
  for (const k of ['s', 'd', 'e', 'steer', 'ax', 'ay']) visual[k] = mix(old, c, k)
  visual.wheels.forEach((w, i) => {
    for (const k of ['spin', 'angle', 'travel']) w[k] = mix(old.wheels[i], c.wheels[i], k)
  })
  const p = road.sample(visual.s, visual.d),
    root = car.root
  root.position.set(p.x, p.y + .009, p.z)
  root.rotation.set(Math.atan(p.grade), -p.h - visual.e, Math.atan(p.bank), 'YXZ')
  car.animate(visual)
  extras?.update(now,visual.s,c.u)
  crowdVolume=light(root.position,now,visual.s)
  if (!playing) {
    cam.position.copy(root.localToWorld(offset.set(3.55 + Math.sin(now * 0.00019) * 0.16, 1.48, -6.22)))
    cam.lookAt(root.localToWorld(offset.set(0.83, 0.48, 0.32)))
    cam.fov = 37
  } else {
    const [x, y, z, fov, pitch] = views[camIndex],
      motion = +$('motion').value / 100
    dx += (c.ay - dx) * (1 - Math.exp(-7 * elapsed))
    dy += (c.ax - dy) * (1 - Math.exp(-9 * elapsed))
    shake +=
      (c.wheels.reduce((sum, w) => sum + w.travel, 0) * 0.25 - shake) * (1 - Math.exp(-18 * elapsed))
    offset.set(
      x - dx * 0.0018 * motion,
      y + motion * (shake + c.impact * 0.016 * Math.sin(now * 0.077)),
      z + dy * 0.0035 * motion,
    )
    cam.position.copy(root.localToWorld(offset))
    cam.quaternion.copy(root.quaternion)
    cam.rotateY(-c.r * 0.083 * motion)
    cam.rotateX(-pitch + dy * 0.0017 * motion)
    cam.rotateZ(dx * 0.0011 * motion)
    cam.fov = fov + Math.min(7, c.u * 0.074) * motion
  }
  if(inspect&&playing&&look>=5){
    const site=places[venue.id],jp=!venue.file
    const side=road.sample(site.posts[0]+35).k>0?-1:1
    const sign=look===7?side:1
    const targetD=look===5?(jp?13:18):look===8?(jp?-20:30):sign*(road.sample(c.s,sign).wall+3)
    const eye=road.sample(c.s-(look===5?2:6),targetD-sign*(look===8?26:look===5?1.6:look===6?-4.2:look===7?1.2:8))
    const target=road.sample(c.s+(look===8?35:4),targetD)
    cam.position.set(eye.x,eye.y+(look===8?8:look===6?4.2:2.1),eye.z)
    cam.lookAt(target.x,target.y+(look===8?5.5:1.25),target.z)
    cam.fov=51
  }
  cam.updateProjectionMatrix()
}
const fmt = (t) => Math.floor(t / 60) + ':' + (t % 60).toFixed(3).padStart(6, '0')
const map = $('map').getContext('2d'),
  outline = new Path2D()
function updateHUD(now) {
  if (now > noticeUntil) $('notice').textContent = ''
  $('speed').innerHTML = '<b>' + c.gear + '</b>' + Math.round(c.u * 3.6) + ' <small>KM/H</small>'
  $('power').textContent =
    'ERS ' +
    Math.round(c.ers) +
    '% ' +
    (c.boost ? '⚡' : '') +
    '  DRS ' +
    (c.drs ? 'ON' : '—') +
    '  ' +
    Math.round(c.rpm)
  $('rpm').style.width = c.rpm / 150 + '%'
  $('gas').style.width = input.gas * 100 + '%'
  $('brake').style.width = input.brake * 100 + '%'
  $('lap').textContent = 'VUELTA  ' + String(clock.lap).padStart(2, '0')
  $('time').textContent = fmt(clock.time)
  $('best').textContent = 'MEJOR  ' + (clock.best ? fmt(clock.best) : '—')
  const splits = clock.time < 8 && clock.last ? clock.lastSplits : clock.splits
  $('sectors').textContent = [0, 1, 2]
    .map((i) => (splits[i] ? (splits[i] - (splits[i - 1] || 0)).toFixed(2) : 'S' + (i + 1)))
    .join('  ')
  $('delta').textContent =
    'Δ  ' +
    (clock.best ? (clock.delta >= 0 ? '+' : '') + clock.delta.toFixed(3) : '—') +
    (clock.last ? '   ANT ' + fmt(clock.last) : '')
  $('tyres').textContent = c.wheels
    .map(
      (w, i) =>
        ['DI', 'DD', 'TI', 'TD'][i] +
        ' ' +
        Math.round(w.temp) +
        '°  ' +
        (100 * w.wear).toFixed(1) +
        '%' +
        (i === 1 ? '\n' : '   '),
    )
    .join('')
  map.clearRect(0, 0, 430, 215)
  map.lineWidth = 6
  map.strokeStyle = '#ffffffca'
  map.stroke(outline)
  map.beginPath()
  map.arc(215 + (car.root.position.z-mapZ) * mapScale, 108 - (car.root.position.x-mapX) * mapScale, 10, 0, 7)
  map.fillStyle = '#ff4026'
  map.fill()
  map.lineWidth = 3
  map.stroke()
}
let duration = 0,
  frames = 0,
  simMs = 0,
  ui = 0
function animate(now) {
  const gap=now-prevTime
  const elapsed = Math.min(0.1, gap * 0.001)
  if (playing && gap > 500) note('Cadencia baja · revisá F2')
  prevTime = now
  controls()
  if (playing) {
    const start = performance.now()
    acc += elapsed*(tour||1)
    while (acc >= dt) {
      copy(old, c)
      if(tour)autopilot(c,road,input)
      step(c, input, road)
      clock.tick(c)
      acc -= dt
    }
    simMs += performance.now() - start
    sound.update(c, input.gas, $('volume').value / 100,crowdVolume)
    if (!tour && !inspect && clock.best && clock.best !== Number(localStorage.getItem(record+'.best'))) {
      localStorage.setItem(record+'.best', clock.best)
      localStorage.setItem(record+'.splits', JSON.stringify(clock.bestSplits))
    }
  }
  place(playing ? acc / dt : 1, elapsed, now)
  if (playing && now - ui > 33) {
    updateHUD(now)
    ui = now
  }
  renderer.render(scene, cam)
  if(tour&&playing)measure(gap,renderer.info,c.s,road.raw,extras.metrics)
  frames++
  if (now - duration >= 700) {
    const ms = (now - duration) / frames,
      info = renderer.info
    if (stats)
      $('debug').textContent = [
        (1000 / ms).toFixed(1) + ' FPS   ' + ms.toFixed(2) + ' ms',
        document.visibilityState+' · '+(document.hasFocus()?'foco':'sin foco')+' · '+Math.round(gap)+' ms RAF',
        info.render.calls + ' draws   ' + info.render.triangles + ' tris',
        'World '+extras.metrics.loaded+' · activos '+extras.metrics.visible+' · errores '+extras.metrics.errors+' · cola '+extras.metrics.pending,
        'Sim ' + (simMs / frames).toFixed(2) + ' ms/frame',
        'Heap ' +
          (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + ' MB' : '—') +
          '   ' +
          info.memory.textures +
          ' tex',
        (c.u * 3.6).toFixed(1) + ' km/h   δ ' + (c.steer * 57.296).toFixed(2) + '°',
        's ' + c.s.toFixed(1) + ' m   d ' + c.d.toFixed(2) + ' m',
        '    CARGA    DERIVA   SLIP',
        ...c.wheels.map(
          (w, i) =>
            ['DI', 'DD', 'TI', 'TD'][i] +
            ' ' +
            Math.round(w.load) +
            ' N   ' +
            (w.alpha * 57.296).toFixed(1) +
            '°    ' +
            w.slip.toFixed(2),
        ),
      ].join('\n')
    duration = now
    frames = simMs = 0
  }
  requestAnimationFrame(animate)
}
async function init() {
  const res = await fetch(venue.file?'/layouts/'+venue.file+'.geojson':'/contact.json')
  if (!res.ok) throw Error(venue.name + res.status)
  const data=await res.json()
  road = track(venue.file?layout(venue,data):data)
  const xs=road.pts.map(p=>p.x),zs=road.pts.map(p=>p.z)
  mapX=(Math.max(...xs)+Math.min(...xs))/2
  mapZ=(Math.max(...zs)+Math.min(...zs))/2
  mapScale=Math.min(400/(Math.max(...zs)-Math.min(...zs)),185/(Math.max(...xs)-Math.min(...xs)))
  for (const p of road.pts) outline.lineTo(215 + (p.z-mapZ) * mapScale, 108 - (p.x-mapX) * mapScale)
  outline.closePath()
  clock.best = Number(localStorage.getItem(record+'.best')) || 0
  clock.bestSplits = JSON.parse(localStorage.getItem(record+'.splits') || '[]')
  scene = new T.Scene()
  cam = new T.PerspectiveCamera(68, innerWidth / innerHeight, 0.08, 4800)
  const surface = document.createElement('canvas')
  const context = surface.getContext('webgl2', {
    antialias: quality > 0,
    powerPreference: 'high-performance',
    alpha: true,
  })
  if (!context)
    throw Error(
      'WebGL 2 no disponible. Activá la aceleración gráfica de Chrome y reiniciá el navegador.',
    )
  renderer = new T.WebGLRenderer({ canvas: surface, context })
  renderer.shadowMap.enabled = quality > 0
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.95
  document.body.append(renderer.domElement)
  function resize() {
    cam.aspect = innerWidth / innerHeight
    if(tour){
     cam.aspect=16/9
     cam.updateProjectionMatrix()
     renderer.setPixelRatio(1)
     renderer.setSize(1920,1080,false)
     surface.style.cssText='width:100%;height:100%;object-fit:contain'
     return
    }
    cam.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio, [0.75, 1, 1.5][quality]))
    renderer.setSize(innerWidth, innerHeight)
  }
  addEventListener('resize', resize)
  resize()
  progress.value = 2
  $('stage').textContent = '01 / '+venue.name.toUpperCase()+'　 ·　 CARGANDO MODELOS'
  await frame()
  const models=await loadModels(n=>{progress.value=2+n*.92},!!venue.file)
  light = world(scene, renderer, road, quality,models,venue)
  car = createCar(scene,models)
  extras=detail(scene,renderer,road,venue,quality)
  progress.value = 94
  $('stage').textContent = '02 / APEX　 ·　 PREPARANDO MATERIALES'
  await frame()
  place(1, 0, 0)
  if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, cam)
  else renderer.compile(scene, cam)
  renderer.render(scene, cam)
  progress.value = 100
  await frame()
  $('loading').hidden = true
  $('menu').hidden = false
  if(tour){
    playing=true
    $('menu').hidden=true
    $('hud').hidden=false
    sound=audio()
  }
  duration = prevTime = performance.now()
  requestAnimationFrame(animate)
}
init().catch((e) => {
  $('stage').textContent = 'Error de inicio · ' + e.message
  console.error(e)
})
