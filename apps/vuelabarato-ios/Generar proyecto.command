#!/bin/bash
# Doble clic en macOS: genera el proyecto de Xcode, descarga los aeropuertos de OurAirports y abre Xcode.
set -e
cd "$(dirname "$0")"
echo "✈️  VuelaBarato · preparando el proyecto…"
if ! command -v xcodegen >/dev/null 2>&1; then
  if ! command -v brew >/dev/null 2>&1; then
    echo "Falta Homebrew. Instálalo desde https://brew.sh y vuelve a abrir este archivo."; exit 1
  fi
  brew install xcodegen
fi
echo "⬇️  Descargando airports.csv de OurAirports…"
if curl -fsSL -o VuelaBarato/Resources/airports.csv https://davidmegginson.github.io/ourairports-data/airports.csv; then
  echo "   OK ($(wc -l < VuelaBarato/Resources/airports.csv) líneas)"
else
  echo "   No se pudo descargar: se usará airports.json (ya incluido)."
fi
xcodegen generate
open VuelaBarato.xcodeproj
echo "✅ Listo. En Xcode: elige tu iPhone arriba, Signing & Capabilities → Team = tu Apple ID, y pulsa ▶︎."
