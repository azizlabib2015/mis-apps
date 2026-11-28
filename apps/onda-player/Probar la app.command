#!/bin/bash
# Doble clic para ejecutar todas las pruebas automáticas de Onda Player.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"

if ! command -v node >/dev/null 2>&1; then
  echo "Falta Node.js. Instálalo desde https://nodejs.org y vuelve a intentarlo."
  read -n 1 -s -r -p "Pulsa una tecla para cerrar..."; exit 1
fi
if [ ! -d node_modules ] || [ package.json -nt node_modules/.package-lock.json ]; then
  echo "Instalando herramientas de prueba (1-2 minutos)..."
  npm install || { read -n 1 -s -r -p "La instalación falló. Pulsa una tecla para cerrar..."; exit 1; }
fi

echo ""
echo "Ejecutando las pruebas (tarda 1-2 minutos)..."
echo ""
if npm test; then
  echo ""
  echo "TODO CORRECTO: la app ha pasado todas las pruebas."
else
  echo ""
  echo "ALGUNA PRUEBA HA FALLADO. Haz una captura de esta ventana y envíasela a Claude."
fi
echo ""
read -n 1 -s -r -p "Pulsa una tecla para cerrar..."
