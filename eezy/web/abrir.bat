@echo off
rem Abre la interfaz web del EEZYbotARM en Chrome (Web Serial solo funciona en localhost o HTTPS).
cd /d "%~dp0"
start "" chrome "http://localhost:8000"
echo Servidor en http://localhost:8000  -  cierra esta ventana para apagarlo.
python -m http.server 8000 --bind 127.0.0.1
