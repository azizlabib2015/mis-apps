export type Kind = 'live' | 'movie' | 'series';

export type Channel = {
  id: string;
  name: string;
  /** Dirección del vídeo. En una serie de Xtream (con seriesId) no es reproducible. */
  url: string;
  logo?: string;
  group: string;
  kind: Kind;
  tvgId?: string;
  /** Código de país detectado (ver country.ts). */
  country?: string;
  /** Serie de Xtream: sus episodios se piden aparte. */
  seriesId?: string;
};

export type Program = { title: string; description?: string; start: number; end: number };

export type Season = { season: number; episodes: Channel[] };

export type Playlist = {
  id: string;
  name: string;
  url: string;
  kind: 'demo' | 'm3u' | 'xtream';
};

/** Datos de la cuenta de un proveedor Xtream. */
export type Account = {
  status: string;
  /** Fecha de caducidad en milisegundos; null si no caduca. */
  expires: number | null;
  trial: boolean;
  maxConnections: number | null;
  activeConnections: number | null;
};
