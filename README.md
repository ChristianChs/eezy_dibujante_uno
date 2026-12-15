# EEZYbotARM MK3 dibujante

Brazo robótico EEZYbotARM MK3 que dibuja y escribe sobre papel, controlado por un Arduino Uno. El proyecto incluye el firmware y una interfaz web para manejarlo desde Chrome.

El lápiz se sube y se baja moviendo la punta en Z por cinemática inversa, sin un motor adicional.

El [póster del proyecto](docs/poster.pdf) resume el modelado, el análisis dinámico, la implementación y los resultados.

## Contenido

- [Estructura del repositorio](#estructura-del-repositorio)
- [Hardware y conexiones](#hardware-y-conexiones)
- [Puesta en marcha](#puesta-en-marcha)
- [Interfaz web](#interfaz-web)
- [Comandos del firmware](#comandos-del-firmware)
- [Calibración](#calibración)

## Estructura del repositorio

```
eezy/
├── firmware/eezy_dibujante/    firmware del Arduino Uno
│   ├── eezy_dibujante.ino      programa principal
│   ├── config.h                pines, límites, velocidades y valores de calibración
│   ├── eezy_kin.*              cinemática directa e inversa
│   ├── movimiento.*            control de los motores, límites y holgura
│   ├── dibujo.*                trazos, texto y figuras
│   ├── fuente.h                definición de las letras
│   └── comandos.*              intérprete de comandos por puerto serie
└── web/                        interfaz web (se abre con abrir.bat)
docs/poster.pdf                 póster del proyecto
stl/                            piezas del brazo para impresión 3D
```

## Hardware y conexiones

- Arduino Uno
- 3 motores 28BYJ-48 con placa ULN2003 (base, hombro y codo)
- 1 servo SG90 en la pinza que sujeta el lápiz
- Fuente externa de 5 V y al menos 2 A

| Componente | Conexión | Pines del Uno |
|---|---|---|
| Base | IN1–IN4 | D2, D3, D4, D5 |
| Hombro | IN1–IN4 | D6, D7, D8, D9 |
| Codo | IN1–IN4 | A0, A1, A2, A3 |
| Servo SG90 | Señal (cable naranja) | D11 |

La fuente externa alimenta las tres placas ULN2003 y el servo. **No los alimentes desde el pin de 5 V del Uno** y une el GND de la fuente con el del Uno.

## Puesta en marcha

1. Abre `eezy/firmware/eezy_dibujante/eezy_dibujante.ino` en el Arduino IDE, elige la placa Arduino Uno y el puerto, y sube el programa. Solo usa la librería `Servo`.
2. Coloca el brazo **a mano en la postura de referencia**: base al centro, brazo vertical y antebrazo horizontal.
3. Conéctate con la [interfaz web](#interfaz-web) o con el Monitor Serie (115200 baudios, «Nueva línea»).
4. Envía `G92` para indicar que el brazo está en la referencia. **Sin `G92` el firmware no mueve los motores.** Hay que repetirlo después de cada reinicio, de abrir el puerto o de usar `M18`.
5. Coloca el lápiz en la pinza y ciérrala con `M3`. Con `M5` se abre.
6. Simula primero: `M111 S1` y luego `TEST`. Los motores no se mueven.
7. Dibuja: `M111 S0` y después `TEST`, `DEMO` o `TXT HOLA`.

Para abortar un dibujo, envía `!`.

## Interfaz web

Requiere Windows, Chrome y Python instalado (solo para abrir el servidor local). Haz doble clic en `eezy/web/abrir.bat`, que abre `http://localhost:8000`, pulsa **Conectar** y elige el puerto del Arduino. Cierra antes el Monitor Serie, porque el puerto solo admite un programa a la vez.

- **Control manual:** motores, punta en X, Y y Z, lápiz, pinza y velocidad.
- **Parada:** botón PARAR o tecla Esc.
- **Vista del papel:** zona alcanzable, hoja A6, A5 o A4, posición de la punta y trazo dibujado.
- **Dibujos:** `TEST`, `DEMO` y texto, con vista previa, comprobación de alcance, tiempo estimado y progreso. La vista previa funciona sin conectar el Arduino.
- **Archivos G-code:** se revisan antes de enviarse, y cualquier dibujo se puede guardar como `.gcode`. Las coordenadas van en mm, con Z medida desde el papel. No admite `M3`, `M5`, `M18`, `G92`, `G91`, `G20` ni los arcos `G2` y `G3`.

No funciona en Firefox ni abriendo `index.html` directamente.

## Comandos del firmware

Cada comando responde `ok` o `error: ...`. Con `?` se muestra la ayuda.

| Comando | Qué hace |
|---|---|
| `G0 X Y Z [F]` / `G1 X Y Z [F]` | Mueve la punta en línea recta, a velocidad de viaje o de dibujo. Coordenadas en mm, Z desde el papel y F en mm/min. |
| `G4 P<ms>` | Hace una pausa. |
| `G28` | Sube el lápiz y va a la posición de inicio (150, 0, 12). |
| `G92` | Declara que el brazo está en la postura de referencia. |
| `J0` / `J1` / `J2 A<grados> [F<grados/s>]` | Mueve solo la base, el hombro o el codo. |
| `M3 [S<us>]` / `M5` | Cierra / abre la pinza. |
| `M17` / `M18` | Energiza / suelta los motores. Al soltarlos, el brazo puede caer. |
| `M111 S1` / `M111 S0` | Activa / desactiva la simulación. |
| `M114` | Muestra la posición, los ángulos y el estado. |
| `M154 S1` / `M154 S0` | Activa / desactiva el envío de la posición durante el movimiento. Lo usa la web. |
| `M203 S<100-1000>` | Limita la velocidad de los motores, en medios pasos por segundo. |
| `M204 S1` / `M204 S0` | Activa / desactiva el arranque y frenado gradual. |
| `!` | Aborta el comando en curso. |
| `TXT <texto>` | Escribe hasta 5 caracteres de 25 mm de alto: A–Z, 0–9 y `- + . : ! ? /`. |
| `DEMO` | Dibuja HOLA, un círculo de 28 mm y una onda. |
| `TEST` | Dibuja un cuadrado de 80 mm, un círculo de 60 mm de diámetro y una cruz de 20 mm. |

Antes de mover, el firmware comprueba el alcance, los límites de cada articulación y que la punta no baje del papel. `TXT`, `DEMO` y `TEST` se validan completos antes de empezar, así que un punto inalcanzable no deja un dibujo a medias.

## Calibración

Los valores que dependen del brazo físico están marcados con `[CALIBRAR]` en `config.h`. Son provisionales hasta validarlos con el brazo físico.

1. **Sentido de giro:** envía `G0 X150 Y20 Z12`. La punta debe moverse hacia +Y. Si un eje gira al revés, cambia su `SENTIDO`.
2. **Codo:** mueve solo el hombro. Si el antebrazo mantiene su inclinación respecto al suelo, deja `CODO_ABSOLUTO = true`. Si gira junto con el brazo, usa `false`.
3. **Relación:** pon en `RELACION` la reducción entre cada motor y su articulación.
4. **Postura de referencia:** ajusta `REF_*` a una postura que puedas repetir con escuadra.
5. **Altura del papel:** baja `Z_ABAJO` de 0,5 en 0,5 mm hasta que el lápiz marque sin forzar.
6. **Holgura:** invierte el sentido de cada eje y cuenta los medios pasos que tarda en moverse la pieza. Anótalos en `JUEGO_PASOS`.
7. **Medidas:** ejecuta `TEST` y comprueba con regla el cuadrado (80 mm de lado) y el círculo (60 mm de diámetro).
8. **Pinza:** ajusta `PINZA_CERRADA_US` hasta que sujete el lápiz sin que el servo zumbe.

Si cambias valores de `config.h`, actualiza también los equivalentes en `eezy/web/js/config.js`.
