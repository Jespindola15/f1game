// Escuderías ficticias pintadas con los esquemas de color de la parrilla 2026. body: carrocería que usa cada
// una; por ahora el RB22, salvo la que tiene modelo propio. ui: color para listas y mapa cuando el principal es blanco o negro.
export const teams = [
  { id: 'bulls', name: 'Oracle RB', colors: ['#0d1b4c', '#e8202c'], ui: '#2b55c8', short: 'ORC', number: 3, body: 'rb22' },
  { id: 'scuderia', name: 'Scuderia Rossa', colors: ['#d1061c', '#f4f4f2'], short: 'ROSSA', number: 16, body: 'rb22' },
  { id: 'argento', name: 'Argento GP', colors: ['#b4bcc1', '#00cdb4'], ui: '#00cdb4', short: 'ARGENTO', number: 63, body: 'rb22' },
  { id: 'papaya', name: 'Papaya Racing', colors: ['#ff7a08', '#15171b'], short: 'PAPAYA', number: 4, body: 'rb22' },
  { id: 'verde', name: 'British Verde', colors: ['#03594c', '#cbe23c'], short: 'VERDE', number: 14, body: 'rb22' },
  { id: 'azur', name: 'Azur Alpine', colors: ['#1a3ee8', '#ff86bd'], ui: '#ff7fb8', short: 'AZUR', number: 10, body: 'a523' },
  { id: 'grove', name: 'Grove 1977', colors: ['#0b2fb0', '#5cc0f5'], ui: '#5cc0f5', short: 'GROVE', number: 23, body: 'rb22' },
  { id: 'nordwand', name: 'Nordwand', colors: ['#aeb4b8', '#ff3a1c'], ui: '#ff5a40', short: 'NORDWAND', number: 27, body: 'rb22' },
  { id: 'kanto', name: 'Kanto Works', colors: ['#f1f2f3', '#e1001f'], ui: '#b9bfc5', short: 'KANTO', number: 87, body: 'rb22' },
  { id: 'pampa', name: 'Pampa Racing', colors: ['#f3f5f8', '#2350dc'], ui: '#7a9bff', short: 'PAMPA', number: 43, body: 'rb22' },
  { id: 'detroit', name: 'Detroit GP', colors: ['#17181b', '#e9eaeb'], ui: '#c8a24a', short: 'DETROIT', number: 11, body: 'rb22' },
]
export const tint = (i) => { const t = teams[i % teams.length]; return t.ui || t.colors[0] }
