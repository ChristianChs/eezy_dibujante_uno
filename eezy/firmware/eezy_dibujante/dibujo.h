// dibujo.h - Trazos, texto, demo y patron de calibracion.
// Coordenadas de PAPEL (mm): origen en el centro del papel, px a la derecha, py hacia arriba,
// mirando desde arriba con el robot abajo (igual que trazos.a_mundo de Webots).
#pragma once

namespace dib {

bool subir();                          // levanta el lapiz (Z_ARRIBA) en el sitio
bool irHome();                         // sube y va al HOME de trabajo
bool texto(const char *s);             // TXT: max TXT_MAX_LETRAS, centrado, alto ALTO_TEXTO, cabe en ANCHO_MAX
bool demo();                           // DEMO: HOLA + circulo + onda (trazos.demo al doble, ~84 x 84 mm)
bool test();                           // TEST: cuadrado 40 mm + circulo d30 + cruz (para medir)

}  // namespace dib
