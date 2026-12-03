// dibujo.h - Trazos, texto, demo y patron de calibracion.
// Coordenadas de PAPEL (mm): origen en el centro del papel, px a la derecha, py hacia arriba,
// mirando desde arriba con el robot abajo (igual que trazos.a_mundo de Webots).
#pragma once

namespace dib {

bool subir();                          // levanta el lapiz (Z_ARRIBA) en el sitio
bool irHome();                         // sube y va al HOME de trabajo
bool texto(const char *s);             // TXT: centrado, alto ALTO_TEXTO, cabe en ANCHO_MAX
bool demo();                           // DEMO: HOLA + circulo + onda (igual que trazos.demo)
bool test();                           // TEST: cuadrado 40 mm + circulo d30 + cruz (para medir)

}  // namespace dib
