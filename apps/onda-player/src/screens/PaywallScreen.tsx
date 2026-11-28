import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PREMIUM_BENEFITS, purchasePremium, restorePremium } from '../premium';
import { usePrefs } from '../prefs';
import { colors, radius, shadow } from '../theme';

export default function PaywallScreen() {
  const { premium, setPremium, closePaywall } = usePrefs();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const buy = async () => {
    setBusy(true);
    setMessage(null);
    const result = await purchasePremium();
    setBusy(false);
    if (result === 'purchased') setPremium(true);
    else setMessage('Las compras aún no están disponibles en esta versión.');
  };

  const restore = async () => {
    setBusy(true);
    setMessage(null);
    const result = await restorePremium();
    setBusy(false);
    if (result === 'purchased') setPremium(true);
    else setMessage('No se ha encontrado ninguna compra anterior.');
  };

  return (
    <View style={styles.flex}>
      <View style={styles.header}>
        <Pressable onPress={closePaywall} hitSlop={12} accessibilityLabel="Cerrar">
          <Ionicons name="close" size={28} color={colors.text} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.badge}>
          <Ionicons name="diamond" size={30} color={colors.gold} />
        </View>
        <Text style={styles.title}>Onda Player Premium</Text>
        <Text style={styles.subtitle}>
          {premium ? 'Ya tienes Premium activo. Gracias por tu apoyo.' : 'Un solo pago, para siempre. Sin suscripción.'}
        </Text>

        <View style={styles.card}>
          {PREMIUM_BENEFITS.map((b, i) => (
            <View key={b.title} style={[styles.row, i > 0 && styles.divider]}>
              <View style={styles.icon}>
                <Ionicons name={b.icon} size={20} color={colors.accent} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{b.title}</Text>
                <Text style={styles.rowText}>{b.text}</Text>
              </View>
              {premium && <Ionicons name="checkmark-circle" size={22} color={colors.accent} />}
            </View>
          ))}
        </View>

        {!premium && (
          <Pressable style={[styles.button, busy && { opacity: 0.6 }]} onPress={buy} disabled={busy}>
            {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.buttonText}>Hazte Premium</Text>}
          </Pressable>
        )}
        {!premium && (
          <Pressable onPress={restore} disabled={busy} hitSlop={8} style={styles.restore}>
            <Text style={styles.restoreText}>Restaurar compra</Text>
          </Pressable>
        )}
        {!!message && <Text style={styles.note}>{message}</Text>}
        {__DEV__ && (
          <Text style={styles.note}>
            Modo de prueba: {premium ? 'Premium activado sin pago.' : 'el botón activa Premium sin cobrar.'} Los pagos
            reales se conectan al publicar en las tiendas.
          </Text>
        )}
        {__DEV__ && premium && (
          <Pressable onPress={() => setPremium(false)} hitSlop={8}>
            <Text style={[styles.note, { color: colors.accent }]}>Volver a la versión gratuita (prueba)</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, paddingTop: 10 },
  content: { padding: 20, paddingTop: 4, alignItems: 'center' },
  badge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.5, marginTop: 16, textAlign: 'center' },
  subtitle: { color: colors.textDim, fontSize: 15, marginTop: 6, textAlign: 'center' },
  card: {
    alignSelf: 'stretch',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    marginTop: 24,
    ...shadow,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  rowText: { color: colors.textDim, fontSize: 13, marginTop: 2, lineHeight: 18 },
  button: {
    alignSelf: 'stretch',
    height: 54,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
  },
  buttonText: { color: colors.onAccent, fontSize: 17, fontWeight: '800' },
  restore: { marginTop: 16 },
  restoreText: { color: colors.textDim, fontSize: 14, fontWeight: '700' },
  note: { color: colors.textDim, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 14 },
});
