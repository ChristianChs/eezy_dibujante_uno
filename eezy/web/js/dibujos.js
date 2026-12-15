// dibujos.js - Los mismos trazos que firmware/eezy_dibujante/dibujo.cpp (TXT, DEMO, TEST)
// y el recorrido completo de la punta, para la vista previa, la validacion y el progreso.
//
// Coordenadas de PAPEL (px, py): origen en el centro del papel, px a la derecha, py hacia arriba,
// mirando desde arriba con el robot abajo. Coordenadas de MUNDO (x, y): las del firmware.
import { GLIFOS, SEP } from './fuente.js';
import * as C from './config.js';
import { alcanzable } from './kin.js';

export function aMundo(px, py) {
  return { x: C.PAPEL_X + py, y: C.PAPEL_Y - px };
}
export function aPapel(x, y) {
  return { px: C.PAPEL_Y - y, py: x - C.PAPEL_X };
}

// ---------------- Trazos en coordenadas de papel ----------------
function textoEn(s, ox, oy, esc) {
  const out = [];
  let cx = ox;
  for (const ch of s.toUpperCase()) {
    for (const tr of GLIFOS[ch] ?? []) out.push(tr.map(([gx, gy]) => [cx + gx * esc, oy + gy * esc]));
    cx += (3 + SEP) * esc;
  }
  return out;
}

export function textoCentrado(s) {
  const n = s.length;
  if (n === 0) return [];
  let esc = C.ALTO_TEXTO / 5;
  let w = (n * (3 + SEP) - SEP) * esc;
  if (w > C.ANCHO_MAX) {
    esc = C.ANCHO_MAX / (n * (3 + SEP) - SEP);
    w = C.ANCHO_MAX;
  }
  return textoEn(s, -w / 2, (-5 * esc) / 2, esc);
}

function circulo(cx, cy, r, n) {
  const tr = [];
  for (let i = 0; i <= n; i++) {
    const t = (2 * Math.PI * i) / n;
    tr.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
  }
  return [tr];
}

function onda(x0, x1, y, amp, ciclos, n) {
  const tr = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    tr.push([x0 + (x1 - x0) * t, y + amp * Math.sin(2 * Math.PI * ciclos * t)]);
  }
  return [tr];
}

const TRABAJOS = {
  TEST: () => [
    [[-40, -40], [40, -40], [40, 40], [-40, 40], [-40, -40]],
    ...circulo(0, 0, 30, 72),
    [[-10, 0], [10, 0]],
    [[0, -10], [0, 10]],
  ],
  DEMO: () => [
    ...textoEn('HOLA', -39.6, -23, 4.8),
    ...circulo(0, 29, 14, 72),
    ...onda(-42, 42, -38, 3, 4, 120),
  ],
};

// Caracteres que el firmware sabe dibujar (los demas se saltan dejando su hueco)
export const CARACTERES = Object.keys(GLIFOS).join('');

// Devuelve los trazos en MUNDO de un comando del firmware: 'TEST', 'DEMO' o 'TXT <texto>'.
export function trazosDeComando(cmd) {
  const c = cmd.trim().toUpperCase();
  let papel;
  if (c === 'TEST' || c === 'DEMO') papel = TRABAJOS[c]();
  else if (c.startsWith('TXT')) papel = textoCentrado(c.slice(4));
  else return null;
  return papel.map((tr) => tr.map(([px, py]) => aMundo(px, py)));
}

// ---------------- Recorrido de la punta ----------------
// Igual que dib::ejecutar(): por cada trazo sube, viaja, baja, dibuja y sube; al final va a HOME.
// Devuelve una lista de movimientos {a, b, v, tipo} con a/b = {x, y, z}, y pausas {pausa: ms}.
export function recorridoDeTrazos(trazos, inicio) {
  const movs = [];
  let p = { ...inicio };
  const ir = (x, y, z, v, tipo) => {
    const b = { x, y, z };
    if (Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z) > 1e-6) movs.push({ a: p, b, v, tipo });
    p = b;
  };
  const subir = () => { if (p.z < C.Z_ARRIBA - 0.01) ir(p.x, p.y, C.Z_ARRIBA, C.V_BAJAR, 'subir'); };
  for (const tr of trazos) {
    if (tr.length === 0) continue;
    subir();
    ir(tr[0].x, tr[0].y, C.Z_ARRIBA, C.V_VIAJE, 'viaje');
    ir(tr[0].x, tr[0].y, C.Z_ABAJO, C.V_BAJAR, 'bajar');
    movs.push({ pausa: C.PAUSA_BAJAR_MS });
    for (const q of tr.slice(1)) ir(q.x, q.y, C.Z_ABAJO, C.V_DIBUJO, 'dibujo');
    movs.push({ pausa: C.PAUSA_SUBIR_MS });
    subir();
  }
  subir();
  ir(C.HOME_X, C.HOME_Y, C.Z_ARRIBA, C.V_VIAJE, 'viaje');
  return movs;
}

// Comprueba cada movimiento en tramos de SEG_MM, como mov::lineal() (alcance, limites y Z >= 0).
// Devuelve null si todo es alcanzable, o {x, y, z} del primer punto que no lo es.
export function primerPuntoFuera(movs) {
  for (const m of movs) {
    if (!m.a) continue;
    const L = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y, m.b.z - m.a.z);
    const n = Math.max(1, Math.ceil(L / C.SEG_MM));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const x = m.a.x + (m.b.x - m.a.x) * t, y = m.a.y + (m.b.y - m.a.y) * t, z = m.a.z + (m.b.z - m.a.z) * t;
      if (!alcanzable(x, y, z)) return { x, y, z };
    }
  }
  return null;
}

// Longitud total (mm) y tiempo aproximado (s). FACTOR_TIEMPO cubre rampas y tope de pasos/s: calibrado con
// la simulacion del firmware (TEST 47 s, DEMO 60 s, TXT 70 y 162 s frente a 44, 56, 67 y 157 s sin el factor).
const FACTOR_TIEMPO = 1.06;
export function resumen(movs) {
  let largo = 0, dibujo = 0, t = 0;
  for (const m of movs) {
    if (m.pausa) { t += m.pausa / 1000; continue; }
    const L = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y, m.b.z - m.a.z);
    largo += L;
    if (m.tipo === 'dibujo') dibujo += L;
    t += L / m.v;
  }
  return { largo, dibujo, segundos: t * FACTOR_TIEMPO };
}
