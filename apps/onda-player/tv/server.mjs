// Servidor local de Onda Player para verla en el navegador de una tele (p. ej. Hisense VIDAA).
//
//   1. npx expo export --platform web --output-dir tv/dist
//   2. node tv/server.mjs
//   3. En la tele, abre el navegador y escribe la dirección que aparece en pantalla.
//
// Hace dos cosas: sirve la app, y reenvía (/proxy) las peticiones al proveedor que este
// rechaza cuando llegan desde un navegador. Solo es accesible desde tu red local.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';

const DIST = path.join(import.meta.dirname, 'dist');
const PORT = Number(process.env.PORT) || 8090;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon', '.svg': 'image/svg+xml' };
const PASS = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified'];

async function proxy(req, res, target) {
  let url;
  try {
    url = new URL(target);
    if (!/^https?:$/.test(url.protocol)) throw new Error();
  } catch {
    res.writeHead(400).end('Dirección no válida');
    return;
  }
  const abort = new AbortController();
  res.on('close', () => abort.abort());
  try {
    const headers = { 'user-agent': 'OndaPlayer/1.0' };
    if (req.headers.range) headers.range = req.headers.range;
    const upstream = await fetch(url, { headers, signal: abort.signal, redirect: 'follow' });
    const out = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
    for (const name of PASS) {
      const value = upstream.headers.get(name);
      if (value) out[name] = value;
    }
    res.writeHead(upstream.status, out);
    if (upstream.body) Readable.fromWeb(upstream.body).on('error', () => res.destroy()).pipe(res);
    else res.end();
  } catch (e) {
    if (!res.headersSent) res.writeHead(502, { 'access-control-allow-origin': '*' });
    res.end(`No se pudo conectar: ${e?.message ?? e}`);
  }
}

const server = http.createServer((req, res) => {
  const { pathname, search } = new URL(req.url, 'http://local');
  // /proxy/http/servidor:8080/ruta?consulta  →  http://servidor:8080/ruta?consulta
  const match = pathname.match(/^\/proxy\/(https?)\/([^/]+)(\/.*)?$/);
  if (match) return proxy(req, res, `${match[1]}://${match[2]}${match[3] ?? '/'}${search}`);
  let file = path.join(DIST, decodeURIComponent(pathname));
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('Falta compilar la app. Ejecuta antes:\n  npx expo export --platform web --output-dir tv/dist');
  process.exit(1);
}
server.listen(PORT, '0.0.0.0', () => {
  const addresses = Object.values(os.networkInterfaces())
    .flat()
    .filter((n) => n && n.family === 'IPv4' && !n.internal)
    .map((n) => `http://${n.address}:${PORT}`);
  console.log('\nOnda Player está lista para la tele.\n');
  console.log('En la tele, abre el navegador y escribe esta dirección:\n');
  for (const a of addresses) console.log(`    ${a}`);
  console.log('\nLa tele y este ordenador deben estar en la misma wifi.');
  console.log('Deja esta ventana abierta mientras ves la tele. Para parar: Ctrl+C.\n');
});
