// vista.js - Vista 2D desde arriba: zona alcanzable, papel, vista previa, trazo dibujado y punta.
// Orientacion igual que los PNG de test/: el robot abajo, X del mundo hacia arriba, -Y a la derecha.
import * as C from './config.js';
import { alcanzable } from './kin.js';

const COLORES = {
  fondo: '#f6f7f9',
  papel: '#ffffff',
  papelBorde: '#b7bcc5',
  rejilla: 'rgba(0, 0, 0, 0.05)',
  previa: '#1f6feb',
  previaViaje: 'rgba(31, 111, 235, 0.25)',
  real: '#1d2129',
  sim: '#8250df',
  fuera: '#d1242f',
  punta: '#d1242f',
  brazo: '#8c959f',
  texto: '#5f6673',
};

// Mundo donde se calcula la zona alcanzable (mm)
const MUNDO = { xMin: -20, xMax: 260, yMin: -170, yMax: 170 };
const RES_ZONA = 1;          // mm por pixel de la imagen de la zona alcanzable

export class Vista {
  constructor(canvas, lectura) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.lectura = lectura;         // elemento donde se muestran las coordenadas del raton
    this.papel = { ancho: 210, alto: 148 };
    this.previa = null;             // {movs, fuera}
    this.trazo = [];                // segmentos [{a, b, sim}] con lapiz abajo
    this.ultimo = null;             // ultimo punto recibido {x, y, z, sim}
    this.punta = null;              // {x, y, z}
    this.alClic = null;             // callback(x, y) en mundo
    this.centro = null;             // punto del mundo en el centro de la vista {x, y}
    this.esc = 0;                   // pixeles por mm
    this._zona = this._calcularZona();

    // Rueda: zoom alrededor del raton. Arrastrar: desplazar. Doble clic: volver a ver el papel.
    let arrastre = null;
    canvas.addEventListener('pointerdown', (e) => {
      arrastre = { u: e.clientX, v: e.clientY, centro: { ...this.centro }, movido: false };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      const { x, y } = this._aMundo(e);
      const ok = alcanzable(x, y, C.Z_ABAJO);
      this.lectura.textContent = `X ${x.toFixed(1)}  Y ${y.toFixed(1)}` + (ok ? '' : '  (fuera de alcance)');
      if (!arrastre) return;
      const du = e.clientX - arrastre.u, dv = e.clientY - arrastre.v;
      if (Math.hypot(du, dv) > 4) { arrastre.movido = true; canvas.classList.add('arrastrando'); }
      if (arrastre.movido) {
        this.centro = { x: arrastre.centro.x - dv / this.esc, y: arrastre.centro.y + du / this.esc };
        this.dibujar();
      }
    });
    canvas.addEventListener('pointerup', (e) => {
      const fueClic = arrastre && !arrastre.movido;
      arrastre = null;
      canvas.classList.remove('arrastrando');
      if (fueClic && this.alClic) { const { x, y } = this._aMundo(e); this.alClic(x, y); }
    });
    canvas.addEventListener('pointerleave', () => { this.lectura.textContent = ''; });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const antes = this._aMundo(e);
      this.esc = Math.max(0.5, Math.min(40, this.esc * Math.exp(-e.deltaY * 0.0015)));
      const despues = this._aMundo(e);            // mantener fijo el punto bajo el raton
      this.centro = { x: this.centro.x + antes.x - despues.x, y: this.centro.y + antes.y - despues.y };
      this.dibujar();
    }, { passive: false });
    canvas.addEventListener('dblclick', () => this.verPapel());
    new ResizeObserver(() => this._ajustar()).observe(canvas);
    this._ajustar();
  }

  // Zona alcanzable con el lapiz abajo, como imagen de 1 px = RES_ZONA mm (se escala al dibujar)
  _calcularZona() {
    const an = Math.round((MUNDO.yMax - MUNDO.yMin) / RES_ZONA), al = Math.round((MUNDO.xMax - MUNDO.xMin) / RES_ZONA);
    const img = new ImageData(an, al);
    for (let j = 0; j < al; j++) {
      const x = MUNDO.xMax - (j + 0.5) * RES_ZONA;
      for (let i = 0; i < an; i++) {
        const y = MUNDO.yMax - (i + 0.5) * RES_ZONA;
        if (alcanzable(x, y, C.Z_ABAJO)) {
          const k = 4 * (j * an + i);
          img.data[k] = 31; img.data[k + 1] = 111; img.data[k + 2] = 235; img.data[k + 3] = 30;
        }
      }
    }
    const lienzo = document.createElement('canvas');
    lienzo.width = an; lienzo.height = al;
    lienzo.getContext('2d').putImageData(img, 0, 0);
    return lienzo;
  }

  // Encuadre inicial: el papel con un margen
  verPapel() {
    const m = 15;
    this.centro = { x: C.PAPEL_X, y: C.PAPEL_Y };
    this.esc = Math.min(this.ancho / (this.papel.ancho + 2 * m), this.alto / (this.papel.alto + 2 * m));
    this.dibujar();
  }

  _ajustar() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(r.width * dpr);
    this.canvas.height = Math.round(r.height * dpr);
    this.ancho = r.width; this.alto = r.height;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!this.centro) this.verPapel(); else this.dibujar();
  }

  // mundo -> pantalla (X del mundo hacia arriba, Y hacia la izquierda)
  _p(x, y) { return [this.ancho / 2 - (y - this.centro.y) * this.esc, this.alto / 2 - (x - this.centro.x) * this.esc]; }
  _aMundo(e) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: this.centro.x - (e.clientY - r.top - this.alto / 2) / this.esc,
      y: this.centro.y - (e.clientX - r.left - this.ancho / 2) / this.esc,
    };
  }

  setPapel(ancho, alto) { this.papel = { ancho, alto }; if (this.ancho) this.verPapel(); }
  setPrevia(previa) { this.previa = previa; this.dibujar(); }
  borrarTrazo() { this.trazo = []; this.ultimo = null; this.dibujar(); }

  // Punto de la punta (de "@" con la cinematica directa, o de "P" en simulacion)
  agregarPunto(x, y, z, sim) {
    const p = { x, y, z, sim };
    if (this.ultimo && this.ultimo.sim === sim && p.z <= C.Z_TRAZO && this.ultimo.z <= C.Z_TRAZO) {
      this.trazo.push({ a: this.ultimo, b: p, sim });
    }
    this.ultimo = p;
    this.punta = p;
    this._pedirDibujo();
  }
  setPunta(x, y, z) {
    this.punta = { x, y, z };
    this.ultimo = { x, y, z, sim: false };
    this._pedirDibujo();
  }

  _pedirDibujo() {
    if (this._pendiente) return;
    this._pendiente = requestAnimationFrame(() => { this._pendiente = null; this.dibujar(); });
  }

  dibujar() {
    const ctx = this.ctx, e = this.esc;
    if (!e) return;
    ctx.fillStyle = COLORES.fondo;
    ctx.fillRect(0, 0, this.ancho, this.alto);

    // papel (centrado en PAPEL_X/Y, apaisado: el ancho va a lo largo de Y)
    {
      const { ancho, alto } = this.papel;
      const [u, v] = this._p(C.PAPEL_X + alto / 2, C.PAPEL_Y + ancho / 2);
      ctx.fillStyle = COLORES.papel;
      ctx.fillRect(u, v, ancho * e, alto * e);
      ctx.strokeStyle = COLORES.papelBorde;
      ctx.lineWidth = 1;
      ctx.strokeRect(u, v, ancho * e, alto * e);
      // rejilla de 10 mm sobre el papel
      ctx.strokeStyle = COLORES.rejilla;
      ctx.beginPath();
      for (let d = -Math.floor(ancho / 20) * 10; d <= ancho / 2; d += 10) {
        const [a, b] = this._p(C.PAPEL_X - alto / 2, C.PAPEL_Y + d), [c, f] = this._p(C.PAPEL_X + alto / 2, C.PAPEL_Y + d);
        ctx.moveTo(a, b); ctx.lineTo(c, f);
      }
      for (let d = -Math.floor(alto / 20) * 10; d <= alto / 2; d += 10) {
        const [a, b] = this._p(C.PAPEL_X + d, C.PAPEL_Y - ancho / 2), [c, f] = this._p(C.PAPEL_X + d, C.PAPEL_Y + ancho / 2);
        ctx.moveTo(a, b); ctx.lineTo(c, f);
      }
      ctx.stroke();
    }

    // zona alcanzable (imagen precalculada, encima del papel y del fondo)
    {
      const [u, v] = this._p(MUNDO.xMax, MUNDO.yMax);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this._zona, u, v, (MUNDO.yMax - MUNDO.yMin) * e, (MUNDO.xMax - MUNDO.xMin) * e);
    }

    // base del robot
    {
      const [u, v] = this._p(0, 0);
      ctx.fillStyle = '#d0d4da';
      ctx.beginPath(); ctx.arc(u, v, 30 * e, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = COLORES.texto;
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('base', u, v + 4);
    }

    // vista previa: viajes tenues, trazos fuertes, punto fuera de alcance en rojo
    if (this.previa) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const tipo of ['viaje', 'dibujo']) {
        ctx.strokeStyle = tipo === 'dibujo' ? COLORES.previa : COLORES.previaViaje;
        ctx.lineWidth = tipo === 'dibujo' ? 1.6 : 1;
        ctx.setLineDash(tipo === 'dibujo' ? [] : [4, 4]);
        ctx.beginPath();
        for (const m of this.previa.movs) {
          if (!m.a || (tipo === 'dibujo') !== (m.tipo === 'dibujo')) continue;
          if (tipo === 'viaje' && Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y) < 0.01) continue;
          ctx.moveTo(...this._p(m.a.x, m.a.y)); ctx.lineTo(...this._p(m.b.x, m.b.y));
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
      if (this.previa.fuera) {
        const [u, v] = this._p(this.previa.fuera.x, this.previa.fuera.y);
        ctx.strokeStyle = COLORES.fuera; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(u, v, 7, 0, 2 * Math.PI); ctx.stroke();
      }
    }

    // trazo dibujado (lo que el Arduino cree que dibujo)
    ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    for (const sim of [false, true]) {
      ctx.strokeStyle = sim ? COLORES.sim : COLORES.real;
      ctx.beginPath();
      for (const t of this.trazo) {
        if (t.sim !== sim) continue;
        ctx.moveTo(...this._p(t.a.x, t.a.y)); ctx.lineTo(...this._p(t.b.x, t.b.y));
      }
      ctx.stroke();
    }

    // brazo (linea base -> punta) y punta: llena si el lapiz toca el papel
    if (this.punta) {
      const [u0, v0] = this._p(0, 0), [u, v] = this._p(this.punta.x, this.punta.y);
      ctx.strokeStyle = COLORES.brazo; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(u0, v0); ctx.lineTo(u, v); ctx.stroke();
      const abajo = this.punta.z <= C.Z_TRAZO;
      ctx.strokeStyle = COLORES.punta; ctx.fillStyle = COLORES.punta; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(u, v, abajo ? 4 : 6, 0, 2 * Math.PI);
      abajo ? ctx.fill() : ctx.stroke();
    }

    // escala
    ctx.fillStyle = COLORES.texto; ctx.strokeStyle = COLORES.texto; ctx.lineWidth = 1;
    ctx.textAlign = 'left'; ctx.font = '11px system-ui, sans-serif';
    ctx.beginPath(); ctx.moveTo(10, this.alto - 12); ctx.lineTo(10 + 50 * e, this.alto - 12); ctx.stroke();
    ctx.fillText('50 mm', 12, this.alto - 16);
  }
}
