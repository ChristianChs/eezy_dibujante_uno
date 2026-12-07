// serie.js - Conexion con el Arduino por Web Serial (Chrome / Edge).
//
// Protocolo del firmware (comandos.cpp):
//   - cada linea enviada recibe UNA respuesta final: "ok" o "error: ..."
//   - antes pueden llegar lineas informativas, "P x y z" (simulacion) o "@ q1 a f" (M154 S1)
//   - "!" aborta el comando en curso (que responde "error: abortado") y no tiene respuesta propia
//   - al abrir el puerto el Uno se reinicia y saluda con "... listo ..."
//
// Se envia un comando cada vez: el siguiente sale cuando llega el ok/error del anterior.

const BAUDIOS = 115200;
const ESPERA_SALUDO_MS = 4000;

export class Robot extends EventTarget {
  constructor() {
    super();
    this.puerto = null;
    this.escritor = null;
    this.lector = null;
    this.cola = [];          // {texto, resolver}
    this.enCurso = null;     // {texto, resolver, lineas}
    this.conectado = false;
    this._saludo = null;     // resolver de la espera del saludo
    this._lectura = null;    // promesa del bucle de lectura
    this._cerrando = false;
  }

  static disponible() {
    return 'serial' in navigator;
  }

  _emitir(tipo, detalle) {
    this.dispatchEvent(new CustomEvent(tipo, { detail: detalle }));
  }

  async conectar() {
    const puerto = await navigator.serial.requestPort();   // el usuario elige el puerto
    await puerto.open({ baudRate: BAUDIOS });
    this.puerto = puerto;
    this.escritor = puerto.writable.getWriter();
    this.conectado = true;
    this._cerrando = false;
    this._emitir('estado', { conectado: true });

    const saludo = new Promise((res) => { this._saludo = res; });
    this._lectura = this._leer();                          // corre en segundo plano
    // Al abrir el puerto el Uno se reinicia (~2 s). Si no saluda (otra placa, o ya estaba
    // encendida sin reinicio) se sigue igual pasado el tiempo de espera.
    const saludo_ok = await Promise.race([saludo, esperar(ESPERA_SALUDO_MS).then(() => false)]);
    this._saludo = null;
    return saludo_ok;
  }

  async desconectar() {
    this._cerrando = true;
    this._cancelarTodo('desconectado');
    try { await this.lector?.cancel(); } catch { /* ya cerrado */ }
    await this._lectura;                                   // libera el lector antes de cerrar
    try { this.escritor?.releaseLock(); } catch { /* idem */ }
    try { await this.puerto?.close(); } catch { /* idem */ }
    this._cerrado();
  }

  _cerrado() {
    if (!this.conectado) return;
    this.conectado = false;
    this.puerto = this.escritor = this.lector = null;
    this._cancelarTodo('desconectado');
    this._emitir('estado', { conectado: false });
  }

  async _leer() {
    const decodificador = new TextDecoder();
    let resto = '';
    try {
      while (this.puerto?.readable) {
        this.lector = this.puerto.readable.getReader();
        try {
          for (;;) {
            const { value, done } = await this.lector.read();
            if (done) break;
            resto += decodificador.decode(value, { stream: true });
            let i;
            while ((i = resto.indexOf('\n')) >= 0) {
              const linea = resto.slice(0, i).replace(/\r$/, '');
              resto = resto.slice(i + 1);
              this._linea(linea);
            }
          }
        } finally {
          this.lector.releaseLock();
        }
        if (!this.conectado || this._cerrando) break;
      }
    } catch (e) {
      if (!this._cerrando) this._emitir('linea', { texto: 'Conexion perdida: ' + e.message, tipo: 'error' });
    }
    if (!this._cerrando) this._cerrado();                  // cable desenchufado
  }

  _linea(texto) {
    if (texto === '') return;

    if (texto.startsWith('@ ')) {
      const [q1, a, f] = texto.slice(2).split(' ').map(Number);
      this._emitir('posicion', { q1, a, f });
      this._emitir('linea', { texto, tipo: 'pos' });
      return;
    }

    if (/listo/i.test(texto) && /EEZYbotARM/i.test(texto)) {
      // Reinicio del Arduino: lo que estaba pendiente ya no se va a responder
      this._cancelarTodo('el Arduino se reinicio');
      this._emitir('linea', { texto, tipo: 'info' });
      this._emitir('reinicio', {});
      this._saludo?.(true);
      return;
    }

    let tipo = 'info';
    if (texto === 'ok') tipo = 'ok';
    else if (texto.startsWith('error')) tipo = 'error';
    else if (texto.startsWith('P ')) tipo = 'sim';
    this._emitir('linea', { texto, tipo });

    if (!this.enCurso) return;              // linea suelta (por ejemplo, del saludo)
    if (tipo === 'ok' || tipo === 'error') {
      const c = this.enCurso;
      this.enCurso = null;
      c.resolver({ ok: tipo === 'ok', error: tipo === 'error' ? texto : null, lineas: c.lineas, comando: c.texto });
      this._emitir('ocupado', { ocupado: this.cola.length > 0, pendientes: this.cola.length });
      this._siguiente();
    } else {
      this.enCurso.lineas.push(texto);
    }
  }

  // Encola un comando. Devuelve una promesa con {ok, error, lineas, comando}.
  enviar(texto) {
    texto = texto.trim();
    if (!texto) return Promise.resolve({ ok: true, lineas: [], comando: '' });
    if (!this.conectado) return Promise.resolve({ ok: false, error: 'error: no conectado', lineas: [], comando: texto });
    if (texto === '!') { this.parar(); return Promise.resolve({ ok: true, lineas: [], comando: '!' }); }
    return new Promise((resolver) => {
      this.cola.push({ texto, resolver });
      if (this.enCurso) this._emitir('ocupado', { ocupado: true, pendientes: this.cola.length });
      this._siguiente();
    });
  }

  async _siguiente() {
    if (this.enCurso || this.cola.length === 0 || !this.conectado) return;
    const c = this.cola.shift();
    this.enCurso = { ...c, lineas: [] };
    this._emitir('ocupado', { ocupado: true, pendientes: this.cola.length, comando: c.texto });
    this._emitir('linea', { texto: c.texto, tipo: 'enviado' });
    await this._escribir(c.texto + '\n');
  }

  async _escribir(texto) {
    try {
      await this.escritor.write(new TextEncoder().encode(texto));
    } catch (e) {
      this._emitir('linea', { texto: 'No se pudo enviar: ' + e.message, tipo: 'error' });
    }
  }

  // PARAR: "!" sale al instante, sin esperar a la cola. Se vacia lo que estaba esperando turno;
  // el comando en curso termina solo con "error: abortado".
  async parar() {
    this._emitir('parar', {});                 // quien envia por partes (archivos) debe detenerse
    if (!this.conectado) return;
    const descartados = this.cola.length;
    for (const c of this.cola) c.resolver({ ok: false, error: 'error: cancelado por PARAR', lineas: [], comando: c.texto });
    this.cola = [];
    await this._escribir('!\n');
    this._emitir('linea', { texto: '! (PARAR)' + (descartados ? ` - ${descartados} comando(s) descartados` : ''), tipo: 'parar' });
    this._emitir('ocupado', { ocupado: !!this.enCurso, pendientes: 0 });
  }

  _cancelarTodo(motivo) {
    const todos = (this.enCurso ? [this.enCurso] : []).concat(this.cola);
    this.enCurso = null;
    this.cola = [];
    for (const c of todos) c.resolver({ ok: false, error: 'error: ' + motivo, lineas: [], comando: c.texto });
    this._emitir('ocupado', { ocupado: false, pendientes: 0 });
  }
}

function esperar(ms) {
  return new Promise((r) => setTimeout(r, ms));
}
