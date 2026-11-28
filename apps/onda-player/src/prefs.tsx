import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Channel } from './types';

const K = { prefs: 'onda.prefs', progress: 'onda.progress' };

/** Listas propias que admite la versión gratuita. */
export const FREE_LISTS = 1;
/** Pantallas simultáneas en multipantalla (solo Premium). */
export const MAX_SCREENS = 4;

const ADULT = /XXX|ADULT|PORN|\+\s?18|18\s?\+|للكبار/i;
export const isAdult = (group: string) => ADULT.test(group);

export type Progress = { item: Channel; position: number; duration: number; at: number };

type Saved = { premium: boolean; pin: string | null; hideAdult: boolean; onboarded: boolean };
const DEFAULTS: Saved = { premium: false, pin: null, hideAdult: true, onboarded: false };

type Prefs = Saved & {
  loaded: boolean;
  /** Contenido adulto oculto ahora mismo (ajuste activado y sin desbloquear con el PIN). */
  hidden: boolean;
  unlocked: boolean;
  unlock: (pin: string) => boolean;
  lock: () => void;
  setPin: (pin: string | null) => void;
  setHideAdult: (value: boolean) => void;
  setPremium: (value: boolean) => void;
  /** false vuelve a mostrar el tutorial de bienvenida. */
  setOnboarded: (value: boolean) => void;
  paywallOpen: boolean;
  openPaywall: () => void;
  closePaywall: () => void;
  /** Devuelve true si es Premium; si no, abre la pantalla Premium. */
  requirePremium: () => boolean;
  /** Vídeos empezados y sin terminar, del más reciente al más antiguo. */
  continueWatching: Progress[];
  positionOf: (url: string) => number;
  saveProgress: (item: Channel, position: number, duration: number) => void;
  flushProgress: () => void;
  clearProgress: () => void;
};

const Ctx = createContext<Prefs | null>(null);

export function usePrefs(): Prefs {
  const p = useContext(Ctx);
  if (!p) throw new Error('PrefsProvider no encontrado');
  return p;
}

const resumable = (p: Progress) => p.position > 30000 && p.duration > 0 && p.position < p.duration * 0.95;

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const [saved, setSaved] = useState<Saved>(DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [continueWatching, setContinueWatching] = useState<Progress[]>([]);
  const progress = useRef(new Map<string, Progress>());
  const lastPersist = useRef(0);

  useEffect(() => {
    (async () => {
      try {
        const [[, prefs], [, prog]] = await AsyncStorage.multiGet([K.prefs, K.progress]);
        if (prefs) setSaved({ ...DEFAULTS, ...JSON.parse(prefs) });
        if (prog) {
          for (const p of JSON.parse(prog) as Progress[]) progress.current.set(p.item.url, p);
          publish();
        }
      } catch {
        // Sin datos guardados se usan los valores por defecto.
      }
      setLoaded(true);
    })();
  }, []);

  const update = (patch: Partial<Saved>) =>
    setSaved((prev) => {
      const next = { ...prev, ...patch };
      AsyncStorage.setItem(K.prefs, JSON.stringify(next)).catch(() => {});
      return next;
    });

  const publish = () =>
    setContinueWatching([...progress.current.values()].filter(resumable).sort((a, b) => b.at - a.at).slice(0, 20));

  const persist = () => {
    lastPersist.current = Date.now();
    const recent = [...progress.current.values()].sort((a, b) => b.at - a.at).slice(0, 100);
    AsyncStorage.setItem(K.progress, JSON.stringify(recent)).catch(() => {});
  };

  // Se llama a menudo mientras se reproduce: guarda en memoria y a disco cada 10 s como mucho.
  const saveProgress = useCallback((item: Channel, position: number, duration: number) => {
    if (!(duration > 0)) return;
    progress.current.set(item.url, { item, position, duration, at: Date.now() });
    if (Date.now() - lastPersist.current > 10000) persist();
  }, []);

  const flushProgress = useCallback(() => {
    persist();
    publish();
  }, []);

  const clearProgress = () => {
    progress.current.clear();
    flushProgress();
  };

  const positionOf = useCallback((url: string) => {
    const p = progress.current.get(url);
    return p && resumable(p) ? p.position : 0;
  }, []);

  const value: Prefs = {
    ...saved,
    loaded,
    hidden: saved.hideAdult && !unlocked,
    unlocked,
    unlock: (pin) => {
      const ok = !saved.pin || pin === saved.pin;
      if (ok) setUnlocked(true);
      return ok;
    },
    lock: () => setUnlocked(false),
    setPin: (pin) => update({ pin }),
    setHideAdult: (hideAdult) => update({ hideAdult }),
    setPremium: (premium) => update({ premium }),
    setOnboarded: (onboarded) => update({ onboarded }),
    paywallOpen,
    openPaywall: () => setPaywallOpen(true),
    closePaywall: () => setPaywallOpen(false),
    requirePremium: () => {
      if (saved.premium) return true;
      setPaywallOpen(true);
      return false;
    },
    continueWatching,
    positionOf,
    saveProgress,
    flushProgress,
    clearProgress,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
