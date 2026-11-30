// Genera public/airports.json a partir del CSV gratuito de OurAirports.
// Uso: node scripts/build-airports.mjs ruta/a/airports.csv
// Descarga: https://davidmegginson.github.io/ourairports-data/airports.csv
// Solo aeropuertos comerciales: large/medium con vuelos regulares y código IATA de 3 letras.
import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2];
if (!src) { console.error('Uso: node scripts/build-airports.mjs airports.csv'); process.exit(1); }

function parseCsv(text) {
  const rows = []; let row = []; let cur = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (c !== '\r') cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

const [head, ...rows] = parseCsv(readFileSync(src, 'utf8'));
const col = Object.fromEntries(head.map((h, i) => [h, i]));
const out = [];
for (const r of rows) {
  const type = r[col.type];
  const iata = (r[col.iata_code] || '').trim().toUpperCase();
  if (!['large_airport', 'medium_airport'].includes(type)) continue;
  if (r[col.scheduled_service] !== 'yes' || !/^[A-Z]{3}$/.test(iata)) continue;
  const lat = Number(r[col.latitude_deg]); const lon = Number(r[col.longitude_deg]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
  // [IATA, nombre, ciudad, país ISO, lat, lon, 1 = grande]
  out.push([iata, r[col.name], r[col.municipality] || '', r[col.iso_country], +lat.toFixed(4), +lon.toFixed(4), type === 'large_airport' ? 1 : 0]);
}
out.sort((a, b) => a[0].localeCompare(b[0]));
writeFileSync(new URL('../public/airports.json', import.meta.url), JSON.stringify(out));
console.log(`airports.json: ${out.length} aeropuertos`);
