# APEX 02 · Suzuka

Contrarreloj en seco para escritorio. Un monoplaza original, cinco cámaras y una vuelta de 5.807 metros. El navegador necesita WebGL 2 y aceleración gráfica. El sonido empieza tras entrar en pista.

![T-Cam del coche en la recta de salida](docs/tcam-real.jpg)

## Jugar y desplegar

Abrí la [versión privada](https://apex-suzuka-joaco.lankyitem8.chatgpt.site) con la cuenta habilitada. Para desarrollo usá Node 22, `npm ci` y `npm run dev`. Para probar producción usá `npm run build` y `npx vite preview`. La raíz es este directorio. El juego necesita HTTP porque carga el trazado mediante fetch.

Para Netlify importá el repo desde GitHub. El archivo netlify.toml selecciona Node 22, ejecuta npm run build y publica dist. La página y el GeoJSON se revalidan. Los archivos con hash de assets admiten caché larga. No hay servidor de juego, claves privadas ni dependencias externas en ejecución. El directorio public contiene los avisos de licencia. El JS principal ocupa aproximadamente 536 kB antes de gzip y 143 kB comprimido. Vite advierte por superar 500 kB sin comprimir.

La versión anterior queda en [archive/pre-suzuka-900e60b](https://github.com/Jespindola15/f1game/tree/archive/pre-suzuka-900e60b). El antiguo game.js y los archivos históricos de assets no se importan en la nueva compilación. Para volver a esa versión desplegá el commit 900e60b directamente.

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

El menú permite ajustar la sensibilidad, las asistencias combinadas, el volumen y el movimiento de cámara. Cambiar de perfil gráfico recarga la partida. Rendimiento limita la escala de píxeles a 0,75 y desactiva sombras dinámicas y antialiasing. Equilibrado limita a 1 y Calidad a 1,5, con mapas de sombras de 1536 y 2048. Las preferencias y el mejor tiempo se guardan por navegador. El delta se actualiza en los sectores y en meta.

## Diseño

- **src/physics.js** integra cada 1/120 s una masa de 802 kg, inercia de guiñada de 1.150 kg m² y batalla de 3,52 m. Calcula la velocidad en cuatro contactos, dirección Ackermann, saturación de fuerza combinada, transferencia de carga, compresión amortiguada, resistencia, carga aerodinámica, ocho relaciones, acoplamiento trasero, bloqueo y pérdida de tracción. Las ayudas limitan el par y corrigen guiñada. El tiempo de vuelta sigue ticks simulados. Se limita el avance a 100 ms por cuadro en bloqueos prolongados.
- **src/track.js** convierte geografía en metros, interpola con Catmull-Rom y normaliza 5.814,50 m a 5.807 m. La posición longitudinal conserva el tramo del cruce incluso cuando coinciden X y Z. Los puntos 2.322 m y 4.691 m se separan en altura por 9,82 m. Anchura, peralte, altura, curvas y superficies se consultan por distancia y desplazamiento lateral. Los parciales están en 1.850 y 4.100 m.
- **src/world.js y art.js** construyen franjas por sectores, geometrías instanciadas, tribunas, boxes, puente, noria, árboles, carteles propios, pintura y asfalto. Usan materiales físicos, relieve y rugosidad de textura, reflejos HDR generados, cielo atmosférico, sombras móviles, contacto y ACES. La geometría se descarta por el frustum. Se agrupan las piezas de la noria. No hay LOD dinámico ni texturas KTX2.
- **src/car.js** genera la carrocería por secciones, alerones, halo, piloto parcial y pantalla. Cada rueda usa grupo de posición, dirección y giro, con inclinación de la geometría independiente del movimiento. El giro se interpola sin saltos de módulo. Los brazos de suspensión siguen los bujes y los antebrazos siguen las muñecas. Un shader reduce el efecto estroboscópico de la pared lateral.
- **src/app.js** desacopla el paso fijo del render interpolado, maneja controles, preferencias, tiempos y vistas. F2 muestra tiempo por cuadro, coste de simulación, triángulos, llamadas de dibujo, heap JS donde esté disponible, carga, deriva y demanda longitudinal normalizada por rueda. El heap no mide VRAM.
- **src/audio.js** mezcla osciladores y ruido filtrado para motor, transmisión, viento, neumáticos, pianos, grava y golpes.

Se eligieron módulos JS, Three.js y Vite para compartir la simulación con Node. El problema actual es un único auto en una pista parametrizada. Jolt y Rapier aportan resolución general de contactos y cuerpos rígidos, pero requieren sincronizar la dinámica de cada rueda con otro integrador. Aquí hay respuesta simplificada de barreras y no se necesitan escombros ni una parrilla de vehículos. No se midió una comparativa de esos motores. El coste observado de los pasos de simulación no justificó añadir un Worker en esta entrega.

## Pruebas del 15 de diciembre de 2026

Ejecutá `npm test`. Pasaron 9 pruebas de escala, puente, superficies, aceleración, cambios, DRS, ERS, frenado, giro, agarre, barreras, cadencia, registro de parciales y ejes. La prueba de pivotes usa las matrices Three.js durante 200 posiciones y exige un descentrado menor de 0,000001 m. No demuestra ausencia de aliasing en todos los equipos.

El conductor automático de tests/run.js completó una vuelta en **2:55.475**, con parciales acumulados de 63,692 y 133,825 s, 241,91 km/h de máxima, desvío máximo de 1,374 m y cero impactos. Es una regresión de la física con asistencia. No equivale a una vuelta humana ni a un tiempo competitivo.

Para reproducir el ensayo de integración independiente, tras compilar, entrá en qa, ejecutá `npm install` y `node render.mjs`. Requiere las bibliotecas nativas de ANGLE. El ensayo carga el bundle con DOM simulado, Web Audio simulado y WebGL fuera de pantalla. Verificó teclado, aceleración y dirección por gamepad virtual, las cinco cámaras, frenada, reinicio y pausa. El estado de error GL resultó 0. Las capturas muestran solo el lienzo 3D. No contienen el menú HTML ni los indicadores superpuestos.

| Ensayo | Resultado |
|---|---|
| Entorno | ANGLE sobre Mesa llvmpipe por CPU, 1280 × 720 |
| Recta con T-Cam, muestra | 152 llamadas, 74.234 triángulos |
| Simulación por cuadro, misma muestra | 0,18 ms |
| 20 cuadros tras descartar 4 iniciales, con gl.finish | Mediana 61,9 ms, media 63,47 ms |
| RTX 3050 Laptop a 1080p | Sin medir. Objetivo de 60 FPS |

El reloj sintético de la prueba avanza al menos 65 ms por cuadro. Las cifras de coste anteriores usan tiempo de ejecución medido, no el contador de FPS de ese reloj. Los resultados no se extrapolan a una GPU dedicada.

La prueba adicional `npx playwright test` usa Chrome instalado y guarda capturas de la interfaz en test-results. El flujo de GitHub Actions también la solicita. No se obtuvo resultado de ese flujo en esta sesión. La previsualización inicial de Chrome tenía WebGL desactivado. La prueba interactiva posterior sí funcionó con Chrome conectado y Netlify. Quedan pendientes el joystick físico, el audio escuchado y la validación subjetiva.

## Capturas y comparación

[Auto](docs/menu-real.jpg) · [Dirección](docs/turn-real.jpg) · [Cockpit](docs/COCKPIT-real.jpg) · [Halo](docs/HALO-real.jpg) · [Chase](docs/CHASE-real.jpg) · [Exterior](docs/EXTERIOR-real.jpg) · [Paso inferior en la prueba de escena](docs/underpass.jpg)

Redline GP fue referencia para la instrumentación, el giro independiente y la respuesta de cámara. Formula Racer sirvió para revisar el encuadre y la telemetría por neumático. F1Racing mostró un uso efectivo de Jolt, materiales urbanos y piezas separadas. APEX mantiene menos detalle en la carrocería y el entorno, especialmente en tribunas, vegetación, piloto y reflejos. No se afirma equivalencia visual con un simulador comercial.

## Recursos y límites

- Suzuka proviene de [Tomislav Bacinger, jp-1962.geojson](https://github.com/bacinger/f1-circuits/blob/master/circuits/jp-1962.geojson), MIT. Aviso en [LICENSE-circuit.txt](public/LICENSE-circuit.txt).
- Three.js 0.170.0 y Sky, MIT. Aviso en [LICENSE-three.txt](public/LICENSE-three.txt). Vite es una herramienta de compilación MIT. Playwright Test se usa como dependencia de desarrollo bajo Apache 2.0. Las dependencias de qa son solo para pruebas.
- Monoplaza APEX 02, gráficos, materiales, entorno y audio de síntesis propios. El cargador anterior separaba triángulos del RB22 por material. No se logró inspeccionar ambos GLB originales completos ni confirmar sus permisos de redistribución. Se excluyeron del build. No se importaron recursos ni código de los tres juegos.
- La elevación, los peraltes, las posiciones de boxes, tribunas y pianos se estimaron, sin levantamiento láser. Los contactos usan regiones de superficie y la suspensión simula el relieve del piano. No resuelve cada triángulo ni los impactos tridimensionales. La temperatura, el diferencial, el desgaste y el tren motriz son modelos simplificados. No hay marcha atrás, daños, rivales, sanciones por recortar ni paradas en boxes.

## Prueba adicional en Chrome · Netlify

El 15 de diciembre se abrió el deploy preview del PR 2 en Chrome con el perfil Equilibrado. Se comprobó mediante el canvas la resolución de 1.920 × 1.080. En Chase, cerca del metro 114 y a 158,5 km/h, el panel registró 144,0 FPS, 6,94 ms por cuadro, 176 llamadas de dibujo, 75.702 triángulos y 0,06 ms de simulación por cuadro. Otra muestra fuera de pista en la cámara exterior indicó 144,0 FPS. Son ventanas de unos 700 ms. No se verificó el modelo de GPU ni se midieron mínimos durante una vuelta humana completa.

Se probó el inicio, aceleración, cambios, dirección, frenada a cero, las cinco cámaras, el paso por grava, reinicio, diagnóstico, pausa y apertura de ajustes. No se observaron errores de consola en esa prueba. La vista de diagnóstico corresponde a una compilación anterior al último ajuste de los puntos de anclaje de suspensión.

[Menú en Chrome](docs/menu.jpg) · [T-Cam en Chrome](docs/onboard.jpg) · [Diagnóstico a 1080p](docs/prueba1080.jpg)

## Nueva pasada en producción

Se verificó la [publicación en Netlify](https://f1-game-inibag.netlify.app/) con lienzo de 1920 × 1080. La primera aceleración alcanzó 154 km/h en 5,25 s de simulación. A continuación, tanto producción como la vista previa registraron aproximadamente 1 FPS, con intervalos cercanos a 1.000 ms y menos de 1 ms de simulación por cuadro. Persistió tras recargar y abrir otra pestaña. Los picos a 144 FPS no certifican 60 FPS sostenidos. Falta determinar la causa y medir una vuelta de principio a fin en el hardware objetivo.

[Menú de producción](docs/APEX-Suzuka.jpg) · [T-Cam en producción](docs/APEX-TCam.jpg) · [Captura de la caída](docs/APEX-Diagnostico.jpg) · [Prueba sin 3D](https://f1-game-inibag.netlify.app/cadencia.html)
