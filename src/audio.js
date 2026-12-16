export function audio() {
  const ctx = new AudioContext(),
    master = ctx.createGain()
  master.connect(ctx.destination)
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  function voice(type) {
    const src = type ? ctx.createOscillator() : ctx.createBufferSource(),
      gain = ctx.createGain(),
      filter = ctx.createBiquadFilter()
    if (type) src.type = type
    else {
      src.buffer = noise
      src.loop = true
    }
    filter.type = type ? 'lowpass' : 'bandpass'
    filter.Q.value = type ? 0.7 : 1.2
    gain.gain.value = 0
    src.connect(filter).connect(gain).connect(master)
    src.start()
    return (freq, volume, cut) => {
      let t = ctx.currentTime
      if (type) src.frequency.setTargetAtTime(freq, t, 0.027)
      gain.gain.setTargetAtTime(volume, t, 0.02)
      filter.frequency.setTargetAtTime(cut, t, 0.018)
    }
  }
  const bass = voice('sawtooth'),
    high = voice('triangle'),
    whine = voice('sine'),
    wind = voice(),
    rubber = voice(),
    road = voice(),
    fans = voice(),
    cheers = voice(),
    hit = voice()
  return {
    start: () => ctx.resume(),
    stop: () => ctx.suspend(),
    update(c, gas, volume, crowd=0) {
      const hz = c.rpm / 60,
        loud = (0.26 + gas * 0.72) * (c.shift ? 0.32 : 1) * (c.rpm > 14800 ? 0.48 : 1)
      master.gain.setTargetAtTime(volume * 0.52, ctx.currentTime, 0.08)
      bass(hz * 1.5, 0.21 * loud, 490 + gas * 1700)
      high(hz * 3, 0.15 * loud, 2260)
      whine(130 + c.u * 16, 0.034 * loud, 2500)
      wind(0, (c.u / 95) ** 2 * 0.41, 360 + c.u * 4)
      const slip = Math.max(...c.wheels.map((w) => Math.abs(w.alpha) + Math.abs(w.slip) * 0.046))
      rubber(0, Math.min(0.32, Math.max(0, slip - 0.082) * 2) * Math.min(1, c.u / 8), 1410 - c.u * 4)
      const gravel = c.wheels.some((w) => w.surface === 'gravel'),
        kerb = c.wheels.some((w) => w.surface === 'kerb')
      road(
        0,
        Math.min(c.u / 22, 1) * (gravel ? 0.52 : kerb ? 0.28 + 0.2 * Math.sin(c.s * 4) : 0.014),
        gravel ? 870 : 134,
      )
      const wave = 0.7 + 0.2*Math.sin(ctx.currentTime*2.1)+0.1*Math.sin(ctx.currentTime*5.7)
      fans(0,crowd*.079*wave,510+120*wave)
      cheers(0,crowd*.036*wave,1200+400*wave)
      hit(0, c.impact + (c.shift ? 0.18 : 0), 115)
    },
  }
}
