import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearVideoCacheAsync } from 'expo-video';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { clearCache, readCache, writeCache } from './cache';
import { detectCountry, detectPrefix } from './country';
import { DEMO_CHANNELS, DEMO_PLAYLIST } from './demo';
import { parseM3U } from './m3u';
import { request } from './net';
import type { Account, Channel, Kind, Playlist, Program, Season } from './types';
import {
  AccountError,
  fetchAccount,
  fetchSeriesEpisodes,
  fetchShortEpg,
  fetchXtreamSection,
  parseXtreamUrl,
} from './xtream';

const K = { playlists: 'onda.playlists', active: 'onda.active', favs: 'onda.favs2' };
const TIMEOUT = 90000;
/** Pasado este tiempo, la lista guardada se vuelve a descargar al abrirla. */
const MAX_AGE = 24 * 60 * 60 * 1000;
const KINDS: Kind[] = ['live', 'movie', 'series'];

export type Section = { status: 'idle' | 'loading' | 'ready' | 'error'; items: Channel[]; error?: string };
type Sections = Record<Kind, Section>;

const IDLE: Section = { status: 'idle', items: [] };
const LOADING: Section = { status: 'loading', items: [] };
const ready = (items: Channel[]): Section => ({ status: 'ready', items });
const failed = (error: string): Section => ({ status: 'error', items: [], error });

type Store = {
  ready: boolean;
  playlists: Playlist[];
  active: Playlist;
  sections: Sections;
  /** Pide una sección si aún no se ha cargado (películas y series se cargan al abrirlas). */
  ensureSection: (kind: Kind) => void;
  retrySection: (kind: Kind) => void;
  /** Vuelve a descargar la lista activa, ignorando lo guardado. */
  refresh: () => void;
  /** Borra todas las listas guardadas y vuelve a descargar la activa. */
  clearAllCache: () => void;
  /** Momento de la última descarga de la lista activa. */
  updatedAt: number | null;
  /** Cuenta del proveedor Xtream activo (caducidad, conexiones). */
  account: Account | null;
  loadEpisodes: (series: Channel) => Promise<Season[]>;
  /** Programación de un canal en directo. Vacía si la lista no ofrece guía. */
  loadEpg: (channel: Channel, limit: number) => Promise<Program[]>;
  favorites: Map<string, Channel>;
  toggleFavorite: (item: Channel) => void;
  addPlaylist: (p: Omit<Playlist, 'id'>) => void;
  updatePlaylist: (id: string, p: Omit<Playlist, 'id'>) => void;
  removePlaylist: (id: string) => void;
  selectPlaylist: (id: string) => void;
};

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider no encontrado');
  return s;
}

/** Añade el país a cada elemento y limpia prefijos como "ES: " del nombre. */
function annotate(items: Channel[]): Channel[] {
  for (const c of items) {
    const byName = detectPrefix(c.name);
    c.country = (detectCountry(c.group).country ?? byName.country)?.code;
    c.name = byName.label;
  }
  return items;
}

function friendly(e: any): string {
  if (e?.name === 'AbortError') return 'El servidor tarda demasiado en responder';
  if (/network request failed/i.test(e?.message ?? '')) {
    return 'No se pudo conectar con el servidor. Revisa la dirección y tu conexión.';
  }
  return e?.message || 'No se pudo cargar';
}

async function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
  try {
    return await run(ctrl.signal);
  } finally {
    clearTimeout(timer);
  }
}

async function fetchM3U(url: string, signal: AbortSignal): Promise<Record<Kind, Channel[]>> {
  const res = await request(url, { signal });
  if (!res.ok) throw new Error(`El servidor respondió ${res.status}`);
  const all = annotate(parseM3U(await res.text()));
  if (!all.length) throw new Error('La lista no contiene canales');
  const out: Record<Kind, Channel[]> = { live: [], movie: [], series: [] };
  for (const c of all) out[c.kind].push(c);
  return out;
}

/** Primera carga de una lista. Con Xtream solo trae el directo; el resto se pide al abrirlo. */
async function loadInitial(pl: Playlist): Promise<Partial<Record<Kind, Channel[]>>> {
  if (pl.kind === 'demo') return { live: DEMO_CHANNELS, movie: [], series: [] };
  return withTimeout(async (signal) => {
    const creds = pl.kind === 'xtream' ? parseXtreamUrl(pl.url) : null;
    if (!creds) return fetchM3U(pl.url, signal);
    try {
      return { live: annotate(await fetchXtreamSection(creds, 'live', signal)) };
    } catch (apiError: any) {
      if (apiError instanceof AccountError || apiError?.name === 'AbortError') throw apiError;
      // Algunos proveedores no ofrecen la API: se intenta con la lista M3U completa.
      return fetchM3U(pl.url, signal).catch(() => {
        throw apiError;
      });
    }
  });
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [isReady, setReady] = useState(false);
  const [userLists, setUserLists] = useState<Playlist[]>([]);
  const [activeId, setActiveId] = useState('demo');
  const [sections, setSections] = useState<Sections>({ live: LOADING, movie: IDLE, series: IDLE });
  const [favorites, setFavorites] = useState<Map<string, Channel>>(new Map());
  const [reloadTick, setReloadTick] = useState(0);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const generation = useRef(0);

  // Cargar lo guardado al abrir la app.
  useEffect(() => {
    (async () => {
      try {
        const [[, pl], [, act], [, fav]] = await AsyncStorage.multiGet([K.playlists, K.active, K.favs]);
        if (pl) setUserLists(JSON.parse(pl));
        if (act) setActiveId(act);
        if (fav) setFavorites(new Map((JSON.parse(fav) as Channel[]).map((c) => [c.url, c])));
      } catch {
        // Si falla la lectura se arranca con la lista de prueba.
      }
      setReady(true);
    })();
  }, []);

  const playlists = useMemo(() => [DEMO_PLAYLIST, ...userLists], [userLists]);
  const active = playlists.find((p) => p.id === activeId) ?? DEMO_PLAYLIST;

  // Cargar la lista activa: primero lo guardado en el móvil y, si no hay o es antiguo, de la red.
  useEffect(() => {
    if (!isReady) return;
    const gen = ++generation.current;
    const current = () => gen === generation.current;
    const lazy = active.kind === 'xtream' && !!parseXtreamUrl(active.url);
    setSections({ live: LOADING, movie: IDLE, series: IDLE });
    setUpdatedAt(null);

    (async () => {
      const cached = active.kind === 'demo' ? [] : await Promise.all(KINDS.map((k) => readCache(active.id, k)));
      const [live, movie, series] = cached;
      const fromCache = () => {
        setSections({
          live: ready(live!.items),
          movie: movie ? ready(movie.items) : lazy ? IDLE : ready([]),
          series: series ? ready(series.items) : lazy ? IDLE : ready([]),
        });
        setUpdatedAt(live!.at);
      };
      if (live && Date.now() - live.at < MAX_AGE) {
        if (current()) fromCache();
        return;
      }
      try {
        const res = await loadInitial(active);
        if (!current()) return;
        setSections({
          live: ready(res.live ?? []),
          movie: res.movie ? ready(res.movie) : IDLE,
          series: res.series ? ready(res.series) : IDLE,
        });
        if (active.kind !== 'demo') {
          setUpdatedAt(Date.now());
          for (const k of KINDS) if (res[k]) writeCache(active.id, k, res[k]!);
        }
      } catch (e) {
        if (!current()) return;
        // Sin conexión se usa la copia guardada, aunque sea antigua.
        if (live) return fromCache();
        const error = failed(friendly(e));
        setSections({ live: error, movie: error, series: error });
      }
    })();
  }, [isReady, active.id, active.url, active.kind, reloadTick]);

  // Datos de la cuenta (caducidad): petición ligera, se hace siempre.
  useEffect(() => {
    setAccount(null);
    const creds = active.kind === 'xtream' ? parseXtreamUrl(active.url) : null;
    if (!isReady || !creds) return;
    let alive = true;
    withTimeout((signal) => fetchAccount(creds, signal))
      .then((info) => alive && setAccount(info))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isReady, active.id, active.url, active.kind, reloadTick]);

  const loadSection = (kind: Kind) => {
    const creds = active.kind === 'xtream' ? parseXtreamUrl(active.url) : null;
    if (!creds) return;
    const gen = generation.current;
    const put = (section: Section) =>
      gen === generation.current && setSections((prev) => ({ ...prev, [kind]: section }));
    const listId = active.id;
    put(LOADING);
    (async () => {
      const cached = await readCache(listId, kind);
      if (cached && Date.now() - cached.at < MAX_AGE) return put(ready(cached.items));
      try {
        const items = annotate(await withTimeout((signal) => fetchXtreamSection(creds, kind, signal)));
        put(ready(items));
        writeCache(listId, kind, items);
      } catch (e) {
        put(cached ? ready(cached.items) : failed(friendly(e)));
      }
    })();
  };

  const ensureSection = (kind: Kind) => {
    if (sections[kind].status === 'idle') loadSection(kind);
  };

  const refresh = () => {
    clearCache(active.id);
    setReloadTick((n) => n + 1);
  };

  const clearAllCache = () => {
    clearCache();
    // Falla si hay un vídeo reproduciéndose: en ese caso solo se borran las listas.
    clearVideoCacheAsync().catch(() => {});
    setReloadTick((n) => n + 1);
  };

  const retrySection = (kind: Kind) => {
    if (kind === 'live' || sections.live.status === 'error') setReloadTick((n) => n + 1);
    else loadSection(kind);
  };

  const loadEpisodes = (series: Channel) => {
    const creds = parseXtreamUrl(active.url);
    if (!creds || !series.seriesId) return Promise.reject(new Error('Abre la lista a la que pertenece esta serie'));
    return withTimeout((signal) => fetchSeriesEpisodes(creds, series, signal)).catch((e) => {
      throw new Error(friendly(e));
    });
  };

  const loadEpg = (channel: Channel, limit: number) => {
    const creds = active.kind === 'xtream' ? parseXtreamUrl(active.url) : null;
    if (!creds || channel.kind !== 'live' || !/^x\d+$/.test(channel.id)) return Promise.resolve([]);
    return withTimeout((signal) => fetchShortEpg(creds, channel.id.slice(1), limit, signal)).catch(() => []);
  };

  const saveLists = (next: Playlist[]) => {
    setUserLists(next);
    AsyncStorage.setItem(K.playlists, JSON.stringify(next)).catch(() => {});
  };

  const selectPlaylist = useCallback((id: string) => {
    setActiveId(id);
    AsyncStorage.setItem(K.active, id).catch(() => {});
  }, []);

  const addPlaylist = (p: Omit<Playlist, 'id'>) => {
    const item: Playlist = { ...p, id: `${Date.now()}` };
    saveLists([...userLists, item]);
    selectPlaylist(item.id);
  };

  const updatePlaylist = (id: string, p: Omit<Playlist, 'id'>) => {
    clearCache(id); // los datos guardados eran de la configuración anterior
    saveLists(userLists.map((old) => (old.id === id ? { ...p, id } : old)));
    selectPlaylist(id);
  };

  const removePlaylist = (id: string) => {
    clearCache(id);
    saveLists(userLists.filter((p) => p.id !== id));
    if (activeId === id) selectPlaylist('demo');
  };

  const toggleFavorite = useCallback((item: Channel) => {
    setFavorites((prev) => {
      const next = new Map(prev);
      if (next.has(item.url)) next.delete(item.url);
      else next.set(item.url, item);
      AsyncStorage.setItem(K.favs, JSON.stringify([...next.values()])).catch(() => {});
      return next;
    });
  }, []);

  const value: Store = {
    ready: isReady,
    playlists,
    active,
    sections,
    ensureSection,
    retrySection,
    refresh,
    clearAllCache,
    updatedAt,
    account,
    loadEpisodes,
    loadEpg,
    favorites,
    toggleFavorite,
    addPlaylist,
    updatePlaylist,
    removePlaylist,
    selectPlaylist,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
