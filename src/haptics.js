const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
// Fuerza de los dos motores del mando: strong es el grave, weak el agudo.
export function feel(c, input) {
  const u = Math.abs(c.u), go = clamp(u / 25), kerb = c.wheels.filter((w) => w.surface === 'kerb').length, loose = c.wheels.filter((w) => w.surface === 'gravel' || w.surface === 'grass').length
  const lock = input.brake > 0.3 ? Math.max(...c.wheels.map((w) => clamp((-w.slip - 1.02) * 1.6))) : 0, spin = input.gas > 0.3 ? Math.max(clamp((c.wheels[2].slip - 1.05) * 1.4), clamp((c.wheels[3].slip - 1.05) * 1.4)) : 0, slide = Math.max(...c.wheels.map((w) => clamp((Math.abs(w.alpha) - 0.11) * 4)))
  return { strong: clamp(loose * 0.13 * go + kerb * 0.09 * go + lock * 0.35 + clamp(c.impact * 1.4)), weak: clamp(kerb * 0.17 * go + lock * 0.5 * go + spin * 0.45 + slide * 0.35 * go + (c.shift > 0 ? 0.3 : 0) + clamp(u / 95) ** 4 * 0.06) }
}
export function createHaptics() {
  let next = 0, quiet = true
  return (pad, c, input, on) => {
    const m = pad?.vibrationActuator, t = performance.now(); if (!m?.playEffect || t < next) return
    const f = on ? feel(c, input) : { strong: 0, weak: 0 }, still = f.strong < 0.02 && f.weak < 0.02; if (still && quiet) return
    next = t + 45; quiet = still; m.playEffect('dual-rumble', { duration: still ? 1 : 90, strongMagnitude: f.strong, weakMagnitude: f.weak }).catch(() => {})
  }
}
