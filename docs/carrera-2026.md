# Carrera 2026

Las reglas salen del Reglamento Deportivo de la FIA 2026, Sección B, edición 7 del 25 de junio de 2026.

| Tema | En el juego | Simplificación |
|---|---|---|
| Boxes | 80 km/h, 60 en Mónaco. Un puesto por equipo, salida sólo con el carril libre | La entrada y la salida tienen la longitud típica de cada pista, no la medida oficial. En Yas Marina la salida va por la derecha en vez del túnel |
| Reparaciones | El cambio de gomas y el alerón delantero se hacen en la detención, y el auto se queda más tiempo | En una carrera real sólo se reparan unas pocas piezas. Acá el equipo arregla todo: cada pieza suma tiempo según su daño, de 3 s con el auto sano a cerca de 27 s muy roto. Los rivales sólo reparan lo grave |
| Penalizaciones | 5 s, 10 s, paso por boxes y parada de 10 s. Se cumplen en la siguiente detención o se suman al final | La decisión es automática: no hay revisión |
| Límites de pista | Cuatro ruedas afuera de la línea blanca. Tres avisos, bandera negra y blanca, y después penalización | |
| Neumáticos | Dos compuestos de seco obligatorios desde 8 vueltas, salvo que se usen intermedios o lluvia | En carreras cortas no se exige. El desgaste se acelera para que haya estrategia |
| Neutralizaciones | Amarilla, doble amarilla, auto de seguridad y virtual. Sin adelantar | Sin bandera roja |
| Modo adelantamiento | Menos de 1 s en la línea de detección. No con auto de seguridad ni pista mojada | |
| Modo recta | Alerones planos en zonas largas. No hay en Mónaco | Las zonas se calculan por curvatura |
| Clasificación | Con 22 autos: seis afuera en Q1 y seis en Q2. Todos salen de la calle de boxes a la misma pista, hacen la vuelta de salida y tienen dos intentos por parte. Con una vuelta completa se puede dejar el auto y esperar | Los tiempos son de vueltas realmente recorridas. Si quedás afuera, el resto se completa con el ritmo que mostró cada uno. En salas es una sola parte |
| Puntos | 25, 18, 15, 12, 10, 8, 6, 4, 2 y 1. Sin punto por vuelta rápida | |

Sin una rueda o con el motor roto el auto abandona, vuelve al garaje y la carrera se termina de correr sin él.

## Manejo

768 kg más combustible, 400 kW térmicos y hasta 350 kW eléctricos que bajan con la velocidad. `node tools/handling.mjs` repite la medición: 0 a 100 en 2,0 s, 0 a 200 en 3,8 s, 0 a 300 en 8,0 s, 300 a 80 en 73 m, 2,1 g en curva a 80 km/h y 4,7 g a 240.

Las ayudas completas dosifican acelerador y freno, corrigen la cola y manejan los alerones. Las medias hacen la mitad y sin ayudas todo queda en manos del piloto.

## Salas

El anfitrión decide clima, IA, banderas y la clasificación final, y guarda el campeonato en el estado de la sala. Dura mientras quede alguien conectado.
