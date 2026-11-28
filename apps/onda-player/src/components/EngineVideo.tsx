import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { finite, type EngineProps } from './playerTypes';
import VlcVideo, { vlcAvailable } from './VlcVideo';

export { vlcAvailable };

// Formatos que el reproductor del sistema no abre: van directos a VLC cuando está disponible.
export const VLC_FIRST =
  Platform.OS === 'ios'
    ? ['mkv', 'avi', 'wmv', 'flv', 'ts', 'mpg', 'mpeg', 'webm', 'rmvb', 'divx', 'vob', '3gp']
    : ['avi', 'wmv', 'flv', 'rmvb', 'divx', 'vob'];

export const extOf = (url: string) => url.split(/[?#]/)[0].match(/\.([a-z0-9]{2,4})$/i)?.[1]?.toLowerCase();

type NativeProps = Omit<EngineProps, 'title' | 'onFailure'> & { onError: (message: string) => void };

/** Vídeo con el reproductor del sistema (AirPlay, imagen en imagen, menos consumo de batería). */
function NativeVideo({ url, compact, muted, fit, startAt, controls, onStatus, onError }: NativeProps) {
  const view = useRef<VideoView>(null);
  const player = useVideoPlayer({ uri: url, contentType: /\.m3u8(\?|$)/i.test(url) ? 'hls' : 'auto' }, (p) => {
    p.staysActiveInBackground = false;
    p.timeUpdateEventInterval = 1;
    p.muted = !!muted;
    if (startAt) p.currentTime = startAt / 1000;
    p.play();
  });
  const { status, error } = useEvent(player, 'statusChange', { status: player.status, error: undefined });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    onStatus?.({ position: currentTime * 1000, duration: finite(player.duration) * 1000 });
  });

  useEffect(() => {
    controls.current = {
      toggle: () => (player.playing ? player.pause() : player.play()),
      seekTo: (ms) => {
        player.currentTime = Math.max(0, ms) / 1000;
      },
      pip: () => {
        view.current?.startPictureInPicture().catch(() => {});
      },
    };
  }, [player]);
  useEffect(() => {
    player.muted = !!muted;
  }, [muted]);
  useEffect(() => onStatus?.({ playing: isPlaying }), [isPlaying]);
  useEffect(() => {
    onStatus?.({ buffering: status === 'loading' });
    if (status === 'error') onError(error?.message || 'Error de reproducción');
  }, [status]);

  return (
    <>
      <VideoView
        ref={view}
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit={fit ?? 'contain'}
        nativeControls={false}
        allowsPictureInPicture={!compact}
      />
      {status === 'loading' && (
        <View style={styles.center} pointerEvents="none">
          <ActivityIndicator color="#fff" size={compact ? 'small' : 'large'} />
        </View>
      )}
    </>
  );
}

/**
 * Reproduce una dirección con el motor adecuado: el del sistema o VLC.
 * Si el del sistema falla y hay VLC, reintenta con VLC antes de dar error.
 */
export default function EngineVideo({ title, onFailure, ...props }: EngineProps) {
  const ext = extOf(props.url);
  const [engine, setEngine] = useState<'native' | 'vlc'>(
    vlcAvailable && !!ext && VLC_FIRST.includes(ext) ? 'vlc' : 'native'
  );

  return engine === 'vlc' ? (
    <VlcVideo {...props} title={title} onFailure={onFailure} />
  ) : (
    <NativeVideo {...props} onError={(message) => (vlcAvailable ? setEngine('vlc') : onFailure(message))} />
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});
