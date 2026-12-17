// Opciones gráficas. Los perfiles son puntos de partida; cada ajuste se puede cambiar por separado.
export const PROFILES = {
  Rendimiento: { reflect: 0, faces: 1, mirrors: 0, rear: 30, road: 0, shadow: 512, range: 45, ao: 0, aa: 'fxaa', materials: 0, vegetation: 0, distance: 0, scale: 0.75, bloom: false, blur: 0, exposure: 1 },
  Equilibrado: { reflect: 128, faces: 1, mirrors: 15, rear: 30, road: 0.33, shadow: 1024, range: 70, ao: 1, aa: 'fxaa', materials: 1, vegetation: 1, distance: 1, scale: 0.9, bloom: true, blur: 0, exposure: 1 },
  Alto: { reflect: 256, faces: 1, mirrors: 30, rear: 60, road: 0.5, shadow: 2048, range: 100, ao: 2, aa: 'msaa4', materials: 2, vegetation: 2, distance: 1, scale: 1, bloom: true, blur: 0.35, exposure: 1 },
  Ultra: { reflect: 512, faces: 2, mirrors: 60, rear: 60, road: 0.75, shadow: 4096, range: 150, ao: 3, aa: 'msaa4', materials: 3, vegetation: 2, distance: 2, scale: 1, bloom: true, blur: 0.5, exposure: 1 },
}
// [clave, rótulo, opciones [valor, texto], necesita recargar]
export const FIELDS = [
  ['reflect', 'Reflejos del auto', [[0, 'Sólo cielo'], [128, '128 px'], [256, '256 px'], [512, '512 px']]],
  ['faces', 'Frecuencia de reflejos', [[1, '1 cara por cuadro'], [2, '2 caras por cuadro'], [3, '3 caras por cuadro']]],
  ['road', 'Reflejos en la pista', [[0, 'Sólo cielo'], [0.33, 'Con agua'], [0.5, 'Siempre'], [0.75, 'Siempre, alta']]],
  ['rear', 'Retrovisor superior', [[0, 'No'], [15, '15 Hz'], [30, '30 Hz'], [60, '60 Hz']]],
  ['mirrors', 'Espejos del auto', [[0, 'Apagados'], [15, '15 Hz'], [30, '30 Hz'], [60, '60 Hz']]],
  ['shadow', 'Calidad de sombras', [[0, 'Sin sombras'], [512, '512'], [1024, '1024'], [2048, '2048'], [4096, '4096']]],
  ['range', 'Distancia de sombras', [[45, '45 m'], [70, '70 m'], [100, '100 m'], [150, '150 m']]],
  ['ao', 'Oclusión ambiental', [[0, 'No'], [1, 'Baja'], [2, 'Media'], [3, 'Alta']]],
  ['aa', 'Antialiasing', [['no', 'No'], ['fxaa', 'FXAA'], ['msaa2', 'MSAA 2x'], ['msaa4', 'MSAA 4x']]],
  ['materials', 'Materiales', [[0, 'Simples'], [1, 'Selectivos'], [2, 'Altos'], [3, 'Máximos']], true],
  ['vegetation', 'Vegetación y público', [[0, 'Baja'], [1, 'Media'], [2, 'Alta']], true],
  ['distance', 'Distancia de dibujado', [[0, 'Corta'], [1, 'Normal'], [2, 'Larga']], true],
  ['scale', 'Resolución interna', [[0.6, '60 %'], [0.75, '75 %'], [0.9, '90 %'], [1, '100 %'], [1.25, '125 %']]],
  ['bloom', 'Resplandor', [[false, 'No'], [true, 'Sí']]],
  ['blur', 'Desenfoque de movimiento', [[0, 'No'], [0.35, 'Suave'], [0.5, 'Medio'], [0.8, 'Fuerte']]],
  ['exposure', 'Exposición', [[0.7, '-2'], [0.85, '-1'], [1, 'Normal'], [1.18, '+1'], [1.4, '+2']]],
]
const KEY = 'apex.gfx'
export function loadOptions(store = globalThis.localStorage) {
  let saved = {}
  try { saved = JSON.parse(store.getItem(KEY)) || {} } catch {}
  // Preferencia de versiones anteriores: "Calidad" pasa a ser "Alto".
  if (!saved.profile) { let old; try { old = store.getItem('apex2.quality') } catch {} saved.profile = { Rendimiento: 'Rendimiento', Calidad: 'Alto' }[old] || 'Equilibrado' }
  if (!PROFILES[saved.profile]) saved.profile = 'Equilibrado'
  const out = { ...PROFILES[saved.profile] }
  for (const [k, , list] of FIELDS) { const v = saved.custom?.[k]; if (list.some((o) => o[0] === v)) out[k] = v }
  return { profile: saved.profile, custom: Object.keys(saved.custom || {}).length > 0, values: out }
}
export function saveOptions(profile, values, store = globalThis.localStorage) {
  const base = PROFILES[profile], custom = {}
  for (const [k] of FIELDS) if (values[k] !== base[k]) custom[k] = values[k]
  try { store.setItem(KEY, JSON.stringify({ profile, custom })) } catch {}
  return custom
}
