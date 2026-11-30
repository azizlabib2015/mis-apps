# VuelaBarato ✈️ (web app / PWA)

Buscador de vuelos baratos que se instala en el iPhone desde Safari (Compartir → **Añadir a pantalla de inicio**).
Coste: **0 €** (Cloudflare Workers gratis + Travelpayouts gratis + Gemini nivel gratuito).

## Qué tiene
- **Buscar**: origen por ubicación (aeropuerto más cercano con Haversine sobre OurAirports) o a mano (buscador + mapa),
  "todos los aeropuertos a menos de X km", destino concreto o **cualquier destino**, fechas exactas / ±3 días / todo el mes,
  pasajeros, solo directos y presupuesto máximo.
- **Resultados**: orden por precio, "mejor" o duración, etiqueta 🔥 Chollo, detalle con mapa y enlace a Aviasales / Google Flights.
- **Calendario de precios** (heatmap) cuando buscas una ruta concreta.
- **IA ✨**: frase → filtros (Gemini con salida JSON estructurada; sin key, intérprete local) y **Sorpréndeme 🎲** con ruleta.
- **Ruta Pilla 🧭**: aeropuertos alternativos (también de países vecinos), salir desde otro aeropuerto cercano,
  2 billetes vía hub low-cost (mínimo 4 h de margen). Tren/bus **siempre marcados como estimados**, con enlaces para comprobarlos.
- **Favoritos y alertas**: historial de precios, aviso al abrir la app si baja (y notificación si la app está instalada y lo permites).
- **Ajustes**: aeropuerto por defecto, radios, presupuesto, tema, reducir animaciones, modo demo.

## Puesta en marcha (una vez)
1. Cloudflare → Workers & Pages → Create → Import a repository → `mis-apps`
   - Root directory: `apps/vuelabarato` · Build: `npm install && npm run build` · Deploy: `npx wrangler deploy`
2. Sin nada más ya funciona **en modo demo** (precios inventados) y con el intérprete de frases local.
3. Precios reales (gratis): crea cuenta en Travelpayouts → Herramientas → API → copia el token.
   Cloudflare → Workers → `vuelabarato` → Settings → Variables and Secrets → Add → **Secret** `TRAVELPAYOUTS_TOKEN`.
4. IA (gratis): https://aistudio.google.com/apikey → Create API key (**sin activar facturación**).
   Añádela como Secret `GEMINI_API_KEY`. El modelo se cambia en `wrangler.jsonc` (`GEMINI_MODEL`).

## Desarrollo
```bash
npm install            # en la raíz de mis-apps
npm run dev -w @mis-apps/vuelabarato   # http://localhost:8790
```
Para probar con claves en local crea `apps/vuelabarato/.dev.vars` (está en .gitignore):
```
TRAVELPAYOUTS_TOKEN=...
GEMINI_API_KEY=...
```
Regenerar aeropuertos: descarga `airports.csv` de OurAirports y `npm run airports -w @mis-apps/vuelabarato -- ruta/airports.csv`.

## Notas
- Las claves nunca llegan al móvil: el Worker hace de pasarela (`/api/prices`, `/api/calendar`, `/api/ai`) con caché de 1 h,
  y solo acepta peticiones de la propia app.
- Los precios de Travelpayouts son los vistos en las últimas 48 h: el precio final se confirma en la web de reserva.
