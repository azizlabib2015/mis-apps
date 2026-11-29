// Señales tácticas rápidas para la lista de Partidos: «XI confirmado» (próxima hora) y «Alerta árbitro» (árbitro tarjetero).
// Se calculan en segundo plano con pocas peticiones y se guardan en caché para no repetirlas.
import { useEffect, useState } from 'react';
import { api, type Fixture } from '../api';
import { refereeStats } from './extra';

export const XI_WINDOW_MIN = 75;          // minutos antes del inicio en los que miramos el once
export const REF_MIN_MATCHES = 5;         // partidos mínimos del árbitro para fiarnos de su media
export const REF_ABOVE_LEAGUE = 1.15;     // alerta si saca ≥15% más amarillas que la media de su liga
export const REF_ABS_YELLOW = 5;          // …o ≥5 amarillas por partido si no hay media de liga

export type RefAlert = { name: string; yellow: number; league: number | null; n: number };
type XiEntry = { ok: boolean; at: number };

const xiCache = new Map<string, XiEntry>();
const refCache = new Map<string, Promise<RefAlert | null>>();

/** ¿Entra en la ventana del XI? Empieza en los próximos 75' o está en juego. */
export const inXiWindow = (f: Fixture, now = Date.now()) => {
  if (f.status.finished) return false;
  if (f.status.live) return true;
  const left = Date.parse(f.date) - now;
  return left <= XI_WINDOW_MIN * 60000 && left > -15 * 60000;
};

const refKey = (f: Fixture) => { const r = f.refereeInfo || (f.referee ? { name: f.referee, id: null } : null); return r ? `${r.id ?? ''}|${r.name}` : ''; };

async function loadRef(f: Fixture): Promise<RefAlert | null> {
  const r = f.refereeInfo || (f.referee ? { name: f.referee, id: null } : null);
  if (!r) return null;
  const league = f.fm?.leagueId ?? (f.lp?.compId ? 700000 + f.lp.compId : null);
  const s = await refereeStats(r, league).catch(() => null);
  if (!s || s.n < REF_MIN_MATCHES || s.yellow == null) return null;
  return { name: r.name, yellow: s.yellow, league: s.league && s.league.n >= 30 ? s.league.yellow ?? null : null, n: s.n };
}

/** Árbitro tarjetero: claramente por encima de su liga (o de 5 amarillas si no hay media). */
export const isRefAlert = (r: RefAlert | null | undefined) => !!r && (r.league ? r.yellow >= r.league * REF_ABOVE_LEAGUE : r.yellow >= REF_ABS_YELLOW);

/** Calcula en segundo plano el estado del XI y del árbitro para la lista de partidos del día. */
export function useMatchFlags(fixtures: Fixture[] | null) {
  const [, bump] = useState(0);
  const [refs, setRefs] = useState<Record<string, RefAlert | null>>({});

  // XI: solo partidos de la próxima hora o en juego; se vuelve a mirar cada 4' hasta que salga
  useEffect(() => {
    if (!fixtures) return;
    let alive = true;
    const run = async () => {
      const todo = fixtures.filter((f) => inXiWindow(f) && !(xiCache.get(String(f.id))?.ok) && Date.now() - (xiCache.get(String(f.id))?.at ?? 0) > 4 * 60000);
      const queue = [...todo];
      const worker = async () => {
        while (alive && queue.length) {
          const f = queue.shift()!;
          const md = await Promise.race([api.match(f.id).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 7000))]);
          const ok = (md?.lineups || []).filter((l) => l.startXI?.length >= 11).length >= 2;
          xiCache.set(String(f.id), { ok, at: Date.now() });
          if (alive) bump((x) => x + 1);
        }
      };
      await Promise.all([worker(), worker(), worker()]);
    };
    void run();
    const t = setInterval(run, 60000);
    return () => { alive = false; clearInterval(t); };
  }, [fixtures?.map((f) => f.id).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  // Árbitro: partidos sin terminar con árbitro conocido (una consulta por árbitro, en caché)
  useEffect(() => {
    if (!fixtures) return;
    let alive = true;
    const pend = fixtures.filter((f) => !f.status.finished && refKey(f));
    Promise.all(pend.map(async (f) => {
      const k = refKey(f);
      if (!refCache.has(k)) refCache.set(k, loadRef(f));
      return [String(f.id), await refCache.get(k)!] as const;
    })).then((rows) => { if (alive) setRefs(Object.fromEntries(rows)); });
    return () => { alive = false; };
  }, [fixtures?.map((f) => `${f.id}:${refKey(f)}`).join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const xi = (f: Fixture) => inXiWindow(f) && !!xiCache.get(String(f.id))?.ok;
  const ref = (f: Fixture) => refs[String(f.id)] ?? null;
  return { xi, ref, refAlert: (f: Fixture) => !f.status.finished && isRefAlert(ref(f)) };
}
