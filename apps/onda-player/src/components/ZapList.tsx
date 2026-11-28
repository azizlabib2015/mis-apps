import { Ionicons } from '@expo/vector-icons';
import React, { memo } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme';
import type { Channel } from '../types';
import { ChannelLogo } from './ChannelRow';

const ROW = 56;

const Row = memo(function Row({ item, active, onPress }: { item: Channel; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: colors.surfaceHi }}
      style={({ pressed }) => [styles.row, active && styles.rowOn, pressed && { opacity: 0.7 }]}
    >
      <ChannelLogo channel={item} size={36} />
      <Text style={[styles.name, active && { color: colors.accent }]} numberOfLines={1}>
        {item.name}
      </Text>
      {active && <Ionicons name="volume-high" size={16} color={colors.accent} />}
    </Pressable>
  );
});

type Props = {
  list: Channel[];
  index: number;
  onSelect: (index: number) => void;
};

/** Lista para cambiar rápido entre los canales (o vídeos) de la selección actual. */
export default function ZapList({ list, index, onSelect }: Props) {
  return (
    <FlatList
      data={list}
      keyExtractor={(c) => c.id}
      getItemLayout={(_, i) => ({ length: ROW, offset: ROW * i, index: i })}
      initialScrollIndex={Math.max(0, Math.min(index - 2, list.length - 1))}
      initialNumToRender={12}
      windowSize={7}
      renderItem={({ item, index: i }) => <Row item={item} active={i === index} onPress={() => onSelect(i)} />}
    />
  );
}

const styles = StyleSheet.create({
  row: { height: ROW, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  rowOn: { backgroundColor: colors.accentSoft },
  name: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '600' },
});
