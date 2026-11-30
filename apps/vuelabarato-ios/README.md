# VuelaBarato · app nativa (SwiftUI)

La misma idea que la web app (`apps/vuelabarato`), pero nativa para iPhone: Swift 6, SwiftUI, iOS 18+, SwiftData,
MapKit, Swift Charts, Liquid Glass en iOS 26. **0 €**: se instala con tu Apple ID gratuito desde Xcode.

## Qué incluye (fase 1)
- Ubicación → aeropuertos más cercanos (Haversine sobre OurAirports), cambio manual con buscador y mapa.
- Búsqueda (fechas exactas, ±3 días o mes entero), resultados con chollos, transición zoom al detalle con mapa,
  calendario de precios con heatmap.
- IA ✨ (Gemini nivel gratuito, o intérprete local sin key) y **Sorpréndeme** con ruleta tragaperras + confeti.
- Ruta Pilla 🧭: aeropuertos alternativos (también de países vecinos), hubs low-cost y tren/bus estimado.
- Favoritos con historial (Swift Charts), comprobación al abrir y en segundo plano, y notificaciones locales.
- Datos de demostración (`MockFlightProvider`) para probarlo todo sin claves. Claves en el Keychain (pantalla Ajustes).

## Instalar en tu iPhone (necesitas un Mac, una vez por semana)
1. En el Mac, doble clic en **`Generar proyecto.command`** (instala XcodeGen si hace falta, descarga `airports.csv` y abre Xcode).
   Si macOS lo bloquea: clic derecho → Abrir.
2. En Xcode: target **VuelaBarato** → *Signing & Capabilities* → *Team* = tu Apple ID (Personal Team).
   Si dice que el Bundle ID está cogido, cámbialo (p. ej. `com.tunombre.vuelabarato`).
3. Conecta el iPhone por cable, elígelo arriba y pulsa ▶︎.
4. En el iPhone: *Ajustes → Privacidad y seguridad → Modo de desarrollador* → activar (reinicia).
   Luego *Ajustes → General → VPN y gestión de dispositivos* → confía en tu Apple ID.
5. Con Apple ID gratuito la app **caduca a los 7 días**: vuelve a pulsar ▶︎ en Xcode para renovarla.

## Comprobación automática
Cada cambio en esta carpeta se compila en un Mac de GitHub Actions (`.github/workflows/vuelabarato-ios.yml`).
