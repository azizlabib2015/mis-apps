// Perfiles de GoalVision: cada persona entra con su nombre y un PIN y tiene sus propios favoritos.
// Pensado para un grupo de amigos: PIN con sal y hash (SHA-256 iterado), bloqueo tras varios fallos
// y sesiones con token aleatorio. Todo cabe en los 10 ms de CPU del plan gratis.
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const rand = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const enc = new TextEncoder();
const ITER = 300;
const MAX_FAILS = 6, LOCK_MS = 15 * 60 * 1000, MAX_DATA = 60000;

async function hashPin(pin, salt) {
  let h = await crypto.subtle.digest('SHA-256', enc.encode(`${salt}:${pin}`));
  for (let i = 0; i < ITER; i++) h = await crypto.subtle.digest('SHA-256', h);
  return hex(h);
}
const cleanName = (s) => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();
const validName = (s) => /^[\p{L}\p{N} ._-]{2,24}$/u.test(s);
const validPin = (s) => /^\d{4,8}$/.test(String(s || ''));
const publicUser = (u) => ({ id: u.id, name: u.name, avatar: u.avatar || null, createdAt: u.created_at });

async function newSession(db, userId) {
  const token = rand(24);
  await db.prepare('INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)').bind(token, userId, Date.now()).run();
  return token;
}
async function userFromRequest(db, request) {
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  return db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?').bind(token).first();
}

export async function authApi(request, env, path) {
  const db = env.DB;
  if (path === 'register' && request.method === 'POST') {
    const b = await request.json().catch(() => ({}));
    const name = cleanName(b.name);
    if (!validName(name)) return json({ error: 'El nombre debe tener entre 2 y 24 letras o números.' }, 400);
    if (!validPin(b.pin)) return json({ error: 'El PIN debe tener entre 4 y 8 números.' }, 400);
    if (await db.prepare('SELECT 1 FROM users WHERE name = ?').bind(name).first()) return json({ error: 'Ese nombre ya está cogido. Prueba otro o entra con tu PIN.' }, 409);
    const salt = rand(16), id = rand(8);
    const data = typeof b.data === 'object' && b.data ? JSON.stringify(b.data).slice(0, MAX_DATA) : null;
    await db.prepare('INSERT INTO users (id, name, pin_hash, salt, avatar, data, created_at, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, name, await hashPin(b.pin, salt), salt, String(b.avatar || '').slice(0, 16) || null, data, Date.now(), Date.now()).run();
    const u = await db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
    return json({ token: await newSession(db, id), user: publicUser(u), data: data ? JSON.parse(data) : null });
  }
  if (path === 'login' && request.method === 'POST') {
    const b = await request.json().catch(() => ({}));
    const u = await db.prepare('SELECT * FROM users WHERE name = ?').bind(cleanName(b.name)).first();
    if (!u) return json({ error: 'No existe ese perfil.' }, 404);
    if (u.locked_until > Date.now()) return json({ error: 'Demasiados intentos. Espera unos minutos.' }, 429);
    if (!validPin(b.pin) || (await hashPin(b.pin, u.salt)) !== u.pin_hash) {
      const fails = u.fails + 1;
      await db.prepare('UPDATE users SET fails = ?, locked_until = ? WHERE id = ?').bind(fails >= MAX_FAILS ? 0 : fails, fails >= MAX_FAILS ? Date.now() + LOCK_MS : 0, u.id).run();
      return json({ error: 'PIN incorrecto.' }, 401);
    }
    await db.prepare('UPDATE users SET fails = 0, locked_until = 0, last_seen = ? WHERE id = ?').bind(Date.now(), u.id).run();
    return json({ token: await newSession(db, u.id), user: publicUser(u), data: u.data ? JSON.parse(u.data) : null });
  }
  const u = await userFromRequest(db, request);
  if (!u) return json({ error: 'Sesión no válida' }, 401);
  if (path === 'me' && request.method === 'GET') {
    await db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').bind(Date.now(), u.id).run();
    return json({ user: publicUser(u), data: u.data ? JSON.parse(u.data) : null });
  }
  if (path === 'me' && request.method === 'PUT') {
    const b = await request.json().catch(() => ({}));
    const sets = [], vals = [];
    if (b.data && typeof b.data === 'object') { let prev = {}; try { prev = u.data ? JSON.parse(u.data) || {} : {}; } catch { prev = {}; } const d = JSON.stringify({ ...prev, ...b.data }); /* fusiona: una versión vieja de la app no borra datos nuevos */ if (d.length > MAX_DATA) return json({ error: 'Demasiados datos' }, 413); sets.push('data = ?'); vals.push(d); }
    if (typeof b.avatar === 'string') { sets.push('avatar = ?'); vals.push(b.avatar.slice(0, 16)); }
    if (b.pin != null) { if (!validPin(b.pin)) return json({ error: 'El PIN debe tener entre 4 y 8 números.' }, 400); const salt = rand(16); sets.push('pin_hash = ?', 'salt = ?'); vals.push(await hashPin(b.pin, salt), salt); }
    if (sets.length) await db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, u.id).run();
    return json({ ok: true });
  }
  if (path === 'logout' && request.method === 'POST') {
    const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    await db.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
    return json({ ok: true });
  }
  return json({ error: 'No encontrado' }, 404);
}
