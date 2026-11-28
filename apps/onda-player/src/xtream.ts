import { request } from './net';
import type { Account, Channel, Kind, Program, Season } from './types';

export type XtreamCreds = { host: string; user: string; pass: string };

/** Error que no merece reintento por otra vía (credenciales o cuenta). */
export class AccountError extends Error {}

/** Recupera servidor, usuario y contraseña de la URL guardada de una lista Xtream. */
export function parseXtreamUrl(url: string): XtreamCreds | null {
  const m = url.match(/^(https?:\/\/[^/?#]+)\/get\.php\?(.*)$/i);
  if (!m) return null;
  const params: Record<string, string> = {};
  for (const part of m[2].split('&')) {
    const i = part.indexOf('=');
    if (i > 0) params[part.slice(0, i)] = decodeURIComponent(part.slice(i + 1));
  }
  if (!params.username || !params.password) return null;
  return { host: m[1], user: params.username, pass: params.password };
}

async function api(c: XtreamCreds, query: string, signal: AbortSignal): Promise<any> {
  const url =
    `${c.host}/player_api.php?username=${encodeURIComponent(c.user)}&password=${encodeURIComponent(c.pass)}` +
    (query ? `&${query}` : '');
  const res = await request(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`El servidor respondió ${res.status}`);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('El servidor no devolvió una respuesta válida');
  }
}

const path = (c: XtreamCreds, folder: string) =>
  `${c.host}/${folder}/${encodeURIComponent(c.user)}/${encodeURIComponent(c.pass)}`;

const ACTIONS: Record<Kind, [string, string]> = {
  live: ['get_live_categories', 'get_live_streams'],
  movie: ['get_vod_categories', 'get_vod_streams'],
  series: ['get_series_categories', 'get_series'],
};

/** Carga una sección (directo, películas o series) de un proveedor Xtream Codes. */
export async function fetchXtreamSection(c: XtreamCreds, kind: Kind, signal: AbortSignal): Promise<Channel[]> {
  let liveExt = 'm3u8';
  if (kind === 'live') {
    // El primer acceso comprueba además que la cuenta sea válida.
    const info = (await api(c, '', signal))?.user_info;
    if (!info || String(info.auth) === '0') throw new AccountError('Usuario o contraseña incorrectos');
    if (info.status && String(info.status).toLowerCase() !== 'active') {
      throw new AccountError(`La cuenta no está activa (${info.status})`);
    }
    const formats: string[] = Array.isArray(info.allowed_output_formats) ? info.allowed_output_formats : [];
    if (formats.length && !formats.includes('m3u8') && formats.includes('ts')) liveExt = 'ts';
  }

  const [catAction, listAction] = ACTIONS[kind];
  const [cats, list] = await Promise.all([
    api(c, `action=${catAction}`, signal).catch(() => []),
    api(c, `action=${listAction}`, signal),
  ]);
  if (!Array.isArray(list)) throw new Error('El servidor no devolvió el contenido');

  const catName = new Map<string, string>();
  if (Array.isArray(cats)) for (const k of cats) catName.set(String(k.category_id), String(k.category_name));
  const group = (s: any) => catName.get(String(s.category_id)) || 'Sin categoría';
  const name = (s: any) => String(s.name ?? 'Sin nombre').trim();

  const items: Channel[] = [];
  for (const s of list) {
    if (kind === 'series') {
      if (s?.series_id == null) continue;
      items.push({
        id: `s${s.series_id}`,
        name: name(s),
        url: `xtream-series:${s.series_id}`,
        logo: s.cover || undefined,
        group: group(s),
        kind,
        seriesId: String(s.series_id),
      });
    } else {
      if (s?.stream_id == null) continue;
      items.push({
        id: `${kind === 'live' ? 'x' : 'm'}${s.stream_id}`,
        name: name(s),
        url:
          kind === 'live'
            ? `${path(c, 'live')}/${s.stream_id}.${liveExt}`
            : `${path(c, 'movie')}/${s.stream_id}.${s.container_extension || 'mp4'}`,
        logo: s.stream_icon || undefined,
        group: group(s),
        kind,
        tvgId: s.epg_channel_id || undefined,
      });
    }
  }
  return items;
}

/** Temporadas y episodios de una serie de Xtream. */
export async function fetchSeriesEpisodes(c: XtreamCreds, series: Channel, signal: AbortSignal): Promise<Season[]> {
  const data = await api(c, `action=get_series_info&series_id=${encodeURIComponent(series.seriesId ?? '')}`, signal);
  const raw = data?.episodes;
  if (!raw || typeof raw !== 'object') return [];
  const seasons = new Map<number, Channel[]>();
  for (const [key, list] of Object.entries(raw)) {
    if (!Array.isArray(list)) continue;
    for (const e of list) {
      if (e?.id == null) continue;
      const season = Number(e.season ?? key) || 0;
      const num = e.episode_num != null ? `E${e.episode_num}` : '';
      const title = String(e.title ?? '').trim();
      const episode: Channel = {
        id: `e${e.id}`,
        name: [`T${season}`, num].filter(Boolean).join(' ') + (title ? ` · ${title}` : ''),
        url: `${path(c, 'series')}/${e.id}.${e.container_extension || 'mp4'}`,
        logo: e.info?.movie_image || series.logo,
        group: series.name,
        kind: 'series',
        country: series.country,
      };
      const bucket = seasons.get(season);
      if (bucket) bucket.push(episode);
      else seasons.set(season, [episode]);
    }
  }
  return [...seasons.entries()].sort((a, b) => a[0] - b[0]).map(([season, episodes]) => ({ season, episodes }));
}

/** Decodifica un texto en base64 (UTF-8), como los títulos de la guía de Xtream. */
function fromBase64(text: unknown): string {
  if (typeof text !== 'string' || !text) return '';
  try {
    const bin = atob(text);
    let escaped = '';
    for (let i = 0; i < bin.length; i++) escaped += '%' + bin.charCodeAt(i).toString(16).padStart(2, '0');
    return decodeURIComponent(escaped).trim();
  } catch {
    return '';
  }
}

/** Programación próxima de un canal en directo (guía EPG de Xtream). */
export async function fetchShortEpg(c: XtreamCreds, streamId: string, limit: number, signal: AbortSignal): Promise<Program[]> {
  const data = await api(c, `action=get_short_epg&stream_id=${encodeURIComponent(streamId)}&limit=${limit}`, signal);
  const list = Array.isArray(data?.epg_listings) ? data.epg_listings : [];
  const now = Date.now();
  const programs: Program[] = [];
  for (const e of list) {
    const start = Number(e.start_timestamp) * 1000;
    const end = Number(e.stop_timestamp) * 1000;
    const title = fromBase64(e.title);
    if (!title || !(end > start) || end < now) continue;
    programs.push({ title, description: fromBase64(e.description) || undefined, start, end });
  }
  return programs.sort((a, b) => a.start - b.start);
}

/** Estado y fecha de caducidad de la cuenta del proveedor. */
export async function fetchAccount(c: XtreamCreds, signal: AbortSignal): Promise<Account | null> {
  const info = (await api(c, '', signal))?.user_info;
  if (!info) return null;
  const num = (v: unknown) => (v == null || v === '' || isNaN(Number(v)) ? null : Number(v));
  const exp = num(info.exp_date);
  return {
    status: String(info.auth) === '0' ? 'Sin acceso' : String(info.status ?? 'Desconocido'),
    expires: exp ? exp * 1000 : null,
    trial: String(info.is_trial) === '1',
    maxConnections: num(info.max_connections),
    activeConnections: num(info.active_cons),
  };
}
