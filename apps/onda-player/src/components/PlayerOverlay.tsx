import { Ionicons } from '@expo/vector-icons';
import { VideoAirPlayButton } from 'expo-video';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { ZOOM } from '../screen';
import { colors } from '../theme';
import type { EngineStatus, Fit, PlayerControls } from './playerTypes';

type Props = {
  title: string;
  subtitle?: string;
  status: EngineStatus;
  /** Emisión en directo: sin barra de avance. */
  live: boolean;
  /** El vídeo no se puede reproducir: solo quedan los botones de navegación. */
  failed: boolean;
  /** Tamaño reducido (móvil en vertical). */
  small: boolean;
  controls: React.MutableRefObject<PlayerControls | null>;
  /** Permite mostrar los controles desde fuera (teclado o mando). */
  poke: React.MutableRefObject<(() => void) | null>;
  favorite: boolean;
  muted: boolean;
  fit: Fit;
  fullscreen: boolean;
  onToggleFavorite: () => void;
  onToggleMute: () => void;
  onToggleFit: () => void;
  onToggleFullscreen: () => void;
  onMinimize: () => void;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  onOpenList?: () => void;
};

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => `${n}`.padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
};

const HIDE_AFTER = 4000;

/** Controles del reproductor, dibujados sobre el vídeo. Se ocultan solos mientras se reproduce. */
export default function PlayerOverlay(p: Props) {
  const [visible, setVisible] = useState(true);
  const [drag, setDrag] = useState<number | null>(null); // 0..1 mientras se arrastra la barra
  const [nonce, setNonce] = useState(0); // reinicia la cuenta atrás al tocar un control
  const barWidth = useRef(1);
  const lastSeek = useRef(0); // el toque que suelta la barra no debe ocultar los controles

  const show = () => {
    setVisible(true);
    setNonce((n) => n + 1);
  };
  p.poke.current = show;

  // Se ocultan a los 4 segundos, salvo en pausa, cargando, arrastrando o con error.
  const keep = !p.status.playing || p.status.buffering || p.failed || drag !== null;
  useEffect(() => {
    if (!visible || keep) return;
    const timer = setTimeout(() => setVisible(false), HIDE_AFTER);
    return () => clearTimeout(timer);
  }, [visible, keep, nonce]);

  const icon = p.small ? 22 : 28;
  const side = p.small ? 26 : 34;
  const playSize = p.small ? 52 : 72;
  const act = (fn?: () => void) => () => {
    show();
    fn?.();
  };
  const seekBy = (delta: number) =>
    p.controls.current?.seekTo(Math.max(0, Math.min(p.status.duration, p.status.position + delta)));
  // Con la interfaz ampliada (tele), el navegador da la posición del toque ya ampliada.
  const fraction = (x: number) => Math.max(0, Math.min(1, x / ZOOM / barWidth.current));
  const vod = !p.live && p.status.duration > 0;
  const progress = drag ?? (vod ? Math.min(1, p.status.position / p.status.duration) : 0);

  const button = (name: keyof typeof Ionicons.glyphMap, label: string, onPress?: () => void, size = icon, color = '#fff') => (
    <Pressable onPress={act(onPress)} hitSlop={p.small ? 8 : 12} style={styles.iconBtn} accessibilityLabel={label}>
      <Ionicons name={name} size={size} color={color} />
    </Pressable>
  );

  if (!visible) {
    return <Pressable style={StyleSheet.absoluteFill} onPress={show} accessibilityLabel="Mostrar controles" />;
  }

  return (
    <Pressable
      style={[StyleSheet.absoluteFill, styles.scrim]}
      onPress={() => Date.now() - lastSeek.current > 400 && setVisible(false)}
    >
      {/* Arriba: minimizar, título y acciones */}
      <View style={[styles.row, styles.top, p.small && styles.topSmall]}>
        {button('chevron-down', 'Minimizar', p.onMinimize)}
        <View style={styles.titles}>
          <Text style={[styles.title, p.small && { fontSize: 15 }]} numberOfLines={1}>
            {p.title}
          </Text>
          {!!p.subtitle && (
            <Text style={[styles.subtitle, p.small && { fontSize: 12 }]} numberOfLines={1}>
              {p.subtitle}
            </Text>
          )}
        </View>
        {Platform.OS === 'ios' && <VideoAirPlayButton tint="#fff" style={{ width: icon + 6, height: icon + 6 }} />}
        {button(p.favorite ? 'star' : 'star-outline', 'Favorito', p.onToggleFavorite, icon, p.favorite ? colors.gold : '#fff')}
        {button('close', 'Cerrar', p.onClose, icon + 2)}
      </View>

      {/* Centro: canal anterior, pausa, canal siguiente */}
      <View style={[styles.row, styles.center, { gap: p.small ? 22 : 40 }]}>
        {p.onPrev ? button('play-skip-back', 'Anterior', p.onPrev, side) : <View style={{ width: side }} />}
        {vod && !p.failed && button('play-back', 'Retroceder 10 segundos', () => seekBy(-10000), side)}
        {!p.failed && !p.status.buffering ? (
          <Pressable
            onPress={act(() => p.controls.current?.toggle())}
            style={[styles.play, { width: playSize, height: playSize, borderRadius: playSize / 2 }]}
            accessibilityLabel={p.status.playing ? 'Pausar' : 'Reproducir'}
          >
            <Ionicons name={p.status.playing ? 'pause' : 'play'} size={playSize * 0.5} color="#fff" />
          </Pressable>
        ) : (
          <View style={{ width: playSize, height: playSize }} />
        )}
        {vod && !p.failed && button('play-forward', 'Avanzar 10 segundos', () => seekBy(10000), side)}
        {p.onNext ? button('play-skip-forward', 'Siguiente', p.onNext, side) : <View style={{ width: side }} />}
      </View>

      {/* Abajo: barra de avance o indicador de directo, y opciones */}
      <View style={[styles.bottom, p.small && styles.bottomSmall]}>
        {vod && !p.failed && (
          <View style={styles.row}>
            <Text style={styles.time}>{clock(drag !== null ? drag * p.status.duration : p.status.position)}</Text>
            <View
              style={styles.barTouch}
              onLayout={(e) => (barWidth.current = e.nativeEvent.layout.width || 1)}
              onStartShouldSetResponder={() => true}
              onMoveShouldSetResponder={() => true}
              onResponderGrant={(e) => setDrag(fraction(e.nativeEvent.locationX))}
              onResponderMove={(e) => setDrag(fraction(e.nativeEvent.locationX))}
              onResponderRelease={() => {
                if (drag !== null) p.controls.current?.seekTo(drag * p.status.duration);
                setDrag(null);
                lastSeek.current = Date.now();
                show();
              }}
              onResponderTerminate={() => setDrag(null)}
              accessibilityLabel="Barra de avance"
            >
              <View style={styles.bar} pointerEvents="none">
                <View style={[styles.barFill, { width: `${progress * 100}%` }]} />
              </View>
              <View style={[styles.knob, { left: `${progress * 100}%` }]} pointerEvents="none" />
            </View>
            <Text style={styles.time}>{clock(p.status.duration)}</Text>
          </View>
        )}
        <View style={[styles.row, { gap: p.small ? 12 : 18 }]}>
          {p.live && !p.failed ? (
            <View style={styles.live}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>EN DIRECTO</Text>
            </View>
          ) : (
            <View />
          )}
          <View style={styles.spacer} />
          {p.onOpenList && button('list', 'Lista de canales', p.onOpenList)}
          {!p.failed && button(p.muted ? 'volume-mute' : 'volume-high', p.muted ? 'Activar sonido' : 'Silenciar', p.onToggleMute)}
          {!p.failed &&
            button(p.fit === 'cover' ? 'contract-outline' : 'expand-outline', 'Ajustar imagen', p.onToggleFit)}
          {!p.failed &&
            Platform.OS !== 'web' &&
            !!p.controls.current?.pip &&
            button('albums-outline', 'Imagen en imagen', () => p.controls.current?.pip?.())}
          {button(p.fullscreen ? 'phone-portrait-outline' : 'scan-outline', 'Pantalla completa', p.onToggleFullscreen)}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center' },
  top: { paddingHorizontal: 16, paddingTop: 14, gap: 14 },
  topSmall: { paddingHorizontal: 10, paddingTop: 8, gap: 10 },
  titles: { flex: 1 },
  title: { color: '#fff', fontSize: 19, fontWeight: '700' },
  subtitle: { color: 'rgba(255,255,255,0.75)', fontSize: 14, marginTop: 1 },
  iconBtn: { alignItems: 'center', justifyContent: 'center' },
  center: { justifyContent: 'center' },
  play: { backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  bottom: { paddingHorizontal: 16, paddingBottom: 12, gap: 6 },
  bottomSmall: { paddingHorizontal: 10, paddingBottom: 6, gap: 2 },
  spacer: { flex: 1 },
  time: { color: '#fff', fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'], minWidth: 44, textAlign: 'center' },
  barTouch: { flex: 1, height: 28, justifyContent: 'center' },
  bar: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.accent },
  knob: { position: 'absolute', width: 14, height: 14, borderRadius: 7, marginLeft: -7, backgroundColor: '#fff' },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger },
  liveText: { color: '#fff', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
});
