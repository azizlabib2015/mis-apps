#!/bin/bash
# Doble clic para generar el instalable de Android (APK) en la nube de Expo.
# No hace falta Android Studio. Tarda entre 10 y 25 minutos.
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

if ! npx --yes eas-cli@latest whoami >/dev/null 2>&1; then
  echo ""
  echo "Inicia sesión con tu cuenta de Expo (la misma de Expo Go)."
  echo "Al escribir la contraseña no se ve nada en pantalla: es normal."
  npx --yes eas-cli@latest login || { pause; exit 1; }
fi

echo ""
echo "Durante el proceso te hará un par de preguntas. Responde así:"
echo "  - ¿Crear el proyecto en Expo?            ->  Y  (sí)"
echo "  - ¿Generar una clave nueva (Keystore)?   ->  Y  (sí)"
echo ""
npx --yes eas-cli@latest build -p android --profile preview
STATUS=$?
echo ""
if [ $STATUS -eq 0 ]; then
  echo "Hecho. Abre el enlace (o escanea el código QR) desde un móvil Android para instalar la app."
  echo "Si el móvil avisa de 'origen desconocido', acepta instalar igualmente."
else
  echo "La compilación ha fallado. Haz una captura de las últimas líneas y envíasela a Claude."
fi
pause
