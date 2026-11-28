import type { Channel, Playlist } from './types';

export const DEMO_PLAYLIST: Playlist = {
  id: 'demo',
  name: 'Lista de prueba',
  url: '',
  kind: 'demo',
};

// Vídeos de prueba públicos y libres, para probar el reproductor sin lista propia
// (y para que los revisores de las tiendas puedan ver la app funcionando).
const items: [string, string][] = [
  ['Big Buck Bunny', 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8'],
  [
    'Apple · Señal de prueba',
    'https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8',
  ],
  [
    'Tears of Steel',
    'https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8',
  ],
];

export const DEMO_CHANNELS: Channel[] = items.map(([name, url], i) => ({
  id: `demo-${i}`,
  name,
  url,
  group: 'Demo',
  kind: 'live' as const,
}));
