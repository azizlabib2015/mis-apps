import type { Ionicons } from '@expo/vector-icons';

export type Topic = { key: string; label: string; icon: keyof typeof Ionicons.glyphMap };

// Temas reconocidos por palabras clave en español, inglés, francés y árabe.
// El orden importa: gana el primero que coincide.
const TOPICS: (Topic & { re: RegExp })[] = [
  {
    key: 'sports',
    label: 'Deportes',
    icon: 'football-outline',
    re: /DEPORT|SPORT|F[UÚ]TBOL|FOOT|SOCCER|LIGA|LEAGUE|DAZN|BEIN|NBA|UFC|MOTOR|رياض|كرة|كورة/i,
  },
  { key: 'news', label: 'Noticias', icon: 'newspaper-outline', re: /NEWS|NOTICI|INFO|ACTUALI|أخبار|اخبار|إخبار/i },
  {
    key: 'kids',
    label: 'Infantil',
    icon: 'happy-outline',
    re: /KIDS|INFANT|NIÑ|ENFANT|JEUNESSE|CARTOON|ANIME|اطفال|أطفال|كرتون/i,
  },
  {
    key: 'docs',
    label: 'Documentales',
    icon: 'earth-outline',
    re: /DOCU|NATUR|HISTOR|DISCOVERY|SCIENCE|CIENCIA|وثائق/i,
  },
  {
    key: 'religion',
    label: 'Religión',
    icon: 'book-outline',
    re: /RELIG|ISLAM|QURAN|CORAN|CHRIST|CRISTIAN|قرآن|قران|دين|اسلام|إسلام/i,
  },
  { key: 'music', label: 'Música', icon: 'musical-notes-outline', re: /MUSIC|M[UÚ]SIC|MUSIQUE|RADIO|اغاني|أغاني|موسيق/i },
  { key: 'food', label: 'Cocina', icon: 'restaurant-outline', re: /COCINA|COOK|FOOD|CUISINE|طبخ/i },
  { key: 'series', label: 'Series', icon: 'albums-outline', re: /SERIE|SHOW|NOVELA|DRAMA|مسلسل/i },
  {
    key: 'movies',
    label: 'Cine',
    icon: 'film-outline',
    re: /CINE|MOVIE|PEL[IÍ]CUL|FILM|ESTRENO|VOD|افلام|أفلام|فيلم|سينما/i,
  },
];

const cache = new Map<string, Topic | undefined>();

/** Tema de una categoría según su nombre ("ES | DEPORTES" → Deportes). */
export function detectTopic(text: string): Topic | undefined {
  if (cache.has(text)) return cache.get(text);
  const topic = TOPICS.find((t) => t.re.test(text));
  if (cache.size > 5000) cache.clear();
  cache.set(text, topic);
  return topic;
}
