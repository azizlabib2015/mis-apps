import type React from 'react';

/** Estado de la reproducción. Tiempos en milisegundos; duration 0 significa emisión en directo. */
export type EngineStatus = { playing: boolean; buffering: boolean; position: number; duration: number };

/** Órdenes que el reproductor puede dar al motor de vídeo. */
export type PlayerControls = {
  toggle: () => void;
  seekTo: (ms: number) => void;
  /** Imagen en imagen, cuando el motor la admite. */
  pip?: () => void;
};

export type Fit = 'contain' | 'cover';

/** Lo que recibe cualquier motor de vídeo (sistema, VLC o navegador). Ninguno pinta controles. */
export type EngineProps = {
  url: string;
  title: string;
  /** Tamaño reducido (minirreproductor y multipantalla). */
  compact: boolean;
  muted?: boolean;
  fit?: Fit;
  /** Posición inicial en milisegundos. */
  startAt?: number;
  controls: React.MutableRefObject<PlayerControls | null>;
  onStatus?: (patch: Partial<EngineStatus>) => void;
  /** Ningún motor ha podido reproducirlo. */
  onFailure: (message: string) => void;
};

export const finite = (n: number) => (isFinite(n) && n > 0 ? n : 0);
