import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { countryByCode, detectCountry } from '../country';
import { isWebFullscreen, setFullscreen } from '../fullscreen';
import { usePrefs } from '../prefs';
import { useScreen } from '../screen';
import { useStore } from '../store';
import { colors, radius } from '../theme';
import type { Channel, Program } from '../types';
import { ChannelLogo } from './ChannelRow';
import EngineVideo, { extOf, VLC_FIRST, vlcAvailable } from './EngineVideo';
import EpgBlock from './EpgBlock';
import PlayerOverlay from './PlayerOverlay';
import type { EngineStatus, Fit, PlayerControls } from './playerTypes';
import ZapList from './ZapList';

type Props = {
  list: Channel[];
  index: number;
  onIndexChange: (i: number) => void;
  onClose: () => void;
  /** Altura de la barra de pestañas: el minirreproductor se coloca justo encima. */
  bottomOffset: number;
};

/** Ajustes que se conservan al cambiar de canal. */
type Shared = {
  muted: boolean;
  fit: Fit;
  listOpen: boolean;
  setMuted: (v: boolean) => void;
  setFit: (v: Fit) => void;
  setListOpen: (v: boolean) => void;
};

const NOUN = { live: 'canal', movie: 'vídeo', series: 'episodio' } as const;
const LIST_TITLE = { live: 'Canales', movie: 'Más de esta categoría', series: 'Episodios' } as const;
const IDLE: EngineStatus = { playing: false, buffering: true, position: 0, duration: 0 };

function Body({ list, index, onIndexChange, onClose, bottomOffset, shared }: Props & { shared: Shared }) {
  const channel = list[index];
  const { favorites, toggleFavorite, loadEpg } = useStore();
  const { positionOf, saveProgress, flushProgress, paywallOpen } = usePrefs();
  const insets = useSafeAreaInsets();
  const { width, height } = useScreen();
  const [minimized, setMinimized] = useState(false);
  const [status, setStatus] = useState<EngineStatus>(IDLE);
  const [failure, setFailure] = useState<string | null>(null);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [webFull, setWebFull] = useState(isWebFullscreen());
  const controls = useRef<PlayerControls | null>(null);
  const poke = useRef<(() => void) | null>(null);
  const lockedLandscape = useRef(false);

  const landscape = width > height && !minimized;
  const vod = channel.kind !== 'live';
  const live = !vod || (status.duration <= 0 && status.position > 0);
  const many = list.length > 1;
  const ext = extOf(channel.url);
  const unsupported = !vlcAvailable && Platform.OS !== 'web' && !!ext && VLC_FIRST.includes(ext);
  // El proveedor rechaza la conexión desde la web (suele atar cada emisión a la IP de quien la pide).
  const blockedOnWeb = Platform.OS === 'web' && /HTTP (401|403|407)/.test(failure ?? '');
  // Películas y episodios se reanudan donde se dejaron.
  const [startAt] = useState(() => (vod ? positionOf(channel.url) : 0));

  const go = (delta: number) => onIndexChange((index + delta + list.length) % list.length);
  const fullscreen = Platform.OS === 'web' ? webFull : landscape;
  const toggleFullscreen = () => {
    const next = !fullscreen;
    if (Platform.OS === 'web') setWebFull(next);
    else lockedLandscape.current = next;
    setFullscreen(next);
  };
  /** Al minimizar o cerrar se devuelve la pantalla a su orientación normal. */
  const leaveFullscreen = () => {
    if (Platform.OS !== 'web' && lockedLandscape.current) {
      lockedLandscape.current = false;
      setFullscreen(false);
    }
  };
  const minimize = () => {
    leaveFullscreen();
    setMinimized(true);
  };
  const close = () => {
    leaveFullscreen();
    onClose();
  };

  const onStatus = (patch: Partial<EngineStatus>) => {
    setStatus((prev) => ({ ...prev, ...patch }));
    if (vod && patch.position != null && patch.duration) saveProgress(channel, patch.position, patch.duration);
  };

  useEffect(() => (vod ? flushProgress : undefined), []);

  // Guía de programación del canal.
  useEffect(() => {
    let alive = true;
    if (!vod) loadEpg(channel, 6).then((items) => alive && setPrograms(items));
    return () => {
      alive = false;
    };
  }, [channel.id]);

  // La pantalla Premium se abre detrás del reproductor: se minimiza para que se vea.
  useEffect(() => {
    if (paywallOpen) minimize();
  }, [paywallOpen]);

  // Botón "atrás" de Android: minimiza en vez de salir.
  useEffect(() => {
    if (minimized) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      minimize();
      return true;
    });
    return () => sub.remove();
  }, [minimized]);

  // Teclado y mando a distancia (navegador): flechas para cambiar de canal o avanzar.
  useEffect(() => {
    if (Platform.OS !== 'web' || minimized) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
      const seek = (delta: number) => controls.current?.seekTo(status.position + delta);
      const actions: Record<string, () => void> = {
        ArrowRight: () => (live ? many && go(1) : seek(10000)),
        ArrowLeft: () => (live ? many && go(-1) : seek(-10000)),
        ArrowUp: () => many && go(1),
        ArrowDown: () => many && go(-1),
        PageUp: () => many && go(1),
        PageDown: () => many && go(-1),
        ' ': () => controls.current?.toggle(),
        Enter: () => controls.current?.toggle(),
        Escape: minimize,
        Backspace: minimize,
        f: toggleFullscreen,
        m: () => shared.setMuted(!shared.muted),
      };
      const action = actions[e.key];
      if (!action) return;
      e.preventDefault();
      poke.current?.();
      action();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const fav = favorites.has(channel.url);
  const flag = countryByCode(channel.country)?.flag;
  const groupLabel = detectCountry(channel.group).label;
  const nowPlaying = programs.find((p) => p.start <= Date.now() && p.end > Date.now())?.title;

  return (
    <View
      style={
        minimized
          ? [styles.mini, { bottom: bottomOffset + 8 }]
          : [styles.full, !landscape && { paddingTop: insets.top, paddingBottom: insets.bottom }]
      }
    >
      <View style={minimized ? styles.miniVideo : landscape ? styles.videoLandscape : styles.videoPortrait}>
        {!failure && (
          <EngineVideo
            url={channel.url}
            title={channel.name}
            compact={minimized}
            muted={shared.muted}
            fit={shared.fit}
            startAt={startAt}
            controls={controls}
            onStatus={onStatus}
            onFailure={setFailure}
          />
        )}

        {failure && (
          <View style={[styles.overlay, { backgroundColor: '#000' }]}>
            <Ionicons name="alert-circle-outline" size={minimized ? 22 : 40} color={colors.danger} />
            {!minimized && (
              <>
                <Text style={styles.errorTitle}>Este {NOUN[channel.kind]} no se puede reproducir</Text>
                <Text style={styles.errorText}>
                  {blockedOnWeb
                    ? 'Tu proveedor no permite ver este canal desde la versión web. Usa la app instalada en el móvil.'
                    : unsupported
                    ? `El formato .${ext} necesita el reproductor VLC, que solo funciona en la app compilada (no en Expo Go).`
                    : 'Puede estar caído o usar un formato no compatible.'}
                </Text>
                <Text style={styles.errorDetail} numberOfLines={2}>
                  {[ext && `Formato: .${ext}`, failure].filter(Boolean).join(' · ')}
                </Text>
              </>
            )}
          </View>
        )}

        {!minimized && (
          <PlayerOverlay
            title={channel.name}
            subtitle={[flag, nowPlaying ?? groupLabel].filter(Boolean).join('  ')}
            status={status}
            live={live}
            failed={!!failure}
            small={!landscape}
            controls={controls}
            poke={poke}
            favorite={fav}
            muted={shared.muted}
            fit={shared.fit}
            fullscreen={fullscreen}
            onToggleFavorite={() => toggleFavorite(channel)}
            onToggleMute={() => shared.setMuted(!shared.muted)}
            onToggleFit={() => shared.setFit(shared.fit === 'contain' ? 'cover' : 'contain')}
            onToggleFullscreen={toggleFullscreen}
            onMinimize={minimize}
            onClose={close}
            onPrev={many ? () => go(-1) : undefined}
            onNext={many ? () => go(1) : undefined}
            onOpenList={landscape && many ? () => shared.setListOpen(!shared.listOpen) : undefined}
          />
        )}

        {/* En horizontal, la lista de canales sale como panel lateral. */}
        {landscape && many && shared.listOpen && (
          <View style={styles.panel}>
            <View style={styles.panelHeader}>
              <Text style={styles.listTitle}>{LIST_TITLE[channel.kind]}</Text>
              <Pressable onPress={() => shared.setListOpen(false)} hitSlop={10} accessibilityLabel="Cerrar lista">
                <Ionicons name="close" size={22} color={colors.text} />
              </Pressable>
            </View>
            <ZapList list={list} index={index} onSelect={onIndexChange} />
          </View>
        )}
      </View>

      {minimized ? (
        <>
          <Pressable style={styles.miniInfo} onPress={() => setMinimized(false)} accessibilityLabel="Abrir reproductor">
            <Text style={styles.miniName} numberOfLines={1}>
              {channel.name}
            </Text>
            <Text style={styles.miniGroup} numberOfLines={1}>
              {nowPlaying ?? groupLabel}
            </Text>
          </Pressable>
          <Pressable
            hitSlop={8}
            style={styles.miniBtn}
            onPress={() => controls.current?.toggle()}
            accessibilityLabel={status.playing ? 'Pausar' : 'Reproducir'}
          >
            <Ionicons name={status.playing ? 'pause' : 'play'} size={22} color={colors.text} />
          </Pressable>
          <Pressable hitSlop={8} style={styles.miniBtn} onPress={close} accessibilityLabel="Cerrar">
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
        </>
      ) : (
        !landscape && (
          <View style={styles.info}>
            <View style={styles.now}>
              <ChannelLogo channel={channel} size={52} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={2}>
                  {channel.name}
                </Text>
                <Text style={styles.group} numberOfLines={1}>
                  {flag ? `${flag}  ` : ''}
                  {groupLabel}
                </Text>
              </View>
            </View>

            {programs.length > 0 && (
              <View style={styles.epg}>
                <EpgBlock programs={programs} />
              </View>
            )}

            {many && (
              <>
                <View style={styles.listHeader}>
                  <Text style={styles.listTitle}>{LIST_TITLE[channel.kind]}</Text>
                  <Text style={styles.listCount}>
                    {index + 1} de {list.length}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <ZapList list={list} index={index} onSelect={onIndexChange} />
                </View>
              </>
            )}
          </View>
        )
      )}
    </View>
  );
}

/** Reproductor a pantalla completa que se puede minimizar a una barra sobre las pestañas. */
export default function Player(props: Props) {
  const [muted, setMuted] = useState(false);
  const [fit, setFit] = useState<Fit>('contain');
  const [listOpen, setListOpen] = useState(false);
  const channel = props.list[props.index];
  if (!channel) return null;
  return <Body key={channel.id} {...props} shared={{ muted, fit, listOpen, setMuted, setFit, setListOpen }} />;
}

const styles = StyleSheet.create({
  full: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.bg },
  mini: {
    position: 'absolute',
    left: 8,
    right: 8,
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    overflow: 'hidden',
    paddingRight: 6,
  },
  videoPortrait: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000' },
  videoLandscape: { flex: 1, backgroundColor: '#000' },
  miniVideo: { width: 112, height: 64, backgroundColor: '#000' },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    gap: 6,
  },
  errorTitle: { color: '#fff', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  errorText: { color: colors.textDim, fontSize: 13, textAlign: 'center' },
  errorDetail: { color: colors.textDim, fontSize: 11, textAlign: 'center', opacity: 0.8, marginTop: 2 },
  panel: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: 320,
    backgroundColor: colors.panel,
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
  },
  panelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, paddingBottom: 10 },
  miniInfo: { flex: 1, height: '100%', justifyContent: 'center', paddingHorizontal: 12 },
  miniName: { color: colors.text, fontSize: 14, fontWeight: '700' },
  miniGroup: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  miniBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  info: { flex: 1 },
  now: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, paddingBottom: 12 },
  name: { color: colors.text, fontSize: 20, fontWeight: '800' },
  group: { color: colors.textDim, fontSize: 14, marginTop: 3 },
  epg: { paddingHorizontal: 16, paddingBottom: 8 },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
  },
  listTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  listCount: { color: colors.textDim, fontSize: 13, fontWeight: '600' },
});
