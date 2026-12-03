// comandos.h - Interprete de comandos por serie (estilo G-code).
#pragma once

namespace cmd {
void iniciar();      // serie, motores, pinza, mensaje de bienvenida
void atender();      // llamar en loop(): lee lineas y las ejecuta
}
