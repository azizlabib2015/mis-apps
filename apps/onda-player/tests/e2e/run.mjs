// Prueba de extremo a extremo: compila la app para navegador y la maneja como un usuario,
// contra un proveedor simulado (no se conecta a ningún servidor real).
//
//   npm run test:e2e
//
// Usa el Google Chrome instalado. Otra ruta: CHROME_PATH=/ruta/a/chrome npm run test:e2e
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(import.meta.dirname, '../..');
const DIST = path.join(ROOT, '.e2e-dist');
const PORT = 8137;
const HOST = 'http://servidor.test:8080';

// ---------- Proveedor simulado ----------
const now = Math.floor(Date.now() / 1000);
const b64 = (t) => Buffer.from(t, 'utf8').toString('base64');
const PROVIDER = {
  '': { user_info: { auth: 1, status: 'Active', exp_date: String(now + 20 * 86400), is_trial: '0', max_connections: '2', active_cons: '1', allowed_output_formats: ['m3u8', 'ts'] } },
  get_live_categories: [
    { category_id: '1', category_name: 'ES | DEPORTES' },
    { category_id: '2', category_name: 'ES | NOTICIAS' },
    { category_id: '3', category_name: 'FR | CINEMA' },
    { category_id: '4', category_name: 'XXX ADULTS' },
  ],
  get_live_streams: [
    { name: 'ES: Deportes 1 FHD', stream_id: 11, category_id: '1' },
    { name: 'ES: Deportes 2 HD', stream_id: 12, category_id: '1' },
    { name: 'ES: 24 Horas', stream_id: 13, category_id: '2' },
    { name: 'FR: Ciné+', stream_id: 14, category_id: '3' },
    { name: 'Adult 1', stream_id: 15, category_id: '4' },
  ],
  get_vod_categories: [{ category_id: '10', category_name: 'ES | ESTRENOS' }, { category_id: '11', category_name: 'UK | DRAMA' }],
  get_vod_streams: [
    { name: 'La casa del lago', stream_id: 101, category_id: '10', container_extension: 'mp4' },
    { name: 'Noche sin fin', stream_id: 102, category_id: '10', container_extension: 'mkv' },
    { name: 'The Harbour', stream_id: 103, category_id: '11', container_extension: 'mp4' },
  ],
  get_series_categories: [{ category_id: '20', category_name: 'ES | FICCIÓN' }, { category_id: '21', category_name: 'US | TV' }],
  get_series: [{ name: 'El pacto', series_id: 201, category_id: '20' }, { name: 'Night Shift', series_id: 202, category_id: '21' }],
  get_series_info: { episodes: { 1: [{ id: 301, episode_num: 1, title: 'Piloto' }, { id: 302, episode_num: 2, title: 'El trato' }], 2: [{ id: 311, episode_num: 1, title: 'Regreso' }] } },
  get_short_epg: {
    epg_listings: [
      { title: b64('Fútbol: jornada 12'), start_timestamp: now - 1800, stop_timestamp: now + 3600 },
      { title: b64('Resumen de la jornada'), start_timestamp: now + 3600, stop_timestamp: now + 5400 },
      { title: b64('Tenis: final'), start_timestamp: now + 5400, stop_timestamp: now + 9000 },
    ],
  },
};
const M3U = `#EXTM3U
#EXTINF:-1 group-title="IT | SPORT",IT: Sport Uno HD
http://m3u.test/live/1.m3u8
#EXTINF:-1 group-title="IT | NOTIZIE",IT: Notizie 24
http://m3u.test/live/2.m3u8
#EXTINF:-1 group-title="DE | FILME",Der Film
http://m3u.test/movie/u/p/3.mp4
`;

async function mockNetwork(context) {
  await context.route('**/player_api.php*', (route) => {
    const q = new URL(route.request().url()).searchParams;
    const body = q.get('username') === 'malo' ? { user_info: { auth: 0 } } : PROVIDER[q.get('action') ?? ''] ?? [];
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  });
  await context.route('**/lista.m3u', (route) =>
    route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'access-control-allow-origin': '*' }, body: M3U })
  );
  // Los vídeos son ficticios: se cortan para no esperar a la red.
  await context.route(/\.(m3u8|mp4|mkv|ts)(\?.*)?$/, (route) => route.abort());
}

// ---------- Compilar y servir ----------
if (!process.env.E2E_SKIP_BUILD) {
  console.log('Compilando la app para navegador…');
  execSync(`npx expo export --platform web --output-dir "${DIST}"`, { cwd: ROOT, stdio: 'pipe' });
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  let file = path.join(DIST, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((ok) => server.listen(PORT, ok));

const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : { channel: 'chrome' }
);

// ---------- Utilidades ----------
const results = [];
let page;
const text = (t, exact = true) => page.getByText(t, { exact });
const see = (t, exact = true) => text(t, exact).first().waitFor({ state: 'visible', timeout: 8000 });
const gone = (t, exact = true) => text(t, exact).first().waitFor({ state: 'hidden', timeout: 8000 });
const tap = (t, exact = true) => text(t, exact).first().click();
const label = (l) => page.getByLabel(l, { exact: true }).first();
const tab = (name) => page.getByText(name, { exact: true }).last().click();
const field = (placeholder) => page.getByPlaceholder(placeholder).first();

async function open(setup) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await mockNetwork(context);
  if (setup) await context.addInitScript(setup);
  page = await context.newPage();
  page.on('pageerror', (e) => results.push({ name: `Error de la app: ${e.message}`, ok: false }));
  await page.goto(`http://localhost:${PORT}/`);
  return context;
}

async function step(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  ✓ ${name}`);
  } catch (e) {
    results.push({ name, ok: false });
    console.log(`  ✗ ${name}\n      ${String(e.message).split('\n')[0]}`);
    await page.screenshot({ path: path.join(ROOT, `.e2e-fallo-${results.length}.png`) }).catch(() => {});
  }
}

const addXtream = async (user) => {
  await tap('Xtream Codes');
  await field('Ej. Mi lista').fill('Proveedor test');
  await field('http://servidor.com:8080').fill(HOST);
  await field('usuario').fill(user);
  await field('••••••').fill('clave');
  await tap('Guardar y cargar');
};
const SKIP_TUTORIAL = `localStorage.setItem('onda.prefs', JSON.stringify({ onboarded: true }));`;

// ---------- Recorrido principal ----------
console.log('\nRecorrido completo con un proveedor Xtream');
let context = await open();

await step('El tutorial aparece la primera vez y lleva a añadir la lista', async () => {
  await see('Bienvenido a Onda Player');
  for (let i = 0; i < 3; i++) await tap('Siguiente');
  await tap('Añadir mi lista');
  await see('Añadir lista');
});

await step('Se añade una lista Xtream y carga los canales', async () => {
  await addXtream('usuario');
  await see('Inicio');
  await see('DEPORTES');
  await see('NOTICIAS');
});

await step('Banderas, países y temas detectados; el contenido adulto queda oculto', async () => {
  await see('España');
  await see('Francia');
  await see('Deportes');
  await see('España · Deportes');
  if (await text('ADULTS', false).count()) throw new Error('La categoría para adultos está visible');
});

await step('El filtro por país y por tema funciona', async () => {
  await tap('Francia');
  await see('CINEMA');
  await gone('DEPORTES');
  await tap('Todos');
  await see('DEPORTES');
  await tap('Noticias');
  await gone('CINEMA');
  await see('NOTICIAS');
  await tap('Noticias');
  await see('CINEMA');
});

await step('El buscador encuentra canales y no muestra los ocultos', async () => {
  await field('Buscar entre').fill('24');
  await see('24 Horas');
  await field('Buscar entre').fill('adult');
  await see('Sin resultados');
  await field('Buscar entre').fill('');
  await see('DEPORTES');
});

await step('Una categoría abre sus canales, con el nombre limpio y la calidad', async () => {
  await tap('DEPORTES');
  await see('Deportes 1');
  await see('FHD');
  await see('2 canales', false);
});

await step('El reproductor se abre con sus controles y la guía de programación', async () => {
  await tap('Deportes 1');
  await label('Minimizar').waitFor({ state: 'visible' });
  await see('AHORA');
  await see('Fútbol: jornada 12');
  await see('Resumen de la jornada');
  await see('1 de 2');
});

await step('Se cambia de canal con los botones, con la lista y con el teclado', async () => {
  await label('Siguiente').click();
  await see('2 de 2');
  await label('Anterior').click();
  await see('1 de 2');
  await page.keyboard.press('ArrowUp');
  await see('2 de 2');
  await page.keyboard.press('ArrowLeft');
  await see('1 de 2');
});

await step('Favorito, minimizar, volver a abrir y cerrar', async () => {
  await label('Favorito').click();
  await label('Minimizar').click();
  await label('Abrir reproductor').waitFor({ state: 'visible' });
  await label('Abrir reproductor').click();
  await label('Minimizar').waitFor({ state: 'visible' });
  await page.keyboard.press('Escape');
  await label('Abrir reproductor').waitFor({ state: 'visible' });
  await label('Cerrar').click();
  await label('Abrir reproductor').waitFor({ state: 'hidden' });
});

await step('El favorito aparece en la pestaña Favoritos', async () => {
  await tab('Favoritos');
  await see('Deportes 1');
});

await step('Películas: categorías y carátulas', async () => {
  await tab('Inicio');
  await tap('Películas');
  await see('ESTRENOS');
  await tap('ESTRENOS');
  await see('La casa del lago');
  await see('Noche sin fin');
  await label('Volver').click();
});

await step('Series: ficha con temporadas y episodios', async () => {
  await tap('Series');
  await tap('FICCIÓN');
  await tap('El pacto');
  await see('2 temporadas', false);
  await see('T1 E1 · Piloto');
  await tap('Temporada 2');
  await see('T2 E1 · Regreso');
  await label('Volver').click();
});

await step('Listas muestra el estado y la caducidad de la cuenta', async () => {
  await tab('Listas');
  await see('Activa');
  await see('quedan 20 días', false);
  await see('1 de 2 en uso');
});

await step('Actualizar la lista vuelve a cargarla', async () => {
  await tap('Actualizar lista');
  await see('ahora mismo');
});

await step('Editar una lista rellena el formulario con sus datos', async () => {
  await label('Editar lista').click();
  await see('Guardar cambios');
  if ((await field('http://servidor.com:8080').inputValue()) !== HOST) throw new Error('No se rellenó el servidor');
  await tap('Cancelar');
  await see('Añadir lista');
});

await step('La versión gratuita limita a una lista y ofrece Premium', async () => {
  await tap('Enlace M3U');
  await field('https://…/lista.m3u').fill('http://m3u.test/lista.m3u');
  await tap('Guardar y cargar');
  await see('Onda Player Premium');
  await see('Un solo pago, para siempre. Sin suscripción.');
  await tap('Hazte Premium');
  await see('Las compras aún no están disponibles', false);
  await label('Cerrar').click();
});

await step('Multipantalla está bloqueada sin Premium', async () => {
  await tab('Multi');
  await see('Desbloquear con Premium');
});

await step('PIN parental: se crea, rechaza uno incorrecto y muestra lo oculto con el correcto', async () => {
  await tab('Ajustes');
  await tap('PIN parental');
  await field('••••').fill('1234');
  await tap('Aceptar');
  await see('Activado', false);
  await tap('Mostrar contenido oculto');
  await field('••••').fill('0000');
  await tap('Aceptar');
  await see('PIN incorrecto');
  await field('••••').fill('1234');
  await tap('Aceptar');
  await see('Contenido oculto visible');
  await tab('Inicio');
  await see('XXX ADULTS');
});

await step('Desactivar el filtro de adultos exige el PIN', async () => {
  await tab('Ajustes');
  await page.locator('[role="switch"], input[type="checkbox"]').first().click({ force: true });
  await see('Introduce el PIN');
  await tap('Cancelar');
});

await step('Al reabrir la app se conservan lista, PIN y favoritos, y lo oculto vuelve a ocultarse', async () => {
  await page.reload();
  await see('DEPORTES');
  if (await text('ADULTS', false).count()) throw new Error('El contenido adulto sigue visible tras reabrir');
  if (await text('Bienvenido a Onda Player').count()) throw new Error('El tutorial volvió a salir');
  await tab('Favoritos');
  await see('Deportes 1');
  await tab('Ajustes');
  await see('Activado', false);
});

await step('El tutorial se puede volver a ver desde Ajustes', async () => {
  await tab('Ajustes');
  await tap('Ver el tutorial');
  await see('Bienvenido a Onda Player');
  await tap('Saltar');
  await see('Inicio');
});
await context.close();

// ---------- Casos aparte ----------
console.log('\nErrores y listas M3U');
context = await open(SKIP_TUTORIAL);
await step('Credenciales incorrectas muestran un mensaje claro y se puede reintentar', async () => {
  await tab('Listas');
  await addXtream('malo');
  await see('Usuario o contraseña incorrectos');
  await see('Reintentar');
});
await context.close();

context = await open(SKIP_TUTORIAL);
await step('Una lista M3U se carga y se reparte entre directo y películas', async () => {
  await tab('Listas');
  await field('https://…/lista.m3u').fill('http://m3u.test/lista.m3u');
  await tap('Guardar y cargar');
  await see('SPORT');
  await see('Italia');
  await tap('Películas');
  await see('Der Film');
  await tap('Series');
  await see('Esta lista no tiene series');
});
await step('La lista de ejemplo funciona sin conexión a ningún proveedor', async () => {
  await tab('Listas');
  await tap('Lista de prueba');
  await see('Big Buck Bunny');
});
await context.close();

// ---------- Resultado ----------
await browser.close();
server.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} de ${results.length} comprobaciones correctas.`);
if (failed.length) {
  console.log('Fallos:');
  for (const f of failed) console.log(`  - ${f.name}`);
  console.log('Hay capturas de cada fallo en la carpeta del proyecto (.e2e-fallo-*.png).');
  process.exit(1);
}
