import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import PlayerModal from './src/components/PlayerModal';
import ChannelsScreen from './src/screens/ChannelsScreen';
import { PrefsProvider, usePrefs } from './src/prefs';
import FavoritesScreen from './src/screens/FavoritesScreen';
import MultiScreen from './src/screens/MultiScreen';
import OnboardingScreen from './src/screens/OnboardingScreen';
import PaywallScreen from './src/screens/PaywallScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import PlaylistsScreen from './src/screens/PlaylistsScreen';
import SeriesScreen from './src/screens/SeriesScreen';
import { StoreProvider, useStore } from './src/store';
import { colors } from './src/theme';
import type { Channel } from './src/types';

type Tab = 'home' | 'favorites' | 'multi' | 'lists' | 'settings';

const TABS: { key: Tab; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'home', label: 'Inicio', icon: 'home' },
  { key: 'favorites', label: 'Favoritos', icon: 'star' },
  { key: 'multi', label: 'Multi', icon: 'grid' },
  { key: 'lists', label: 'Listas', icon: 'albums' },
  { key: 'settings', label: 'Ajustes', icon: 'settings' },
];

function Main() {
  const { ready } = useStore();
  const { paywallOpen, closePaywall, loaded, onboarded, setOnboarded } = usePrefs();
  const [tab, setTab] = useState<Tab>('home');
  const [playing, setPlaying] = useState<{ list: Channel[]; index: number } | null>(null);

  const [series, setSeries] = useState<Channel | null>(null);
  const [tabBarHeight, setTabBarHeight] = useState(60);

  // Una serie de Xtream abre su ficha de episodios; lo demás se reproduce.
  const onPlay = useCallback((list: Channel[], index: number) => {
    const item = list[index];
    if (!item) return;
    if (item.seriesId) return setSeries(item);
    const playable = list.filter((c) => !c.seriesId);
    setPlaying({ list: playable, index: playable.indexOf(item) });
  }, []);
  const closeSeries = useCallback(() => setSeries(null), []);
  const goToLists = useCallback(() => setTab('lists'), []);

  if (!ready || !loaded) {
    return (
      <View style={[styles.root, styles.center]}>
        <ActivityIndicator color={colors.accent} size="large" />
      </View>
    );
  }

  // Primera vez (o al pedirlo en Ajustes): tutorial de bienvenida.
  if (!onboarded) {
    return (
      <OnboardingScreen
        onDone={(addList) => {
          setOnboarded(true);
          setTab(addList ? 'lists' : 'home');
        }}
      />
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      <View style={{ flex: 1, paddingBottom: playing ? 76 : 0 }}>
        {paywallOpen ? (
          <PaywallScreen />
        ) : series ? (
          <SeriesScreen series={series} onBack={closeSeries} onPlay={onPlay} />
        ) : tab === 'favorites' ? (
          <FavoritesScreen onPlay={onPlay} />
        ) : tab === 'multi' ? (
          <MultiScreen />
        ) : tab === 'settings' ? (
          <SettingsScreen />
        ) : tab === 'lists' ? (
          <PlaylistsScreen onDone={() => setTab('home')} />
        ) : (
          <ChannelsScreen onPlay={onPlay} onGoToLists={goToLists} />
        )}
      </View>

      <SafeAreaView
        edges={['bottom']}
        style={styles.tabBar}
        onLayout={(e) => setTabBarHeight(e.nativeEvent.layout.height)}
      >
        {TABS.map((t) => {
          const on = t.key === tab;
          return (
            <Pressable
              key={t.key}
              style={styles.tab}
              onPress={() => {
                setSeries(null);
                closePaywall();
                // La multipantalla tiene su propio sonido: se cierra el reproductor normal.
                if (t.key === 'multi') setPlaying(null);
                setTab(t.key);
              }}
            >
              <Ionicons
                name={on ? t.icon : (`${t.icon}-outline` as keyof typeof Ionicons.glyphMap)}
                size={22}
                color={on ? colors.accent : colors.textDim}
              />
              <Text style={[styles.tabLabel, on && { color: colors.accent }]}>{t.label}</Text>
            </Pressable>
          );
        })}
      </SafeAreaView>

      {playing && (
        <PlayerModal
          list={playing.list}
          index={playing.index}
          onIndexChange={(index) => setPlaying((p) => (p ? { ...p, index } : p))}
          onClose={() => setPlaying(null)}
          bottomOffset={tabBarHeight}
        />
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <PrefsProvider>
        <StoreProvider>
          <StatusBar style="dark" />
          <Main />
        </StoreProvider>
      </PrefsProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  tab: { flex: 1, alignItems: 'center', paddingTop: 10, paddingBottom: 8, gap: 3 },
  tabLabel: { color: colors.textDim, fontSize: 10.5, fontWeight: '700' },
});
