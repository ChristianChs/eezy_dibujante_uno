// config.js - Constantes de dibujo: copia de firmware/eezy_dibujante/config.h.
// MANTENER IGUAL que config.h (test/verificar_web.py lo comprueba).

export const Z_ABAJO = 0.5;          // punta sobre el papel
export const Z_ARRIBA = 12.0;        // lapiz levantado
export const V_DIBUJO = 10.0;        // mm/s
export const V_VIAJE = 30.0;
export const V_BAJAR = 8.0;
export const SEG_MM = 1.0;           // el firmware valida y mueve en tramos de 1 mm
export const HOME_X = 150.0, HOME_Y = 0.0;
export const PAPEL_X = 150.0, PAPEL_Y = 0.0;   // centro del papel
export const ALTO_TEXTO = 25.0;
export const ANCHO_MAX = 110.0;
export const TXT_MAX_LETRAS = 5;
export const PAUSA_BAJAR_MS = 300, PAUSA_SUBIR_MS = 100;
export const PINZA_ABIERTA_US = 1800, PINZA_CERRADA_US = 1000;

// Limite de la linea de comandos del firmware (char linea[72] con el '\0')
export const LARGO_MAX_LINEA = 71;
// Lapiz "abajo" para pintar el trazo en la vista (mismo criterio que test/verificar_firmware.py)
export const Z_TRAZO = Z_ABAJO + 0.5;
