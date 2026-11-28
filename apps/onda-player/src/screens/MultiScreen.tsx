import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import ChannelList from '../components/ChannelList';
import EngineVideo from '../components/EngineVideo';
import type { PlayerControls } from '../components/playerTypes';
import { isAdult, MAX_SCREENS, usePrefs } from '../prefs';
import { useStore } from '../store';
import { colors, radius } from '../theme';
import type { Channel } from '../types';
import { useScreen } from '../screen';

function Cell({
  channel,
  audio,
  onFocus,
  onRemove,
  onAdd,
}: {
  channel: Channel | null;
  audio: boolean;
  onFocus: () => void;
  onRemove: () => void;
  onAdd: () => void;
}) {
  const controls = useRef<PlayerControls | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [channel?.id]);

  if (!channel) {
    return (
      <Pressable style={[styles.cell, styles.empty]} onPress={onAdd} accessibilityLabel="Añadir canal">
        <Ionicons name="add-circle-outline" size={34} color={colors.accent} />
        <Text style={styles.emptyText}>Añadir canal</Text>
      </Pressable>
    );
  }

  return (
    <View style={[styles.cell, audio && styles.cellAudio]}>
      {failed ? (
        <View style={styles.failed}>
          <Ionicons name="alert-circle-outline" size={26} color={colors.danger} />
          <Text style={styles.failedText}>No se puede reproducir</Text>
        </View>
      ) : (
        <EngineVideo
          key={channel.id}
          url={channel.url}
          title={channel.name}
          compact
          muted={!audio}
          controls={controls}
          onFailure={() => setFailed(true)}
        />
      )}
      <Pressable style={StyleSheet.absoluteFill} onPress={onFocus} accessibilityLabel={`Escuchar ${channel.name}`} />
      <View style={styles.tag} pointerEvents="none">
        <Ionicons name={audio ? 'volume-high' : 'volume-mute'} size={13} color={audio ? colors.accent : '#fff'} />
        <Text style={styles.tagText} numberOfLines={1}>
          {channel.name}
        </Text>
      </View>
      <Pressable style={styles.remove} onPress={onRemove} hitSlop={8} accessibilityLabel="Quitar canal">
        <Ionicons name="close" size={16} color="#fff" />
      </Pressable>
    </View>
  );
}

export default function MultiScreen() {
  const { premium, openPaywall, hidden } = usePrefs();
  const { sections, ensureSection } = useStore();
  const { width, height } = useScreen();
  const [count, setCount] = useState(2);
  const [cells, setCells] = useState<(Channel | null)[]>(() => Array(MAX_SCREENS).fill(null));
  const [audio, setAudio] = useState(0);
  const [picking, setPicking] = useState<number | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    ensureSection('live');
  }, [sections.live.status]);

  const q = query.trim().toLowerCase();
  const options = useMemo(
    () =>
      sections.live.items.filter(
        (c) => (!hidden || !isAdult(c.group)) && (!q || c.name.toLowerCase().includes(q))
      ),
    [sections.live.items, hidden, q]
  );

  if (!premium) {
    return (
      <View style={styles.locked}>
        <View style={styles.lockedIcon}>
          <Ionicons name="grid" size={34} color={colors.accent} />
        </View>
        <Text style={styles.lockedTitle}>Multipantalla</Text>
        <Text style={styles.lockedText}>
          Mira hasta {MAX_SCREENS} canales a la vez: varios partidos, las noticias y tu serie en la misma pantalla.
        </Text>
        <Pressable style={styles.button} onPress={openPaywall}>
          <Ionicons name="diamond" size={16} color={colors.onAccent} />
          <Text style={styles.buttonText}>Desbloquear con Premium</Text>
        </Pressable>
      </View>
    );
  }

  if (picking !== null) {
    return (
      <View style={styles.flex}>
        <View style={styles.pickerHeader}>
          <Pressable onPress={() => setPicking(null)} hitSlop={12} accessibilityLabel="Volver">
            <Ionicons name="chevron-back" size={26} color={colors.text} />
          </Pressable>
          <Text style={styles.pickerTitle}>Elegir canal</Text>
        </View>
        <View style={styles.search}>
          <Ionicons name="search" size={18} color={colors.textDim} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Buscar canal"
            placeholderTextColor={colors.textDim}
            style={styles.searchInput}
            autoCorrect={false}
          />
        </View>
        <ChannelList
          channels={options}
          onPlay={(list, index) => {
            const slot = picking;
            setCells((prev) => prev.map((c, i) => (i === slot ? list[index] : c)));
            setAudio(slot);
            setPicking(null);
            setQuery('');
          }}
        />
      </View>
    );
  }

  const landscape = width > height;
  const columns = count === 2 ? (landscape ? 2 : 1) : 2;

  return (
    <View style={styles.flex}>
      {!landscape && (
        <View style={styles.header}>
          <Text style={styles.title}>Multipantalla</Text>
          <View style={styles.segment}>
            {[2, 4].map((n) => (
              <Pressable key={n} onPress={() => setCount(n)} style={[styles.segBtn, count === n && styles.segOn]}>
                <Text style={[styles.segText, count === n && { color: colors.onAccent }]}>{n}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      <View style={[styles.grid, landscape && { padding: 4 }]}>
        {cells.slice(0, count).map((channel, i) => (
          <View key={i} style={{ width: `${100 / columns}%`, height: `${100 / (count / columns)}%`, padding: 4 }}>
            <Cell
              channel={channel}
              audio={audio === i}
              onFocus={() => setAudio(i)}
              onAdd={() => setPicking(i)}
              onRemove={() => setCells((prev) => prev.map((c, j) => (j === i ? null : c)))}
            />
          </View>
        ))}
      </View>
      {!landscape && <Text style={styles.hint}>Toca una pantalla para escuchar su sonido.</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
  },
  title: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 3,
  },
  segBtn: { width: 44, paddingVertical: 7, borderRadius: radius.sm, alignItems: 'center' },
  segOn: { backgroundColor: colors.accent },
  segText: { color: colors.textDim, fontWeight: '800', fontSize: 14 },
  grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', padding: 12 },
  cell: {
    flex: 1,
    borderRadius: radius.md,
    backgroundColor: '#000',
    borderWidth: 2,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  cellAudio: { borderColor: colors.accent },
  empty: { backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 8, borderStyle: 'dashed' },
  emptyText: { color: colors.textDim, fontSize: 14, fontWeight: '600' },
  failed: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  failedText: { color: colors.textDim, fontSize: 12 },
  tag: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    maxWidth: '75%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(10,13,18,0.75)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  tagText: { color: '#fff', fontSize: 12, fontWeight: '600', flexShrink: 1 },
  remove: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(10,13,18,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { color: colors.textDim, fontSize: 12, textAlign: 'center', paddingBottom: 10 },
  locked: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  lockedIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockedTitle: { color: colors.text, fontSize: 24, fontWeight: '800', marginTop: 18 },
  lockedText: { color: colors.textDim, fontSize: 15, lineHeight: 22, textAlign: 'center', marginTop: 8 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.accent,
    paddingHorizontal: 22,
    height: 50,
    borderRadius: radius.pill,
    marginTop: 24,
  },
  buttonText: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
  pickerHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 10 },
  pickerTitle: { color: colors.text, fontSize: 20, fontWeight: '800' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    margin: 16,
    marginBottom: 8,
    height: 46,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: 0 },
});
