# APEX

[Jugar en Netlify](https://f1-game-inibag.netlify.app/). Requiere WebGL 2. Los 24 circuitos del calendario, seis de ellos nocturnos, contrarreloj con fantasma, carreras con boxes, lluvia y reglamento 2026, clasificación, campeonato, modo carrera y salas para jugar con otros.

![Lluvia, boxes, auto de seguridad y noche mojada](docs/season-update.jpg)

![Reflejos y ambiente, antes y después](docs/reflection-update.jpg)

![Circuitos y daños](docs/calendar-update.jpg)

![Antes y después del mundo](docs/world-detail-update.jpg)

## Desarrollo

Con Node 22: `npm ci` y `npm run dev`. Para producción, `npm run build` y `npx vite preview`. El prebuild empaqueta el auto y Suzuka desde `assets`. `npm test` corre las pruebas de simulación, choques, IA y salas; `npx playwright test` recorre el juego en Chrome.

## Mandos

| Acción | Teclado | Mando |
|---|---|---|
| Acelerar, frenar | W y S o flechas | RT y LT |
| Marcha atrás | Detenerse, soltar el freno y volver a pisarlo | Igual, con LT |
| Dirección | A y D o flechas | Stick izquierdo |
| Alerones en recta, sólo sin ayudas | E | RB |
| Potencia eléctrica y adelantamiento | Shift | A |
| Pedir o cancelar boxes | P | Cruceta arriba |
| Cambiar el neumático para la parada | T (pasa al siguiente) o 1 a 5 | Cruceta a los costados |
| Limitador de boxes, sólo sin ayuda | L | Cruceta abajo |
| Cámara, mirar atrás | C, B | Y, LB |
| Reiniciar vuelta, o volver a pista en carrera (5 s) | R | X |
| Pausa, diagnóstico | Escape, F2 | Start |

## Arquitectura

| Módulo | Función |
|---|---|
| `src/physics.js` | Simulación a 120 Hz: neumático con pico de deriva y caída, longitud de relajación, temperatura, desgaste por compuesto, aire sucio y rebufo |
| `src/collision.js` | Choques por impulso contra defensas y entre autos, con inercia de giro, fricción y daños |
| `src/ai.js` | Trazada de mínima curvatura, perfil de velocidad y pilotos con carácter propio: eligen carril, adelantan, se defienden, administran el ERS, se equivocan y abandonan si rompen |
| `src/debris.js` | Alerones, ruedas y esquirlas que se desprenden y siguen su propia física |
| `src/calendar.js` | Trazado, ancho, muros, escapes y desnivel de cada circuito |
| `src/pit.js`, `src/pitstop.js` | Calle de boxes de cada circuito y detención: límite, puesto por equipo, cambio, alerón, penalización y salida segura |
| `src/driver.js` | Brazos del piloto: guantes en el volante y mangas con los colores del equipo |
| `src/gfx/guide.js` | Trazada en pista: verde, amarillo y rojo según tu velocidad; azul hacia tu box cuando lo pedís |
| `src/teams.js`, `src/bodies.js`, `src/livery.js` | Escuderías, carrocerías y pintura de cada una |
| `src/rules.js` | Comisarios: banderas, auto de seguridad real y virtual, límites de pista, penalizaciones y compuestos obligatorios |
| `src/weather.js` | Clima por circuito: nubes, lluvia, agua en pista, huella seca y pronóstico |
| `src/season.js` | Clasificación Q1, Q2 y Q3, puntos y tablas del campeonato |
| `src/career.js`, `src/careerui.js` | Modo carrera: contratos, objetivos, mejoras del auto, reputación y ofertas |
| `src/session.js` | Contrarreloj y carrera: parrilla, semáforo, intervalos, bandera y clasificación |
| `server` | Servidor de salas para internet (Cloudflare) |
| `src/net` | Salas: transporte, protocolo, estado autoritativo del anfitrión e interpolación |
| `src/gfx` | Canalización gráfica: reflejos dinámicos, retrovisores, sol en dos cascadas, atmósfera, acabados del auto, suelos, postprocesado, perfiles y medición por pase |
| `src/world/themes.js` | Identidad visual por sede: bioma, horario, agua, edificios, colores y banderas |
| `src/world` | Modelos, LOD, impostores, público, personas animadas, terreno y colocación por circuito |
| `src/ui.js` | Menú, información en pista, resultados y salas |

### Sonido, radio, repetición y récords

- `src/sound`: motor sintetizado explosión por explosión en un AudioWorklet, más viento, gomas, lluvia, choques y público. No hay grabaciones.
- `src/engineer.js` decide qué dice el ingeniero; `src/radio.js` lo muestra como cartel en pantalla.
- `src/setup.js`: puesta a punto. El valor neutro es exactamente el auto de siempre.
- `src/replay.js` graba doce estados por segundo de cada auto, hasta 34 minutos. `src/podium.js` arma la ceremonia.
- `server/src/board.js` guarda las mejores vueltas con su fantasma. El servidor revisa que la vuelta sea posible y que el fantasma la respalde, pero no simula la carrera: alguien decidido podría falsificar un tiempo.

### Salas por internet

El servidor está en `server`: un Worker de Cloudflare con un Durable Object por sala, que sólo reparte mensajes. Comprueba la identidad de cada jugador, que sólo el anfitrión cambie la sala, el origen de la página, el tamaño y la cantidad de mensajes. El juego se conecta si al compilar existe `VITE_ROOMS_URL` con la dirección pública del Worker; sin ella, las salas unen ventanas del mismo navegador.

Publicarlo desde el panel de Cloudflare: Workers & Pages, crear aplicación, elegir este repositorio de GitHub, nombre `apex-salas` y carpeta raíz `server`. Por consola: `cd server && npm i && npx wrangler login && npx wrangler deploy`. Para probar en la computadora: `npx wrangler dev --port 8799` en `server` y `VITE_ROOMS_URL=http://localhost:8799 npm run dev` en la raíz. Si cambia el dominio del juego hay que sumarlo a `ORIGINS` en `server/wrangler.jsonc`.

Cada jugador simula su propio auto y el anfitrión también la IA. El servidor no valida tiempos: alcanza para jugar entre conocidos, no para una tabla pública de récords.

### Modelos externos

`public/world` contiene 155 modelos y 21 personas procesados. Cada circuito descarga sólo los tipos que usa y cada sector los pide al acercarse. Para regenerarlos: `cd tools/world && npm i && node fetch.mjs fuentes && node process.mjs manifest.json fuentes ../../public/world`. Las personas se convierten con `people.py` (módulo `bpy`) y `people.mjs`, y los impostores con `bake.html`. Procedencia, autor y licencia de cada uno en [CREDITS.md](CREDITS.md).

### Reglamento y simulación

Qué reglas se aplican, cuáles se simplifican y cómo se mide el manejo: [docs/carrera-2026.md](docs/carrera-2026.md).

### Gráficos

Cuatro perfiles (Rendimiento, Equilibrado, Alto y Ultra) y dieciséis ajustes sueltos en Ajustes, Gráficos avanzados. Se guardan en el navegador y casi todos se aplican sin recargar. F2 muestra CPU y GPU por pase, P95, P99, 1 % bajo y las llamadas sumadas de todos los pases. Técnicas, mediciones y límites en [docs/reflejos-y-ambiente.md](docs/reflejos-y-ambiente.md).

Si el equipo no llega a 60 FPS, la resolución interna baja de a pasos hasta 65 %.

## Geometría

Los scripts de tools leen la malla de Suzuka. Con NumPy y SciPy, `python tools/contact.py` genera public/contact.json. Las 2920 secciones transversales separan las alturas del cruce, interpolan pendiente, peralte y bordes, y registran pianos, grava y distancias laterales a defensas. Es una aproximación. Fuera del asfalto se prolonga el peralte y donde faltan barreras se usa un límite auxiliar. No hay colisión por triángulo contra cada edificio.

## Recursos

RB22 y Suzuka provienen del repositorio. Los cielos son HDRI CC0 de Poly Haven. Los archivos originales conservan sus licencias respectivas. El GeoJSON anterior no interviene en el recorrido.

- [Neumáticos 2022 de zordew](https://sketchfab.com/3d-models/f1-tyres-pack-2022-hard-medium-soft-307a0557dde44cf1a7f6f2d1958c383d), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Queda como respaldo; el jugador usa las ruedas originales del RB22.
- [Volante W11 de pawel7557](https://sketchfab.com/3d-models/f1-steering-wheel-w11-97e6f81365714a78a784c4bc92903b7b), licencia estándar de Sketchfab. Integrado en el juego con geometría reducida y pantalla funcional. No se concede licencia independiente sobre los modelos.
- Clean Asphalt y Tree Small 02 de Poly Haven, y Grass005 del material aportado. Texturas convertidas a WebP. La vista prerenderizada del árbol cubre la vegetación original de Suzuka.

## Trazados

El enlace directo es `/?track=` más el identificador de `src/calendar.js` (por ejemplo `/?track=monaco`). Cada pista guarda su récord por separado. Después de cambiar un trazado hay que correr `node tools/outlines.mjs` para rehacer los dibujos del menú.

Salvo Suzuka, los trazados proceden de [F1 Circuits](https://github.com/bacinger/f1-circuits) de Tomislav Bacinger bajo licencia MIT (public/LICENSE-circuit.txt). El juego proyecta las coordenadas, suaviza y ajusta cada línea a la longitud oficial. El desnivel de los veinte circuitos nuevos sale de datos de elevación satelital, atenuados en ciudades donde los edificios los ensucian. Anchos, muros, escapes y sectores por tercios son aproximaciones, y en Bakú y Yeda se separaron tramos que en el plano casi se tocan. Los edificios, las calles, el agua y los árboles de alrededor salen de [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL); las fachadas son de dibujo propio. Para rehacerlos: `node tools/osm/fetch.mjs` y `node tools/osm/build.mjs data/osm`.
