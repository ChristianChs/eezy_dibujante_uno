// dibujo.cpp - ver dibujo.h
// Cada trabajo (TXT, DEMO, TEST) se ejecuta dos veces: primero en modo VALIDAR (solo comprueba
// que todos los puntos son alcanzables) y despues de verdad. Asi nunca queda un dibujo a medias.
#include "dibujo.h"
#include "config.h"
#include "movimiento.h"
#include "fuente.h"
#include <math.h>
#include <string.h>
#include <ctype.h>

namespace dib {

static bool validando = false;

static void aMundo(float px, float py, float &x, float &y) {
  x = PAPEL_X + py;
  y = PAPEL_Y - px;
}

static bool comprobar(float x, float y, float z) {
  if (mov::alcanzable(x, y, z)) return true;
  Serial.print(F("error: el dibujo sale del alcance en ("));
  Serial.print(x, 1); Serial.print(F(", ")); Serial.print(y, 1); Serial.println(F(")"));
  return false;
}

bool subir() {
  if (validando) return true;
  kin::Punto3 p = mov::posicion();
  if (p.z >= Z_ARRIBA - 0.01f) return true;
  return mov::lineal(p.x, p.y, Z_ARRIBA, V_BAJAR);
}

// Inicio de trazo: subir, viajar, bajar y esperar a que el lapiz asiente
static bool trazoInicio(float px, float py) {
  float x, y;
  aMundo(px, py, x, y);
  if (validando) return comprobar(x, y, Z_ARRIBA) && comprobar(x, y, Z_ABAJO);
  if (!subir()) return false;
  if (!mov::lineal(x, y, Z_ARRIBA, V_VIAJE)) return false;
  if (!mov::lineal(x, y, Z_ABAJO, V_BAJAR)) return false;
  mov::pausa(PAUSA_BAJAR_MS);
  return true;
}

static bool trazoA(float px, float py) {
  float x, y;
  aMundo(px, py, x, y);
  if (validando) return comprobar(x, y, Z_ABAJO);
  return mov::lineal(x, y, Z_ABAJO, V_DIBUJO);
}

static bool trazoFin() {
  if (validando) return true;
  mov::pausa(PAUSA_SUBIR_MS);
  return subir();
}

bool irHome() {
  if (!subir()) return false;
  return mov::lineal(HOME_X, HOME_Y, Z_ARRIBA, V_VIAJE);
}

// ---------- Texto ----------
static int buscarGlifo(char c) {
  const char *p = strchr_P(FUENTE_CHARS, c);
  return p ? (int)(p - FUENTE_CHARS) : -1;
}

static bool glifo(int g, float ox, float oy, float esc) {
  uint16_t i = pgm_read_word(&FUENTE_IDX[g]);
  bool nuevo = true;
  for (;;) {
    const uint8_t bx = pgm_read_byte(&FUENTE_DATOS[i++]);
    if (bx == 0xFE) return true;
    if (bx == 0xFF) {
      if (!trazoFin()) return false;
      nuevo = true;
      continue;
    }
    const uint8_t by = pgm_read_byte(&FUENTE_DATOS[i++]);
    const float px = ox + bx * 0.1f * esc, py = oy + by * 0.1f * esc;
    if (!(nuevo ? trazoInicio(px, py) : trazoA(px, py))) return false;
    nuevo = false;
  }
}

static bool textoEn(const char *s, float ox, float oy, float esc) {
  float cxp = ox;
  for (const char *c = s; *c; c++) {
    const int g = buscarGlifo(toupper(*c));
    if (g >= 0 && !glifo(g, cxp, oy, esc)) return false;
    cxp += (3.0f + FUENTE_SEP) * esc;
  }
  return true;
}

static bool textoCentrado(const char *s) {
  const int n = strlen(s);
  if (n == 0) return true;
  float esc = ALTO_TEXTO / 5.0f;
  float w = (n * (3.0f + FUENTE_SEP) - FUENTE_SEP) * esc;
  if (w > ANCHO_MAX) {
    esc = ANCHO_MAX / (n * (3.0f + FUENTE_SEP) - FUENTE_SEP);
    w = ANCHO_MAX;
  }
  return textoEn(s, -w / 2, -5.0f * esc / 2, esc);
}

// ---------- Figuras ----------
static bool circulo(float cxp, float cyp, float r, int n) {
  if (!trazoInicio(cxp + r, cyp)) return false;
  for (int i = 1; i <= n; i++) {
    const float t = 2.0f * (float)M_PI * i / n;
    if (!trazoA(cxp + r * cosf(t), cyp + r * sinf(t))) return false;
  }
  return trazoFin();
}

static bool linea(float x0, float y0, float x1, float y1) {
  return trazoInicio(x0, y0) && trazoA(x1, y1) && trazoFin();
}

static bool onda(float x0, float x1, float y, float amp, float ciclos, int n) {
  if (!trazoInicio(x0, y)) return false;
  for (int i = 1; i <= n; i++) {
    const float t = (float)i / n;
    if (!trazoA(x0 + (x1 - x0) * t, y + amp * sinf(2.0f * (float)M_PI * ciclos * t))) return false;
  }
  return trazoFin();
}

static const char *argTexto;
static bool trabajoTexto() { return textoCentrado(argTexto); }
static bool trabajoDemo() {
  // ~84 x 84 mm: HOLA de 24 mm, circulo de 28 mm y subrayado ondulado
  return textoEn("HOLA", -39.6f, -23.0f, 4.8f) && circulo(0.0f, 29.0f, 14.0f, 72) &&
         onda(-42.0f, 42.0f, -38.0f, 3.0f, 4.0f, 120);
}
static bool trabajoTest() {
  // Cuadrado de 80 mm, circulo de 60 mm y cruz de 20 mm
  if (!trazoInicio(-40, -40)) return false;
  if (!(trazoA(40, -40) && trazoA(40, 40) && trazoA(-40, 40) && trazoA(-40, -40) && trazoFin())) return false;
  return circulo(0, 0, 30, 72) && linea(-10, 0, 10, 0) && linea(0, -10, 0, 10);
}

// Valida y luego ejecuta. Al terminar vuelve al HOME de trabajo.
static bool ejecutar(bool (*trabajo)()) {
  validando = true;
  const bool ok = trabajo();
  validando = false;
  if (!ok) return false;
  if (!trabajo()) { subir(); return false; }
  return irHome();
}

bool texto(const char *s) {
  if (strlen(s) > TXT_MAX_LETRAS) {
    Serial.print(F("error: TXT admite como maximo ")); Serial.print(TXT_MAX_LETRAS); Serial.println(F(" caracteres"));
    return false;
  }
  argTexto = s;
  return ejecutar(trabajoTexto);
}
bool demo() { return ejecutar(trabajoDemo); }
bool test() { return ejecutar(trabajoTest); }

}  // namespace dib
