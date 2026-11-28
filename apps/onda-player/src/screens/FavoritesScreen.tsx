import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ChannelList from '../components/ChannelList';
import { isAdult, usePrefs } from '../prefs';
import { useStore } from '../store';
import { colors } from '../theme';
import type { Channel } from '../types';

export default function FavoritesScreen({ onPlay }: { onPlay: (list: Channel[], index: number) => void }) {
  const { favorites } = useStore();
  const { hidden } = usePrefs();
  const list = useMemo(
    () => [...favorites.values()].filter((c) => !hidden || !isAdult(c.group)),
    [favorites, hidden]
  );

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.header}>
        <Text style={styles.title}>Favoritos</Text>
        {!!list.length && <Text style={styles.count}>{list.length}</Text>}
      </View>
      <ChannelList
        channels={list}
        onPlay={onPlay}
        emptyIcon="star-outline"
        emptyTitle="Aún no tienes favoritos"
        emptyText="Toca la estrella de un canal, película o serie para guardarlo aquí."
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'baseline', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  title: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  count: { color: colors.textDim, fontSize: 16, fontWeight: '600' },
});
