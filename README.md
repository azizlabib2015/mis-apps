# mis-apps

Plataforma personal de apps en **Cloudflare** (gratis): cada app es un Worker, todas comparten una base de datos **D1**
y un **dashboard de admin** para gestionarlas y ver estadísticas. Se despliega sola al hacer `git push`.

```
mis-apps/
├─ apps/
│  ├─ goalvision/   → app de fútbol (React + Worker proxy con caché a ESPN y football-data.co.uk)
│  ├─ poster-xerez/ → Póster Studio Azulino: pósters de partido de Rubén Cabeza (Xerez DFC) con datos de FotMob
│  ├─ onda-player/  → reproductor IPTV (app Expo para Android/iOS) + versión web con pasarela a los proveedores
│  ├─ vuelabarato/  → buscador de vuelos baratos (PWA) con IA, Sorpréndeme y Ruta Pilla (Travelpayouts + Gemini gratis)
│  ├─ vuelabarato-ios/ → la misma app en nativo (SwiftUI) para instalar desde Xcode
│  ├─ jornada-lab/  → Jornada de laboratorio: planifica los análisis del día y aprovecha las esperas de los equipos (PWA)
│  ├─ web-novo/     → propuesta de web 3D para NOVO Apartahotel & Restaurante (Vite, se despliega en Vercel)
│  └─ admin/        → dashboard (PWA) con visitas, personas, partidos más vistos, países, horas y on/off por app
└─ packages/
   └─ db/           → esquema D1 compartido + tracking (las tablas se crean solas)
```

## Desarrollo en local

```bash
npm install
npm run dev
```
- GoalVision → http://localhost:8787
- Admin → http://localhost:8788
- Póster Studio → http://localhost:8789
- VuelaBarato → http://localhost:8790
- Jornada de laboratorio → http://localhost:8791

Los dos usan la misma D1 local (`.wrangler/state`), así que lo que haces en GoalVision aparece en el admin.

## Despliegue (Cloudflare Workers Builds)

Se configura una vez por app en **Cloudflare → Workers & Pages → Create → Import a repository → mis-apps**:

| App | Root directory | Build command | Deploy command |
|---|---|---|---|
| goalvision | `apps/goalvision` | `npm install && npm run build` | `npx wrangler deploy` |
| admin | `apps/admin` | `npm install && npm run build` | `npx wrangler deploy` |
| poster-xerez | `apps/poster-xerez` | `npm install && npm run build` | `npx wrangler deploy` |
| onda-player | `apps/onda-player` | `npm install && npm run build` | `npx wrangler deploy` |
| vuelabarato | `apps/vuelabarato` | `npm install && npm run build` | `npx wrangler deploy` |
| jornada-lab | `apps/jornada-lab` | `npm install && npm run build` | `npx wrangler deploy` |

A partir de ahí: `git push` a `main` → producción; otras ramas → URL de vista previa.

## Onda Player
App Expo con sus propias dependencias: **no es un workspace** (por eso `workspaces` lista las apps una a una).
Al añadir una app web nueva, añádela también a `workspaces` en el `package.json` de la raíz.
- Móvil: `cd apps/onda-player && npm install && npx expo start` · APK: `npx eas-cli@latest build -p android --profile preview`
- Pruebas: `npm test` dentro de `apps/onda-player`
- Versión web: el Worker sirve la app y hace de pasarela (`/proxy/...`) hacia los proveedores, que suelen ir por http.
  Solo atiende a la propia app y no guarda listas, usuarios ni vídeo. Las listas se guardan en el navegador de cada persona.

## Proteger el admin (obligatorio)

El Worker `admin` **rechaza cualquier visita que no pase por Cloudflare Access**.
Cloudflare → Workers → `admin` → Settings → Domains & Routes → `workers.dev` → **Enable Cloudflare Access**,
y en la política deja solo tu email. Opcional: pon tu email en `ADMIN_EMAILS` (wrangler.jsonc) como doble candado.

## Instalar el dashboard como app

- **Mac**: abre la URL del admin en Chrome → menú ⋮ → *Enviar, guardar y compartir* → *Instalar página como app*
  (o en Safari: Archivo → *Añadir al Dock*).
- **Móvil**: Safari → Compartir → *Añadir a pantalla de inicio*.

## Añadir una app nueva

1. Crea `apps/mi-app/` con su `wrangler.jsonc` (copia el de goalvision: mismo `d1_databases`).
2. Envía eventos con `trackEvent(env.DB, request, { app: 'mi-app', type: 'view' })` de `packages/db`.
3. Regístrala en el admin con *Nueva app* y conéctala en Cloudflare como las otras.

## Límites del plan gratuito (de sobra para uso personal y amigos)
- Workers: 100.000 peticiones/día, 10 ms de CPU por petición (por eso los cálculos pesados se hacen en el navegador).
- D1: 5 GB, 5 M lecturas y 100.000 escrituras al día.
