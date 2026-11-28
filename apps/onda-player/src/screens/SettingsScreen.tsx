import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { ago } from '../format';
import { usePrefs } from '../prefs';
import { useStore } from '../store';
import { colors, radius, shadow } from '../theme';

type Ask = { title: string; run: (pin: string) => string | null };

export default function SettingsScreen() {
  const p = usePrefs();
  const { active, refresh, clearAllCache, updatedAt, sections } = useStore();
  const loading = sections.live.status === 'loading';
  const [cleared, setCleared] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const open = (next: Ask) => {
    setValue('');
    setError(null);
    setAsk(next);
  };
  const confirm = () => {
    if (!ask) return;
    const problem = ask.run(value);
    if (problem) setError(problem);
    else setAsk(null);
  };
  const withPin = (title: string, then: () => void) =>
    p.pin ? open({ title, run: (pin) => (pin === p.pin ? (then(), null) : 'PIN incorrecto') }) : then();

  const row = (
    icon: keyof typeof Ionicons.glyphMap,
    title: string,
    detail: string,
    right: React.ReactNode,
    onPress?: () => void,
    first = false
  ) => (
    <Pressable onPress={onPress} disabled={!onPress} style={[styles.row, !first && styles.divider]}>
      <View style={styles.icon}>
        <Ionicons name={icon} size={19} color={colors.accent} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowDetail}>{detail}</Text>
      </View>
      {right}
    </Pressable>
  );
  const chevron = <Ionicons name="chevron-forward" size={18} color={colors.textDim} />;

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Ajustes</Text>

      <Pressable style={styles.premium} onPress={p.openPaywall}>
        <View style={styles.premiumIcon}>
          <Ionicons name="diamond" size={22} color={colors.gold} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.rowTitle}>Onda Player Premium</Text>
          <Text style={styles.rowDetail}>
            {p.premium ? 'Activo en este dispositivo' : 'Multipantalla, listas ilimitadas y guía completa'}
          </Text>
        </View>
        {chevron}
      </Pressable>

      <Text style={styles.section}>Control parental</Text>
      <View style={styles.card}>
        {row(
          'eye-off-outline',
          'Ocultar contenido para adultos',
          'Quita esas categorías de Inicio y de las búsquedas',
          <Switch
            value={p.hideAdult}
            onValueChange={(on) => (on ? p.setHideAdult(true) : withPin('Introduce el PIN', () => p.setHideAdult(false)))}
            trackColor={{ true: colors.accent, false: colors.border }}
            thumbColor="#fff"
          />,
          undefined,
          true
        )}
        {row(
          'keypad-outline',
          'PIN parental',
          p.pin ? 'Activado · toca para quitarlo' : 'Sin configurar · toca para crear uno',
          chevron,
          () =>
            p.pin
              ? open({ title: 'Introduce el PIN actual para quitarlo', run: (pin) => (pin === p.pin ? (p.setPin(null), null) : 'PIN incorrecto') })
              : open({ title: 'Elige un PIN de 4 cifras', run: (pin) => (/^\d{4}$/.test(pin) ? (p.setPin(pin), null) : 'Deben ser 4 cifras') })
        )}
        {p.hideAdult &&
          !!p.pin &&
          row(
            p.unlocked ? 'lock-open-outline' : 'lock-closed-outline',
            p.unlocked ? 'Contenido oculto visible' : 'Mostrar contenido oculto',
            p.unlocked ? 'Toca para volver a ocultarlo' : 'Lo muestra hasta que cierres la app',
            chevron,
            () =>
              p.unlocked
                ? p.lock()
                : open({ title: 'Introduce el PIN', run: (pin) => (p.unlock(pin) ? null : 'PIN incorrecto') })
          )}
      </View>

      {ask && (
        <View style={[styles.card, styles.ask]}>
          <Text style={styles.rowTitle}>{ask.title}</Text>
          <TextInput
            value={value}
            onChangeText={(t) => setValue(t.replace(/\D/g, '').slice(0, 4))}
            keyboardType="number-pad"
            secureTextEntry
            autoFocus
            maxLength={4}
            placeholder="••••"
            placeholderTextColor={colors.textDim}
            style={styles.input}
            onSubmitEditing={confirm}
          />
          {!!error && <Text style={styles.error}>{error}</Text>}
          <View style={styles.askButtons}>
            <Pressable style={[styles.askBtn, styles.askGhost]} onPress={() => setAsk(null)}>
              <Text style={styles.askGhostText}>Cancelar</Text>
            </Pressable>
            <Pressable style={styles.askBtn} onPress={confirm}>
              <Text style={styles.askBtnText}>Aceptar</Text>
            </Pressable>
          </View>
        </View>
      )}

      <Text style={styles.section}>Reproducción</Text>
      <View style={styles.card}>
        {row(
          'time-outline',
          'Borrar "Continuar viendo"',
          p.continueWatching.length ? `${p.continueWatching.length} vídeos empezados` : 'No hay vídeos empezados',
          chevron,
          p.continueWatching.length ? p.clearProgress : undefined,
          true
        )}
      </View>

      <Text style={styles.section}>Almacenamiento</Text>
      <View style={styles.card}>
        {row(
          'refresh-outline',
          'Actualizar lista',
          loading
            ? 'Actualizando…'
            : active.kind === 'demo'
              ? 'La lista de prueba no se actualiza'
              : `${active.name} · ${updatedAt ? `actualizada ${ago(updatedAt)}` : 'sin actualizar'}`,
          chevron,
          active.kind === 'demo' || loading ? undefined : refresh,
          true
        )}
        {row(
          'trash-outline',
          'Borrar caché',
          cleared ? 'Caché borrada' : 'Listas guardadas en el móvil y vídeo temporal',
          chevron,
          () => {
            clearAllCache();
            setCleared(true);
          }
        )}
      </View>

      <Text style={styles.section}>Ayuda</Text>
      <View style={styles.card}>
        {row('help-circle-outline', 'Ver el tutorial', 'Cómo añadir tu lista y usar la app', chevron, () => p.setOnboarded(false), true)}
      </View>

      <Text style={styles.note}>
        Onda Player es solo un reproductor: no incluye ni vende canales. Usa únicamente listas de contenido para el
        que tengas derecho de acceso.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, paddingTop: 8, paddingBottom: 40 },
  title: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5, marginBottom: 16 },
  section: { color: colors.text, fontSize: 17, fontWeight: '700', marginTop: 26, marginBottom: 10 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  premium: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.gold,
  },
  premiumIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  rowDetail: { color: colors.textDim, fontSize: 13, marginTop: 2, lineHeight: 18 },
  ask: { padding: 16, marginTop: 12, gap: 12 },
  input: {
    backgroundColor: colors.surfaceHi,
    borderRadius: radius.sm,
    height: 50,
    color: colors.text,
    fontSize: 22,
    letterSpacing: 8,
    textAlign: 'center',
  },
  error: { color: colors.danger, fontSize: 13, textAlign: 'center' },
  askButtons: { flexDirection: 'row', gap: 10 },
  askBtn: { flex: 1, height: 46, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  askBtnText: { color: colors.onAccent, fontWeight: '800', fontSize: 15 },
  askGhost: { backgroundColor: colors.surfaceHi },
  askGhostText: { color: colors.text, fontWeight: '700', fontSize: 15 },
  note: { color: colors.textDim, fontSize: 12, lineHeight: 18, marginTop: 24, textAlign: 'center' },
});
