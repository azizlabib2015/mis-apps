// Perfil de cada persona: nombre + PIN. Los favoritos se guardan en su perfil (D1) y se sincronizan solos.
import { useSyncExternalStore } from 'react';
import { exportFavs, importFavs, onFavsChange, setFavGuard } from './favs';

export type User = { id: string; name: string; avatar: string | null; createdAt: number };
type Session = { token: string; user: User } | null;
const KEY = 'gv.session';
let session: Session = (() => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } })();
const subs = new Set<() => void>();
setFavGuard(() => !!session);
const emit = () => subs.forEach((f) => f());
function setSession(s: Session) { session = s; try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* */ } emit(); }

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const r = await fetch(path, { method, headers: { 'Content-Type': 'application/json', ...(session ? { Authorization: `Bearer ${session.token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { if (r.status === 401 && path === '/api/me') setSession(null); throw new Error(j.error || `Error ${r.status}`); }
  return j as T;
}

// ---- sincronización: cada cambio de favoritos se sube al perfil (agrupado) ----
if (!session) { try { if (localStorage.getItem('gv.favPlayers') || localStorage.getItem('gv.favTeams')) importFavs(null); } catch { /* */ } }
let applying = false; let timer: ReturnType<typeof setTimeout> | null = null;
onFavsChange(() => {
  if (!session || applying) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { call('/api/me', 'PUT', { data: exportFavs() }).catch(() => {}); }, 800);
});
function apply(data: unknown) { applying = true; try { importFavs((data as Parameters<typeof importFavs>[0]) || null); } finally { applying = false; } }

type AuthResp = { token: string; user: User; data: unknown };
export async function register(name: string, pin: string, avatar: string) {
  const r = await call<AuthResp>('/api/auth/register', 'POST', { name, pin, avatar, data: exportFavs() }); // se lleva los favoritos que ya tenía en este navegador
  setSession({ token: r.token, user: r.user });
}
export async function login(name: string, pin: string) {
  const r = await call<AuthResp>('/api/auth/login', 'POST', { name, pin });
  setSession({ token: r.token, user: r.user });
  apply(r.data);
}
export async function logout() {
  await call('/api/auth/logout', 'POST').catch(() => {});
  setSession(null);
  apply(null); // el siguiente que use este navegador empieza sin los favoritos de otro
}
export async function updateProfile(p: { avatar?: string; pin?: string }) {
  await call('/api/me', 'PUT', p);
  if (session && p.avatar) setSession({ ...session, user: { ...session.user, avatar: p.avatar } });
}
/** Al abrir la app: comprueba la sesión y trae los favoritos del perfil. */
export async function refreshSession() {
  if (!session) return;
  try { const r = await call<{ user: User; data: unknown }>('/api/me'); setSession({ token: session.token, user: r.user }); apply(r.data); } catch { /* sin conexión: se sigue con lo local */ }
}
export const useUser = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => session?.user ?? null, () => null);
export const authHeader = (): Record<string, string> => (session ? { Authorization: `Bearer ${session.token}` } : {});
