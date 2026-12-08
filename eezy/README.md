# EEZYbotARM MK3 dibujante: firmware para Arduino Uno

Hardware: Arduino Uno, 3 motores 28BYJ-48 con placa ULN2003 (base, hombro y codo) y un SG90 en la pinza, que sujeta el lápiz.
El lápiz se sube y se baja moviendo Z por cinemática inversa (opción A), igual que el controlador de Webots.

## Contenido

```
firmware/eezy_dibujante/     EL FIRMWARE: abrir eezy_dibujante.ino en el Arduino IDE
  config.h                   todo lo que se calibra (pines, límites, home, velocidades, pinza)
  eezy_kin.*                 cinemática (port de eezy_kin.py)
  movimiento.*               28BYJ-48 por medio paso, movimiento coordinado, límites, holgura
  dibujo.*  fuente.h         trazos, texto (TXT), DEMO, TEST
  comandos.*                 intérprete de comandos por serie
firmware/eezy_test_uno/      sketch de autoprueba de la cinemática (opcional)
web/                         interfaz web (Chrome): doble clic en web/abrir.bat
herramientas/enviar.py       envía comandos/dibujos desde la PC y simula ("papel virtual")
herramientas/fuente.py       fuente de letras (gen_fuente.py regenera fuente.h)
test/verificar_firmware.py   prueba el firmware completo en PC con pasos reales
test/verificar_web.py        comprueba que la web dibuja y calcula igual que el firmware (requiere Node.js)
test/validar_kin.py          compara la cinemática C++ con eezy_kin.py
```

## Conexiones

| Motor | ULN2003 IN1 IN2 IN3 IN4 | Pines del Uno |
|---|---|---|
| Base | IN1–IN4 | D2, D3, D4, D5 |
| Hombro (motor lateral) | IN1–IN4 | D6, D7, D8, D9 |
| Codo (motor lateral) | IN1–IN4 | A0, A1, A2, A3 |
| SG90 (señal, cable naranja) | — | D11 |

- **Alimentación:** fuente externa de 5 V y al menos 2 A para las tres placas ULN2003 y el SG90. **GND común con el Uno.** No los alimentes desde el pin de 5 V del Uno.
- Si un motor gira al revés, cambia su `SENTIDO` en `config.h`. No hace falta recablear.

## Cargar el firmware

1. Abre `firmware/eezy_dibujante/eezy_dibujante.ino` en el Arduino IDE. Las demás pestañas se abren solas.
2. Elige la placa Arduino Uno y el puerto, y sube el sketch. Solo usa la librería `Servo`, que viene con el IDE.
3. Abre el Monitor Serie a **115200 baudios** con **"Nueva línea"**. Escribe `?` para ver los comandos.

## Uso

1. Coloca el brazo **a mano en la postura de referencia**: base al centro, brazo vertical y antebrazo horizontal (`REF_*` en `config.h`).
2. Envía `G92`. **Sin `G92` el firmware no mueve los motores**: al encender, al presionar reset o al abrir el puerto (que reinicia el Uno) no sabe dónde está el brazo. Después de `M18` también hay que repetirlo. La simulación (`M111 S1`) funciona sin `G92`.
3. Mete el lápiz en la pinza y envía `M3` para cerrarla. Con `M5` se abre. Al encender, el firmware no toca la pinza.
4. Simula primero: `M111 S1` y luego `TEST`. Los motores no se mueven y el firmware imprime las posiciones `P x y z`.
5. Dibuja de verdad: `M111 S0` y después `TEST`, `DEMO` o `TXT HOLA`.
6. Para abortar un dibujo, envía `!` (o Ctrl+C en `enviar.py`). El lápiz sube.

| Comando | Qué hace |
|---|---|
| `G0 X Y Z [F]` / `G1 X Y Z [F]` | Mueve la punta en línea recta: G0 a velocidad de viaje, G1 a velocidad de dibujo. Coordenadas en mm, Z desde el papel, F en mm/min. |
| `G4 P<ms>` | Pausa. |
| `G28` | Sube el lápiz y va al HOME de trabajo (150, 0, 12). |
| `G92` | Declara que el brazo está en la postura de referencia. Obligatorio antes de mover. |
| `J0` / `J1` / `J2 A<grados> [F<grados/s>]` | Mueve solo la base, el hombro o el codo. |
| `M3 [S<us>]` / `M5` | Cierra / abre la pinza. |
| `M17` / `M18` | Energiza / suelta las bobinas. Al soltarlas, el brazo puede caer y hay que repetir `G92`. |
| `M114` | Muestra posición, ángulos, pasos, modo y si falta `G92`. |
| `M111 S1` / `M111 S0` | Activa / desactiva la simulación. Al desactivarla se recupera la posición real de antes. |
| `M203 S<100-1000>` | Tope de medios pasos por segundo de cada motor. |
| `M204 S1` / `M204 S0` | Arranque y frenado gradual sí / no. |
| `M154 S1` / `M154 S0` | Líneas `@ q1 a f` (grados) cada 100 ms durante el movimiento y al terminar cada comando. Lo usa la web. |
| `!` | Aborta el comando en curso (responde `error: abortado`). Sin nada en curso no responde. |
| `TXT <texto>` | Escribe hasta 5 caracteres centrados, con letras de 25 mm (unos 105 mm de ancho con 5 letras). Admite A–Z, 0–9 y `- + . : ! ? /`. |
| `DEMO` | Dibuja HOLA (24 mm), un círculo de 28 mm y una onda: unos 84 × 84 mm. Es `trazos.demo()` de Webots al doble de tamaño. |
| `TEST` | Dibuja un cuadrado de 80 mm, un círculo de 60 mm de diámetro y una cruz de 20 mm. Sirve para medir. |

Cada comando responde `ok` o `error: ...`.
- Antes de mover, el firmware revisa **todo** el recorrido contra el alcance, los límites articulares y la altura: la punta nunca baja de `Z0` (el papel), tampoco con `J0`–`J2`.
- `TXT`, `DEMO` y `TEST` se validan completos antes de empezar, así que nunca queda un dibujo a medias por un punto inalcanzable.

## Interfaz web (Chrome)

Doble clic en `web/abrir.bat`: arranca `python -m http.server` y abre `http://localhost:8000` en Chrome. Pulsa **Conectar** y elige el puerto del Arduino (cierra antes el Monitor Serie del IDE: el puerto solo admite un programa). Tiene:

- consola, botón PARAR (también la tecla Esc), botones para cada motor, pinza y velocidad;
- **vista del papel** desde arriba: zona alcanzable, hoja A6/A5/A4, la punta y lo que el Arduino cree que dibujó (negro; violeta en simulación). Rueda para el zoom, arrastrar para moverse, doble clic para volver a ver el papel;
- **dibujos** `TEST`, `DEMO` y texto, con vista previa, comprobación de alcance, tiempo estimado y barra de progreso. La vista previa funciona sin conectar;
- **archivos G-code**: se revisan antes de enviar y se mandan línea por línea, con pausa. Coordenadas en mm y Z desde el papel; el lápiz se sube y baja con Z. Se rechazan `M3`/`M5` (aquí mueven la pinza), `G92`, `M18`, `G91`, `G20` y arcos `G2`/`G3`. «Guardar .gcode» descarga cualquier dibujo como G-code;
- **mover la punta** en X, Y, Z, subir y bajar el lápiz, o clic en el papel con «Clic para mover».

No funciona en Firefox ni abriendo `index.html` con doble clic.

## Desde la PC

```
pip install pyserial matplotlib
python herramientas/enviar.py COM3 "TXT HOLA"          # pregunta si el brazo está en referencia y envía G92 (-y: sin preguntar)
python herramientas/enviar.py COM3 --sim DEMO          # simula y guarda papel_virtual.png
python herramientas/enviar.py COM3 --trazos-py         # dibuja trazos.demo() de Webots como G-code
python herramientas/enviar.py COM3 --archivo dibujo.gcode
```

## Calibración con el brazo físico (valores [CALIBRAR] en config.h)

1. **Sentido de giro.** Envía `G0 X150 Y20 Z12`: la punta debe moverse hacia +Y. Si algún eje va al revés, cambia su `SENTIDO`.
2. **Codo.** Mueve solo el hombro y observa el antebrazo. Si mantiene su inclinación respecto al suelo, deja `CODO_ABSOLUTO = true`. Si gira junto con el brazo, ponlo en `false`.
3. **Relación.** Si alguna articulación tiene engranajes o poleas entre el motor y el eslabón, pon esa reducción en `RELACION`.
4. **Postura de referencia.** Ajusta `REF_*` a la postura que realmente puedas repetir con escuadra.
5. **Altura del papel.** Baja `Z_ABAJO` de a 0,5 mm hasta que el lápiz marque sin forzar. Un portalápiz con resorte ayuda mucho.
6. **Holgura.** En cada eje, invierte el sentido y mide cuántos medios pasos se mueve el motor antes de que el eslabón empiece a moverse. Ese número va en `JUEGO_PASOS`.
7. **Medición.** Corre `TEST` y mide con regla el lado del cuadrado (40 mm) y el diámetro del círculo (30 mm). Esa es la validación física para el paper.
8. **Pinza.** Ajusta `PINZA_CERRADA_US` hasta que sujete el lápiz sin que el servo zumbe.

## Pruebas hechas (sin el brazo físico)

- `test/verificar_firmware.py` compila el firmware **sin cambios** en PC, ejecuta TEST, DEMO y dos textos, y reconstruye la punta con `eezy_kin.py` a partir de cada medio paso emitido.
  - Error máximo respecto al trazo ideal: 0,29 mm, dado por la resolución de los 28BYJ-48.
  - Ningún punto quedó fuera de los límites articulares.
  - La velocidad de pasos nunca superó el máximo configurado.
  - También pasaron los casos de error, abortar, simulación y comandos encadenados.
  - El informe queda en `test/informe_firmware.md` y las imágenes en `test/resultados/`.
- Compilado con avr-gcc para el ATmega328P y ejecutado en el simulador simavr:
  - TEST tardó 47 s y DEMO 60 s en tiempo de Uno, con motores incluidos.
  - Las posiciones finales coinciden con las de la prueba en PC.
- **No probado todavía:** el core real de Arduino y la librería Servo (se usaron sustitutos mínimos), y el brazo físico. Los valores `[CALIBRAR]` son provisionales.
