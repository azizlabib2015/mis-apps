#!/bin/bash
# Doble clic para ver Onda Player en el navegador de la tele (por ejemplo una Hisense con VIDAA).
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"

pause() { echo ""; read -n 1 -s -r -p "Pulsa una tecla para cerrar..."; }

if ! command -v node >/dev/null 2>&1; then
  echo "Falta Node.js. Instálalo desde https://nodejs.org y vuelve a intentarlo."; pause; exit 1
fi
if [ ! -d node_modules ] || [ package.json -nt node_modules/.package-lock.json ]; then
  echo "Instalando lo necesario (1-2 minutos)..."
  npm install || { echo "La instalación falló."; pause; exit 1; }
fi

echo "Preparando la versión para la tele (alrededor de un minuto)..."
if ! npx expo export --platform web --output-dir tv/dist >/tmp/onda-tv-build.log 2>&1; then
  echo "No se pudo preparar la app. Últimas líneas del error:"
  tail -15 /tmp/onda-tv-build.log
  pause; exit 1
fi

node tv/server.mjs
pause
