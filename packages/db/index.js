// Esquema y utilidades compartidas de la base de datos D1 "plataforma".
// Las tablas se crean solas la primera vez (no hace falta lanzar migraciones a mano).
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS apps (
     id TEXT PRIMARY KEY, name TEXT NOT NULL, url TEXT, description TEXT,
     enabled INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS events (
     id INTEGER PRIMARY KEY AUTOINCREMENT, app TEXT NOT NULL, type TEXT NOT NULL,
     path TEXT, label TEXT, visitor TEXT, country TEXT, device TEXT, ts INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_events_ts ON events(ts)`,
  `CREATE INDEX IF NOT EXISTS idx_events_app_ts ON events(app, ts)`,
  // GoalVision: un partido terminado por fila, con su árbitro, para calcular estadísticas de árbitros
  `CREATE TABLE IF NOT EXISTS ref_matches (
     id TEXT PRIMARY KEY, league INTEGER, date TEXT, referee TEXT, ref_key TEXT, ref_id INTEGER,
     home TEXT, away TEXT, hg INTEGER, ag INTEGER, yh INTEGER, ya INTEGER, rh INTEGER, ra INTEGER,
     fh INTEGER, fa INTEGER, ch INTEGER, ca INTEGER, pens INTEGER)`,
  `CREATE INDEX IF NOT EXISTS idx_ref_id ON ref_matches(ref_id, date)`,
  `CREATE INDEX IF NOT EXISTS idx_ref_key ON ref_matches(ref_key, date)`,
  `CREATE INDEX IF NOT EXISTS idx_ref_league ON ref_matches(league)`,
  // Perfiles de usuario (nombre + PIN) y sus sesiones; "data" guarda favoritos y preferencias en JSON
  `CREATE TABLE IF NOT EXISTS users (
     id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, pin_hash TEXT NOT NULL, salt TEXT NOT NULL,
     avatar TEXT, data TEXT, fails INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL, last_seen INTEGER)`,
  `CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
];

export const DEFAULT_APPS = [
  { id: 'goalvision', name: 'GoalVision', description: 'Estadísticas y probabilidades de fútbol · 55 ligas' },
  { id: 'poster-xerez', name: 'Póster Studio Azulino', description: 'Pósters de partido de Rubén Cabeza · Xerez DFC' },
  { id: 'onda-player', name: 'Onda Player', description: 'Reproductor de listas IPTV (M3U y Xtream) · versión web' },
  { id: 'vuelabarato', name: 'VuelaBarato', description: 'Vuelos baratos con IA, Sorpréndeme y Ruta Pilla' },
  { id: 'jornada-lab', name: 'Jornada de laboratorio', description: 'Planifica los análisis del día y aprovecha las esperas de los equipos' },
];

let ready = null;
/** Crea tablas y apps por defecto una vez por instancia del Worker. */
export function ensureSchema(db) {
  if (!ready) {
    ready = (async () => {
      await db.batch(SCHEMA.map((q) => db.prepare(q)));
      await runMigrations(db);
      await db.batch(DEFAULT_APPS.map((a) => db.prepare('INSERT OR IGNORE INTO apps (id, name, description, enabled, created_at) VALUES (?, ?, ?, 1, ?)').bind(a.id, a.name, a.description, Date.now())));
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

// Migraciones de datos de un solo uso (cada una se ejecuta una vez en toda la vida de la base)
const MIGRATIONS = [
  // Las tarjetas de partidos de La Preferente se leían mal antes del 28/11/2026: se borran para volver a leerlas
  ['2026-11-28-lp-tarjetas', "DELETE FROM ref_matches WHERE id LIKE 'lp_%'"],
];
async function runMigrations(db) {
  await db.prepare('CREATE TABLE IF NOT EXISTS migrations (id TEXT PRIMARY KEY, ts INTEGER)').run();
  for (const [id, sql] of MIGRATIONS) {
    const r = await db.prepare('INSERT OR IGNORE INTO migrations (id, ts) VALUES (?, ?)').bind(id, Date.now()).run();
    if (r.meta?.changes) await db.prepare(sql).run();
  }
}

const clip = (v, n) => (v == null ? null : String(v).slice(0, n));

/** Guarda un evento de uso. */
export async function trackEvent(db, request, body) {
  await ensureSchema(db);
  const ev = typeof body === 'object' && body ? body : {};
  await db.prepare('INSERT INTO events (app, type, path, label, visitor, country, device, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(clip(ev.app, 40) || 'desconocida', clip(ev.type, 20) || 'view', clip(ev.path, 200), clip(ev.label, 200), clip(ev.visitor, 40),
      request.cf?.country || null, clip(ev.device, 20), Date.now())
    .run();
}

/** ¿Está la app activada en el admin? (con caché de 60 s para no leer D1 en cada visita) */
const flags = new Map();
export async function appEnabled(db, id) {
  const hit = flags.get(id);
  if (hit && hit.exp > Date.now()) return hit.on;
  await ensureSchema(db);
  const row = await db.prepare('SELECT enabled FROM apps WHERE id = ?').bind(id).first();
  const on = !row || row.enabled === 1;
  flags.set(id, { on, exp: Date.now() + 60_000 });
  return on;
}
