/*
  EEZYbotARM MK3 dibujante - firmware para Arduino Uno
  Hardware: 3 x 28BYJ-48 + ULN2003 (base, hombro, codo) y SG90 en la pinza (sujeta el lapiz).
  El lapiz se sube y baja moviendo Z por cinematica inversa (opcion A).

  Monitor Serie: 115200 baudios, "Nueva linea". Escribe ? para ver los comandos.
  Interfaz web: carpeta web/ (Chrome).
  Primer uso:
    1) Coloca el brazo a mano en la postura de referencia (config.h: base al centro,
       brazo vertical, antebrazo horizontal) y envia G92. Sin G92 no se mueve
       (el Uno se reinicia al abrir el puerto y no puede saber donde esta el brazo).
    2) Mete el lapiz en la pinza y envia M3 para cerrarla (al encender no se toca la pinza).
    3) M111 S1 + TEST para simular sin mover; M111 S0 + TEST para dibujar de verdad.
  Todo lo calibrable esta en config.h.
*/
#include "comandos.h"

void setup() { cmd::iniciar(); }
void loop()  { cmd::atender(); }
