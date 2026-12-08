// app.js - Interfaz: conexion, consola, PARAR, motores, pinza, velocidad (fase 1)
// y vista 2D, dibujos TXT/DEMO/TEST con vista previa, archivos G-code y mover la punta (fase 2).
import { Robot } from './serie.js';
import { fk, alcanzable } from './kin.js';
import * as C from './config.js';
import { trazosDeComando, recorridoDeTrazos, primerPuntoFuera, resumen, CARACTERES } from './dibujos.js';
import { leerGcode, trazosAGcode } from './gcode.js';
import { Vista } from './vista.js';

const $ = (id) => document.getElementById(id);
const robot = new Robot();
const vista = new Vista($('vista'), $('lectura'));

const estado = {
  g92: false,         // el Arduino tiene la referencia fijada
  sim: false,
  pasoJog: 5,         // grados
  pasoMm: 5,
  punta: null,        // ultima punta conocida {x, y, z} (cinematica directa de "@", o "P")
};

const enviar = (cmd) => robot.enviar(cmd);   // encola; devuelve {ok, error, lineas}

// ---------------- Consola ----------------
const consola = $('consola');
const MAX_LINEAS = 2000;

function escribir(texto, tipo = 'info') {
  const abajo = consola.scrollHeight - consola.scrollTop - consola.clientHeight < 30;
  const div = document.createElement('div');
  div.className = tipo;
  div.textContent = texto;
  consola.appendChild(div);
  while (consola.childElementCount > MAX_LINEAS) consola.firstElementChild.remove();
  if (abajo) consola.scrollTop = consola.scrollHeight;
}

$('chkOcultarPos').addEventListener('change', (e) => consola.classList.toggle('ocultar-pos', e.target.checked));
consola.classList.add('ocultar-pos');
$('btnLimpiar').addEventListener('click', () => { consola.textContent = ''; });

// ---------------- Estado en pantalla ----------------
const fmt = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '—');

function mostrarPunta(p) {
  estado.punta = p;
  $('pX').textContent = fmt(p.x);
  $('pY').textContent = fmt(p.y);
  $('pZ').textContent = fmt(p.z);
}

function mostrarAngulos(q1, a, f) {
  $('vQ1').textContent = fmt(q1) + '°';
  $('vA').textContent = fmt(a) + '°';
  $('vF').textContent = fmt(f) + '°';
}

function ponerG92(ok) {
  estado.g92 = ok;
  $('avisoG92').hidden = ok || !robot.conectado;
  $('btnG92').classList.toggle('resaltar', !ok && robot.conectado);
}

function ponerSim(on) {
  estado.sim = on;
  $('chkSim').checked = on;
  $('avisoSim').hidden = !on;
}

// Lo que funciona sin Arduino: la vista previa, guardar G-code, la vista y la consola
const SIN_CONEXION = '#tipoDibujo button, #txtTexto, #archivo, #btnGuardar, #selPapel, #chkClic, #btnBorrarTrazo, #btnLimpiar, #chkOcultarPos';
function habilitar(on) {
  const libres = new Set(document.querySelectorAll(SIN_CONEXION));
  document.querySelectorAll('main button, main input, main select').forEach((el) => {
    if (!libres.has(el)) el.disabled = !on;
  });
  if (on) actualizarBotonesTrabajo();
}

// ---------------- Eventos del robot ----------------
robot.addEventListener('estado', (e) => {
  const on = e.detail.conectado;
  const pill = $('estado');
  pill.textContent = on ? 'Conectado' : 'Desconectado';
  pill.className = 'pastilla ' + (on ? 'encendido' : 'apagado');
  $('btnConectar').textContent = on ? 'Desconectar' : 'Conectar';
  habilitar(on);
  if (!on) { $('avisoG92').hidden = true; $('btnG92').classList.remove('resaltar'); $('ocupado').hidden = true; }
});

robot.addEventListener('ocupado', (e) => {
  const { ocupado, pendientes } = e.detail;
  const el = $('ocupado');
  el.hidden = !ocupado;
  el.textContent = pendientes > 0 ? `Moviendo… (+${pendientes} en cola)` : 'Moviendo…';
});

robot.addEventListener('posicion', (e) => {
  const { q1, a, f } = e.detail;
  mostrarAngulos(q1, a, f);
  const p = fk(q1, a, f);
  mostrarPunta(p);
  vista.agregarPunto(p.x, p.y, p.z, estado.sim);
  avanceTrabajo(p);
});

robot.addEventListener('reinicio', () => {
  ponerG92(false);
  ponerSim(false);
  escribir('El Arduino se reinició: coloca el brazo en la postura de referencia y pulsa «Fijar referencia».', 'web');
});

robot.addEventListener('linea', (e) => {
  const { texto, tipo } = e.detail;
  escribir(texto, tipo);
  interpretar(texto, tipo);
});

robot.addEventListener('parar', () => { if (trabajo) trabajo.cancelado = true; });

function interpretar(t, tipo) {
  if (tipo === 'sim') {                                // "P x y z": punta exacta en simulacion
    const [x, y, z] = t.slice(2).split(' ').map(Number);
    const p = { x, y, z };
    mostrarPunta(p);
    vista.agregarPunto(x, y, z, true);
    avanceTrabajo(p);
    return;
  }
  const m = t.match(/X:(-?[\d.]+) Y:(-?[\d.]+) Z:(-?[\d.]+) \| q1:(-?[\d.]+) a:(-?[\d.]+) f:(-?[\d.]+)/);
  if (m) {                                             // M114
    mostrarAngulos(+m[4], +m[5], +m[6]);
    const p = { x: +m[1], y: +m[2], z: +m[3] };
    mostrarPunta(p);
    vista.setPunta(p.x, p.y, p.z);
    ponerSim(t.includes('SIMULACION'));
    ponerG92(t.includes('G92 OK'));
    return;
  }
  if (t === 'Referencia fijada') ponerG92(true);
  else if (t.startsWith('Simulacion ON')) ponerSim(true);
  else if (t.startsWith('Simulacion OFF')) ponerSim(false);
  else if (t.startsWith('Aviso: sin bobinas')) ponerG92(false);
  else if (t.includes('falta G92')) ponerG92(false);
  else if (t.startsWith('Tope pasos/s:')) { const v = parseInt(t.split(':')[1], 10); $('tope').value = v; $('topeVal').textContent = v; }
  else if (t === 'Rampa ON' || t === 'Rampa OFF') $('chkRampa').checked = t === 'Rampa ON';
}

// ---------------- Conexion ----------------
$('btnConectar').addEventListener('click', async () => {
  if (robot.conectado) { await robot.desconectar(); escribir('Desconectado.', 'web'); return; }
  try {
    escribir('Conectando… (el Arduino se reinicia, espera unos segundos)', 'web');
    const saludo = await robot.conectar();
    if (!saludo) escribir('El Arduino no saludó. Se continúa igualmente.', 'web');
    // Estado inicial: reporte de posicion durante el movimiento, posicion, velocidad y rampa
    await enviar('M154 S1');
    await enviar('M114');
    await enviar('M203');
    await enviar('M204');
  } catch (err) {
    if (err.name === 'NotFoundError') escribir('No se eligió ningún puerto.', 'web');
    else escribir('No se pudo conectar: ' + err.message + ' (¿está abierto el Monitor Serie del Arduino IDE?)', 'error');
  }
});

// ---------------- PARAR ----------------
$('btnParar').addEventListener('click', () => robot.parar());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); robot.parar(); }
});

// ---------------- Botones con comando fijo ----------------
document.querySelectorAll('[data-cmd]').forEach((b) => {
  b.addEventListener('click', () => enviar(b.dataset.cmd));
});

$('chkSim').addEventListener('change', async (e) => {
  await enviar(e.target.checked ? 'M111 S1' : 'M111 S0');
  await enviar('M114');                    // al salir, el firmware recupera la posicion real
});

function segmentos(id, alElegir) {
  document.querySelectorAll(`#${id} button`).forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll(`#${id} button`).forEach((x) => x.classList.toggle('activo', x === b));
      alElegir(b);
    });
  });
}

// ---------------- Motores ----------------
segmentos('paso', (b) => { estado.pasoJog = +b.dataset.v; });
document.querySelectorAll('.motores tr').forEach((tr) => {
  const eje = tr.dataset.eje;
  const jog = (signo) => {
    const vel = Math.max(1, Math.min(60, +$('velJog').value || 15));
    enviar(`J${eje} A${signo * estado.pasoJog} F${vel}`);
  };
  tr.querySelector('.menos').addEventListener('click', () => jog(-1));
  tr.querySelector('.mas').addEventListener('click', () => jog(+1));
});

// ---------------- Mover la punta ----------------
segmentos('pasoMm', (b) => { estado.pasoMm = +b.dataset.v; });

function puntaActual() {
  return estado.punta ?? { x: C.HOME_X, y: C.HOME_Y, z: C.Z_ARRIBA };
}

const r2 = (v) => (Math.round(v * 100) / 100).toString();

document.querySelectorAll('.cruceta button').forEach((b) => {
  b.addEventListener('click', () => {
    if (!estado.punta) { escribir('Posición desconocida: pulsa «Leer posición».', 'web'); return; }
    const eje = b.dataset.eje, d = +b.dataset.signo * estado.pasoMm;
    const p = { ...estado.punta };
    p[eje.toLowerCase()] += d;
    if (!alcanzable(p.x, p.y, p.z)) { escribir(`Fuera de alcance: X${r2(p.x)} Y${r2(p.y)} Z${r2(p.z)}`, 'web'); return; }
    enviar(`G0 ${eje}${r2(p[eje.toLowerCase()])}`);
  });
});

$('btnSubir').addEventListener('click', () => enviar('G0 Z' + C.Z_ARRIBA));
$('btnBajar').addEventListener('click', () => enviar(`G1 Z${C.Z_ABAJO} F${C.V_BAJAR * 60}`));

// Clic en la vista: subir el lapiz e ir a ese punto
$('chkClic').addEventListener('change', (e) => $('vista').classList.toggle('clic', e.target.checked));
vista.alClic = (x, y) => {
  if (!$('chkClic').checked) return;
  if (!robot.conectado) { escribir('Conecta el Arduino para mover.', 'web'); return; }
  if (!alcanzable(x, y, C.Z_ARRIBA)) { escribir(`Fuera de alcance: X${r2(x)} Y${r2(y)}`, 'web'); return; }
  if (puntaActual().z < C.Z_ARRIBA - 0.01) enviar('G0 Z' + C.Z_ARRIBA);
  enviar(`G0 X${r2(x)} Y${r2(y)} Z${C.Z_ARRIBA}`);
};

// ---------------- Vista ----------------
$('selPapel').addEventListener('change', (e) => {
  const [an, al] = e.target.value.split('x').map(Number);
  vista.setPapel(an, al);
});
vista.setPapel(210, 148);
$('btnBorrarTrazo').addEventListener('click', () => vista.borrarTrazo());

// ---------------- Pinza ----------------
$('pinzaUs').addEventListener('input', (e) => { $('pinzaUsVal').textContent = e.target.value + ' µs'; });
$('btnPinza').addEventListener('click', () => enviar('M3 S' + $('pinzaUs').value));

// ---------------- Velocidad ----------------
$('tope').addEventListener('input', (e) => { $('topeVal').textContent = e.target.value; });
$('btnTope').addEventListener('click', () => enviar('M203 S' + $('tope').value));
$('chkRampa').addEventListener('change', (e) => enviar('M204 S' + (e.target.checked ? 1 : 0)));

// ---------------- Dibujar: vista previa ----------------
let tipoDibujo = 'TEST';
let archivo = null;          // {nombre, texto}
let previa = null;           // {movs, fuera, resumen, comando | lineas, errores}
let trabajo = null;          // trabajo en curso

segmentos('tipoDibujo', (b) => {
  tipoDibujo = b.dataset.tipo;
  $('filaTexto').hidden = tipoDibujo !== 'TXT';
  $('filaArchivo').hidden = tipoDibujo !== 'ARCHIVO';
  calcularPrevia();
});
$('txtTexto').addEventListener('input', () => calcularPrevia());
$('archivo').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  archivo = f ? { nombre: f.name, texto: await f.text() } : null;
  calcularPrevia();
});

function comandoFirmware() {
  if (tipoDibujo === 'TXT') return 'TXT ' + $('txtTexto').value.trim().toUpperCase();
  return tipoDibujo;
}

function minutos(s) {
  return s < 90 ? `${Math.round(s)} s` : `${(s / 60).toFixed(1)} min`;
}

function calcularPrevia() {
  const info = $('infoDibujo'), errs = $('erroresGcode');
  errs.hidden = true; errs.textContent = '';
  info.className = 'info-dibujo';
  previa = null;
  const inicio = puntaActual();

  if (tipoDibujo === 'ARCHIVO') {
    if (!archivo) { info.textContent = 'Elige un archivo .gcode (coordenadas en mm, Z desde el papel).'; vista.setPrevia(null); actualizarBotonesTrabajo(); return; }
    const g = leerGcode(archivo.texto, inicio);
    previa = { movs: g.movs, lineas: g.lineas, errores: g.errores };
    if (g.errores.length) {
      errs.hidden = false;
      for (const er of g.errores.slice(0, 50)) {
        const li = document.createElement('li');
        li.textContent = `Línea ${er.n}: ${er.msg}`;
        errs.appendChild(li);
      }
      if (g.errores.length > 50) errs.appendChild(Object.assign(document.createElement('li'), { textContent: `… y ${g.errores.length - 50} más` }));
    }
  } else {
    const cmd = comandoFirmware();
    if (tipoDibujo === 'TXT') {
      const texto = cmd.slice(4);
      if (!texto) { info.textContent = 'Escribe un texto.'; vista.setPrevia(null); actualizarBotonesTrabajo(); return; }
      if (texto.length > C.TXT_MAX_LETRAS) { info.textContent = `Máximo ${C.TXT_MAX_LETRAS} caracteres (letras de ${C.ALTO_TEXTO} mm).`; previa = null; vista.setPrevia(null); actualizarBotonesTrabajo(); return; }
      const raros = [...new Set([...texto].filter((c) => c !== ' ' && !CARACTERES.includes(c)))];
      if (raros.length) { errs.hidden = false; errs.innerHTML = ''; errs.appendChild(Object.assign(document.createElement('li'), { textContent: `Sin dibujo para: ${raros.join(' ')} (se deja el hueco). Admite A–Z, 0–9 y ${CARACTERES.replace(/[A-Z0-9]/g, '').split('').join(' ')}` })); }
    }
    const trazos = trazosDeComando(cmd);
    previa = { movs: recorridoDeTrazos(trazos, inicio), comando: cmd, trazos };
  }

  previa.fuera = primerPuntoFuera(previa.movs);
  previa.resumen = resumen(previa.movs);
  vista.setPrevia(previa);

  const r = previa.resumen;
  let txt = `Trazo ${Math.round(r.dibujo)} mm, recorrido total ${Math.round(r.largo)} mm, unos ${minutos(r.segundos)}`;
  if (previa.lineas) txt = `${previa.lineas.length} líneas. ` + txt;
  if (previa.fuera) {
    info.className = 'info-dibujo mal';
    info.textContent = `Sale del alcance en (${r2(previa.fuera.x)}, ${r2(previa.fuera.y)}, Z ${r2(previa.fuera.z)}): no se puede dibujar.`;
  } else if (previa.errores?.length) {
    info.className = 'info-dibujo mal';
    info.textContent = txt + '. Corrige las líneas marcadas para poder enviarlo.';
  } else {
    info.className = 'info-dibujo bien';
    info.textContent = txt + '. Todo alcanzable.';
  }
  actualizarBotonesTrabajo();
}

function previaValida() {
  return previa && !previa.fuera && !(previa.errores?.length) && (previa.comando || previa.lineas?.length);
}

function actualizarBotonesTrabajo() {
  const enCurso = !!trabajo;
  $('btnDibujar').disabled = !robot.conectado || enCurso || !previaValida();
  $('btnGuardar').disabled = !previaValida();
  $('btnPausa').hidden = !(enCurso && trabajo.lineas);
  document.querySelectorAll('#tipoDibujo button, #txtTexto, #archivo').forEach((el) => { el.disabled = enCurso; });
}

// ---------------- Dibujar: envio y progreso ----------------
function ponerProgreso(frac, texto, clase = '') {
  $('progreso').hidden = false;
  $('progreso').className = 'progreso ' + clase;
  $('progresoRelleno').style.width = (100 * Math.max(0, Math.min(1, frac))).toFixed(1) + '%';
  $('progresoTexto').textContent = texto;
}

// Progreso de TXT/DEMO/TEST: distancia recorrida por la punta / recorrido previsto
function avanceTrabajo(p) {
  if (!trabajo || trabajo.lineas || !trabajo.ultimo) return;
  const u = trabajo.ultimo;
  trabajo.hecho += Math.hypot(p.x - u.x, p.y - u.y, p.z - u.z);
  trabajo.ultimo = p;
  const frac = Math.min(0.99, trabajo.hecho / trabajo.total);
  ponerProgreso(frac, `${Math.round(frac * 100)} %  ·  ${minutos((performance.now() - trabajo.t0) / 1000)}`);
}

$('btnDibujar').addEventListener('click', async () => {
  if (!estado.g92 && !estado.sim) {
    escribir('Primero fija la referencia (G92), o activa la simulación.', 'web');
    $('btnG92').focus();
    return;
  }
  calcularPrevia();                        // desde la posicion actual de la punta
  if (!previaValida()) return;

  trabajo = {
    t0: performance.now(), hecho: 0, total: Math.max(1, previa.resumen.largo),
    ultimo: puntaActual(), cancelado: false, pausado: null,
    lineas: previa.lineas ?? null,
  };
  actualizarBotonesTrabajo();
  ponerProgreso(0, 'Empezando…');
  const sim = estado.sim ? ' (simulación)' : '';
  let ok, detalle = '';

  if (trabajo.lineas) {
    ok = true;
    const total = trabajo.lineas.length;
    for (let i = 0; i < total; i++) {
      if (trabajo.pausado) { ponerProgreso(i / total, `En pausa · línea ${i} de ${total}`); await trabajo.pausado.promesa; }
      if (trabajo.cancelado || !robot.conectado) { ok = false; detalle = robot.conectado ? 'se pulsó PARAR' : 'se perdió la conexión'; break; }
      const l = trabajo.lineas[i];
      const r = await enviar(l.texto);
      if (!r.ok) { ok = false; detalle = `línea ${l.n} del archivo: ${r.error}`; break; }
      ponerProgreso((i + 1) / total, `línea ${i + 1} de ${total}  ·  ${minutos((performance.now() - trabajo.t0) / 1000)}`);
    }
  } else {
    const r = await enviar(previa.comando);
    ok = r.ok;
    detalle = r.error ?? '';
  }

  const t = minutos((performance.now() - trabajo.t0) / 1000);
  if (ok) {
    ponerProgreso(1, `Terminado en ${t}${sim}`, 'fin');
    escribir(`Dibujo terminado en ${t}${sim}.`, 'web');
  } else {
    ponerProgreso($('progresoRelleno').style.width.replace('%', '') / 100, 'Detenido: ' + detalle, 'fallo');
    escribir('Dibujo detenido: ' + detalle, 'web');
  }
  trabajo = null;
  $('btnPausa').textContent = 'Pausar';
  actualizarBotonesTrabajo();
});

$('btnPausa').addEventListener('click', () => {
  if (!trabajo?.lineas) return;
  if (trabajo.pausado) {
    trabajo.pausado.seguir();
    trabajo.pausado = null;
    $('btnPausa').textContent = 'Pausar';
  } else {
    let seguir;
    const promesa = new Promise((r) => { seguir = r; });
    trabajo.pausado = { promesa, seguir };
    $('btnPausa').textContent = 'Seguir';
    escribir('Pausa: se detiene al terminar la línea en curso. El lápiz queda donde esté.', 'web');
  }
});
// PARAR tambien libera una pausa (para que el bucle vea el cancelado)
robot.addEventListener('parar', () => { trabajo?.pausado?.seguir(); });

$('btnGuardar').addEventListener('click', () => {
  if (!previaValida()) return;
  const texto = previa.lineas ? previa.lineas.map((l) => l.texto).join('\n') + '\n' : trazosAGcode(previa.trazos);
  const nombre = previa.lineas ? archivo.nombre.replace(/\.[^.]+$/, '') + '_eezy.gcode'
    : previa.comando.replace(/^TXT /, '').replace(/[^A-Z0-9]+/gi, '_').toLowerCase() + '.gcode';
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([texto], { type: 'text/plain' })), download: nombre });
  a.click();
  URL.revokeObjectURL(a.href);
});

// ---------------- Linea de comandos ----------------
const historial = [];
let posHistorial = 0;

$('formCmd').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('cmd');
  const t = input.value.trim();
  if (!t) return;
  if (historial[historial.length - 1] !== t) historial.push(t);
  posHistorial = historial.length;
  input.value = '';
  enviar(t);
});

$('cmd').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp' && posHistorial > 0) {
    posHistorial--; e.target.value = historial[posHistorial]; e.preventDefault();
  } else if (e.key === 'ArrowDown') {
    posHistorial = Math.min(historial.length, posHistorial + 1);
    e.target.value = historial[posHistorial] ?? ''; e.preventDefault();
  }
});

// ---------------- Inicio ----------------
habilitar(false);
calcularPrevia();
if (!Robot.disponible() || !window.isSecureContext) {
  $('sinSerie').hidden = false;
  $('btnConectar').disabled = true;
} else {
  escribir('Pulsa «Conectar» y elige el puerto del Arduino. La vista previa funciona sin conectar.', 'web');
}
