#!/bin/bash
# Doble clic para compilar la app completa (con el reproductor VLC) e instalarla
# en un iPhone conectado por cable. Necesita Xcode. La primera vez tarda 15-30 minutos.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export LANG=en_US.UTF-8
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"

pause() { echo ""; read -n 1 -s -r -p "Pulsa una tecla para cerrar..."; }

if ! command -v node >/dev/null 2>&1; then
  echo "Falta Node.js. Instálalo desde https://nodejs.org y vuelve a intentarlo."; pause; exit 1
fi
if ! xcodebuild -version >/dev/null 2>&1; then
  echo "Xcode no está listo. Ábrelo una vez, acepta la licencia y deja que instale sus componentes."
  echo "Si sigue fallando, ejecuta en el Terminal:  sudo xcode-select -s /Applications/Xcode.app"
  pause; exit 1
fi

if [ ! -d node_modules ] || [ package.json -nt node_modules/.package-lock.json ]; then
  echo "Instalando dependencias..."
  npm install || { pause; exit 1; }
fi

echo ""
echo "Antes de seguir, comprueba:"
echo "  1. El iPhone está conectado por cable, desbloqueado y has pulsado 'Confiar'."
echo "  2. En el iPhone: Ajustes > Privacidad y seguridad > Modo de desarrollador, activado."
echo "  3. En Xcode: Settings > Accounts, con tu Apple ID añadido."
echo ""
read -n 1 -s -r -p "Pulsa una tecla para empezar..."
echo ""

npx expo run:ios --device --configuration Release
STATUS=$?
echo ""
if [ $STATUS -eq 0 ]; then
  echo "Hecho. Si el iPhone dice 'Desarrollador no fiable':"
  echo "Ajustes > General > VPN y gestión de dispositivos > tu Apple ID > Confiar."
else
  echo "La compilación ha fallado. Haz una captura de las últimas líneas y envíasela a Claude."
fi
pause
