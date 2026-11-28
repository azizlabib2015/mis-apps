# Onda Player

Reproductor IPTV para Android e iOS hecho con Expo (React Native). No incluye canales:
el usuario añade su propia lista (enlace M3U o acceso Xtream Codes).

## Qué trae
- Lista de prueba con vídeos libres para ver la app funcionando
- Añadir listas por enlace M3U o Xtream Codes (se guardan en el móvil)
- Canales con logos, categorías y buscador
- Favoritos
- Reproductor con pantalla completa, imagen en imagen y botones anterior/siguiente

## Probarla en tu móvil
1. Instala Node.js (https://nodejs.org) en un ordenador.
2. Descomprime el proyecto y, dentro de la carpeta, ejecuta `npm install`.
3. Ejecuta `npx expo start`.
4. Instala la app Expo Go en el móvil y escanea el código QR.

## Crear el instalable (sin Mac)
- APK de Android para probar: `npx eas-cli@latest build -p android --profile preview`
- Versión para las tiendas: `npx eas-cli@latest build -p all --profile production`
- Enviar a las tiendas: `npx eas-cli@latest submit`

Necesitas una cuenta gratuita en expo.dev y las cuentas de desarrollador de Google y Apple.

## Antes de publicar
- Cambia el nombre y los identificadores (`com.ondaplayer.app`) en `app.json`.
- Sustituye los iconos de la carpeta `assets`.
- Los colores están en `src/theme.ts`.

## Pruebas automáticas
- `npm test` lo ejecuta todo: comprobación de tipos, pruebas de la lógica y recorrido completo de la app.
- `npm run test:unit`: 21 pruebas rápidas de la lectura de listas M3U, países, temas y proveedor Xtream.
- `npm run test:e2e`: abre la app en Google Chrome y la maneja como un usuario contra un proveedor
  simulado (23 comprobaciones). No se conecta a ningún servidor real.

Las pruebas no cubren la reproducción real de vídeo ni el comportamiento nativo en iPhone o Android.
En el Mac basta con hacer doble clic en `Probar la app.command`.

## Verla en una tele (navegador)
Para teles donde no se pueden instalar apps propias (por ejemplo Hisense con VIDAA):
1. En el Mac, doble clic en `Onda en la tele.command` (compila la versión web y arranca un servidor local).
2. En la tele, abre el navegador y escribe la dirección que aparece en la ventana.

El Mac tiene que estar encendido y en la misma wifi mientras se ve la tele. El servidor (`tv/server.mjs`)
sirve la app y reenvía las peticiones que el proveedor rechaza cuando llegan desde un navegador.

## Compilar para Android
- `Compilar para Android.command` (doble clic en el Mac) genera un APK de prueba en la nube de Expo
  y da un enlace para instalarlo en un móvil Android. No hace falta Android Studio.
- Para la versión de Google Play: `npx eas-cli@latest build -p android --profile production` (genera el AAB).

## Versión web en Cloudflare
Vive en el monorepo `mis-apps` y se publica sola con `git push` a `main` (ver el README de la raíz).
- `npm run build` genera la web en `dist/` y `worker/index.js` la sirve junto con la pasarela `/proxy/...`.
- Limitaciones de la versión web: los proveedores que usan una IP en vez de un dominio no funcionan desde Cloudflare
  (sí en la app instalada), y las películas `.mkv` dependen de lo que admita el navegador.
- Nunca pongas listas ni contraseñas de proveedores en el código: el repositorio es público.
