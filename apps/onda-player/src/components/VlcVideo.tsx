import { requireOptionalNativeModule } from 'expo';
import type { LibVlcPlayerViewProps, LibVlcPlayerViewRef } from 'expo-libvlc-player';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { EngineProps } from './playerTypes';

// El motor VLC es código nativo: existe en la app compilada, pero no dentro de Expo Go.
const VlcView: React.ComponentType<LibVlcPlayerViewProps> | null = requireOptionalNativeModule('ExpoLibVlcPlayer')
  ? require('expo-libvlc-player').LibVlcPlayerView
  : null;

export const vlcAvailable = !!VlcView;

/** Vídeo reproducido con VLC: abre los formatos que el reproductor del sistema no admite. */
export default function VlcVideo({ url, title, compact, muted, fit, startAt, controls, onStatus, onFailure }: EngineProps) {
  const ref = useRef<LibVlcPlayerViewRef>(null);
  const [buffering, setBuffering] = useState(true);
  const playing = useRef(false);
  const duration = useRef(0);

  const report = (isPlaying: boolean, isBuffering: boolean) => {
    playing.current = isPlaying;
    setBuffering(isBuffering);
    onStatus?.({ playing: isPlaying, buffering: isBuffering });
  };

  useEffect(() => {
    controls.current = {
      toggle: () => (playing.current ? ref.current?.pause() : ref.current?.play()),
      seekTo: (ms) => ref.current?.seek(Math.max(0, ms), 'time'),
    };
  }, []);

  if (!VlcView) return null;

  return (
    <View style={StyleSheet.absoluteFill}>
      <VlcView
        ref={ref}
        source={url}
        style={StyleSheet.absoluteFill}
        options={['--network-caching=1500']}
        metadata={{ title }}
        contentFit={fit ?? 'contain'}
        pictureInPicture
        mute={!!muted}
        time={startAt || 0}
        onBuffering={() => report(playing.current, true)}
        onPlaying={() => report(true, false)}
        onPaused={() => report(false, false)}
        onStopped={() => report(false, false)}
        onEncounteredError={(e) => onFailure(e?.message || 'Error de reproducción')}
        onFirstPlay={(info) => {
          duration.current = info?.media?.seekable ? (info?.media?.length ?? 0) : 0;
          setBuffering(false);
          onStatus?.({ buffering: false, duration: duration.current });
        }}
        onTimeChanged={(t) => {
          if (buffering) setBuffering(false);
          onStatus?.({ position: t.value, duration: duration.current, buffering: false });
        }}
      />
      {buffering && (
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
