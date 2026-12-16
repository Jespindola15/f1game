# APEX 02 · Suzuka 2001

[Contrarreloj en Netlify](https://f1-game-inibag.netlify.app/). Requiere WebGL 2. Se conserva la simulación de APEX 02 a 120 Hz. La línea medida del modelo tiene 5.861,98 m. Los récords de la pista anterior se guardan por separado.

## Desarrollo

Con Node 22 ejecutá `npm ci` y `npm run dev`. Para producción usá `npm run build` y `npx vite preview`. Netlify publica dist. El prebuild usa Sharp para empaquetar texturas WebP y filtrar componentes estáticos del coche sin modificar assets. Los GLB de salida se generan en public/models. Ejecutá `npm test` para las pruebas de simulación y transformaciones.

## Mandos

| Acción | Teclado | Mando estándar |
|---|---|---|
| Acelerar y frenar | W y S o flechas | RT y LT |
| Dirección | A y D o flechas | Stick izquierdo |
| Cámara | C | Y |
| DRS en recta por encima de 79,2 km/h | Mantener E | RB |
| ERS | Mantener Shift | A |
| Reiniciar intento | R | X |
| Pausa | Escape | Start |
| Diagnóstico | F2 | Teclado |

El menú permite ajustar la sensibilidad, las asistencias combinadas, el volumen y el movimiento de cámara. Cambiar de perfil gráfico recarga la partida. Rendimiento limita la escala de píxeles a 0,75 y desactiva sombras dinámicas y antialiasing. Equilibrado limita a 1 y Calidad a 1,5, con mapas de sombras de 1024 y 2048. Las preferencias y el mejor tiempo se guardan por navegador. El delta se actualiza en los sectores y en meta.

## Geometría

Los scripts de tools leen la malla de Suzuka. Con NumPy y SciPy, `python tools/contact.py` genera public/contact.json. Las 2920 secciones transversales separan las alturas del cruce, interpolan pendiente, peralte y bordes, y registran pianos, grava y distancias laterales a defensas. Es una aproximación. Fuera del asfalto se prolonga el peralte y donde faltan barreras se usa un límite auxiliar. No hay colisión por triángulo contra cada edificio.

## Recursos

RB22, Suzuka y cielo HDR provienen del repositorio. Los archivos originales conservan sus licencias respectivas. El GeoJSON anterior no interviene en el recorrido.

- [Neumáticos 2022 de zordew](https://sketchfab.com/3d-models/f1-tyres-pack-2022-hard-medium-soft-307a0557dde44cf1a7f6f2d1958c383d), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Selección del compuesto medio, simplificación, cambio de escala y pivotes.
- [Volante W11 de pawel7557](https://sketchfab.com/3d-models/f1-steering-wheel-w11-97e6f81365714a78a784c4bc92903b7b), licencia estándar de Sketchfab. Integrado en el juego con geometría reducida y pantalla funcional. No se concede licencia independiente sobre los modelos.
- Clean Asphalt y Tree Small 02 de Poly Haven, y Grass005 del material aportado. Texturas convertidas a WebP. Los árboles usan una vista prerenderizada del modelo sobre la vegetación del circuito.

## Diagnóstico

F2 muestra el intervalo de animación, foco, coste de simulación y carga de la escena. Compará con /cadencia.html en la misma ventana, primero sin WebGL y después con el lienzo activado. El intervalo de animación incluye esperas del navegador y no mide tiempo de GPU.

## Circuitos de prueba

El selector del menú permite cambiar de pista. Los enlaces directos son /?track=monza, /?track=spielberg y /?track=silverstone. Cada pista guarda su récord por separado.

Los tres trazados proceden de [F1 Circuits](https://github.com/bacinger/f1-circuits) de Tomislav Bacinger bajo licencia MIT (public/LICENSE-circuit.txt). El juego proyecta las coordenadas, suaviza y ajusta cada línea a la longitud indicada. Las elevaciones, anchuras, sectores por tercios, barreras y decorado son aproximaciones para probar el manejo. Boxes y tribunas se adaptan de Suzuka. Las ubicaciones de salida corresponden al inicio de los datos, que puede diferir de la parrilla actual.
