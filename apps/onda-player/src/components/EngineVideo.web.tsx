// Motor de vídeo para la versión de navegador (la que se abre en la tele).
// Usa la etiqueta <video> del navegador, con hls.js para listas .m3u8 y mpegts.js para
// emisiones .ts cuando el navegador no las reproduce por sí solo. Si el proveedor rechaza
// las peticiones del navegador, reintenta a través del servidor local de Onda.
import Hls from 'hls.js';
import mpegts from 'mpegts.js';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { mustProxy, proxied } from '../net';

import { finite, type EngineProps } from './playerTypes';

export const vlcAvailable = false;
export const VLC_FIRST: string[] = [];
export const extOf = (url: string) => url.split(/[?#]/)[0].match(/\.([a-z0-9]{2,4})$/i)?.[1]?.toLowerCase();

export default function EngineVideo({ url, compact, muted, fit, startAt, controls, onStatus, onFailure }: EngineProps) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [loading, setLoading] = useState(true);
  const callbacks = useRef({ onStatus, onFailure });
  callbacks.current = { onStatus, onFailure };

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let stop: (() => void) | undefined;
    let dead = false;
    let lastProgress = 0;
    const fail = (message: string) => !dead && callbacks.current.onFailure(message);
    const play = () => video.play().catch(() => {});
    const ext = extOf(url);
    // En la versión publicada (https) los proveedores http solo se alcanzan por la pasarela.
    const viaProxyFirst = mustProxy(url);

    const startHls = (viaProxy: boolean) => {
      const streamOrigin = new URL(url).origin;
      const hls = new Hls(
        viaProxy
          ? {
              xhrSetup: (xhr, target) => {
                const u = new URL(target, location.href);
                let final = proxied(u.href);
                if (u.origin === location.origin) {
                  // Ya pasa por el servidor local, o es una ruta absoluta del servidor de la emisión.
                  final = u.pathname.startsWith('/proxy/') ? u.href : proxied(new URL(u.pathname + u.search, streamOrigin).href);
                }
                xhr.open('GET', final, true);
              },
            }
          : {}
      );
      stop = () => hls.destroy();
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal || dead) return;
        hls.destroy();
        // Primer fallo de red: puede ser un bloqueo del proveedor al navegador.
        if (!viaProxy && data.type === Hls.ErrorTypes.NETWORK_ERROR) startHls(true);
        else {
          // Detalle útil para diagnosticar: código HTTP y servidor que respondió (lo añade la pasarela).
          const res = data.response as { code?: number } | undefined;
          const via = (data.networkDetails as XMLHttpRequest | undefined)?.getResponseHeader?.('X-Onda-Upstream');
          fail([data.details || 'Error de reproducción', res?.code ? `HTTP ${res.code}` : '', via ? `(${via})` : ''].filter(Boolean).join(' · '));
        }
      });
      hls.loadSource(url);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, play);
    };

    const startTs = (viaProxy: boolean) => {
      const player = mpegts.createPlayer(
        { type: 'mpegts', isLive: true, url: viaProxy ? new URL(proxied(url), location.href).href : url },
        { enableWorker: false }
      );
      stop = () => player.destroy();
      player.on(mpegts.Events.ERROR, (_type: string, detail: string) => {
        if (dead) return;
        player.destroy();
        if (!viaProxy) startTs(true);
        else fail(detail || 'Error de reproducción');
      });
      player.attachMediaElement(video);
      player.load();
      play();
    };

    const startNative = () => {
      video.src = viaProxyFirst ? proxied(url) : url;
      play();
    };

    const nativeHls = !!video.canPlayType('application/vnd.apple.mpegurl');
    if (ext === 'm3u8') {
      if (Hls.isSupported()) startHls(viaProxyFirst);
      else if (nativeHls) startNative();
      else fail('Este navegador no reproduce emisiones HLS');
    } else if (ext === 'ts' || !ext) {
      if (mpegts.getFeatureList().mseLivePlayback) startTs(viaProxyFirst);
      else startNative();
    } else {
      startNative();
    }

    const onMeta = () => {
      if (startAt) video.currentTime = startAt / 1000;
    };
    const report = (patch: Parameters<NonNullable<EngineProps['onStatus']>>[0]) => callbacks.current.onStatus?.(patch);
    const onPlaying = () => {
      setLoading(false);
      report({ playing: true, buffering: false });
    };
    const onPause = () => report({ playing: false });
    const onWaiting = () => {
      setLoading(true);
      report({ buffering: true });
    };
    const onTime = () => {
      if (Date.now() - lastProgress < 500) return;
      lastProgress = Date.now();
      report({ position: video.currentTime * 1000, duration: finite(video.duration) * 1000 });
    };
    // Solo cuenta como fallo si el vídeo se carga directamente (sin hls.js ni mpegts.js).
    const onError = () => video.src && !video.src.startsWith('blob:') && fail(video.error?.message || 'Formato no compatible');
    video.addEventListener('loadedmetadata', onMeta);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('pause', onPause);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('timeupdate', onTime);
    video.addEventListener('error', onError);
    controls.current = {
      toggle: () => (video.paused ? play() : video.pause()),
      seekTo: (ms) => {
        video.currentTime = Math.max(0, ms) / 1000;
      },
    };

    return () => {
      dead = true;
      video.removeEventListener('loadedmetadata', onMeta);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('error', onError);
      stop?.();
      video.removeAttribute('src');
      video.load();
    };
  }, [url]);

  useEffect(() => {
    if (ref.current) ref.current.muted = !!muted;
  }, [muted]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <video
        ref={ref}
        playsInline
        autoPlay
        muted={!!muted}
        style={{ width: '100%', height: '100%', backgroundColor: '#000', objectFit: fit ?? 'contain' }}
      />
      {loading && (
        <View style={styles.center} pointerEvents="none">
          <ActivityIndicator color="#fff" size={compact ? 'small' : 'large'} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});
