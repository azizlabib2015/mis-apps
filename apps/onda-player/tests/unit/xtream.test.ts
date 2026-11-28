import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { daysUntil } from '../../src/format';
import { xtreamUrl } from '../../src/m3u';
import {
  AccountError,
  fetchAccount,
  fetchSeriesEpisodes,
  fetchShortEpg,
  fetchXtreamSection,
  parseXtreamUrl,
} from '../../src/xtream';

const creds = { host: 'http://s.test:8080', user: 'u s', pass: 'p&1' };
const signal = new AbortController().signal;
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Sustituye fetch por un proveedor simulado. `answers` va por acción ('' = acceso). */
function mock(answers: Record<string, unknown>) {
  const calls: string[] = [];
  globalThis.fetch = (async (input: unknown) => {
    const url = String(input);
    calls.push(url);
    const action = new URL(url).searchParams.get('action') ?? '';
    return { ok: true, status: 200, text: async () => JSON.stringify(answers[action] ?? []) };
  }) as typeof fetch;
  return calls;
}
const b64 = (text: string) => Buffer.from(text, 'utf8').toString('base64');
const active = { user_info: { auth: 1, status: 'Active', allowed_output_formats: ['m3u8', 'ts'] } };

test('recupera las credenciales de la dirección guardada', () => {
  assert.deepEqual(parseXtreamUrl(xtreamUrl('s.test:8080', 'u s', 'p&1')), creds);
  assert.equal(parseXtreamUrl('http://host/lista.m3u'), null);
});

test('canales en directo: categorías, dirección y credenciales codificadas', async () => {
  const calls = mock({
    '': active,
    get_live_categories: [{ category_id: '3', category_name: 'ES | DEPORTES' }],
    get_live_streams: [
      { name: ' La 1 ', stream_id: 7, stream_icon: 'http://l/1.png', category_id: '3', epg_channel_id: 'la1' },
      { name: 'X', stream_id: 8, category_id: 9 },
      { name: 'sin id' },
    ],
  });
  const items = await fetchXtreamSection(creds, 'live', signal);
  assert.equal(items.length, 2);
  assert.deepEqual(items[0], {
    id: 'x7',
    name: 'La 1',
    url: 'http://s.test:8080/live/u%20s/p%261/7.m3u8',
    logo: 'http://l/1.png',
    group: 'ES | DEPORTES',
    kind: 'live',
    tvgId: 'la1',
  });
  assert.equal(items[1].group, 'Sin categoría');
  assert.ok(calls.every((u) => u.includes('username=u%20s&password=p%261')));
});

test('usa .ts si el proveedor no ofrece m3u8', async () => {
  mock({ '': { user_info: { auth: 1, status: 'Active', allowed_output_formats: ['ts'] } }, get_live_streams: [{ name: 'A', stream_id: 1 }] });
  assert.ok((await fetchXtreamSection(creds, 'live', signal))[0].url.endsWith('/1.ts'));
});

test('credenciales incorrectas o cuenta inactiva dan un error de cuenta', async () => {
  mock({ '': { user_info: { auth: 0 } } });
  await assert.rejects(fetchXtreamSection(creds, 'live', signal), AccountError);
  mock({ '': { user_info: { auth: 1, status: 'Expired' } } });
  await assert.rejects(fetchXtreamSection(creds, 'live', signal), /no está activa/);
});

test('una respuesta que no es JSON da un error claro', async () => {
  globalThis.fetch = (async () => ({ ok: true, status: 200, text: async () => '<html>error</html>' })) as unknown as typeof fetch;
  await assert.rejects(fetchXtreamSection(creds, 'movie', signal), /respuesta válida/);
  globalThis.fetch = (async () => ({ ok: false, status: 502, text: async () => '' })) as unknown as typeof fetch;
  await assert.rejects(fetchXtreamSection(creds, 'movie', signal), /502/);
});

test('películas y series', async () => {
  mock({
    get_vod_streams: [{ name: 'Peli', stream_id: 5, container_extension: 'mkv', stream_icon: 'http://p/5.jpg' }, { name: 'Otra', stream_id: 6 }],
    get_series: [{ name: 'Serie', series_id: 9, cover: 'http://c/9.jpg' }],
  });
  const movies = await fetchXtreamSection(creds, 'movie', signal);
  assert.equal(movies[0].url, 'http://s.test:8080/movie/u%20s/p%261/5.mkv');
  assert.equal(movies[1].url.slice(-6), '/6.mp4');
  assert.equal(movies[0].kind, 'movie');
  const series = await fetchXtreamSection(creds, 'series', signal);
  assert.equal(series[0].seriesId, '9');
  assert.equal(series[0].kind, 'series');
});

test('episodios ordenados por temporada, en objeto o en lista', async () => {
  const series = { id: 's9', name: 'Serie', url: 'xtream-series:9', group: 'G', kind: 'series' as const, seriesId: '9' };
  mock({
    get_series_info: {
      episodes: {
        '2': [{ id: 21, episode_num: 1, title: 'Vuelta', container_extension: 'mkv' }],
        '1': [{ id: 11, episode_num: 1, title: 'Piloto' }, { id: 12, episode_num: 2, title: '' }],
      },
    },
  });
  const seasons = await fetchSeriesEpisodes(creds, series, signal);
  assert.deepEqual(seasons.map((s) => s.season), [1, 2]);
  assert.equal(seasons[0].episodes[0].name, 'T1 E1 · Piloto');
  assert.equal(seasons[0].episodes[1].name, 'T1 E2');
  assert.equal(seasons[1].episodes[0].url, 'http://s.test:8080/series/u%20s/p%261/21.mkv');
  mock({ get_series_info: { episodes: [[{ id: 1, season: 3, episode_num: 4, title: 'X' }]] } });
  assert.equal((await fetchSeriesEpisodes(creds, series, signal))[0].season, 3);
  mock({ get_series_info: {} });
  assert.deepEqual(await fetchSeriesEpisodes(creds, series, signal), []);
});

test('guía: decodifica títulos con acentos y descarta lo ya emitido', async () => {
  const now = Math.floor(Date.now() / 1000);
  mock({
    get_short_epg: {
      epg_listings: [
        { title: b64('Después'), start_timestamp: now + 3600, stop_timestamp: now + 7200 },
        { title: b64('Fútbol: jornada 12 ⚽'), description: b64('En directo'), start_timestamp: now - 600, stop_timestamp: now + 3600 },
        { title: b64('Antiguo'), start_timestamp: now - 7200, stop_timestamp: now - 3600 },
        { title: '', start_timestamp: now, stop_timestamp: now + 60 },
      ],
    },
  });
  const programs = await fetchShortEpg(creds, '7', 6, signal);
  assert.deepEqual(programs.map((p) => p.title), ['Fútbol: jornada 12 ⚽', 'Después']);
  assert.equal(programs[0].description, 'En directo');
});

test('cuenta: fecha de caducidad y conexiones', async () => {
  const exp = Math.floor(Date.now() / 1000) + 20 * 86400;
  mock({ '': { user_info: { auth: 1, status: 'Active', exp_date: String(exp), is_trial: '0', max_connections: '2', active_cons: '1' } } });
  const account = await fetchAccount(creds, signal);
  assert.equal(account?.status, 'Active');
  assert.equal(daysUntil(account!.expires!), 20);
  assert.equal(account?.maxConnections, 2);
  mock({ '': { user_info: { auth: 1, status: 'Active', exp_date: null } } });
  assert.equal((await fetchAccount(creds, signal))?.expires, null);
});
