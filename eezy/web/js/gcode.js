// gcode.js - Lee un archivo G-code y lo convierte en lineas que entiende el firmware.
//
// El firmware acepta G0/G1 X Y Z F (mm, Z desde el papel, F en mm/min), G4 P<ms>, G28 y algunos M.
// Aqui se limpia cada linea (comentarios, numeros de linea N, checksum *), se repite el G0/G1 en
// las lineas que solo traen coordenadas, y se calcula el recorrido para la vista previa.
// Se rechaza lo que no se puede o no se debe enviar desde un archivo:
//   - M3/M5: en este robot mueven la PINZA (soltaria el lapiz). El lapiz se sube y baja con Z.
//   - G92, M18, J0-J2: cambian la referencia o sueltan el brazo.
//   - G91 (relativo), G20 (pulgadas), G2/G3 (arcos): el firmware no los entiende.
import * as C from './config.js';

const IGNORAR = new Set(['G21', 'G90', 'G17', 'G94', 'M2', 'M30', 'M84', 'M17', 'M114', 'M0', 'M1']);
const PROHIBIDOS = {
  M3: 'M3/M5 mueven la pinza de este robot (soltaria el lapiz); sube y baja el lapiz con Z',
  M5: 'M3/M5 mueven la pinza de este robot (soltaria el lapiz); sube y baja el lapiz con Z',
  G92: 'G92 cambia la referencia del brazo; no se envia desde un archivo',
  M18: 'M18 suelta las bobinas (el brazo puede caer)',
  G91: 'coordenadas relativas (G91) no soportadas',
  G20: 'pulgadas (G20) no soportadas: usa mm',
  G2: 'arcos (G2/G3) no soportados: conviertelos en segmentos',
  G3: 'arcos (G2/G3) no soportados: conviertelos en segmentos',
};

function limpiar(linea) {
  return linea
    .replace(/\(.*?\)/g, '')     // comentarios ( ... )
    .replace(/;.*$/, '')         // comentarios ; ...
    .replace(/\*\d+\s*$/, '')    // checksum
    .trim()
    .toUpperCase()
    .replace(/^N\d+\s*/, '')     // numero de linea
    .replace(/([A-Z])\s+(?=[-+.\d])/g, '$1')   // "X 10" -> "X10"
    .replace(/\s+/g, ' ');
}

// Separa "G1X10Y-5" o "G1 X10 Y-5" en palabras {letra, valor, texto}
function palabras(s) {
  const out = [];
  const re = /([A-Z])\s*([-+]?\d*\.?\d+)/g;
  let m;
  while ((m = re.exec(s))) out.push({ letra: m[1], valor: parseFloat(m[2]), texto: m[1] + m[2] });
  return out;
}

function codigo(p) {
  // G00 -> G0, G01 -> G1, M05 -> M5
  return p.letra + String(Math.trunc(p.valor));
}

// texto: contenido del archivo. inicio: {x, y, z} posicion actual de la punta.
// Devuelve {lineas: [{n, texto}], movs (como dibujos.recorridoDeTrazos), errores: [{n, msg}], ignoradas}
export function leerGcode(texto, inicio) {
  const lineas = [], movs = [], errores = [];
  let ignoradas = 0;
  let modal = 'G0';
  let p = { ...inicio };
  let avanceG1 = C.V_DIBUJO;               // mm/s, como el firmware

  texto.split(/\r?\n/).forEach((original, i) => {
    const n = i + 1;
    const s = limpiar(original);
    if (!s || s === '%') return;
    const ps = palabras(s);
    if (ps.length === 0) { errores.push({ n, msg: 'linea no reconocida: ' + original.trim() }); return; }

    // Primera palabra G/M: el comando. Si empieza con X/Y/Z/F, sigue el G0/G1 anterior.
    let cmd = null;
    const resto = [];
    for (const w of ps) {
      if ((w.letra === 'G' || w.letra === 'M') && cmd === null) cmd = codigo(w);
      else if (w.letra === 'G' || w.letra === 'M') {
        const c = codigo(w);
        if (PROHIBIDOS[c]) { errores.push({ n, msg: PROHIBIDOS[c] }); return; }
        if (!IGNORAR.has(c)) { errores.push({ n, msg: 'dos comandos en una linea: ' + original.trim() }); return; }
      } else resto.push(w);
    }
    if (cmd === null) {
      if (!resto.some((w) => 'XYZ'.includes(w.letra))) { ignoradas++; return; }   // p. ej. solo "F600"
      cmd = modal;
    }
    if (PROHIBIDOS[cmd]) { errores.push({ n, msg: PROHIBIDOS[cmd] }); return; }
    if (IGNORAR.has(cmd)) { ignoradas++; return; }

    if (cmd === 'G0' || cmd === 'G1') {
      modal = cmd;
      const v = Object.fromEntries(resto.map((w) => [w.letra, w.valor]));
      const b = { x: v.X ?? p.x, y: v.Y ?? p.y, z: v.Z ?? p.z };
      let vel = cmd === 'G1' ? avanceG1 : C.V_VIAJE;
      if (v.F > 0) { vel = v.F / 60; if (cmd === 'G1') avanceG1 = vel; }
      const partes = [cmd];
      for (const L of ['X', 'Y', 'Z', 'F']) if (v[L] !== undefined) partes.push(L + redondear(v[L]));
      lineas.push({ n, texto: partes.join(' ') });
      movs.push({ a: p, b, v: vel, tipo: b.z <= C.Z_TRAZO && p.z <= C.Z_TRAZO ? 'dibujo' : 'viaje', n });
      p = b;
    } else if (cmd === 'G4') {
      const P = resto.find((w) => w.letra === 'P');
      const S = resto.find((w) => w.letra === 'S');
      const ms = P ? P.valor : S ? S.valor * 1000 : 0;
      lineas.push({ n, texto: 'G4 P' + Math.round(ms) });
      movs.push({ pausa: ms });
    } else if (cmd === 'G28') {
      lineas.push({ n, texto: 'G28' });
      if (p.z < C.Z_ARRIBA - 0.01) { const b = { ...p, z: C.Z_ARRIBA }; movs.push({ a: p, b, v: C.V_BAJAR, tipo: 'subir', n }); p = b; }
      const b = { x: C.HOME_X, y: C.HOME_Y, z: C.Z_ARRIBA };
      movs.push({ a: p, b, v: C.V_VIAJE, tipo: 'viaje', n });
      p = b;
    } else {
      errores.push({ n, msg: 'comando no soportado: ' + cmd });
      return;
    }
    const ult = lineas[lineas.length - 1];
    if (ult.texto.length > C.LARGO_MAX_LINEA) errores.push({ n, msg: 'linea demasiado larga para el Arduino' });
  });

  return { lineas, movs, errores, ignoradas };
}

function redondear(v) {
  return String(Math.round(v * 1000) / 1000);
}

// G-code de unos trazos (mundo), igual que herramientas/enviar.py trazos_a_gcode()
export function trazosAGcode(trazos) {
  const f = (v) => v.toFixed(2);
  const g = ['G0 Z' + f(C.Z_ARRIBA)];
  for (const tr of trazos) {
    const [p0, ...resto] = tr;
    g.push(`G0 X${f(p0.x)} Y${f(p0.y)} Z${f(C.Z_ARRIBA)} F${C.V_VIAJE * 60}`, `G1 Z${f(C.Z_ABAJO)} F${C.V_BAJAR * 60}`, 'G4 P' + C.PAUSA_BAJAR_MS);
    for (const q of resto) g.push(`G1 X${f(q.x)} Y${f(q.y)} F${C.V_DIBUJO * 60}`);
    g.push('G4 P' + C.PAUSA_SUBIR_MS, `G1 Z${f(C.Z_ARRIBA)} F${C.V_BAJAR * 60}`);
  }
  g.push('G28');
  return g.join('\n') + '\n';
}
