// movimiento.h - Motores 28BYJ-48 + ULN2003, interpolacion cartesiana y limites.
#pragma once
#include <Arduino.h>
#include "eezy_kin.h"

namespace mov {

void iniciar();                       // pines, postura de referencia, energiza bobinas
// Movimiento lineal de la punta hasta (x, y, z) [mm, z desde el papel] a v [mm/s].
// Valida TODO el recorrido antes de moverse. Devuelve false (y ya imprimio "error: ...") si falla.
bool lineal(float x, float y, float z, float v);
bool alcanzable(float x, float y, float z);   // IK + limites, sin mover
bool articular(uint8_t eje, float grados, float vel);   // J0/J1/J2: una sola articulacion (grados relativos, grados/s)
void setMaxPasos(float pps);          // M203: tope de medio pasos/s por motor
float maxPasos();
void setRampa(bool on);               // M204: aceleracion gradual
bool rampa();
void pausa(unsigned int ms);
void declararReferencia();            // G92: el brazo esta en la postura de referencia
bool referenciada();                  // false al encender y tras M18: hay que enviar G92 antes de mover
bool listoParaMover();                // imprime "error: falta G92..." si no se puede mover (en simulacion si se puede)
void bobinas(bool on);                // M17 / M18 (M18 obliga a repetir G92)
void setSim(bool on);                 // M111: simulacion (no mueve motores, imprime P x y z)
bool sim();                           // al salir de la simulacion se recupera la posicion de antes
void setReportePos(bool on);          // M154: lineas "@ q1 a f" (grados) durante el movimiento
bool reportePos();
void emitirPos();                     // imprime "@ q1 a f" ahora
kin::Punto3 posicion();               // posicion actual (z desde el papel)
void reportar();                      // M114
bool revisarAbortar();                // '!' por serie aborta el trabajo en curso

}  // namespace mov
