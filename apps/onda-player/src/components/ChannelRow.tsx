import { Ionicons } from '@expo/vector-icons';
import React, { memo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { countryByCode, detectCountry } from '../country';
import { colors, radius } from '../theme';
import type { Channel } from '../types';
import { viewable } from '../net';

export const ROW_HEIGHT = 72;

type Props = {
  channel: Channel;
  favorite: boolean;
  onPress: (c: Channel) => void;
  onToggleFavorite: (c: Channel) => void;
};

const QUALITY = /\b(4K|UHD|FHD|HD|SD)\b/i;

export const ChannelLogo = ({ channel, size = 48 }: { channel: Channel; size?: number }) => {
  const [failed, setFailed] = useState(false);
  const box = { width: size, height: size, borderRadius: radius.sm };
  if (channel.logo && !failed) {
    return (
      <View style={[styles.logoBox, box]}>
        <Image
          source={{ uri: viewable(channel.logo) }}
          style={{ width: size - 10, height: size - 10 }}
          resizeMode="contain"
          onError={() => setFailed(true)}
        />
      </View>
    );
  }
  return (
    <View style={[styles.logoBox, box]}>
      <Text style={[styles.initials, { fontSize: size * 0.34 }]}>
        {channel.name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toUpperCase() || 'TV'}
      </Text>
    </View>
  );
};

function Row({ channel, favorite, onPress, onToggleFavorite }: Props) {
  const quality = channel.name.match(QUALITY)?.[1].toUpperCase();
  const flag = countryByCode(channel.country)?.flag;
  return (
    <Pressable
      onPress={() => onPress(channel)}
      android_ripple={{ color: colors.surfaceHi }}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      <ChannelLogo channel={channel} />
      <View style={styles.texts}>
        <View style={styles.nameLine}>
          <Text style={styles.name} numberOfLines={1}>
            {(quality && channel.name.replace(QUALITY, '').replace(/\s{2,}/g, ' ').trim()) || channel.name}
          </Text>
          {quality && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{quality}</Text>
            </View>
          )}
        </View>
        <Text style={styles.group} numberOfLines={1}>
          {flag ? `${flag}  ` : ''}
          {detectCountry(channel.group).label}
        </Text>
      </View>
      <Pressable
        hitSlop={12}
        onPress={() => onToggleFavorite(channel)}
        accessibilityLabel={favorite ? 'Quitar de favoritos' : 'Añadir a favoritos'}
      >
        <Ionicons
          name={favorite ? 'star' : 'star-outline'}
          size={21}
          color={favorite ? colors.gold : colors.textDim}
        />
      </Pressable>
    </Pressable>
  );
}

export default memo(Row);

const styles = StyleSheet.create({
  row: { height: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 14 },
  logoBox: {
    backgroundColor: colors.logoBg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initials: { color: colors.logoText, fontWeight: '700' },
  texts: { flex: 1 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { color: colors.text, fontSize: 16, fontWeight: '600', flexShrink: 1 },
  badge: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  badgeText: { color: colors.textDim, fontSize: 10, fontWeight: '700', letterSpacing: 0.4 },
  group: { color: colors.textDim, fontSize: 13, marginTop: 4 },
});
