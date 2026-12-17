# APEX

[Jugar en Netlify](https://f1-game-inibag.netlify.app/). Requiere WebGL 2. Cuatro circuitos (Suzuka 2001, Monza, Red Bull Ring y Silverstone), contrarreloj con fantasma, carreras contra IA y salas locales.

![Antes y después](docs/world-detail-update.jpg)

## Desarrollo

Con Node 22: `npm ci` y `npm run dev`. Para producción, `npm run build` y `npx vite preview`. El prebuild empaqueta el auto y Suzuka desde `assets`. `npm test` corre las pruebas de simulación, choques, IA y salas; `npx playwright test` recorre el juego en Chrome.

## Mandos

| Acción | Teclado | Mando |
|---|---|---|
| Acelerar, frenar | W y S o flechas | RT y LT |
| Marcha atrás | Detenerse, soltar el freno y volver a pisarlo | Igual, con LT |
| Dirección | A y D o flechas | Stick izquierdo |
| DRS en recta | E | RB |
| ERS | Shift | A |
| Cámara, mirar atrás | C, B | Y, LB |
| Reiniciar vuelta, o volver a pista en carrera (5 s) | R | X |
| Pausa, diagnóstico | Escape, F2 | Start |

## Arquitectura

| Módulo | Función |
|---|---|
| `src/physics.js` | Simulación a 120 Hz: neumático con pico de deriva y caída, longitud de relajación, temperatura, desgaste por compuesto, aire sucio y rebufo |
| `src/collision.js` | Choques por impulso contra defensas y entre autos, con inercia de giro, fricción y daños |
| `src/ai.js` | Trazada de mínima curvatura, perfil de velocidad y pilotos que adelantan y se defienden |
| `src/session.js` | Contrarreloj y carrera: parrilla, semáforo, intervalos, bandera y clasificación |
| `src/net` | Salas: transporte, protocolo, estado autoritativo del anfitrión e interpolación |
| `src/world` | Modelos, LOD, impostores, público, personas animadas, terreno y colocación por circuito |
| `src/ui.js` | Menú, información en pista, resultados y salas |

### Pasar las salas a internet

Las salas hoy usan `BroadcastChannel`: conectan ventanas del mismo navegador y no envían datos afuera. Para jugar por internet hay que escribir una clase con el contrato documentado en `src/net/transport.js` (`open`, `leave`, `send`, `on`, `now`, `close`) sobre WebSocket o WebRTC y devolverla en `createTransport`. El resto no cambia. Antes de abrirlas al público faltan un servidor que valide resultados, la corrección de reloj en `now()` y límites de mensajes.

### Modelos externos

`public/world` contiene 122 modelos y 21 personas procesados. Cada circuito descarga sólo los tipos que usa y cada sector los pide al acercarse. Para regenerarlos: `cd tools/world && npm i && node fetch.mjs fuentes && node process.mjs manifest.json fuentes ../../public/world`. Las personas se convierten con `people.py` (módulo `bpy`) y `people.mjs`, y los impostores con `bake.html`. Procedencia, autor y licencia de cada uno en [CREDITS.md](CREDITS.md).

### Rendimiento medido

Promedio y máximo de 14 puntos por vuelta, perfil Equilibrado:

| Circuito | Draw calls | Miles de triángulos |
|---|---|---|
| Suzuka | 243 / 417 | 703 / 938 |
| Monza | 123 / 191 | 778 / 1148 |
| Red Bull Ring | 126 / 162 | 781 / 1074 |
| Silverstone | 125 / 162 | 760 / 1130 |

La escena cuesta 0,1 ms de CPU por cuadro y la simulación de 10 autos otros 0,1 ms. Si el equipo no llega a 60 FPS, la resolución interna baja de a pasos hasta 65 %.

## Geometría

Los scripts de tools leen la malla de Suzuka. Con NumPy y SciPy, `python tools/contact.py` genera public/contact.json. Las 2920 secciones transversales separan las alturas del cruce, interpolan pendiente, peralte y bordes, y registran pianos, grava y distancias laterales a defensas. Es una aproximación. Fuera del asfalto se prolonga el peralte y donde faltan barreras se usa un límite auxiliar. No hay colisión por triángulo contra cada edificio.

## Recursos

RB22, Suzuka y cielo HDR provienen del repositorio. Los archivos originales conservan sus licencias respectivas. El GeoJSON anterior no interviene en el recorrido.

- [Neumáticos 2022 de zordew](https://sketchfab.com/3d-models/f1-tyres-pack-2022-hard-medium-soft-307a0557dde44cf1a7f6f2d1958c383d), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Queda como respaldo; el jugador usa las ruedas originales del RB22.
- [Volante W11 de pawel7557](https://sketchfab.com/3d-models/f1-steering-wheel-w11-97e6f81365714a78a784c4bc92903b7b), licencia estándar de Sketchfab. Integrado en el juego con geometría reducida y pantalla funcional. No se concede licencia independiente sobre los modelos.
- Clean Asphalt y Tree Small 02 de Poly Haven, y Grass005 del material aportado. Texturas convertidas a WebP. La vista prerenderizada del árbol cubre la vegetación original de Suzuka.

## Trazados

Los enlaces directos son /?track=monza, /?track=spielberg y /?track=silverstone. Cada pista guarda su récord por separado.

Los tres trazados proceden de [F1 Circuits](https://github.com/bacinger/f1-circuits) de Tomislav Bacinger bajo licencia MIT (public/LICENSE-circuit.txt). El juego proyecta las coordenadas, suaviza y ajusta cada línea a la longitud indicada. Las elevaciones, anchuras y sectores por tercios son aproximaciones. Los edificios y elementos característicos siguen referencias reales, sin ser una reproducción a escala. Las ubicaciones de salida corresponden al inicio de los datos, que puede diferir de la parrilla actual.
