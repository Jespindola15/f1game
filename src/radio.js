// Radio del equipo: cola de mensajes, voz del navegador en castellano y subtítulo en pantalla.
export function createRadio({ show, tone, mode, synth = globalThis.speechSynthesis }) {
  const queue = []; let busy = false, voice = null, timer = 0, current = null
  const pick = () => { const v = synth?.getVoices?.() || []; voice = ['es-AR', 'es-UY', 'es-MX', 'es-US', 'es-419', 'es-ES'].map((l) => v.find((x) => x.lang.replace('_', '-') === l && x.localService) || v.find((x) => x.lang.replace('_', '-') === l)).find(Boolean) || v.find((x) => x.lang.startsWith('es')) || null }
  pick(); synth?.addEventListener?.('voiceschanged', pick)
  function done() { clearTimeout(timer); if (!busy) return; busy = false; current = null; tone(false); show(''); if (queue.length) setTimeout(next, 260) }
  function next() {
    if (busy || !queue.length) return
    const m = (current = queue.shift()); if (performance.now() - m.at > 9000 && m.level < 2) return next()
    busy = true; tone(true); show(m.text)
    const length = 900 + m.text.length * 62
    if (mode() === 'voz' && voice && synth) { const u = new SpeechSynthesisUtterance(m.text); u.voice = voice; u.lang = voice.lang; u.rate = 1.12; u.pitch = 0.92; u.volume = Math.min(1, 0.35 + m.volume); u.onend = u.onerror = () => { if (current === m) done() }; setTimeout(() => current === m && synth.speak(u), 200); timer = setTimeout(done, length + 5000) } else timer = setTimeout(done, length)
  }
  return {
    get busy() { return busy },
    // level: 0 informativo, 1 normal, 2 importante, 3 urgente (corta lo que esté sonando).
    say(text, level = 1, volume = 0.6) {
      if (mode() === 'no') return
      if (level >= 3 && busy && current.level < 2) { synth?.cancel(); done() }
      if (level === 0 && (busy || queue.length)) return
      queue.push({ text, level, volume, at: performance.now() }); queue.sort((a, b) => b.level - a.level); queue.length = Math.min(queue.length, 3); next()
    },
    clear() { queue.length = 0; synth?.cancel(); if (busy) done(); show('') },
  }
}
