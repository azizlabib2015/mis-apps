import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePrefs } from '../prefs';
import { colors, radius } from '../theme';
import type { Program } from '../types';

const hour = (ms: number) => {
  const d = new Date(ms);
  return `${`${d.getHours()}`.padStart(2, '0')}:${`${d.getMinutes()}`.padStart(2, '0')}`;
};

/** Guía del canal: qué se emite ahora y después. La lista completa es de Premium. */
export default function EpgBlock({ programs }: { programs: Program[] }) {
  const { premium, openPaywall } = usePrefs();
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const upcoming = programs.filter((p) => p.end > now);
  if (!upcoming.length) return null;
  const [current, ...rest] = upcoming;
  const live = current.start <= now;
  const progress = live ? Math.min(1, (now - current.start) / (current.end - current.start)) : 0;
  const next = premium ? rest.slice(0, 4) : rest.slice(0, 1);

  return (
    <View style={styles.box}>
      <Text style={styles.label}>{live ? 'AHORA' : 'A CONTINUACIÓN'}</Text>
      <Text style={styles.title} numberOfLines={2}>
        {current.title}
      </Text>
      <Text style={styles.time}>
        {hour(current.start)} – {hour(current.end)}
      </Text>
      {live && (
        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${progress * 100}%` }]} />
        </View>
      )}

      {next.map((p) => (
        <View key={p.start} style={styles.nextRow}>
          <Text style={styles.nextTime}>{hour(p.start)}</Text>
          <Text style={styles.nextTitle} numberOfLines={1}>
            {p.title}
          </Text>
        </View>
      ))}

      {!premium && rest.length > 1 && (
        <Pressable onPress={openPaywall} hitSlop={8}>
          <Text style={styles.more}>Ver la guía completa con Premium</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 14,
  },
  label: { color: colors.accent, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  title: { color: colors.text, fontSize: 16, fontWeight: '700', marginTop: 4 },
  time: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  bar: { height: 3, borderRadius: 2, backgroundColor: colors.border, marginTop: 10, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: colors.accent },
  nextRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  nextTime: { color: colors.textDim, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'], width: 44 },
  nextTitle: { flex: 1, color: colors.text, fontSize: 14 },
  more: { color: colors.accent, fontSize: 13, fontWeight: '700', marginTop: 12 },
});
