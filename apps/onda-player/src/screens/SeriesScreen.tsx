import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { countryByCode } from '../country';
import { useStore } from '../store';
import { colors, radius } from '../theme';
import type { Channel, Season } from '../types';
import { viewable } from '../net';

type Props = {
  series: Channel;
  onBack: () => void;
  onPlay: (list: Channel[], index: number) => void;
};

export default function SeriesScreen({ series, onBack, onPlay }: Props) {
  const { loadEpisodes, favorites, toggleFavorite } = useStore();
  const [seasons, setSeasons] = useState<Season[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const fav = favorites.has(series.url);
  const flag = countryByCode(series.country)?.flag;

  useEffect(() => {
    let alive = true;
    setSeasons(null);
    setError(null);
    loadEpisodes(series)
      .then((s) => alive && (setSeasons(s), setCurrent(0)))
      .catch((e) => alive && setError(e?.message || 'No se pudieron cargar los episodios'));
    return () => {
      alive = false;
    };
  }, [series.id, attempt]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const episodes = seasons?.[current]?.episodes ?? [];

  return (
    <View style={styles.flex}>
      <View style={styles.header}>
        <Pressable onPress={onBack} hitSlop={12} accessibilityLabel="Volver">
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Serie</Text>
        <Pressable onPress={() => toggleFavorite(series)} hitSlop={12}>
          <Ionicons name={fav ? 'star' : 'star-outline'} size={22} color={fav ? colors.gold : colors.text} />
        </Pressable>
      </View>

      <View style={styles.hero}>
        <View style={styles.cover}>
          {series.logo ? (
            <Image source={{ uri: viewable(series.logo) }} style={styles.coverImage} resizeMode="cover" />
          ) : (
            <Ionicons name="albums-outline" size={28} color={colors.textDim} />
          )}
        </View>
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={3}>
            {series.name}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {flag ? `${flag}  ` : ''}
            {seasons ? `${seasons.length} temporada${seasons.length === 1 ? '' : 's'}` : series.group}
          </Text>
        </View>
      </View>

      {error ? (
        <View style={styles.center}>
          <Ionicons name="cloud-offline-outline" size={40} color={colors.danger} />
          <Text style={styles.dim}>{error}</Text>
          <Pressable style={styles.button} onPress={() => setAttempt((n) => n + 1)}>
            <Text style={styles.buttonText}>Reintentar</Text>
          </Pressable>
        </View>
      ) : !seasons ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
        </View>
      ) : !seasons.length ? (
        <View style={styles.center}>
          <Text style={styles.dim}>Esta serie no tiene episodios disponibles.</Text>
        </View>
      ) : (
        <>
          <View>
            <FlatList
              horizontal
              data={seasons}
              keyExtractor={(s) => `${s.season}`}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
              renderItem={({ item, index }) => {
                const on = index === current;
                return (
                  <Pressable onPress={() => setCurrent(index)} style={[styles.chip, on && styles.chipOn]}>
                    <Text style={[styles.chipText, on && { color: colors.onAccent }]}>Temporada {item.season}</Text>
                  </Pressable>
                );
              }}
            />
          </View>
          <FlatList
            data={episodes}
            keyExtractor={(e) => e.id}
            contentContainerStyle={{ paddingBottom: 16 }}
            renderItem={({ item, index }) => (
              <Pressable
                onPress={() => onPlay(episodes, index)}
                android_ripple={{ color: colors.surfaceHi }}
                style={({ pressed }) => [styles.episode, pressed && { opacity: 0.7 }]}
              >
                <View style={styles.play}>
                  <Ionicons name="play" size={16} color={colors.accent} />
                </View>
                <Text style={styles.episodeName} numberOfLines={2}>
                  {item.name}
                </Text>
              </Pressable>
            )}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 6,
  },
  headerTitle: { color: colors.textDim, fontSize: 13, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase' },
  hero: { flexDirection: 'row', gap: 16, padding: 16, alignItems: 'center' },
  cover: {
    width: 96,
    height: 144,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  coverImage: { width: '100%', height: '100%' },
  name: { color: colors.text, fontSize: 22, fontWeight: '800', lineHeight: 27 },
  meta: { color: colors.textDim, fontSize: 14, marginTop: 6 },
  chips: { paddingHorizontal: 16, paddingBottom: 10, gap: 8 },
  chip: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.text, fontWeight: '600', fontSize: 14 },
  episode: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
  play: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  episodeName: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '600', lineHeight: 20 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  dim: { color: colors.textDim, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  button: { backgroundColor: colors.accent, paddingHorizontal: 22, paddingVertical: 12, borderRadius: radius.pill },
  buttonText: { color: colors.onAccent, fontWeight: '700', fontSize: 15 },
});
