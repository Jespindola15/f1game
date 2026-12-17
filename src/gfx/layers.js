// Capas de dibujo. La 0 se ve siempre.
// FIELD: objetos recortados para la cámara principal. FINE: detalle que sólo ella dibuja.
// AUX: los mismos objetos en todas las direcciones y más livianos, para reflejos, espejos y sombras.
// MOVER: autos rivales y restos, sin sombra en la cascada lejana. SHADE: objetos chicos que sólo dan sombra cerca.
export const FIELD = 1, AUX = 2, FINE = 3, MOVER = 4, SHADE = 5
export const onlyLayer = (o, n) => { o.traverse((m) => m.layers.set(n)); return o }
