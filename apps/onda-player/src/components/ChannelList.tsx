import { Ionicons } from '@expo/vector-icons';
import React, { useCallback } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useStore } from '../store';
import { colors } from '../theme';
import type { Channel } from '../types';
import ChannelRow, { ROW_HEIGHT } from './ChannelRow';

type Props = {
  channels: Channel[];
  onPlay: (list: Channel[], index: number) => void;
  emptyIcon?: keyof typeof Ionicons.glyphMap;
  emptyTitle?: string;
  emptyText?: string;
};

export default function ChannelList({
  channels,
  onPlay,
  emptyIcon = 'tv-outline',
  emptyTitle = 'Sin resultados',
  emptyText = 'Prueba con otra búsqueda.',
}: Props) {
  const { favorites, toggleFavorite } = useStore();
  const play = useCallback((c: Channel) => onPlay(channels, channels.indexOf(c)), [onPlay, channels]);

  const renderItem = useCallback(
    ({ item }: { item: Channel }) => (
      <ChannelRow
        channel={item}
        favorite={favorites.has(item.url)}
        onPress={play}
        onToggleFavorite={toggleFavorite}
      />
    ),
    [favorites, play, toggleFavorite]
  );

  return (
    <FlatList
      data={channels}
      keyExtractor={(c) => c.id}
      renderItem={renderItem}
      getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
      initialNumToRender={12}
      windowSize={9}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={channels.length ? { paddingBottom: 16 } : { flex: 1 }}
      ListEmptyComponent={
        <View style={styles.center}>
          <Ionicons name={emptyIcon} size={44} color={colors.textDim} />
          <Text style={styles.title}>{emptyTitle}</Text>
          <Text style={styles.text}>{emptyText}</Text>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  title: { color: colors.text, fontSize: 18, fontWeight: '700', marginTop: 6, textAlign: 'center' },
  text: { color: colors.textDim, fontSize: 14, textAlign: 'center', lineHeight: 20 },
});
