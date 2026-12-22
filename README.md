# EEZYbotARM MK3 dibujante

## Integrantes
- Christian Alvaro Choque Surco 2022-119005
- Diego Alonso Condori Llanos        2022-119029
- Cesar Alberto Huayta  Callisaya  2022-119032
- Jean Carlos Cusi Murillo​2022-119006
- Luciana Nikole Huertas Condori   2022-119020

Brazo robótico impreso en 3D que dibuja y escribe sobre papel, controlado por un Arduino Uno. Este repositorio reúne las piezas, el firmware y una interfaz web para manejarlo desde Chrome.

<p align="center">
  <img src="docs/imagenes/brazo.jpg" width="480" alt="Brazo EEZYbotARM MK3 impreso en PLA blanco, con un servo azul en la pinza y un motor 28BYJ-48 en el costado">
</p>

El brazo tiene tres motores (base, hombro y codo) y un servo que sujeta el lápiz. Para subir y bajar el lápiz, el firmware mueve la punta en Z por cinemática inversa, sin un motor adicional.

> **Estado del proyecto:** el brazo está impreso, armado y conectado. El firmware se comprobó en PC, pero la precisión física aún no se ha medido. Cada brazo necesita su propia [calibración](#5-calibrar).

## Contenido

- [Estructura del repositorio](#estructura-del-repositorio)
- [Materiales](#materiales)
- [Cómo replicar el proyecto](#cómo-replicar-el-proyecto): [imprimir](#1-imprimir-y-ensamblar), [conectar](#2-conectar-la-electrónica), [cargar el firmware](#3-cargar-el-firmware), [abrir la web](#4-abrir-la-interfaz-web), [calibrar](#5-calibrar), [dibujar](#6-dibujar)
- [Interfaz web](#interfaz-web)
- [Comandos del firmware](#comandos-del-firmware)
- [Problemas frecuentes](#problemas-frecuentes)
- [Adaptar el proyecto](#adaptar-el-proyecto)
- [Créditos y licencia](#créditos-y-licencia)

## Estructura del repositorio

| Carpeta | Contenido |
|---|---|
| [`stl/`](stl/) | Piezas del brazo para impresión 3D |
| [`web/`](web/) | Interfaz web |
| [`firmware/`](firmware/eezy_dibujante/) | Programa del Arduino Uno |
| [`docs/`](docs/) | [Instructivo de ensamblaje](docs/instructivo_ensamblaje.pdf), [póster del proyecto](docs/poster.pdf) e imágenes |
| [`video/`](video/) | [Video de demostración](video/demostracion.mp4) |

## Materiales

| Cantidad | Componente | Uso |
|---|---|---|
| 1 | Arduino Uno con cable USB | Controlador |
| 3 | Motor 28BYJ-48 de 5 V con placa ULN2003 | Base, hombro y codo |
| 1 | Servo SG90 | Pinza que sujeta el lápiz |
| 1 | Fuente externa de 5 V y al menos 2 A | Motores y servo |
| 1 | Juego de piezas de `stl/` impresas en PLA | Estructura y engranajes |
| 1 | Rodamiento 606 (6 × 17 × 6 mm) | Giro de la base |
| 1 | Rodamiento 603 (3 × 9 × 5 mm) | Eje del hombro |
| 1 | Tornillo M6 con tuerca y arandelas | Eje de la base |
| Varios | Tornillos M3 de varios largos con tuercas, de preferencia autoblocantes | Articulaciones y motores |
| – | Protoboard y cables Dupont | Conexiones |
| 1 | Lápiz y papel A5 o A4 | Dibujo |

**Herramientas:** destornillador o llaves Allen para M3 y M6, llave de 10 mm, alicate de punta y lima o lija fina.

**Programas:** [Arduino IDE](https://www.arduino.cc/en/software), Google Chrome y [Python 3](https://www.python.org/downloads/). Python solo abre la web en tu computadora.

## Cómo replicar el proyecto

Descarga el repositorio con **Code → Download ZIP** o clónalo:

```bash
git clone https://github.com/ChristianChs/eezy_dibujante_uno.git
```

### 1. Imprimir y ensamblar

Imprime las piezas en PLA a escala 100 %, en milímetros. La más grande mide 143 × 118 × 37 mm. Son 18 en total:

| Archivo en `stl/` | Pieza | Cantidad |
|---|---|---|
| `EBA3_001` | Brazo principal | 1 |
| `EBA3_002` | Antebrazo | 1 |
| `EBA3_003` | Marco de la base | 1 |
| `EBA3_004` | Torreta (base giratoria) | 1 |
| `EBA3_005` | Biela de 92 mm | **2** |
| `EBA3_006` | Biela curva | 1 |
| `EBA3_007` | Engranaje grande de la base | 1 |
| `EBA3_009` | Engranaje del motor de la base | 1 |
| `EBA3_010` | Palanca del codo, con alojamiento para el rodamiento 603 | 1 |
| `EBA3_011` | Piñón de motor (hombro y codo) | **2** |
| `EBA3_012` | Soporte de la pinza | 1 |
| `EBA3_013` | Triángulo del codo | 1 |
| `EBA3_014` | Corona del hombro | 1 |
| `EBA3_015` | Buje de la pinza | 1 |
| `EBA3_016` y `EBA3_017` | Dedos de la pinza | 1 de cada uno |

`EBA3_010_B` es una variante de la palanca del codo sin alojamiento para el rodamiento; imprime solo una de las dos. `EBA3_008` y `EBA3_018` no forman parte del montaje descrito en el instructivo.

Después sigue el **[instructivo de ensamblaje](docs/instructivo_ensamblaje.pdf)**, que muestra los 10 pasos con imágenes. Ten en cuenta que identifica los archivos por su nombre en Onshape («Part 1»); usa la tabla anterior para encontrar el STL de cada pieza.

Antes de montar los dedos de la pinza (paso 9), centra el servo: [conéctalo](#2-conectar-la-electrónica), [carga el firmware](#3-cargar-el-firmware) y envía `M3 S1500`.

### 2. Conectar la electrónica

![Diagrama de conexiones entre el Arduino Uno, las tres placas ULN2003, el servo SG90 y la fuente de 5 V](docs/imagenes/conexiones.png)

| Componente | Conexión | Pines del Uno |
|---|---|---|
| ULN2003 de la base | IN1, IN2, IN3, IN4 | D2, D3, D4, D5 |
| ULN2003 del hombro | IN1, IN2, IN3, IN4 | D6, D7, D8, D9 |
| ULN2003 del codo | IN1, IN2, IN3, IN4 | A0, A1, A2, A3 |
| Servo SG90 | Señal (cable naranja) | D11 |
| Fuente de 5 V | Negativo | GND |

El positivo de la fuente va a las tres placas ULN2003 y al servo (cable rojo). El negativo va a esos mismos componentes y al GND del Uno.

> **No alimentes los motores ni el servo desde el pin de 5 V del Uno.** Tampoco conectes el positivo de la fuente a ese pin: el Uno se alimenta por USB.

### 3. Cargar el firmware

1. Abre `firmware/eezy_dibujante/eezy_dibujante.ino` en el Arduino IDE. No cambies el nombre de la carpeta, porque debe coincidir con el del archivo `.ino`.
2. En **Herramientas**, elige la placa **Arduino Uno** y su puerto.
3. Pulsa **Subir**. La única librería necesaria es `Servo`; si falta, instálala desde el gestor de librerías.

### 4. Abrir la interfaz web

1. Cierra el Monitor Serie: el puerto solo admite un programa a la vez.
2. En Windows, haz doble clic en `web/abrir.bat`. En macOS o Linux, ejecuta lo siguiente dentro de `web/` y abre `http://localhost:8000` en Chrome:

   ```bash
   python3 -m http.server 8000 --bind 127.0.0.1
   ```

3. Pulsa **Conectar** y elige el puerto del Arduino.

La web no funciona en Firefox ni abriendo `index.html` directamente.

También puedes enviar los comandos desde el Monitor Serie del Arduino IDE, a 115200 baudios y con «Nueva línea».

### 5. Calibrar

Haz esto la primera vez, **sin lápiz** y con una mano cerca del interruptor de la fuente. Los valores están en `firmware/eezy_dibujante/config.h`, marcados con `[CALIBRAR]`. Después de cambiarlos, vuelve a subir el firmware.

Antes de cada prueba, coloca el brazo a mano en la **postura de referencia** (base al centro, brazo vertical y antebrazo horizontal) y envía `G92`. El brazo no tiene sensores, así que el firmware toma esa postura como punto de partida.

1. **Sentido de giro:** envía `J0 A10`, `J1 A-10` y `J2 A-10`, uno por uno. Cada comando gira el eje 10° desde donde está. La base debe girar hacia la izquierda vista desde el robot, el brazo inclinarse hacia delante y el antebrazo bajar. Si un eje gira al revés, cambia su `SENTIDO` de `1` a `-1`.
2. **Codo:** mueve solo el hombro con `J1`. Si el antebrazo mantiene su inclinación respecto al suelo, deja `CODO_ABSOLUTO = true`. Si gira junto con el brazo, usa `false`.
3. **Relación:** pon en `RELACION` la reducción entre cada motor y su articulación. Con estas piezas es 2 en la base y 2,4 en el hombro y el codo.
4. **Postura de referencia:** si te resulta más fácil repetir otra postura con escuadra, cambia `REF_*`.
5. **Pinza:** ajusta `PINZA_CERRADA_US` hasta que sujete el lápiz sin que el servo zumbe. Puedes probar valores con `M3 S<us>`.
6. **Altura del papel:** ya con el lápiz, baja `Z_ABAJO` de 0,5 en 0,5 mm hasta que marque sin forzar.
7. **Holgura:** invierte el sentido de cada eje y cuenta los medios pasos que tarda en moverse la pieza. Anótalos en `JUEGO_PASOS`.
8. **Medidas:** ejecuta `TEST` y comprueba con regla el cuadrado (80 mm de lado) y el círculo (60 mm de diámetro).

Si cambias alturas, velocidades o pulsos de la pinza, copia los valores en `web/js/config.js`. Si cambias los límites de las articulaciones, cópialos en `web/js/kin.js`.

### 6. Dibujar

1. Coloca una hoja A5 horizontal frente al brazo, con su centro a 150 mm del eje de giro de la base.
2. Coloca el brazo en la postura de referencia y pulsa **Fijar referencia (G92)**. **Sin `G92` los motores no se mueven.** Repítelo después de cada conexión, reinicio o `M18`.
3. Pon el lápiz en la pinza y pulsa **Cerrar (M3)**.
4. Marca **Simulación (M111)**, elige `TEST` y pulsa **Dibujar**. Verás el recorrido en pantalla sin que se muevan los motores.
5. Desmarca la simulación y vuelve a pulsar **Dibujar**.

Para detener el brazo, pulsa **PARAR** o la tecla Esc. Desde el Monitor Serie, envía `!`.

## Interfaz web

![Interfaz web con los controles a la izquierda y la vista previa del dibujo DEMO sobre una hoja A5 a la derecha](docs/imagenes/interfaz_web.png)

- **Control manual:** motores, punta en X, Y y Z, lápiz, pinza y velocidad.
- **Vista del papel:** zona alcanzable, hoja A6, A5 o A4, posición de la punta y trazo dibujado.
- **Dibujos:** `TEST`, `DEMO` y texto, con vista previa, comprobación de alcance, tiempo estimado y progreso. La vista previa funciona sin conectar el Arduino.
- **Archivos G-code:** se revisan antes de enviarse, y cualquier dibujo se puede guardar como `.gcode`. Las coordenadas van en mm, con Z medida desde el papel. No admite `M3`, `M5`, `M18`, `G92`, `G91`, `G20` ni los arcos `G2` y `G3`.

## Comandos del firmware

Cada comando responde `ok` o `error: ...`. Con `?` se muestra la ayuda.

| Comando | Qué hace |
|---|---|
| `G0 X Y Z [F]` / `G1 X Y Z [F]` | Mueve la punta en línea recta, a velocidad de viaje o de dibujo. Coordenadas en mm, Z desde el papel y F en mm/min. |
| `G4 P<ms>` | Hace una pausa. |
| `G28` | Sube el lápiz y va a la posición de inicio (150, 0, 12). |
| `G92` | Declara que el brazo está en la postura de referencia. |
| `J0` / `J1` / `J2 A<grados> [F<grados/s>]` | Gira solo la base, el hombro o el codo, los grados indicados desde su posición actual. |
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

## Problemas frecuentes

| Problema | Qué revisar |
|---|---|
| `error: falta G92` | Coloca el brazo en la postura de referencia y envía `G92`. |
| `error: fuera de alcance o de limites` | El punto está fuera de la zona alcanzable que muestra la web. Acerca el dibujo al centro del papel. |
| La web no conecta | Cierra el Monitor Serie, usa Chrome y entra por `http://localhost:8000`. |
| `abrir.bat` no inicia el servidor | Instala Python y marca «Add python.exe to PATH». |
| Los motores vibran, pero no giran | Revisa el orden de IN1 a IN4 y la fuente. Baja la velocidad con `M203 S300`. |
| El Arduino se reinicia al mover | Alimenta los motores y el servo con la fuente externa y une los GND. |
| El dibujo sale en espejo o deformado | Repite los pasos 1 a 4 de la [calibración](#5-calibrar). |
| El lápiz no marca o rompe el papel | Ajusta `Z_ABAJO`. |

## Adaptar el proyecto

| Para cambiar | Archivos |
|---|---|
| Pines, velocidades, límites y tamaño del texto | `firmware/eezy_dibujante/config.h` |
| Longitudes del brazo y posición del lápiz | `firmware/eezy_dibujante/eezy_kin.h` y `web/js/kin.js` |
| Letras | `firmware/eezy_dibujante/fuente.h` y `web/js/fuente.js` |
| Dibujos `TEST` y `DEMO` | `firmware/eezy_dibujante/dibujo.cpp` y `web/js/dibujos.js` |
| Comandos por puerto serie | `firmware/eezy_dibujante/comandos.cpp` |
| Control de los motores | `firmware/eezy_dibujante/movimiento.cpp` |

El firmware y la web calculan los dibujos por separado. Cuando una fila indique dos archivos, cambia ambos para que la vista previa coincida con el brazo.

Para dibujar algo propio no hace falta modificar el código: carga un archivo G-code desde la web.

## Créditos y licencia

Proyecto del curso de Robótica de la Escuela Profesional de Ingeniería en Informática y Sistemas, UNJBG, Tacna. Los integrantes, el docente y las referencias figuran en el [póster](docs/poster.pdf).

El brazo se basa en el [EEZYbotARM MK3 de daGHIZmo](https://www.thingiverse.com/thing:2838859). Consulta en esa página la licencia del modelo antes de redistribuir las piezas o darles un uso comercial.
