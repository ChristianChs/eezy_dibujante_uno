// kin.js - Cinematica del EEZYbotARM MK3 dibujante: port de firmware/eezy_dibujante/eezy_kin.cpp.
// MANTENER IGUAL que eezy_kin.h y config.h: si cambias una medida alli, cambiala aqui.
// Unidades: mm y grados (en la interfaz); radianes por dentro.

export const GEO = {
  S_X: 0, S_Z: 31,          // eje del hombro sobre el asiento de la torreta
  L1: 80, L2: 80,           // brazo y antebrazo
  PEN_X: 62, PEN_Z: -60,    // punta del lapiz respecto a la mano
  ZT: 35,                   // asiento de la torreta sobre el papel
};

// config.h: limites articulares (grados). REL = codo relativo (f - a).
export const LIMITES = {
  q1: [-90, 90],
  a: [-5.7, 137.5],
  rel: [-177.6, -11.5],
};

const rad = (g) => (g * Math.PI) / 180;
const grad = (r) => (r * 180) / Math.PI;

function normalizar(r) {
  while (r > Math.PI) r -= 2 * Math.PI;
  while (r <= -Math.PI) r += 2 * Math.PI;
  return r;
}

// Directa: angulos en grados (base q1, hombro a, codo absoluto f) -> punta {x, y, z}, z desde el papel.
export function fk(q1, a, f) {
  const { S_X, S_Z, L1, L2, PEN_X, PEN_Z, ZT } = GEO;
  const hx = S_X + L1 * Math.cos(rad(a)) + L2 * Math.cos(rad(f));
  const hz = S_Z + L1 * Math.sin(rad(a)) + L2 * Math.sin(rad(f));
  const r = hx + PEN_X;
  return { x: r * Math.cos(rad(q1)), y: r * Math.sin(rad(q1)), z: hz + PEN_Z + ZT };
}

// Inversa: punta (x, y, z desde el papel) -> {q1, a, f} en grados, o null si no se alcanza.
export function ik(x, y, z) {
  const { S_X, S_Z, L1, L2, PEN_X, PEN_Z, ZT } = GEO;
  const r = Math.hypot(x, y);
  const hx = r - PEN_X - S_X;
  const hz = z - ZT - PEN_Z - S_Z;
  const d = Math.hypot(hx, hz);
  if (d > L1 + L2 - 1e-6 || d < Math.abs(L1 - L2) + 1e-6) return null;
  const ca = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d);
  const a = Math.atan2(hz, hx) + Math.acos(Math.max(-1, Math.min(1, ca)));   // codo arriba
  const f = Math.atan2(hz - L1 * Math.sin(a), hx - L1 * Math.cos(a));
  return { q1: grad(Math.atan2(y, x)), a: grad(normalizar(a)), f: grad(f) };
}

export function dentroDeLimites({ q1, a, f }) {
  const rel = grad(normalizar(rad(f - a)));
  return q1 >= LIMITES.q1[0] && q1 <= LIMITES.q1[1] &&
         a >= LIMITES.a[0] && a <= LIMITES.a[1] &&
         rel >= LIMITES.rel[0] && rel <= LIMITES.rel[1];
}

// Igual que mov::alcanzable() del firmware: IK + limites + no bajar del papel.
export function alcanzable(x, y, z) {
  if (z < 0) return false;
  const q = ik(x, y, z);
  return q !== null && dentroDeLimites(q);
}
