// comandos.cpp - ver comandos.h
// Cada linea recibida produce exactamente una respuesta final: "ok" o "error: ...".
// (Antes pueden salir lineas informativas, lineas "P x y z" en simulacion o "@ q1 a f" con M154 S1.)
// Excepcion: "!" no tiene respuesta (aborta el comando en curso, que responde "error: abortado").
#include "comandos.h"
#include "config.h"
#include "movimiento.h"
#include "dibujo.h"
#include <Servo.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

namespace cmd {

static Servo pinza;
static char linea[72];
static uint8_t largo = 0;
static bool desbordada = false;
static float avanceG1 = V_DIBUJO;      // mm/s, se conserva entre G1 (F se recibe en mm/min)

// El servo se conecta con el primer M3/M5: Servo::attach() manda 1500 us y moveria la pinza
// cada vez que el Uno se reinicia (por ejemplo al abrir el puerto desde la web).
static void pinzaUs(int us) {
  if (!pinza.attached()) pinza.attach(PIN_SERVO);
  pinza.writeMicroseconds(us);
}

static void ayuda() {
  Serial.println(F("Comandos (mm, z desde el papel; F en mm/min):"));
  Serial.println(F("  G0 X Y Z [F]   mover rapido        G1 X Y Z [F]  mover dibujando"));
  Serial.println(F("  G4 P<ms>       pausa               G28           ir a HOME de trabajo"));
  Serial.println(F("  J0 A<grados> [F<grados/s>] base   J1 hombro   J2 codo"));
  Serial.println(F("  G92            el brazo esta en la postura de referencia (obligatorio antes de mover)"));
  Serial.println(F("  M3 [S<us>]     cerrar pinza        M5            abrir pinza"));
  Serial.println(F("  M17 / M18      bobinas ON / OFF    M114          posicion actual"));
  Serial.println(F("  M111 S1 / S0   simulacion ON/OFF (no mueve motores, imprime P x y z)"));
  Serial.println(F("  M203 S<100-1000> tope de pasos/s    M204 S1 / S0  rampa ON/OFF"));
  Serial.println(F("  M154 S1 / S0   lineas \"@ q1 a f\" (grados) mientras se mueve"));
  Serial.println(F("  TXT <texto>    max 5 letras        DEMO  HOLA+circulo+onda   TEST  patron de calibracion"));
  Serial.println(F("  !              abortar el trabajo en curso"));
}

// Busca "<letra><numero>" en la linea (a partir del primer espacio). true si lo encuentra.
static bool valor(const char *s, char letra, float &v) {
  const char *p = strchr(s, ' ');
  while (p && *p) {
    while (*p == ' ') p++;
    if (*p == letra) {
      char *fin;
      const double d = strtod(p + 1, &fin);
      if (fin != p + 1) { v = (float)d; return true; }
    }
    p = strchr(p, ' ');
  }
  return false;
}

static bool empieza(const char *s, const char *pal) {   // compara la primera palabra
  const size_t n = strlen(pal);
  return strncmp(s, pal, n) == 0 && (s[n] == '\0' || s[n] == ' ');
}

static bool movimiento(const char *s, bool dibujar) {
  kin::Punto3 p = mov::posicion();
  float x = p.x, y = p.y, z = p.z, f;
  valor(s, 'X', x); valor(s, 'Y', y); valor(s, 'Z', z);
  float v = dibujar ? avanceG1 : V_VIAJE;
  if (valor(s, 'F', f) && f > 0) {
    v = f / 60.0f;
    if (dibujar) avanceG1 = v;
  }
  return mov::lineal(x, y, z, v);
}

static bool jog(const char *s, uint8_t eje) {
  float g;
  if (!valor(s, 'A', g)) { Serial.println(F("error: falta A<grados>, ej: J2 A10")); return false; }
  float vel = V_JOG;
  valor(s, 'F', vel);
  return mov::articular(eje, g, vel);
}

static void ejecutar(char *s) {
  // a mayusculas (la fuente es de mayusculas)
  for (char *c = s; *c; c++) *c = toupper(*c);
  while (*s == ' ') s++;
  if (*s == '\0') return;

  bool ok = true;
  float v;
  const unsigned long t0 = millis();
  if (empieza(s, "G0") || empieza(s, "G00"))       ok = movimiento(s, false);
  else if (empieza(s, "G1") || empieza(s, "G01"))  ok = movimiento(s, true);
  else if (empieza(s, "G4") || empieza(s, "G04"))  { mov::pausa(valor(s, 'P', v) ? (unsigned int)v : 0); }
  else if (empieza(s, "J0"))                       ok = jog(s, 0);
  else if (empieza(s, "J1"))                       ok = jog(s, 1);
  else if (empieza(s, "J2"))                       ok = jog(s, 2);
  else if (empieza(s, "G28"))                      ok = mov::listoParaMover() && dib::irHome();
  else if (empieza(s, "G92"))                      { mov::declararReferencia(); Serial.println(mov::sim() ? F("Referencia fijada (solo en la simulacion)") : F("Referencia fijada")); }
  else if (empieza(s, "M3") || empieza(s, "M03"))  pinzaUs(valor(s, 'S', v) ? (int)v : PINZA_CERRADA_US);
  else if (empieza(s, "M5") || empieza(s, "M05"))  pinzaUs(PINZA_ABIERTA_US);
  else if (empieza(s, "M17"))                      mov::bobinas(true);
  else if (empieza(s, "M18"))                      { mov::bobinas(false); Serial.println(F("Aviso: sin bobinas el brazo puede caer y perder la posicion (usa G92)")); }
  else if (empieza(s, "M114"))                     mov::reportar();
  else if (empieza(s, "M111"))                     { mov::setSim(valor(s, 'S', v) && v > 0.5f); Serial.println(mov::sim() ? F("Simulacion ON") : F("Simulacion OFF")); }
  else if (empieza(s, "M203")) {
    if (!valor(s, 'S', v)) v = mov::maxPasos();
    if (!(v >= 100 && v <= 1000)) { Serial.println(F("error: M203 S entre 100 y 1000")); return; }
    mov::setMaxPasos(v);
    Serial.print(F("Tope pasos/s: ")); Serial.println(mov::maxPasos(), 0);
  }
  else if (empieza(s, "M204"))                     { if (valor(s, 'S', v)) mov::setRampa(v > 0.5f); Serial.println(mov::rampa() ? F("Rampa ON") : F("Rampa OFF")); }
  else if (empieza(s, "M154"))                     { if (valor(s, 'S', v)) mov::setReportePos(v > 0.5f); Serial.println(mov::reportePos() ? F("Reporte de posicion ON") : F("Reporte de posicion OFF")); }
  else if (empieza(s, "M115") || empieza(s, "?"))  ayuda();
  else if (empieza(s, "TXT"))                      ok = mov::listoParaMover() && dib::texto(s[3] ? s + 4 : s + 3);
  else if (empieza(s, "DEMO"))                     ok = mov::listoParaMover() && dib::demo();
  else if (empieza(s, "TEST"))                     ok = mov::listoParaMover() && dib::test();
  else if (empieza(s, "!"))                        return;   // nada en curso: sin respuesta (la web no la espera)
  else { Serial.print(F("error: comando desconocido: ")); Serial.println(s); return; }

  const unsigned long dt = millis() - t0;
  if (ok && dt >= 100 && !mov::sim()) { Serial.print(F("tiempo: ")); Serial.print(dt / 1000.0f, 2); Serial.println(F(" s")); }
  if (mov::reportePos()) mov::emitirPos();        // postura final, aunque haya fallado o abortado
  if (ok) Serial.println(F("ok"));
  // si !ok, la capa inferior ya imprimio "error: ..."
}

void iniciar() {
  Serial.begin(BAUDIOS);
  mov::iniciar();                      // la pinza no se toca hasta el primer M3/M5
  Serial.println(F("EEZYbotARM MK3 dibujante listo (Arduino Uno, 28BYJ-48 x3, SG90)"));
  Serial.println(F("Coloca el brazo en la postura de referencia y envia G92. Escribe ? para ver los comandos."));
}

void atender() {
  while (Serial.available()) {
    const char c = Serial.read();
    if (c == '\r') continue;
    if (c == '\n') {
      linea[largo] = '\0';
      if (desbordada) Serial.println(F("error: linea demasiado larga"));
      else ejecutar(linea);
      largo = 0;
      desbordada = false;
    } else if (largo < sizeof(linea) - 1) {
      linea[largo++] = c;
    } else {
      desbordada = true;
    }
  }
}

}  // namespace cmd
