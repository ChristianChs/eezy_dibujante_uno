// config.h - Todo lo que se calibra con el brazo fisico esta aqui.
// Valores marcados [CALIBRAR] son provisionales hasta validarlos con el brazo fisico.
#pragma once
#include <Arduino.h>

// ======================= Hardware =======================
// ULN2003: IN1, IN2, IN3, IN4 de cada motor 28BYJ-48
const uint8_t PINES_MOTOR[3][4] = {
  {2, 3, 4, 5},          // 0: base   (q1)
  {6, 7, 8, 9},          // 1: hombro (a)   - motor lateral
  {A0, A1, A2, A3},      // 2: codo   (f)   - motor lateral
};
const uint8_t PIN_SERVO = 11;          // SG90 de la pinza (sujeta el lapiz)
const long    BAUDIOS   = 115200;

// ======================= Motores 28BYJ-48 =======================
const float PASOS_VUELTA = 4076.0f;    // medio paso por vuelta del eje de salida (~4075.77)
const float RELACION[3]  = {2.0, 2.4, 2.4};  // [CALIBRAR] reduccion extra motor->articulacion (1 = directo)
const int8_t SENTIDO[3]  = {1, 1, 1};  // [CALIBRAR] -1 si el eje gira al reves
const float MAX_PASOS_SEG = 500.0f;    // tope al encender, medio pasos/s por motor (~7.4 RPM). M203 S<n> lo cambia para probar
const float JUEGO_PASOS_SEG = 200.0f;  // velocidad de los pasos que compensan la holgura
const int   JUEGO_PASOS[3] = {0, 0, 0};// [CALIBRAR] compensacion de holgura (medio pasos al invertir sentido)

// El motor del codo en el MK3 esta en la base y mueve el antebrazo por una biela:
// true  = el motor fija el angulo ABSOLUTO del antebrazo (f)       <- lo esperado en el MK3
// false = el motor fija el angulo RELATIVO al brazo (f - a), como en Webots
const bool CODO_ABSOLUTO = true;       // [CALIBRAR] verificar en el brazo

// ======================= Postura de referencia =======================
// Postura en la que se coloca el brazo A MANO antes de encender (o antes de G92):
// base al centro, brazo vertical, antebrazo horizontal. Se marca con escuadra.
const float REF_Q1_GRADOS = 0.0f;      // [CALIBRAR]
const float REF_A_GRADOS  = 90.0f;     // [CALIBRAR]
const float REF_F_GRADOS  = 0.0f;      // [CALIBRAR]

// ======================= Limites articulares (grados) =======================
// Hombro y codo relativo: los del modelo Webots (Tabla XI del paper). Base limitada a +-90.
const float LIM_Q1_MIN  = -90.0f,  LIM_Q1_MAX  = 90.0f;    // [CALIBRAR]
const float LIM_A_MIN   = -5.7f,   LIM_A_MAX   = 137.5f;   // [CALIBRAR]
const float LIM_REL_MIN = -177.6f, LIM_REL_MAX = -11.5f;   // codo relativo (f - a) [CALIBRAR]

// ======================= Dibujo (mm, mm/s) =======================
const float Z_ABAJO  = 0.5f;           // [CALIBRAR] punta sobre el papel
const float Z_ARRIBA = 12.0f;          // lapiz levantado
const float V_DIBUJO = 10.0f;
const float V_VIAJE  = 30.0f;
const float V_BAJAR  = 8.0f;
const float V_ARRANQUE = 10.0f;        // velocidad a la que puede arrancar/frenar de golpe
const float ACELERACION = 100.0f;      // mm/s2 (M204 S0 desactiva la rampa, S1 la activa)
const float V_JOG = 15.0f, V_JOG_ARRANQUE = 8.0f, ACEL_JOG = 60.0f;  // J0/J1/J2: grados/s y grados/s2
const float SEG_MM   = 1.0f;           // longitud de cada tramo interpolado
const float HOME_X = 150.0f, HOME_Y = 0.0f;   // HOME de trabajo (a Z_ARRIBA)
const float PAPEL_X = 150.0f, PAPEL_Y = 0.0f; // centro del papel
const float ALTO_TEXTO = 25.0f;        // alto de letra del comando TXT
const float ANCHO_MAX  = 110.0f;       // ancho maximo del texto (reduce la escala si no entra)
const uint8_t TXT_MAX_LETRAS = 5;      // TXT admite como maximo 5 caracteres (25 mm de alto en un A5)
const unsigned int PAUSA_BAJAR_MS = 300, PAUSA_SUBIR_MS = 100;

// ======================= Pinza SG90 =======================
const int PINZA_ABIERTA_US = 1800;     // [CALIBRAR]
const int PINZA_CERRADA_US = 1000;     // [CALIBRAR] sujeta el lapiz sin forzar el servo
