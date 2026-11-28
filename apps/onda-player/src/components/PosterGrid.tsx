import { Ionicons } from '@expo/vector-icons';
import React, { memo, useCallback, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useStore } from '../store';
import { colors, radius } from '../theme';
import type { Channel } from '../types';
import { useScreen } from '../screen';
import { viewable } from '../net';

const GAP = 10;
const PADDING = 16;

type CellProps = {
  item: Channel;
  width: number;
  favorite: boolean;
  onPress: (c: Channel) => void;
  onToggleFavorite: (c: Channel) => void;
};

const Cell = memo(function Cell({ item, width, favorite, onPress, onToggleFavorite }: CellProps) {
  const [failed, setFailed] = useState(false);
  return (
    <Pressable onPress={() => onPress(item)} style={({ pressed }) => [{ width }, pressed && { opacity: 0.75 }]}>
      <View style={[styles.poster, { height: width * 1.5 }]}>
        {item.logo && !failed ? (
          <Image source={{ uri: viewable(item.logo) }} style={styles.image} resizeMode="cover" onError={() => setFailed(true)} />
        ) : (
          <Ionicons name={item.kind === 'series' ? 'albums-outline' : 'film-outline'} size={28} color={colors.textDim} />
        )}
        <Pressable
          hitSlop={8}
          onPress={() => onToggleFavorite(item)}
          style={styles.star}
          accessibilityLabel={favorite ? 'Quitar de favoritos' : 'Añadir a favoritos'}
        >
          <Ionicons name={favorite ? 'star' : 'star-outline'} size={15} color={favorite ? colors.gold : '#fff'} />
        </Pressable>
      </View>
      <Text style={styles.title} numberOfLines={2}>
        {item.name}
      </Text>
    </Pressable>
  );
});

type Props = {
  items: Channel[];
  onPlay: (list: Channel[], index: number) => void;
  emptyTitle?: string;
  emptyText?: string;
};

export default function PosterGrid({
  items,
  onPlay,
  emptyTitle = 'Sin resultados',
  emptyText = 'Prueba con otra búsqueda.',
}: Props) {
  const { favorites, toggleFavorite } = useStore();
  const { width: screen } = useScreen();
  // Tres carátulas por fila en el móvil; más en tablet y en la tele.
  const columns = Math.max(3, Math.min(10, Math.floor((screen - PADDING * 2 + GAP) / (120 + GAP))));
  const width = Math.floor((screen - PADDING * 2 - GAP * (columns - 1)) / columns);
  const play = useCallback((c: Channel) => onPlay(items, items.indexOf(c)), [onPlay, items]);

  return (
    <FlatList
      key={`posters-${columns}-${width}`}
      data={items}
      keyExtractor={(c) => c.id}
      numColumns={columns}
      columnWrapperStyle={{ gap: GAP, marginBottom: 16 }}
      contentContainerStyle={items.length ? styles.content : { flex: 1 }}
      initialNumToRender={12}
      windowSize={7}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      renderItem={({ item }) => (
        <Cell
          item={item}
          width={width}
          favorite={favorites.has(item.url)}
          onPress={play}
          onToggleFavorite={toggleFavorite}
        />
      )}
      ListEmptyComponent={
        <View style={styles.center}>
          <Ionicons name="film-outline" size={44} color={colors.textDim} />
          <Text style={styles.emptyTitle}>{emptyTitle}</Text>
          <Text style={styles.emptyText}>{emptyText}</Text>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: PADDING, paddingTop: 6, paddingBottom: 16 },
  poster: {
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
  star: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(10,13,18,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.text, fontSize: 12, fontWeight: '600', lineHeight: 16, marginTop: 6 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  emptyTitle: { color: colors.text, fontSize: 18, fontWeight: '700', marginTop: 6, textAlign: 'center' },
  emptyText: { color: colors.textDim, fontSize: 14, textAlign: 'center', lineHeight: 20 },
});
