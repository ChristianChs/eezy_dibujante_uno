// movimiento.cpp - ver movimiento.h
#include "movimiento.h"
#include "config.h"
#include <math.h>
#include <string.h>

#ifdef EEZY_HOST
void hostPaso(uint8_t eje, long posMotor, unsigned long t_us);  // arnes de prueba en PC
#endif

namespace mov {

// Secuencia de medio paso para ULN2003 (bits IN1..IN4)
static const uint8_t SECUENCIA[8] = {0b1000, 0b1100, 0b0100, 0b0110, 0b0010, 0b0011, 0b0001, 0b1001};

static long pos[3];          // posicion logica (medio pasos) respecto a la referencia
static long posMotor[3];     // posicion fisica real del motor (incluye compensacion de holgura)
static int8_t fase[3];
static int8_t dirUlt[3];
static bool energizado = false, modoSim = false;
static float cx, cy, cz;     // posicion cartesiana actual de la punta (z desde el papel)
static float mRef[3];        // angulos de motor en la postura de referencia (rad)
static float pasosPorRad[3];
static float maxPps = MAX_PASOS_SEG;
static unsigned long usMinPaso = (unsigned long)(1000000.0f / MAX_PASOS_SEG);
static const unsigned long US_JUEGO = (unsigned long)(1000000.0f / JUEGO_PASOS_SEG);
static bool conRampa = true;
static bool hayReferencia = false;     // se pone a true con G92
static bool conReporte = false;        // M154
static unsigned long msUltReporte = 0;
static const unsigned long MS_REPORTE = 100;
static const float Z_MIN = 0.0f;       // la punta nunca baja del papel

void setMaxPasos(float pps) { maxPps = pps; usMinPaso = (unsigned long)(1000000.0f / pps); }
float maxPasos() { return maxPps; }
void setRampa(bool on) { conRampa = on; }
bool rampa() { return conRampa; }

// Velocidad a 'hecho' del inicio y 'falta' del final (perfil trapezoidal). Nunca supera v.
static float velRampa(float hecho, float falta, float v, float v0, float acel) {
  if (!conRampa || v <= v0) return v;
  const float vr = sqrtf(v0 * v0 + 2.0f * acel * (hecho < falta ? hecho : falta));
  return vr < v ? vr : v;
}

static float normalizar(float r) {          // (-pi, pi]
  while (r > (float)M_PI) r -= 2.0f * (float)M_PI;
  while (r <= -(float)M_PI) r += 2.0f * (float)M_PI;
  return r;
}

static void angulosMotor(const kin::Articular &q, float m[3]) {
  m[0] = q.q1;
  m[1] = q.a;
  m[2] = CODO_ABSOLUTO ? q.f : normalizar(q.f - q.a);
}

static void aPasos(const kin::Articular &q, long s[3]) {
  float m[3];
  angulosMotor(q, m);
  for (uint8_t i = 0; i < 3; i++) s[i] = lround((m[i] - mRef[i]) * pasosPorRad[i]);
}

static kin::Articular dePasos(const long s[3]) {
  float m[3];
  for (uint8_t i = 0; i < 3; i++) m[i] = s[i] / pasosPorRad[i] + mRef[i];
  kin::Articular q;
  q.q1 = m[0];
  q.a = m[1];
  q.f = CODO_ABSOLUTO ? m[2] : m[2] + m[1];
  return q;
}

static bool limitesOk(const kin::Articular &q) {
  const float q1 = degrees(q.q1), a = degrees(q.a), rel = degrees(normalizar(q.f - q.a));
  return q1 >= LIM_Q1_MIN && q1 <= LIM_Q1_MAX &&
         a >= LIM_A_MIN && a <= LIM_A_MAX &&
         rel >= LIM_REL_MIN && rel <= LIM_REL_MAX;
}

static bool resolver(float x, float y, float z, kin::Articular &q) {
  if (z < Z_MIN) return false;
  if (!kin::ikPapel(x, y, z, q)) return false;
  q.a = normalizar(q.a);
  return limitesOk(q);
}

bool alcanzable(float x, float y, float z) {
  kin::Articular q;
  return resolver(x, y, z, q);
}

static void escribirBobinas(uint8_t i) {
  const uint8_t p = SECUENCIA[fase[i]];
  for (uint8_t b = 0; b < 4; b++) digitalWrite(PINES_MOTOR[i][b], (p >> (3 - b)) & 1);
}

void bobinas(bool on) {
  energizado = on;
  if (!on) hayReferencia = false;          // sin bobinas el brazo puede caer: hay que repetir G92
  for (uint8_t i = 0; i < 3; i++) {
    if (on) escribirBobinas(i);
    else for (uint8_t b = 0; b < 4; b++) digitalWrite(PINES_MOTOR[i][b], LOW);
  }
}

static inline void pasoMotor(uint8_t i, int8_t dir) {
  posMotor[i] += dir;
  fase[i] = (fase[i] + dir * SENTIDO[i]) & 7;
  if (!modoSim) escribirBobinas(i);
#ifdef EEZY_HOST
  hostPaso(i, posMotor[i], micros());
#endif
}

static void esperarHasta(unsigned long t0, unsigned long dt) {
  while ((unsigned long)(micros() - t0) < dt) {}
}

// "@ q1 a f" en grados. Linea corta (< 30 caracteres): cabe en el buffer de salida y no frena los pasos.
void emitirPos() {
  const kin::Articular q = dePasos(pos);
  Serial.print(F("@ ")); Serial.print(degrees(q.q1), 1);
  Serial.print(' '); Serial.print(degrees(q.a), 1);
  Serial.print(' '); Serial.println(degrees(q.f), 1);
  msUltReporte = millis();
}

void setReportePos(bool on) { conReporte = on; }
bool reportePos() { return conReporte; }

// Lleva los 3 motores a los pasos 'obj' de forma coordinada (llegan juntos), en al menos dtUs.
static void ejecutar(const long obj[3], unsigned long dtUs) {
  long d[3], n = 0;
  for (uint8_t i = 0; i < 3; i++) { d[i] = obj[i] - pos[i]; n = max(n, labs(d[i])); }
  if (n == 0) return;
  if (!energizado && !modoSim) bobinas(true);

  // Compensacion de holgura: pasos extra (solo fisicos) al invertir el sentido
  for (uint8_t i = 0; i < 3; i++) {
    if (d[i] == 0) continue;
    const int8_t dir = d[i] > 0 ? 1 : -1;
    if (dirUlt[i] != 0 && dir != dirUlt[i]) {
      for (int k = 0; k < JUEGO_PASOS[i]; k++) {
        unsigned long t = micros();
        pasoMotor(i, dir);
        if (!modoSim) esperarHasta(t, US_JUEGO);
      }
    }
    dirUlt[i] = dir;
  }

  // Bresenham en 3 ejes: el eje con mas pasos marca el ritmo
  const unsigned long total = max(dtUs, (unsigned long)n * usMinPaso);
  const float intervalo = (float)total / n;
  long acc[3] = {0, 0, 0};
  const unsigned long t0 = micros();
  for (long k = 1; k <= n; k++) {
    for (uint8_t i = 0; i < 3; i++) {
      acc[i] += labs(d[i]);
      if (acc[i] >= n) {
        acc[i] -= n;
        const int8_t dir = d[i] > 0 ? 1 : -1;
        pasoMotor(i, dir);
        pos[i] += dir;
      }
    }
    if (!modoSim) {
      esperarHasta(t0, (unsigned long)(k * intervalo));
      if (conReporte && millis() - msUltReporte >= MS_REPORTE) emitirPos();
    }
  }
}

bool revisarAbortar() {
  // Solo consume el caracter si es '!': no se come comandos que lleguen detras
  if (Serial.available() && Serial.peek() == '!') { Serial.read(); return true; }
  return false;
}

static void errorPunto(float x, float y, float z) {
  Serial.print(F("error: fuera de alcance o de limites en ("));
  Serial.print(x, 1); Serial.print(F(", ")); Serial.print(y, 1); Serial.print(F(", "));
  Serial.print(z, 1); Serial.println(F(")"));
}

bool referenciada() { return hayReferencia; }

bool listoParaMover() {
  if (hayReferencia || modoSim) return true;
  Serial.println(F("error: falta G92 (coloca el brazo en la postura de referencia y envia G92)"));
  return false;
}

bool lineal(float x, float y, float z, float v) {
  if (!listoParaMover()) return false;
  if (z < Z_MIN) { Serial.println(F("error: Z por debajo del papel (minimo Z0)")); return false; }
  if (v <= 0) v = V_VIAJE;
  const float x0 = cx, y0 = cy, z0 = cz;
  const float dx = x - x0, dy = y - y0, dz = z - z0;
  const float L = sqrtf(dx * dx + dy * dy + dz * dz);
  const int n = max(1, (int)ceilf(L / SEG_MM));
  kin::Articular q;

  // 1) validar todo el recorrido antes de mover nada
  for (int i = 1; i <= n; i++) {
    const float t = (float)i / n;
    if (!resolver(x0 + dx * t, y0 + dy * t, z0 + dz * t, q)) {
      errorPunto(x0 + dx * t, y0 + dy * t, z0 + dz * t);
      return false;
    }
  }
  if (L < 1e-4f) return true;

  // 2) ejecutar tramo a tramo
  const float l = L / n;
  for (int i = 1; i <= n; i++) {
    if (revisarAbortar()) { Serial.println(F("error: abortado")); return false; }
    const float t = (float)i / n;
    const float xi = x0 + dx * t, yi = y0 + dy * t, zi = z0 + dz * t;
    resolver(xi, yi, zi, q);
    long s[3];
    aPasos(q, s);
    const float vt = velRampa((i - 0.5f) * l, (n - i + 0.5f) * l, v, V_ARRANQUE, ACELERACION);
    ejecutar(s, (unsigned long)(l / vt * 1e6f));
    cx = xi; cy = yi; cz = zi;
    if (modoSim) {                               // punta REAL segun los pasos (incluye cuantizacion)
      kin::Punto3 p = kin::fk3d(dePasos(pos));
      Serial.print(F("P ")); Serial.print(p.x, 2); Serial.print(' ');
      Serial.print(p.y, 2); Serial.print(' '); Serial.println(p.z + kin::ZT, 2);
    }
  }
  return true;
}

// J: mueve UNA articulacion 'grados' (relativo), sin cinematica inversa. Para pruebas y calibracion.
bool articular(uint8_t eje, float grados, float vel) {
  if (eje > 2) { Serial.println(F("error: eje 0=base 1=hombro 2=codo")); return false; }
  if (!listoParaMover()) return false;
  long s[3] = {pos[0], pos[1], pos[2]};
  s[eje] += lround(radians(grados) * pasosPorRad[eje]);
  kin::Articular q = dePasos(s);
  if (!limitesOk(q)) { Serial.println(F("error: fuera de los limites articulares")); return false; }
  if (vel <= 0) vel = V_JOG;
  const long ini = pos[eje], total = s[eje] - ini;
  const float g = fabsf(grados);
  const int n = max(1, (int)ceilf(g));                        // tramos de 1 grado: permite rampa y abortar
  // La punta describe un arco: comprobar la altura en cada tramo antes de mover
  for (int i = 1; i <= n; i++) {
    s[eje] = ini + lround((float)total * i / n);
    if (kin::fk3d(dePasos(s)).z + kin::ZT < Z_MIN) {
      Serial.println(F("error: la punta bajaria del papel (Z < 0)"));
      return false;
    }
  }
  bool ok = true;
  for (int i = 1; i <= n; i++) {
    if (revisarAbortar()) { Serial.println(F("error: abortado")); ok = false; break; }
    const float l = g / n;
    if (l < 1e-4f) break;
    s[eje] = ini + lround((float)total * i / n);
    const float vt = velRampa((i - 0.5f) * l, (n - i + 0.5f) * l, vel, V_JOG_ARRANQUE, ACEL_JOG);
    ejecutar(s, (unsigned long)(l / vt * 1e6f));
  }
  kin::Punto3 p = kin::fk3d(dePasos(pos));
  cx = p.x; cy = p.y; cz = p.z + kin::ZT;
  return ok;
}

void pausa(unsigned int ms) {
  if (!modoSim) delay(ms);
}

static void fijarReferencia() {
  kin::Articular ref = {(float)radians(REF_Q1_GRADOS), (float)radians(REF_A_GRADOS), (float)radians(REF_F_GRADOS)};
  angulosMotor(ref, mRef);
  for (uint8_t i = 0; i < 3; i++) { pos[i] = 0; dirUlt[i] = 0; }
  kin::Punto3 p = kin::fk3d(ref);
  cx = p.x; cy = p.y; cz = p.z + kin::ZT;
}

void declararReferencia() {
  fijarReferencia();
  if (!modoSim) hayReferencia = true;      // en simulacion solo cambia la copia simulada
}

void iniciar() {
  for (uint8_t i = 0; i < 3; i++) {
    pasosPorRad[i] = PASOS_VUELTA * RELACION[i] / (2.0f * (float)M_PI);
    fase[i] = 0; posMotor[i] = 0;
    for (uint8_t b = 0; b < 4; b++) pinMode(PINES_MOTOR[i][b], OUTPUT);
  }
  fijarReferencia();                       // supuesta, pero sin G92 no se mueve (hayReferencia = false)
  bobinas(true);                           // sujeta el brazo donde este
}

// Copia del estado real mientras dura la simulacion
static struct {
  long pos[3], posMotor[3];
  int8_t fase[3], dirUlt[3];
  float cx, cy, cz;
} guardado;

void setSim(bool on) {
  if (on == modoSim) return;
  if (on) {
    memcpy(guardado.pos, pos, sizeof pos); memcpy(guardado.posMotor, posMotor, sizeof posMotor);
    memcpy(guardado.fase, fase, sizeof fase); memcpy(guardado.dirUlt, dirUlt, sizeof dirUlt);
    guardado.cx = cx; guardado.cy = cy; guardado.cz = cz;
  } else {
    memcpy(pos, guardado.pos, sizeof pos); memcpy(posMotor, guardado.posMotor, sizeof posMotor);
    memcpy(fase, guardado.fase, sizeof fase); memcpy(dirUlt, guardado.dirUlt, sizeof dirUlt);
    cx = guardado.cx; cy = guardado.cy; cz = guardado.cz;
  }
  modoSim = on;
}
bool sim() { return modoSim; }

kin::Punto3 posicion() {
  kin::Punto3 p = {cx, cy, cz};
  return p;
}

void reportar() {
  kin::Articular q = dePasos(pos);
  Serial.print(F("X:")); Serial.print(cx, 2);
  Serial.print(F(" Y:")); Serial.print(cy, 2);
  Serial.print(F(" Z:")); Serial.print(cz, 2);
  Serial.print(F(" | q1:")); Serial.print(degrees(q.q1), 2);
  Serial.print(F(" a:")); Serial.print(degrees(q.a), 2);
  Serial.print(F(" f:")); Serial.print(degrees(q.f), 2);
  Serial.print(F(" | pasos:")); Serial.print(pos[0]); Serial.print(' ');
  Serial.print(pos[1]); Serial.print(' '); Serial.print(pos[2]);
  Serial.print(modoSim ? F(" | SIMULACION") : F(" | REAL"));
  Serial.print(hayReferencia ? F(" | G92 OK") : F(" | FALTA G92"));
  Serial.println(energizado ? F(" | bobinas ON") : F(" | bobinas OFF"));
}

}  // namespace mov
