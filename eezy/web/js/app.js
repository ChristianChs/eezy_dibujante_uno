// app.js - Interfaz de la fase 1: conexion, consola, PARAR, motores, pinza y velocidad.
import { Robot } from './serie.js';
import { fk } from './kin.js';

const $ = (id) => document.getElementById(id);
const robot = new Robot();

const estado = {
  g92: false,       // el Arduino tiene la referencia fijada
  sim: false,
  pasoJog: 5,
};

const MAX_LINEAS = 2000;
const historial = [];
let posHistorial = 0;

// ---------------- Consola ----------------
const consola = $('consola');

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
function fmt(v, d = 1) {
  return Number.isFinite(v) ? v.toFixed(d) : '—';
}

function mostrarAngulos(q1, a, f) {
  $('vQ1').textContent = fmt(q1) + '°';
  $('vA').textContent = fmt(a) + '°';
  $('vF').textContent = fmt(f) + '°';
  const p = fk(q1, a, f);
  $('pX').textContent = fmt(p.x);
  $('pY').textContent = fmt(p.y);
  $('pZ').textContent = fmt(p.z);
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

function habilitar(on) {
  document.querySelectorAll('main button, main input, main select').forEach((el) => {
    if (el.id === 'btnLimpiar' || el.id === 'chkOcultarPos') return;
    el.disabled = !on;
  });
}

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
});

robot.addEventListener('reinicio', () => {
  ponerG92(false);
  ponerSim(false);
  escribir('El Arduino se reinició: coloca el brazo en la postura de referencia y pulsa «Fijar referencia».', 'web');
});

// Lineas del firmware que cambian el estado de la pantalla
robot.addEventListener('linea', (e) => {
  const { texto, tipo } = e.detail;
  escribir(texto, tipo);
  interpretar(texto);
});

function interpretar(t) {
  const m = t.match(/X:(-?[\d.]+) Y:(-?[\d.]+) Z:(-?[\d.]+) \| q1:(-?[\d.]+) a:(-?[\d.]+) f:(-?[\d.]+)/);
  if (m) {                                             // M114
    mostrarAngulos(+m[4], +m[5], +m[6]);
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

// ---------------- Enviar ----------------
const enviar = (cmd) => robot.enviar(cmd);   // encola; devuelve {ok, error, lineas}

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

// ---------------- Motores ----------------
document.querySelectorAll('#paso button').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('#paso button').forEach((x) => x.classList.toggle('activo', x === b));
    estado.pasoJog = +b.dataset.v;
  });
});

document.querySelectorAll('.motores tr').forEach((tr) => {
  const eje = tr.dataset.eje;
  const jog = (signo) => {
    const vel = Math.max(1, Math.min(60, +$('velJog').value || 15));
    enviar(`J${eje} A${signo * estado.pasoJog} F${vel}`);
  };
  tr.querySelector('.menos').addEventListener('click', () => jog(-1));
  tr.querySelector('.mas').addEventListener('click', () => jog(+1));
});

// ---------------- Pinza ----------------
$('pinzaUs').addEventListener('input', (e) => { $('pinzaUsVal').textContent = e.target.value + ' µs'; });
$('btnPinza').addEventListener('click', () => enviar('M3 S' + $('pinzaUs').value));

// ---------------- Velocidad ----------------
$('tope').addEventListener('input', (e) => { $('topeVal').textContent = e.target.value; });
$('btnTope').addEventListener('click', () => enviar('M203 S' + $('tope').value));
$('chkRampa').addEventListener('change', (e) => enviar('M204 S' + (e.target.checked ? 1 : 0)));

// ---------------- Linea de comandos ----------------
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
if (!Robot.disponible() || !window.isSecureContext) {
  $('sinSerie').hidden = false;
  $('btnConectar').disabled = true;
} else {
  escribir('Pulsa «Conectar» y elige el puerto del Arduino.', 'web');
}
