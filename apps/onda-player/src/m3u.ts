import type { Channel, Kind } from './types';

/** Deduce si una entrada es directo, película o serie a partir de su dirección. */
export function kindOf(url: string): Kind {
  if (/\/series\//i.test(url)) return 'series';
  if (/\/movie\//i.test(url) || /\.(mp4|mkv|avi|mov|m4v|wmv|flv)(\?|$)/i.test(url)) return 'movie';
  return 'live';
}

const ATTR = /([a-zA-Z0-9-]+)="([^"]*)"/g;
export const NO_GROUP = 'Sin categoría';

/** Convierte el texto de una lista M3U / M3U8 en canales. */
export function parseM3U(text: string): Channel[] {
  const lines = text.split(/\r?\n/);
  const channels: Channel[] = [];
  let pending: Omit<Channel, 'id' | 'url' | 'kind'> | null = null;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF')) {
      const attrs: Record<string, string> = {};
      let m: RegExpExecArray | null;
      ATTR.lastIndex = 0;
      while ((m = ATTR.exec(line))) attrs[m[1].toLowerCase()] = m[2];
      // El nombre va tras la última coma que queda fuera de comillas.
      const withoutAttrs = line.replace(ATTR, '');
      const comma = withoutAttrs.indexOf(',');
      const name =
        (comma >= 0 ? withoutAttrs.slice(comma + 1).trim() : '') ||
        attrs['tvg-name'] ||
        'Canal sin nombre';
      pending = {
        name,
        logo: attrs['tvg-logo'] || undefined,
        group: attrs['group-title']?.trim() || NO_GROUP,
        tvgId: attrs['tvg-id'] || undefined,
      };
    } else if (line.startsWith('#EXTGRP:') && pending) {
      if (pending.group === NO_GROUP) pending.group = line.slice(8).trim() || NO_GROUP;
    } else if (!line.startsWith('#')) {
      const base = pending ?? { name: line.split('/').pop() || 'Canal', group: NO_GROUP };
      channels.push({ ...base, url: line, id: `${channels.length}:${line}`, kind: kindOf(line) });
      pending = null;
    }
  }
  return channels;
}

/** Construye la URL de la lista a partir de un acceso Xtream Codes. */
export function xtreamUrl(server: string, user: string, pass: string): string {
  let host = server.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(host)) host = `http://${host}`;
  return `${host}/get.php?username=${encodeURIComponent(user.trim())}&password=${encodeURIComponent(
    pass.trim()
  )}&type=m3u_plus&output=m3u8`;
}

export function groupsOf(channels: Channel[]): string[] {
  const seen = new Set<string>();
  for (const c of channels) seen.add(c.group);
  return [...seen];
}
