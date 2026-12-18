import { assign, doppler } from './mix.js'
import code from './engine.worklet.js?raw'
// Sonido del juego. Todo se genera por código: motor propio y de los rivales, viento, gomas, pianos,
// lluvia, choques, pistolas de boxes y público. Nada es una grabación.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export function audio() {
  const ctx = new AudioContext({ latencyHint: 'interactive' }), now = () => ctx.currentTime, rate = ctx.sampleRate
  const master = ctx.createGain(), limit = ctx.createDynamicsCompressor(), bus = ctx.createGain(), duck = ctx.createGain(), fx = ctx.createGain()
  Object.assign(limit.threshold, { value: -14 }); limit.ratio.value = 5; limit.attack.value = 0.004; limit.release.value = 0.16
  bus.connect(duck).connect(limit); fx.connect(limit); limit.connect(master).connect(ctx.destination); master.gain.value = 0
  const set = (p, v, t = 0.04) => p.setTargetAtTime(v, now(), t)
  const buffer = (sec, fill) => { const b = ctx.createBuffer(1, Math.ceil(rate * sec), rate); fill(b.getChannelData(0)); return b }
  const white = buffer(3, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 })
  const brown = buffer(4, (d) => { let y = 0; for (let i = 0; i < d.length; i++) { y = (y + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = y * 3.5 } })
  // Gotas sueltas contra el casco y la carrocería: golpecitos cortos de distinto tamaño.
  const drops = (per, lo, hi, len) => buffer(5, (d) => { const n = per * 5; for (let k = 0; k < n; k++) { const at = Math.floor(Math.random() * (d.length - 2400)), f = lo + Math.random() ** 2 * (hi - lo), a = 0.12 + Math.random() ** 4 * 0.9; for (let i = 0; i < len * 4; i++) d[at + i] += a * Math.exp(-i / len) * (Math.sin((i * f * 6.2832) / rate) * 0.7 + (Math.random() - 0.5) * 0.8) } })
  // Cola de la sala: el eco corto de muros y tribunas.
  const echo = ctx.createConvolver(), wet = ctx.createGain(); echo.buffer = (() => { const b = ctx.createBuffer(2, rate * 0.9, rate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (rate * 0.16)) * (i < rate * 0.02 ? i / (rate * 0.02) : 1) } return b })(); wet.gain.value = 0.05; bus.connect(echo); echo.connect(wet).connect(limit)
  function layer(buf, type, freq, q = 0.8, to = bus) {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); src.buffer = buf; src.loop = true; src.loopStart = 0; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0
    src.connect(f).connect(g).connect(to); src.start(0, Math.random() * buf.duration); return { src, f, g, set(v, hz, t) { set(g.gain, v, t); if (hz) set(f.frequency, hz, t) } }
  }
  const L = {
    wind: layer(brown, 'bandpass', 500, 0.5), rush: layer(white, 'highpass', 2400, 0.4), rumble: layer(brown, 'lowpass', 120, 0.7), hiss: layer(white, 'bandpass', 3200, 0.5),
    squeal: layer(white, 'bandpass', 1050, 14), squeal2: layer(white, 'bandpass', 1620, 18), skid: layer(white, 'bandpass', 620, 1.6), gravel: layer(white, 'bandpass', 900, 0.8),
    rain: layer(white, 'bandpass', 5200, 0.4), taps: layer(drops(260, 900, 4200, 60), 'highpass', 500, 0.5), heavy: layer(drops(60, 260, 900, 160), 'lowpass', 2200, 0.5),
    crowd: layer(white, 'bandpass', 620, 0.9), crowd2: layer(white, 'bandpass', 1450, 1.4), crowd3: layer(brown, 'lowpass', 420, 0.6),
  }
  // Pianos: golpes que siguen el paso real de los dientes.
  const teeth = ctx.createOscillator(), tg = ctx.createGain(), tf = ctx.createBiquadFilter(); teeth.type = 'square'; tf.type = 'lowpass'; tf.frequency.value = 210; tg.gain.value = 0; teeth.connect(tf).connect(tg).connect(bus); teeth.start()
  // ---------- Motores ----------
  let own = null, rivals = [], ready = false
  const voice = () => { const node = new AudioWorkletNode(ctx, 'v6', { numberOfInputs: 0, outputChannelCount: [1] }), f = ctx.createBiquadFilter(), p = ctx.createStereoPanner(); f.type = 'lowpass'; f.frequency.value = 9000; const e = ctx.createBiquadFilter(); e.type = 'peaking'; e.frequency.value = 2100; e.Q.value = 0.7; e.gain.value = 6; node.connect(e).connect(f).connect(p).connect(bus); return { f, p, send: (m) => node.port.postMessage(m) } }
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
  ctx.audioWorklet?.addModule(url).then(() => { own = voice(); rivals = Array.from({ length: 4 }, voice); ready = true }).catch((e) => console.warn('Motor sin sonido:', e.message))
  const slots = [null, null, null, null]
  // ---------- Golpes sueltos ----------
  function burst({ buf = white, type = 'bandpass', hz = 800, q = 0.8, v = 0.5, a = 0.002, d = 0.15, to = fx, hz2 = hz, at = 0, pan = 0 }) {
    const t = now() + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = buf; f.type = type; f.Q.value = q; p.pan.value = pan
    f.frequency.setValueAtTime(hz, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, hz2), t + a + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d)
    s.connect(f).connect(g).connect(p).connect(to); s.start(t, Math.random() * (buf.duration - 1)); s.stop(t + a + d + 0.05)
  }
  function beep(hz, at, len, v = 0.1, type = 'sine', to = fx) { const t = now() + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.setValueAtTime(v, t + Math.max(0.013, len - 0.03)); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(to); o.start(t); o.stop(t + len + 0.02) }
  const A = {
    ctx, start: () => ctx.resume(), stop: () => ctx.suspend(), get ready() { return ready },
    crash(v) { const k = clamp(v / 22); burst({ buf: brown, type: 'lowpass', hz: 420, hz2: 60, v: 0.5 + 1.1 * k, d: 0.16 + 0.3 * k }); burst({ hz: 2600, hz2: 700, v: 0.22 + 0.5 * k, d: 0.1 + 0.25 * k }); if (v > 5) for (let i = 0; i < 5 + 12 * k; i++) burst({ hz: 1800 + Math.random() * 4200, q: 9, v: 0.05 + 0.16 * Math.random(), d: 0.03 + Math.random() * 0.09, at: 0.05 + Math.random() * (0.25 + 0.7 * k), pan: Math.random() * 1.6 - 0.8 }) },
    shift(v = 1) { burst({ hz: 1500, hz2: 320, v: 0.17 * v, d: 0.045 }); burst({ buf: brown, type: 'lowpass', hz: 240, hz2: 70, v: 0.32 * v, d: 0.07 }) },
    gun(at = 0) { for (let i = 0; i < 9; i++) burst({ hz: 2100 + i * 60, q: 3, v: 0.12, d: 0.03, at: at + i * 0.034 }); beep(148, at, 0.32, 0.05, 'sawtooth') },
    thunder() { for (let i = 0; i < 4; i++) burst({ buf: brown, type: 'lowpass', hz: 190 + Math.random() * 120, hz2: 45, v: 0.28 + Math.random() * 0.3, a: 0.08 + Math.random() * 0.2, d: 1.2 + Math.random() * 1.6, at: i * (0.18 + Math.random() * 0.5), pan: Math.random() - 0.5 }) },
    cheer(v = 1) { burst({ hz: 900, hz2: 700, q: 0.7, v: 0.3 * v, a: 0.5, d: 2.6 }); burst({ hz: 2200, hz2: 1500, q: 1, v: 0.1 * v, a: 0.4, d: 2.2 }) },
    // Apertura y cierre de la radio. Mientras habla el ingeniero baja el resto.
    radio(on) { if (on) { beep(1180, 0, 0.07, 0.07); beep(1560, 0.08, 0.08, 0.07); burst({ hz: 2400, q: 1.4, v: 0.05, d: 0.12, at: 0.16 }) } else { burst({ hz: 2100, q: 1.2, v: 0.07, d: 0.09 }); beep(920, 0.06, 0.06, 0.05) } set(duck.gain, on ? 0.42 : 1, on ? 0.06 : 0.25) },
    tone: beep, burst,
    fanfare() { const N = [392, 523.25, 659.25, 783.99, 659.25, 783.99, 1046.5]; let t = 0; N.forEach((f, i) => { const len = i === 6 ? 1.5 : i === 3 ? 0.5 : 0.22; for (const [k, v] of [[1, 0.09], [0.5, 0.05], [1.5, 0.035], [2, 0.02]]) beep(f * k, t, len, v, 'sawtooth'); t += len * 0.96 }) },
    // m: todo lo que se oye en este cuadro. own: auto propio visto desde la cámara; others: los demás.
    update(m) {
      const c = m.car, u = Math.abs(c.u), inside = m.inside ? 1 : 0, rain = m.rain || 0, wetness = m.wet || 0, near = m.own?.near ?? 1
      set(master.gain, m.volume * 0.85, 0.08)
      if (ready) {
        const dop = doppler(m.own?.closing || 0)
        own.send({ rpm: c.rpm * dop, gas: m.gas, cut: c.shift > 0 ? 1 : 0, motor: c.boost ? 1 : m.gas * 0.45, speed: u, tone: inside ? 0.62 : 1, gain: (0.62 + 0.5 * m.gas) * near }); set(own.f.frequency, inside ? 5200 : 1400 + 9000 * near, 0.05); set(own.p.pan, m.own?.pan || 0, 0.04)
        const list = m.others || []; assign(slots, list.slice(0, 4)); slots.forEach((id, i) => { const n = list.find((x) => x.id === id), V = rivals[i]; if (!n) return V.send({ gain: 0 }); const k = 1 / (1 + n.dist / 7); V.send({ rpm: n.rpm * doppler(n.closing), gas: n.gas, cut: 0, motor: 0.3, speed: n.u, tone: 0.9, gain: 1.5 * k * (inside ? 0.7 : 1) }); set(V.p.pan, clamp(n.pan, -0.9, 0.9), 0.05); set(V.f.frequency, 700 + 9500 * Math.exp(-n.dist / 60), 0.05) })
      }
      const v = clamp(u / 95), out = near
      L.wind.set(v * v * (inside ? 0.95 : 0.62) * out * (1 - 0.35 * (c.tow || 0)), 260 + u * 7); L.rush.set(v ** 3 * 0.10 * out * (inside ? 0.7 : 1)); L.rumble.set(clamp(u / 30) * 0.34 * out, 60 + u * 1.3)
      const slip = Math.max(...c.wheels.map((w) => Math.max(0, Math.abs(w.alpha) - 0.075) * 5 + Math.max(0, Math.abs(w.slip) - 1.02) * 0.9)), hard = c.wheels.some((w) => w.surface === 'asphalt' || w.surface === 'kerb'), sq = hard ? clamp(slip) * clamp(u / 9) * (1 - 0.8 * clamp(wetness * 2)) : 0, wob = Math.sin(now() * 23) * 40
      L.squeal.set(sq * 0.5 * out, 980 + u * 3 + wob, 0.03); L.squeal2.set(sq * sq * 0.34 * out, 1540 + u * 4 - wob, 0.03); L.skid.set(sq * 0.22 * out, 560 + u * 3)
      const loose = c.wheels.filter((w) => w.surface === 'gravel').length / 4, grass = c.wheels.filter((w) => w.surface === 'grass').length / 4, kerb = c.wheels.filter((w) => w.surface === 'kerb').length
      L.gravel.set((loose * 0.9 + grass * 0.3) * clamp(u / 18) * out, loose ? 1100 : 420); set(tg.gain, kerb ? (0.16 + 0.07 * kerb) * clamp(u / 25) * out : 0, 0.012); if (kerb) set(teeth.frequency, clamp(u / 0.95, 4, 110), 0.02)
      // Agua: lo que cae, lo que golpea el casco y lo que levantan las ruedas.
      L.rain.set(rain * (inside ? 0.10 : 0.17), 4200 + 1500 * rain, 0.4); L.taps.set(rain * (inside ? 0.5 : 0.3) * (0.7 + 0.5 * v), 0, 0.3); L.heavy.set(rain * rain * (inside ? 0.6 : 0.22), 0, 0.3); L.hiss.set(clamp(wetness * 1.6) * v * 0.42 * out, 2300 + u * 18)
      if (rain > 0.6 && now() > (A.storm ??= now() + 20 + Math.random() * 40)) { A.storm = now() + 28 + Math.random() * 60; A.thunder() }
      const t = now(), wave = 0.75 + 0.17 * Math.sin(t * 1.7) + 0.08 * Math.sin(t * 4.9), people = (m.crowd || 0) * (inside ? 0.6 : 1); L.crowd.set(people * 0.16 * wave, 560 + 110 * wave); L.crowd2.set(people * 0.06 * wave * wave, 1300 + 300 * wave); L.crowd3.set(people * 0.2, 0)
      if (c.shift > 0 && !A.was) A.shift(near * (inside ? 1 : 0.6)); A.was = c.shift > 0
      set(wet.gain, m.echo ?? 0.05, 0.2)
    },
  }
  return A
}
