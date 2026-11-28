#!/bin/bash
# Doble clic para instalar (la primera vez) y arrancar Onda Player.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"

if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "Falta Node.js. Se abre la página de descarga: instala la versión LTS"
  echo "y vuelve a hacer doble clic en este archivo."
  open "https://nodejs.org/es/download"
  read -n 1 -s -r -p "Pulsa una tecla para cerrar..."
  exit 1
fi

if [ ! -d node_modules ] || [ package.json -nt node_modules/.package-lock.json ]; then
  echo "Instalando o actualizando la app (tarda 1-2 minutos)..."
  npm install || { read -n 1 -s -r -p "La instalación falló. Pulsa una tecla para cerrar..."; exit 1; }
fi

WHO="$(npx expo whoami 2>&1)"
if [ $? -ne 0 ] || echo "$WHO" | grep -qi "not logged"; then
  echo ""
  echo "Inicia sesión con tu cuenta de Expo (email o usuario, y contraseña)."
  echo "Al escribir la contraseña no se ve nada en pantalla: es normal."
  npx expo login
fi

echo ""
echo "Abre la app Expo Go en tu móvil y escanea el código QR que aparece abajo."
echo "El móvil y el Mac deben estar en la misma wifi."
echo ""
npx expo start
