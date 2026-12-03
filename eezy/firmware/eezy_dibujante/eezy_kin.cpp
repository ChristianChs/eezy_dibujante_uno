// eezy_kin.cpp - ver eezy_kin.h
#include "eezy_kin.h"
#include <math.h>

namespace kin {

static inline float clampf(float v, float lo, float hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

bool ikPlano(float r, float z, float &a, float &f, bool codoArriba) {
  // Posicion de la mano H relativa al hombro S
  const float hx = r - PEN_X - S_X;
  const float hz = z - PEN_Z - S_Z;
  const float d  = sqrtf(hx * hx + hz * hz);
  if (d > L1 + L2 - 1e-6f || d < fabsf(L1 - L2) + 1e-6f) return false;

  const float ca  = (L1 * L1 + d * d - L2 * L2) / (2.0f * L1 * d);
  const float ang = atan2f(hz, hx);
  const float da  = acosf(clampf(ca, -1.0f, 1.0f));
  a = codoArriba ? ang + da : ang - da;

  const float ex = L1 * cosf(a), ez = L1 * sinf(a);
  f = atan2f(hz - ez, hx - ex);
  return true;
}

bool ik3d(float x, float y, float z, Articular &q, bool codoArriba) {
  const float r = sqrtf(x * x + y * y);
  q.q1 = atan2f(y, x);
  return ikPlano(r, z, q.a, q.f, codoArriba);
}

Punto3 fk3d(const Articular &q) {
  const float hx = S_X + L1 * cosf(q.a) + L2 * cosf(q.f);
  const float hz = S_Z + L1 * sinf(q.a) + L2 * sinf(q.f);
  const float r = hx + PEN_X;
  Punto3 p = { r * cosf(q.q1), r * sinf(q.q1), hz + PEN_Z };
  return p;
}

}  // namespace kin
