// Radio del equipo: cola de mensajes que se muestran como cartel en pantalla.
export function createRadio({ show, tone = () => {}, on = () => true }) {
  const queue = []; let timer = 0, current = null
  function done() { clearTimeout(timer); if (!current) return; current = null; show(''); if (queue.length) setTimeout(next, 350) }
  function next() {
    if (current || !queue.length) return
    const m = queue.shift(); if (performance.now() - m.at > 9000 && m.level < 2) return next()
    current = m; tone(); show(m.text); timer = setTimeout(done, 2200 + m.text.length * 55)
  }
  return {
    get busy() { return !!current },
    // level: 0 informativo, 1 normal, 2 importante, 3 urgente (reemplaza a lo que esté en pantalla).
    say(text, level = 1) {
      if (!on()) return
      if (level === 0 && (current || queue.length)) return
      queue.push({ text, level, at: performance.now() }); queue.sort((a, b) => b.level - a.level); queue.length = Math.min(queue.length, 3)
      if (level >= 3 && current && current.level < 2) { clearTimeout(timer); current = null } next()
    },
    clear() { queue.length = 0; clearTimeout(timer); current = null; show('') },
  }
}
