// Motor V6 turbo sintetizado explosión por explosión. Cada cilindro larga un pulso de escape en su
// momento del ciclo; los pulsos pasan por dos caños resonantes y una saturación suave. Encima van el
// turbo, el motor eléctrico y los estampidos al levantar el pie. No usa grabaciones.
class Engine extends AudioWorkletProcessor {
  constructor() {
    super()
    this.t = { rpm: 4200, gas: 0, cut: 0, motor: 0, gain: 0, tone: 1, speed: 0 }; this.v = { ...this.t }; this.phase = Math.random(); this.k = -1; this.age = [9, 9, 9]; this.amp = [0, 0, 0]
    // Pequeñas diferencias entre cilindros: sin ellas suena a sintetizador.
    this.cyl = Array.from({ length: 6 }, () => [0.86 + Math.random() * 0.28, (Math.random() - 0.5) * 0.05]); this.bank = [1, 0.8, 1.06, 0.78, 0.98, 0.84]
    const n = (s) => ({ b: new Float32Array(Math.ceil(sampleRate * s) + 2), i: 0, f: 0 }); this.p1 = n(0.02); this.p2 = n(0.02); this.lp = 0; this.lp2 = 0; this.hp = 0; this.x1 = 0; this.spool = 0.2; this.a = 0; this.b = 0; this.c = 0; this.pop = 0; this.n1 = 0; this.alive = true
    this.port.onmessage = (e) => { if (e.data === 0) this.alive = false; else Object.assign(this.t, e.data) }
  }
  pipe(p, x, seconds, back, dull) {
    const len = seconds * sampleRate, N = p.b.length; let r = p.i - len; while (r < 0) r += N
    const j = r | 0, f = r - j, y = p.b[j % N] * (1 - f) + p.b[(j + 1) % N] * f; p.f += (y - p.f) * dull
    p.b[p.i] = x - p.f * back; p.i = (p.i + 1) % N; return y
  }
  process(_, out) {
    const o = out[0][0], v = this.v, t = this.t, n = o.length, T = 1 / sampleRate
    for (const k in t) if (k !== 'cut') v[k] += (t[k] - v[k]) * (k === 'rpm' ? 0.16 : 0.12)
    v.cut = t.cut
    if (v.gain < 0.0008 && t.gain < 0.0008) { o.fill(0); return this.alive }
    const fire = (v.rpm / 60) * 3, load = v.cut ? 0.12 : v.gas, sharp = 3.2 + 5.5 * load, want = 0.15 + 0.85 * load * Math.min(1, v.rpm / 11500)
    this.spool += (want - this.spool) * (want > this.spool ? 0.006 : 0.012)
    const body = 0.0031 + 0.0006 * (1 - v.rpm / 15000), air = 0.10 + 0.34 * load, limiter = v.rpm > 14600
    for (let i = 0; i < n; i++) {
      this.phase += fire * T
      const q = Math.floor(this.phase), c = this.cyl[q % 6]
      if (q !== this.k && this.phase - q >= 0.025 + c[1]) { this.k = q; this.age.unshift(0); this.age.pop(); const miss = limiter && q % 3 === 0 ? 0.1 : 1; this.amp.unshift(c[0] * this.bank[q % 6] * miss * (0.96 + Math.random() * 0.08)); this.amp.pop(); if (load < 0.08 && v.rpm > 8200 && Math.random() < 0.018) this.pop = 1 }
      let s = 0
      for (let j = 0; j < 3; j++) { const x = this.age[j] * sharp; if (x < 12) s += this.amp[j] * x * Math.exp(1 - x) * (1 - 0.23 * x); this.age[j] += fire * T }
      const w = Math.random() * 2 - 1; this.n1 += (w - this.n1) * 0.45
      const env = Math.exp(-this.age[0] * 2.4); s = s * (0.34 + 0.66 * load) + this.n1 * env * air * 0.8
      if (this.pop > 0.002) { s += w * this.pop * 1.5; this.pop *= 0.9972 }
      const a = this.pipe(this.p1, s, body, 0.52, 0.5), b = this.pipe(this.p2, s * 0.6 + a * 0.4, body * 1.83, 0.4, 0.28)
      let y = s * 0.55 + a * 0.75 + b * 0.7; y = Math.tanh(y * (1.25 + 1.1 * load))
      this.lp += (y - this.lp) * (0.16 + 0.5 * v.tone * (0.35 + 0.65 * load)); this.lp2 += (this.lp - this.lp2) * 0.62
      this.hp += (this.lp2 - this.hp) * 0.006; let z = this.lp2 - this.hp
      // Turbo y motor eléctrico: dos silbidos finos que siguen a la carga y a la velocidad.
      this.a += (2100 + 5200 * this.spool) * T; this.b += (v.rpm / 60) * 8.5 * T; this.c += (90 + v.speed * 31) * T
      z += Math.sin(this.a * 6.2832 + this.n1 * 0.5) * 0.020 * this.spool * this.spool + Math.sin(this.b * 6.2832) * 0.014 * (0.4 + load) + (Math.sin(this.c * 6.2832) + 0.5 * Math.sin(this.c * 12.5664)) * 0.016 * v.motor
      o[i] = z * v.gain * 0.62
    }
    for (let k = 1; k < out[0].length; k++) out[0][k].set(o)
    if (this.phase > 6e6) { const d = Math.floor(this.phase / 6) * 6; this.phase -= d; this.k -= d }
    return this.alive
  }
}
registerProcessor('v6', Engine)
