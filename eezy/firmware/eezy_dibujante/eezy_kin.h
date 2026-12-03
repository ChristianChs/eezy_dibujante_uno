// eezy_kin.h - Cinematica del EEZYbotARM MK3 dibujante (mm, rad)
// Port en C++ (float de 32 bits, igual que el double del Arduino Uno) de eezy_kin.py.
//
// Marco 'torreta': origen en el eje de giro de la base, a la altura del asiento
// de la torreta; x adelante, z arriba.
//   S = eje del hombro = (0, 31)
//   E = S + L1*(cos a, sin a)          brazo principal   (a = elevacion del hombro)
//   H = E + L2*(cos f, sin f)          antebrazo         (f = angulo ABSOLUTO del antebrazo)
//   Punta del lapiz = H + PEN_OFF      (la mano queda horizontal por el paralelogramo)
//
// En el robot fisico solo hay 3 actuadores: base (q1), hombro (a) y codo (f).
// La muneca es pasiva (paralelogramo), por eso aqui no aparece.
#ifndef EEZY_KIN_H
#define EEZY_KIN_H

namespace kin {

// ---- Geometria (mismos valores que eezy_kin.py) ----
const float S_X = 0.0f,  S_Z = 31.0f;    // eje del hombro
const float L1  = 80.0f, L2  = 80.0f;    // brazo y antebrazo
const float PEN_X = 62.0f, PEN_Z = -60.0f; // punta del lapiz respecto a H
const float ZT  = 35.0f;                 // asiento de la torreta sobre el papel
const float PAPEL_Z = 0.0f;

struct Articular { float q1, a, f; };    // base, hombro, codo (absoluto)
struct Punto3    { float x, y, z; };

// IK en el plano vertical del brazo.
// r, z: punta deseada (z relativo al asiento). Devuelve false si no es alcanzable.
bool ikPlano(float r, float z, float &a, float &f, bool codoArriba = true);

// IK 3D: punta (x, y, z) en marco torreta, z relativo al asiento.
bool ik3d(float x, float y, float z, Articular &q, bool codoArriba = true);

// Igual que ik3d pero con z medido desde el papel (lo que usa el controlador).
inline bool ikPapel(float x, float y, float zPapel, Articular &q) {
  return ik3d(x, y, zPapel - ZT, q);
}

// Cinematica directa: angulos -> punta (z relativo al asiento).
Punto3 fk3d(const Articular &q);

}  // namespace kin

#endif
