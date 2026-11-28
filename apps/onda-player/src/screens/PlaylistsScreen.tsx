import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ago, daysUntil, formatDate } from '../format';
import { xtreamUrl } from '../m3u';
import type { Playlist } from '../types';
import { parseXtreamUrl } from '../xtream';
import { FREE_LISTS, usePrefs } from '../prefs';
import { useStore } from '../store';
import { colors, radius, shadow } from '../theme';

type Mode = 'm3u' | 'xtream';

export default function PlaylistsScreen({ onDone }: { onDone: () => void }) {
  const { playlists, active, selectPlaylist, removePlaylist, addPlaylist, updatePlaylist, account, updatedAt, refresh, sections } =
    useStore();
  const loading = sections.live.status === 'loading';
  const days = account?.expires ? daysUntil(account.expires) : null;
  const expiryColor = days === null ? colors.text : days <= 7 ? colors.danger : days <= 30 ? colors.gold : colors.text;
  const [editingId, setEditingId] = useState<string | null>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [mode, setMode] = useState<Mode>('m3u');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [server, setServer] = useState('');
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');

  const valid = mode === 'm3u' ? /^https?:\/\/\S+/i.test(url.trim()) : !!(server.trim() && user.trim() && pass.trim());

  const clear = () => {
    setEditingId(null);
    setName('');
    setUrl('');
    setServer('');
    setUser('');
    setPass('');
  };

  const startEdit = (p: Playlist) => {
    const creds = p.kind === 'xtream' ? parseXtreamUrl(p.url) : null;
    setEditingId(p.id);
    setName(p.name);
    setMode(creds ? 'xtream' : 'm3u');
    setUrl(creds ? '' : p.url);
    setServer(creds?.host ?? '');
    setUser(creds?.user ?? '');
    setPass(creds?.pass ?? '');
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  };

  const { premium, openPaywall } = usePrefs();
  const atFreeLimit = !premium && playlists.length - 1 >= FREE_LISTS;

  const submit = () => {
    if (!valid) return;
    // La versión gratuita admite una lista propia; más listas son de Premium.
    if (!editingId && atFreeLimit) return openPaywall();
    const data = {
      name: name.trim() || (mode === 'm3u' ? 'Mi lista' : 'Mi proveedor'),
      url: mode === 'm3u' ? url.trim() : xtreamUrl(server, user, pass),
      kind: mode,
    };
    if (editingId) updatePlaylist(editingId, data);
    else addPlaylist(data);
    clear();
    onDone();
  };

  const confirmRemove = (id: string, label: string) =>
    Alert.alert('Eliminar lista', `¿Quitar "${label}" de la app?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: () => {
          if (editingId === id) clear();
          removePlaylist(id);
        },
      },
    ]);

  const field = (
    label: string,
    value: string,
    set: (v: string) => void,
    placeholder: string,
    extra: Partial<React.ComponentProps<typeof TextInput>> = {}
  ) => (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={set}
        placeholder={placeholder}
        placeholderTextColor={colors.textDim}
        style={styles.input}
        autoCapitalize="none"
        autoCorrect={false}
        {...extra}
      />
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Listas</Text>

        <View style={styles.card}>
          {playlists.map((p, i) => {
            const on = p.id === active.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => {
                  selectPlaylist(p.id);
                  onDone();
                }}
                style={[styles.listRow, i > 0 && styles.divider]}
              >
                <Ionicons
                  name={on ? 'radio-button-on' : 'radio-button-off'}
                  size={22}
                  color={on ? colors.accent : colors.textDim}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.listName} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={styles.listKind}>
                    {p.kind === 'demo' ? 'Vídeos de prueba incluidos' : p.kind === 'xtream' ? 'Xtream Codes' : 'Enlace M3U'}
                  </Text>
                </View>
                {p.kind !== 'demo' && (
                  <Pressable hitSlop={12} onPress={() => startEdit(p)} accessibilityLabel="Editar lista" style={{ marginRight: 8 }}>
                    <Ionicons name="create-outline" size={20} color={editingId === p.id ? colors.accent : colors.text} />
                  </Pressable>
                )}
                {p.kind !== 'demo' && (
                  <Pressable hitSlop={12} onPress={() => confirmRemove(p.id, p.name)} accessibilityLabel="Eliminar lista">
                    <Ionicons name="trash-outline" size={20} color={colors.danger} />
                  </Pressable>
                )}
              </Pressable>
            );
          })}
        </View>

        {active.kind !== 'demo' && (
          <>
            <Text style={styles.section}>{active.name}</Text>
            <View style={styles.card}>
              {account && (
                <>
                  <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Estado</Text>
                    <Text style={styles.infoValue}>
                      {account.status === 'Active' ? 'Activa' : account.status}
                      {account.trial ? ' · prueba' : ''}
                    </Text>
                  </View>
                  <View style={[styles.infoRow, styles.divider]}>
                    <Text style={styles.infoLabel}>Caducidad</Text>
                    <Text style={[styles.infoValue, { color: expiryColor }]}>
                      {account.expires
                        ? `${formatDate(account.expires)} · ${
                            days! < 0 ? 'caducada' : days === 0 ? 'caduca hoy' : `quedan ${days} día${days === 1 ? '' : 's'}`
                          }`
                        : 'Sin fecha de caducidad'}
                    </Text>
                  </View>
                  {account.maxConnections != null && (
                    <View style={[styles.infoRow, styles.divider]}>
                      <Text style={styles.infoLabel}>Conexiones</Text>
                      <Text style={styles.infoValue}>
                        {account.activeConnections ?? 0} de {account.maxConnections} en uso
                      </Text>
                    </View>
                  )}
                </>
              )}
              <View style={[styles.infoRow, !!account && styles.divider]}>
                <Text style={styles.infoLabel}>Actualizada</Text>
                <Text style={styles.infoValue}>{loading ? 'Actualizando…' : updatedAt ? ago(updatedAt) : '—'}</Text>
              </View>
              <Pressable
                style={[styles.refresh, styles.divider, loading && { opacity: 0.5 }]}
                onPress={refresh}
                disabled={loading}
              >
                <Ionicons name="refresh" size={17} color={colors.accent} />
                <Text style={styles.refreshText}>Actualizar lista</Text>
              </Pressable>
            </View>
          </>
        )}

        <Text style={styles.section}>{editingId ? 'Editar lista' : 'Añadir lista'}</Text>
        {!editingId && atFreeLimit && (
          <Pressable style={styles.limit} onPress={openPaywall}>
            <Ionicons name="diamond" size={15} color={colors.gold} />
            <Text style={styles.limitText}>La versión gratuita admite 1 lista. Con Premium, ilimitadas.</Text>
          </Pressable>
        )}
        <View style={styles.segment}>
          {(['m3u', 'xtream'] as Mode[]).map((m) => (
            <Pressable key={m} onPress={() => setMode(m)} style={[styles.segBtn, mode === m && styles.segOn]}>
              <Text style={[styles.segText, mode === m && styles.segTextOn]}>
                {m === 'm3u' ? 'Enlace M3U' : 'Xtream Codes'}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.card}>
          <View style={{ padding: 16, gap: 14 }}>
            {field('Nombre', name, setName, 'Ej. Mi lista', { autoCapitalize: 'sentences' })}
            {mode === 'm3u' ? (
              field('Enlace', url, setUrl, 'https://…/lista.m3u', { keyboardType: 'url' })
            ) : (
              <>
                {field('Servidor', server, setServer, 'http://servidor.com:8080', { keyboardType: 'url' })}
                {field('Usuario', user, setUser, 'usuario')}
                {field('Contraseña', pass, setPass, '••••••', { secureTextEntry: true })}
              </>
            )}
            <Text style={styles.help}>
              {mode === 'm3u'
                ? 'El enlace M3U te lo da tu proveedor. Empieza por http:// o https:// y suele acabar en .m3u o .m3u8.'
                : 'Son los tres datos que te envía tu proveedor al contratar. El servidor incluye el puerto, por ejemplo http://servidor.com:8080.'}
            </Text>
            <Pressable onPress={submit} disabled={!valid} style={[styles.button, !valid && { opacity: 0.4 }]}>
              <Text style={styles.buttonText}>{editingId ? 'Guardar cambios' : 'Guardar y cargar'}</Text>
            </Pressable>
            {editingId && (
              <Pressable onPress={clear} style={styles.cancel}>
                <Text style={styles.cancelText}>Cancelar</Text>
              </Pressable>
            )}
          </View>
        </View>

        <Text style={styles.note}>
          Onda Player es solo un reproductor: no incluye ni vende canales. Usa únicamente listas de contenido
          para el que tengas derecho de acceso.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingTop: 8, paddingBottom: 40 },
  title: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5, marginBottom: 16 },
  section: { color: colors.text, fontSize: 18, fontWeight: '700', marginTop: 28, marginBottom: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
  },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  listName: { color: colors.text, fontSize: 16, fontWeight: '600' },
  listKind: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 4,
    marginBottom: 12,
  },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: radius.sm, alignItems: 'center' },
  segOn: { backgroundColor: colors.accent },
  segText: { color: colors.textDim, fontWeight: '700', fontSize: 14 },
  segTextOn: { color: colors.onAccent },
  field: { gap: 6 },
  label: { color: colors.textDim, fontSize: 13, fontWeight: '600' },
  input: {
    backgroundColor: colors.surfaceHi,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    height: 46,
    color: colors.text,
    fontSize: 16,
  },
  button: { backgroundColor: colors.accent, borderRadius: radius.md, height: 50, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  buttonText: { color: colors.onAccent, fontWeight: '800', fontSize: 16 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: 14 },
  infoLabel: { color: colors.textDim, fontSize: 14 },
  infoValue: { color: colors.text, fontSize: 14, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
  refresh: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14 },
  refreshText: { color: colors.accent, fontSize: 15, fontWeight: '700' },
  limit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.goldSoft,
    borderRadius: radius.md,
    padding: 12,
    marginBottom: 12,
  },
  limitText: { flex: 1, color: colors.text, fontSize: 13, lineHeight: 18 },
  help: { color: colors.textDim, fontSize: 12, lineHeight: 18 },
  cancel: { height: 40, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: colors.textDim, fontWeight: '700', fontSize: 15 },
  note: { color: colors.textDim, fontSize: 12, lineHeight: 18, marginTop: 20, textAlign: 'center' },
});
