import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import ChannelList from '../components/ChannelList';
import PosterGrid from '../components/PosterGrid';
import { countryByCode, detectCountry, type Country } from '../country';
import { isAdult, usePrefs } from '../prefs';
import { useStore } from '../store';
import { detectTopic, type Topic } from '../topics';
import { colors, radius, shadow } from '../theme';
import type { Channel, Kind } from '../types';
import { useScreen } from '../screen';
import { viewable } from '../net';

type Props = {
  onPlay: (list: Channel[], index: number) => void;
  onGoToLists: () => void;
};

type Category = { group: string; label: string; country?: Country; topic?: Topic; count: number };
type TopicChip = { topic: Topic; count: number };
type CountryChip = { country: Country; count: number };

const KINDS: { key: Kind; label: string; noun: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'live', label: 'En directo', noun: 'canales', icon: 'radio-outline' },
  { key: 'movie', label: 'Películas', noun: 'películas', icon: 'film-outline' },
  { key: 'series', label: 'Series', noun: 'series', icon: 'albums-outline' },
];

const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `${n}`);

export default function ChannelsScreen({ onPlay, onGoToLists }: Props) {
  const { sections, ensureSection, retrySection, active, refresh } = useStore();
  const [kind, setKind] = useState<Kind>('live');
  const [query, setQuery] = useState('');
  const section = sections[kind];
  const { hidden, continueWatching } = usePrefs();
  const channels = useMemo(
    () => (hidden ? section.items.filter((c) => !isAdult(c.group)) : section.items),
    [section.items, hidden]
  );
  const resume = useMemo(
    () => (hidden ? continueWatching.filter((r) => !isAdult(r.item.group)) : continueWatching),
    [continueWatching, hidden]
  );
  const loading = section.status === 'loading' || section.status === 'idle';
  const error = section.error;
  const noun = KINDS.find((k) => k.key === kind)!.noun;

  // Películas y series se piden la primera vez que se abren.
  useEffect(() => {
    ensureSection(kind);
  }, [kind, section.status]);

  const changeKind = (next: Kind) => {
    setKind(next);
    setQuery('');
    setCountryCode(null);
    setTopicKey(null);
    setOpenGroup(null);
  };
  const [countryCode, setCountryCode] = useState<string | null>(null);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  // Más columnas en tablet y en la tele; dos en el móvil.
  const { width } = useScreen();
  const columns = Math.max(2, Math.min(6, Math.floor((width - 32 + 12) / (172 + 12))));
  const cardWidth = Math.floor((width - 32 - 12 * (columns - 1)) / columns);
  const [topicKey, setTopicKey] = useState<string | null>(null);

  // Al cambiar de lista se vuelve al principio.
  useEffect(() => {
    changeKind('live');
  }, [active.id]);

  // Botón "atrás" de Android: cierra la categoría abierta.
  useEffect(() => {
    if (!openGroup) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpenGroup(null);
      return true;
    });
    return () => sub.remove();
  }, [openGroup]);

  const { categories, countries, topics } = useMemo(() => {
    const cats = new Map<string, Category>();
    const byCountry = new Map<string, number>();
    for (const c of channels) {
      let cat = cats.get(c.group);
      if (!cat) {
        const d = detectCountry(c.group);
        cat = {
          group: c.group,
          label: d.label,
          country: d.country ?? countryByCode(c.country),
          topic: detectTopic(c.group),
          count: 0,
        };
        cats.set(c.group, cat);
      }
      cat.count++;
      if (c.country) byCountry.set(c.country, (byCountry.get(c.country) ?? 0) + 1);
    }
    const chips: CountryChip[] = [];
    for (const [code, count] of byCountry) {
      const country = countryByCode(code);
      if (country) chips.push({ country, count });
    }
    chips.sort((a, b) => b.count - a.count);
    const byTopic = new Map<string, TopicChip>();
    for (const cat of cats.values()) {
      if (!cat.topic) continue;
      const chip = byTopic.get(cat.topic.key);
      if (chip) chip.count += cat.count;
      else byTopic.set(cat.topic.key, { topic: cat.topic, count: cat.count });
    }
    const topicChips = [...byTopic.values()].sort((a, b) => b.count - a.count);
    return { categories: [...cats.values()], countries: chips, topics: topicChips };
  }, [channels]);

  const visibleCategories = useMemo(
    () =>
      categories.filter(
        (c) => (!countryCode || c.country?.code === countryCode) && (!topicKey || c.topic?.key === topicKey)
      ),
    [categories, countryCode, topicKey]
  );

  const q = query.trim().toLowerCase();
  const results = useMemo(() => {
    if (q) return channels.filter((c) => c.name.toLowerCase().includes(q));
    if (openGroup) return channels.filter((c) => c.group === openGroup);
    return categories.length <= 1 ? channels : [];
  }, [channels, q, openGroup, categories.length]);

  const opened = openGroup ? categories.find((c) => c.group === openGroup) : undefined;
  const showChannels = !!q || !!opened || categories.length <= 1;

  return (
    <View style={styles.flex}>
      {opened && !q ? (
        <View style={styles.subHeader}>
          <Pressable onPress={() => setOpenGroup(null)} hitSlop={12} accessibilityLabel="Volver">
            <Ionicons name="chevron-back" size={26} color={colors.text} />
          </Pressable>
          <View style={styles.flex}>
            <Text style={styles.subTitle} numberOfLines={1}>
              {opened.label}
            </Text>
            <Text style={styles.subMeta} numberOfLines={1}>
              {opened.country ? `${opened.country.flag}  ${opened.country.name} · ` : ''}
              {opened.count} {noun}
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text style={styles.brand}>ONDA PLAYER</Text>
            <Text style={styles.title}>Inicio</Text>
          </View>
          {active.kind !== 'demo' && (
            <Pressable
              onPress={refresh}
              disabled={sections.live.status === 'loading'}
              style={styles.refreshBtn}
              hitSlop={6}
              accessibilityLabel="Actualizar lista"
            >
              <Ionicons name="refresh" size={17} color={colors.textDim} />
            </Pressable>
          )}
          <Pressable onPress={onGoToLists} style={styles.listPill} hitSlop={8}>
            <Ionicons name="albums-outline" size={14} color={colors.textDim} />
            <Text style={styles.listPillText} numberOfLines={1}>
              {active.name}
            </Text>
            <Ionicons name="chevron-down" size={14} color={colors.textDim} />
          </Pressable>
        </View>
      )}

      {!(opened && !q) && (
        <View style={styles.segment}>
          {KINDS.map((k) => {
            const on = k.key === kind;
            return (
              <Pressable key={k.key} onPress={() => changeKind(k.key)} style={[styles.segBtn, on && styles.segOn]}>
                <Ionicons name={k.icon} size={15} color={on ? colors.onAccent : colors.textDim} />
                <Text style={[styles.segText, on && { color: colors.onAccent }]}>{k.label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.textDim} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={channels.length ? `Buscar entre ${compact(channels.length)} ${noun}` : `Buscar ${noun}`}
          placeholderTextColor={colors.textDim}
          style={styles.searchInput}
          autoCorrect={false}
          returnKeyType="search"
        />
        {!!query && (
          <Pressable onPress={() => setQuery('')} hitSlop={10}>
            <Ionicons name="close-circle" size={18} color={colors.textDim} />
          </Pressable>
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} size="large" />
          <Text style={styles.dim}>Cargando {noun}…</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Ionicons name="cloud-offline-outline" size={44} color={colors.danger} />
          <Text style={styles.emptyTitle}>No se pudo cargar</Text>
          <Text style={styles.dim}>{error}</Text>
          <Pressable style={styles.button} onPress={() => retrySection(kind)}>
            <Text style={styles.buttonText}>Reintentar</Text>
          </Pressable>
        </View>
      ) : !channels.length ? (
        <View style={styles.center}>
          <Ionicons name={KINDS.find((k) => k.key === kind)!.icon} size={44} color={colors.textDim} />
          <Text style={styles.emptyTitle}>Esta lista no tiene {noun}</Text>
          <Text style={styles.dim}>Prueba con otra lista o con otra sección.</Text>
        </View>
      ) : showChannels ? (
        kind === 'live' ? (
          <ChannelList channels={results} onPlay={onPlay} />
        ) : (
          <PosterGrid items={results} onPlay={onPlay} />
        )
      ) : (
        <FlatList
          key={`categories-${columns}`}
          data={visibleCategories}
          keyExtractor={(c) => c.group}
          numColumns={columns}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.grid}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={14}
          ListHeaderComponent={
            <>
              {resume.length > 0 && (
                <>
                  <Text style={styles.section}>Continuar viendo</Text>
                  <FlatList
                    horizontal
                    data={resume}
                    keyExtractor={(r) => r.item.url}
                    showsHorizontalScrollIndicator={false}
                    style={styles.chipsBleed}
                    contentContainerStyle={styles.resumeRow}
                    renderItem={({ item: r }) => (
                      <Pressable
                        onPress={() => onPlay([r.item], 0)}
                        style={({ pressed }) => [styles.resume, pressed && { opacity: 0.75 }]}
                      >
                        <View style={styles.resumePoster}>
                          {r.item.logo ? (
                            <Image source={{ uri: viewable(r.item.logo) }} style={styles.resumeImage} resizeMode="cover" />
                          ) : (
                            <Ionicons name="film-outline" size={24} color={colors.textDim} />
                          )}
                          <View style={styles.resumePlay}>
                            <Ionicons name="play" size={14} color="#fff" />
                          </View>
                          <View style={styles.resumeBar}>
                            <View style={[styles.resumeFill, { width: `${(r.position / r.duration) * 100}%` }]} />
                          </View>
                        </View>
                        <Text style={styles.resumeTitle} numberOfLines={2}>
                          {r.item.name}
                        </Text>
                      </Pressable>
                    )}
                  />
                </>
              )}
              {countries.length > 1 && (
                <>
                  <Text style={styles.section}>Países</Text>
                  <FlatList
                    horizontal
                    data={countries}
                    keyExtractor={(c) => c.country.code}
                    showsHorizontalScrollIndicator={false}
                    style={styles.chipsBleed}
                    contentContainerStyle={styles.chips}
                    ListHeaderComponent={
                      <Pressable
                        onPress={() => setCountryCode(null)}
                        style={[styles.chip, !countryCode && styles.chipOn]}
                      >
                        <Ionicons name="globe-outline" size={16} color={!countryCode ? colors.onAccent : colors.textDim} />
                        <Text style={[styles.chipText, !countryCode && styles.chipTextOn]}>Todos</Text>
                      </Pressable>
                    }
                    renderItem={({ item }) => {
                      const on = item.country.code === countryCode;
                      return (
                        <Pressable
                          onPress={() => setCountryCode(on ? null : item.country.code)}
                          style={[styles.chip, on && styles.chipOn]}
                        >
                          <Text style={styles.chipFlag}>{item.country.flag}</Text>
                          <Text style={[styles.chipText, on && styles.chipTextOn]}>{item.country.name}</Text>
                          <Text style={[styles.chipCount, on && { color: colors.onAccentDim }]}>
                            {compact(item.count)}
                          </Text>
                        </Pressable>
                      );
                    }}
                  />
                </>
              )}
              {topics.length > 1 && (
                <>
                  <Text style={styles.section}>Temas</Text>
                  <FlatList
                    horizontal
                    data={topics}
                    keyExtractor={(t) => t.topic.key}
                    showsHorizontalScrollIndicator={false}
                    style={styles.chipsBleed}
                    contentContainerStyle={styles.chips}
                    renderItem={({ item }) => {
                      const on = item.topic.key === topicKey;
                      return (
                        <Pressable
                          onPress={() => setTopicKey(on ? null : item.topic.key)}
                          style={[styles.chip, on && styles.chipOn]}
                        >
                          <Ionicons name={item.topic.icon} size={16} color={on ? colors.onAccent : colors.accent} />
                          <Text style={[styles.chipText, on && styles.chipTextOn]}>{item.topic.label}</Text>
                          <Text style={[styles.chipCount, on && { color: colors.onAccentDim }]}>
                            {compact(item.count)}
                          </Text>
                        </Pressable>
                      );
                    }}
                  />
                </>
              )}
              <Text style={styles.section}>
                Categorías <Text style={styles.sectionCount}>{visibleCategories.length}</Text>
              </Text>
            </>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => setOpenGroup(item.group)}
              android_ripple={{ color: colors.surfaceHi }}
              style={({ pressed }) => [styles.card, { width: cardWidth }, pressed && { opacity: 0.75 }]}
            >
              <View style={styles.cardTop}>
                {item.country ? (
                  <Text style={styles.cardFlag}>{item.country.flag}</Text>
                ) : (
                  <View style={styles.cardIcon}>
                    <Ionicons name={item.topic?.icon ?? 'tv-outline'} size={18} color={colors.accent} />
                  </View>
                )}
                <Text style={styles.cardCount}>{compact(item.count)}</Text>
              </View>
              <Text style={styles.cardLabel} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.8}>
                {item.label}
              </Text>
              {(item.country || item.topic) && (
                <Text style={styles.cardCountry} numberOfLines={1}>
                  {[item.country?.name, item.topic?.label].filter(Boolean).join(' · ')}
                </Text>
              )}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 12,
  },
  brand: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 2 },
  title: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5, marginTop: 2 },
  listPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    maxWidth: '45%',
    marginBottom: 4,
  },
  listPillText: { color: colors.text, fontWeight: '600', fontSize: 13, flexShrink: 1 },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 4,
    marginHorizontal: 16,
    marginTop: 14,
  },
  segBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radius.sm,
  },
  segOn: { backgroundColor: colors.accent },
  segText: { color: colors.textDim, fontWeight: '700', fontSize: 13 },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  subHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 10 },
  subTitle: { color: colors.text, fontSize: 20, fontWeight: '800' },
  subMeta: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    height: 46,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: 0 },
  section: { color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 18, marginBottom: 10 },
  sectionCount: { color: colors.textDim, fontSize: 14, fontWeight: '600' },
  chipsBleed: { marginHorizontal: -16 },
  resumeRow: { paddingHorizontal: 16, gap: 10 },
  resume: { width: 104 },
  resumePoster: {
    width: 104,
    height: 150,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  resumeImage: { width: '100%', height: '100%' },
  resumePlay: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(10,13,18,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resumeBar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(255,255,255,0.25)' },
  resumeFill: { height: '100%', backgroundColor: colors.accent },
  resumeTitle: { color: colors.text, fontSize: 12, fontWeight: '600', lineHeight: 16, marginTop: 6 },
  chips: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipFlag: { fontSize: 18 },
  chipText: { color: colors.text, fontWeight: '600', fontSize: 14 },
  chipTextOn: { color: colors.onAccent },
  chipCount: { color: colors.textDim, fontSize: 12, fontWeight: '600' },
  grid: { paddingHorizontal: 16, paddingBottom: 24 },
  gridRow: { gap: 12, marginBottom: 12 },
  card: {
    minHeight: 112,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: 14,
    ...shadow,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  cardFlag: { fontSize: 28, lineHeight: 34 },
  cardIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardCount: { color: colors.textDim, fontSize: 12, fontWeight: '700' },
  cardLabel: { color: colors.text, fontSize: 15, fontWeight: '700', lineHeight: 20 },
  cardCountry: { color: colors.textDim, fontSize: 12, marginTop: 3 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  emptyTitle: { color: colors.text, fontSize: 18, fontWeight: '700', marginTop: 6, textAlign: 'center' },
  dim: { color: colors.textDim, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  button: {
    marginTop: 10,
    backgroundColor: colors.accent,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: radius.pill,
  },
  buttonText: { color: colors.onAccent, fontWeight: '700', fontSize: 15 },
});
