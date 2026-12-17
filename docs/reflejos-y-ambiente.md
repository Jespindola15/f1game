# Reflejos y ambiente

Rama `feature/reflection-environment-update`. La versión anterior quedó en `backup/pre-reflection-22a331b`.

![Antes y después](reflection-update.jpg)

## Qué usa Formula Racer

Analizado en Chrome sobre la versión pública de https://formula.mindblown.ai/, con registro de los pases de WebGL de un cuadro y lectura del código que entrega la página. Publica un solo circuito, Las Vegas de noche, así que no hay comparación diurna posible. No tiene repositorio ni licencia que autorice a reutilizarlo: APEX no incluye código, modelos ni texturas suyos.

Verificado:

- three.js r185 sobre WebGL 2, sin archivos HDRI, SSR, SSAO, TAA ni cascadas de sombra.
- Reflejo del auto con un cubemap de 128 px que redibuja una cara por cuadro, más corrección de paralaje contra el piso y los muros. El auto propio se oculta.
- Segundo cubemap chico para el rival más cercano y un reflejo plano del asfalto en baja resolución.
- Retrovisores con un solo render de 768x176 y una cámara trasera; los dos vidrios muestran mitades distintas.
- Un trabajo secundario por cuadro: cara del cubemap, rival o espejo.
- Sombras en un atlas propio de 2048 y luz del mundo ya horneada.
- Imagen lineal en HalfFloat con MSAA, resplandor en pirámide, desenfoque por reproyección que excluye al auto, revelado con curva tipo ACES y resolución dinámica.
- Cielo por shader y asfalto `asphalt_track` de Poly Haven.

Hipótesis, sin comprobar: que la luz horneada se calculó fuera del navegador y que el cielo diurno que aparece en el código corresponde a circuitos todavía no publicados.

## Qué tenía APEX

- El GLB del RB22 trae `specularFactor` 0,2: el auto reflejaba un quinto de lo que corresponde. Era la causa principal del aspecto apagado.
- Cielo de 1K y sol de la escena en otra dirección que el sol del cielo.
- Sombras sólo en 44 m alrededor del auto, sin nada que estuviera detrás de la cámara.
- Ningún reflejo del entorno cercano y espejos pintados.
- Niebla de un color que no coincidía con el horizonte.

## Qué se hizo

| Tema | Solución | Archivo |
|---|---|---|
| Reflejos | Tres cubemaps HDR propios de 128, 256 o 512 px: uno se muestra, otro se desvanece y el tercero se dibuja de a una a tres caras por cuadro. La rugosidad elige el mipmap, el rayo se corta contra piso y defensas, y el nivel bajo aporta la luz ambiente (en el túnel de Mónaco el auto se oscurece). Se combina con el HDRI y respeta Fresnel y barniz de three.js | `src/gfx/probe.js` |
| Objetos para reflejos, espejos y sombras | Listas de instancias en todas las direcciones, con LOD liviano y árboles en tarjeta. El auto propio no entra | `src/world/field.js`, `src/gfx/layers.js` |
| RB22 | Acabado por superficie: pintura con barniz, carbono con sarga 2x2 que se funde a distancia, goma satinada, masas y cromados metálicos, cinturones mate. Oclusión horneada de 222.058 vértices. Texturas, calcos y geometría sin cambios | `src/gfx/finish.js`, `tools/ao.c` |
| Retrovisores | Una cámara por espejo, imagen invertida, 15 a 60 Hz, se turnan. Muestran rivales, locales o en línea, y la rueda trasera de ese lado | `src/gfx/mirrors.js` |
| Cielo y luz | Cuatro HDRI 4K CC0 y noche por código. Sol alineado con el cielo, rebote del suelo, exposición y balance de blancos por sede | `src/gfx/atmosphere.js` |
| Sombras | Cascada cercana a 2 cm por texel (2048) y otra hasta 150 m que se rehace cada algunos metros, ambas ajustadas a texel | `src/gfx/sunlight.js` |
| Profundidad | Niebla con el color del horizonte, más clara hacia el sol y menos densa hacia arriba. Montañas con perspectiva aérea | `src/gfx/atmosphere.js`, `src/raceday.js` |
| Asfalto y suelos | Mezcla de escalas para ocultar la baldosa, goma en la trazada calculada por la IA, frenadas, juntas y parches. Siempre áspero, nunca mojado. Césped, grava, arena, pianos, pintura y defensas galvanizadas con sus materiales | `src/gfx/ground.js`, `src/calendarWorld.js` |
| Postprocesado | HDR con MSAA, oclusión a media resolución, resplandor moderado, desenfoque que excluye los autos, ACES, revelado suave, FXAA y nitidez limitada | `src/gfx/post.js` |
| Opciones | Cuatro perfiles y catorce ajustes | `src/gfx/options.js`, `src/ui.js` |

ACES y AgX se compararon con la misma toma: AgX lavaba los colores de la carrocería y del césped, quedó ACES. TAA se descartó porque a estas velocidades ensucia la T-Cam; MSAA 4x cuesta 1,1 ms y la deja nítida.

## Rendimiento

i5-13420H, RTX 3050 Laptop de 6 GB, 1920x1080 reales (1728x972 en Equilibrado y 1440x810 en Rendimiento). GPU con `EXT_disjoint_timer_query_webgl2`, suma de todos los pases, carga sostenida y vuelta a 60 m/s. Milisegundos por cuadro; el límite para 60 FPS es 16,7.

| Monza, un auto | GPU | CPU | Draws | Millones de triángulos |
|---|---|---|---|---|
| Antes, Calidad | 2,5 | 2,8 | 157 | 0,77 |
| Rendimiento | 2,7 | 3,1 | 243 | 1,15 |
| Equilibrado | 3,7 | 5,2 | 360 | 1,57 |
| Alto | 6,0 | 6,1 | 401 | 1,72 |
| Ultra | 8,4 | 7,9 | 474 | 2,02 |

| Suzuka, carrera de 10 autos | GPU | CPU | Draws |
|---|---|---|---|
| Equilibrado | 8,0 | 9,1 | 813 |
| Alto | 11,8 | 9,7 | 812 |
| Ultra | 12,7 | 12,1 | 1037 |

| Monza, Alto, por pase | GPU | CPU |
|---|---|---|
| Escena y sombras | 4,3 | 2,8 |
| Oclusión | 0,57 | 0,04 |
| Resplandor, revelado y nitidez | 0,55 | 0,07 |
| Una cara de reflejo | 0,23 | 1,6 |
| Retrovisor | 0,31 | 1,5 |

Los valores de Suzuka son anteriores a recortar el alcance de espejos y reflejos.

Lo que no se pudo medir: FPS reales con la ventana al frente. El navegador de prueba estaba tapado y Chrome bajaba los cuadros a uno por segundo. Con los tiempos de arriba el equipo tiene margen para 60 FPS, pero el dato final es el de F2 jugando.

### La caída a 1 FPS

Los cuadros medidos duraban 1000,3 ms exactos con la GPU casi libre: es el freno de `requestAnimationFrame` de Chrome para ventanas tapadas, que no siempre marca la página como oculta. En una sala, el reloj de respaldo ahora también actúa en ese caso. Fuera de una sala el juego simplemente espera.

## Configuración recomendada para la RTX 3050

Perfil **Alto**. Para acercarse a 144 FPS, Equilibrado con MSAA 2x.

## Límites

- El cubemap se capta desde un solo punto: en un duelo rueda a rueda, el reflejo de un rival pegado se deforma.
- La corrección de paralaje supone muros a la distancia medida por tramo; en cruces y horquillas hay pequeños saltos.
- Los rivales usan el cubemap del jugador, sólo en Alto y Ultra.
- Suzuka conserva la malla y las texturas originales de 2001, de menor resolución que el resto.
- De noche ilumina una sola dirección con sombra; las torres aportan reflejo y brillo, no conos de luz propios.
- Las listas de vegetación de los reflejos se rehacen cada 12 m.

## Repetir las mediciones

Abrir el juego con `?test=1&track=monza` y en la consola: `apex.drive(); apex.autopilot(); await apex.bench(8)`. La ventana tiene que estar al frente.
