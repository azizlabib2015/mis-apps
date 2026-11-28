import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radius } from '../theme';

const STEPS: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string }[] = [
  {
    icon: 'tv-outline',
    title: 'Bienvenido a Onda Player',
    text: 'Onda Player es un reproductor: no trae canales. Tú añades la lista de tu proveedor y la app la ordena y la reproduce.',
  },
  {
    icon: 'albums-outline',
    title: '1. Añade tu lista',
    text: 'En la pestaña Listas, pega el enlace M3U o escribe el servidor, usuario y contraseña (Xtream Codes). Son los datos que te dio tu proveedor.',
  },
  {
    icon: 'compass-outline',
    title: '2. Explora',
    text: 'En Inicio eliges En directo, Películas o Series. Puedes filtrar por país y por tema, buscar por nombre y guardar favoritos con la estrella.',
  },
  {
    icon: 'play-circle-outline',
    title: '3. Reproduce',
    text: 'Toca un canal para verlo. La flecha hacia abajo lo minimiza para seguir navegando, y las películas se reanudan donde las dejaste.',
  },
];

type Props = {
  /** Termina el tutorial. `addList` indica si el usuario quiere ir a añadir su lista. */
  onDone: (addList: boolean) => void;
};

export default function OnboardingScreen({ onDone }: Props) {
  const [step, setStep] = useState(0);
  const current = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.top}>
        {!last && (
          <Pressable onPress={() => onDone(false)} hitSlop={12}>
            <Text style={styles.skip}>Saltar</Text>
          </Pressable>
        )}
      </View>

      <View style={styles.body}>
        <View style={styles.icon}>
          <Ionicons name={current.icon} size={56} color={colors.accent} />
        </View>
        <Text style={styles.title}>{current.title}</Text>
        <Text style={styles.text}>{current.text}</Text>
      </View>

      <View style={styles.dots}>
        {STEPS.map((_, i) => (
          <View key={i} style={[styles.dot, i === step && styles.dotOn]} />
        ))}
      </View>

      <View style={styles.actions}>
        <Pressable style={styles.button} onPress={() => (last ? onDone(true) : setStep(step + 1))}>
          <Text style={styles.buttonText}>{last ? 'Añadir mi lista' : 'Siguiente'}</Text>
        </Pressable>
        {last ? (
          <Pressable style={styles.ghost} onPress={() => onDone(false)}>
            <Text style={styles.ghostText}>Probar con la lista de ejemplo</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.ghost} onPress={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>
            <Text style={[styles.ghostText, step === 0 && { opacity: 0 }]}>Atrás</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 24 },
  top: { height: 44, alignItems: 'flex-end', justifyContent: 'center' },
  skip: { color: colors.textDim, fontSize: 15, fontWeight: '700' },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  icon: {
    width: 128,
    height: 128,
    borderRadius: 64,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.text, fontSize: 26, fontWeight: '800', letterSpacing: -0.5, textAlign: 'center', marginTop: 32 },
  text: { color: colors.textDim, fontSize: 16, lineHeight: 24, textAlign: 'center', marginTop: 12, maxWidth: 340 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 24 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  dotOn: { width: 22, backgroundColor: colors.accent },
  actions: { paddingBottom: 12 },
  button: { height: 54, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: colors.onAccent, fontSize: 17, fontWeight: '800' },
  ghost: { height: 48, alignItems: 'center', justifyContent: 'center' },
  ghostText: { color: colors.textDim, fontSize: 15, fontWeight: '700' },
});
