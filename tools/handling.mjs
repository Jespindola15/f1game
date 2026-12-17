// Banco de pruebas del manejo. Uso: node tools/handling.mjs
import { step, vehicle, dt } from '../src/physics.js'
const flat = { raw: 1e6, sample: (s, d = 0) => ({ x: d, z: -s, y: 0, h: 0, grade: 0, k: 0, width: 400, wall: 900, bank: 0, surface: 'asphalt', reach: 0 }) }
const hot = (u = 0, assist = true) => { const c = vehicle(); c.u = u; c.fuel = 20; c.wheels.forEach((w) => { w.temp = 96; w.omega = u / 0.355 }); if (u > 20) { c.gear = u > 80 ? 8 : u > 70 ? 7 : u > 60 ? 6 : u > 50 ? 5 : u > 42 ? 4 : 3 } c.assist = assist; return c }
const run = (c, secs, input, stop) => { let t = 0; while (t < secs) { step(c, typeof input === 'function' ? input(c, t) : input, flat); t += dt; if (stop?.(c, t)) break } return t }
for (const assist of [true, false]) {
  const out = {}
  for (const [k, v] of [['0-100', 100], ['0-200', 200], ['0-300', 300]]) { const c = hot(0); out[k] = run(c, 40, (q) => ({ gas: assist ? 1 : Math.min(1, 0.45 + q.u / 45), ers: 1, drs: 0, assist }), (q) => q.u * 3.6 >= v).toFixed(2) }
  for (const drs of [0, 1]) { const c = hot(80); run(c, 25, { gas: 1, ers: 0, drs, assist }); out['tope' + (drs ? ' recta' : '')] = (c.u * 3.6).toFixed(0) }
  for (const [a, b] of [[300, 80], [200, 60], [320, 0]]) { const c = hot(a / 3.6), s = c.s; let g = 0; const t = run(c, 20, (q) => ({ brake: assist ? 1 : Math.min(1, 0.32 + q.u / 110), assist }), (q) => { g = Math.max(g, -q.ax / 9.81); return q.u * 3.6 <= b + 0.5 }); out[`freno ${a}-${b}`] = `${(c.s - s).toFixed(0)} m ${t.toFixed(2)} s pico ${g.toFixed(1)}g` }
  // Agarre lateral sostenido: se busca el volante que da la mayor aceleración estable a velocidad constante.
  for (const v of [80, 120, 180, 240, 290]) { let best = 0, at = 0; for (let w = 0.1; w <= 1.001; w += 0.05) { const c = hot(v / 3.6); let sum = 0, n = 0; const t = run(c, 3, (q) => ({ turn: w, gas: 0.3, assist }), (q, t) => { q.u = v / 3.6; if (t > 1.6) { sum += Math.abs(q.r * q.u) / 9.81; n++ } return Math.abs(Math.atan2(q.v, q.u)) > 0.35 }); if (t >= 3 && n && sum / n > best && c.u * 3.6 > v * 0.9) { best = sum / n; at = w } } out['lateral ' + v] = best.toFixed(2) + 'g vol ' + at.toFixed(2) }
  // Respuesta: tiempo hasta el 90 % del giro final y sobrepico.
  for (const v of [100, 220]) { const c = hot(v / 3.6); const rs = []; run(c, 1.6, (q) => ({ turn: 0.5, gas: 0.3, assist }), (q) => { rs.push(q.r); return false }); const end = rs.at(-1), i = rs.findIndex((x) => x > 0.9 * end); out['giro ' + v] = `${(i * dt).toFixed(2)} s pico x${(Math.max(...rs) / end).toFixed(2)}` }
  // Aceleración a fondo saliendo de una curva lenta.
  { const c = hot(70 / 3.6); let slip = 0, spin = 0; run(c, 2, { turn: 0.55, gas: 1, assist }, (q) => { slip = Math.max(slip, q.wheels[2].slip); spin = Math.max(spin, Math.abs(Math.atan2(q.v, Math.max(5, q.u)))); return false }); out['tracción en curva'] = `desliz ${slip.toFixed(2)} deriva ${(spin * 57.3).toFixed(0)}°` }
  // Soltar el acelerador en plena curva: el auto debe cerrar la trazada.
  { const c = hot(150 / 3.6); run(c, 1.2, { turn: 0.5, gas: 0.6, assist }); const r = c.r; run(c, 0.35, { turn: 0.5, gas: 0, assist }); out['soltar gas'] = `giro x${(c.r / r).toFixed(2)}` }
  console.log(assist ? '\nCon asistencias' : '\nSin asistencias'); for (const k in out) console.log(k.padEnd(20), out[k])
}
