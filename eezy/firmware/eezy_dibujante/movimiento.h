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
bool articular(uint8_t eje, float grados);   // J0/J1/J2: mueve una sola articulacion (grados, relativo)
void pausa(unsigned int ms);
void declararReferencia();            // G92: el brazo esta en la postura de referencia
void bobinas(bool on);                // M17 / M18
void setSim(bool on);                 // M111: simulacion (no mueve motores, imprime P x y z)
bool sim();
kin::Punto3 posicion();               // posicion actual (z desde el papel)
void reportar();                      // M114
bool revisarAbortar();                // '!' por serie aborta el trabajo en curso

}  // namespace mov
