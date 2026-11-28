import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kindOf, parseM3U, xtreamUrl } from '../../src/m3u';

const LIST = `#EXTM3U url-tvg="x"
#EXTINF:-1 tvg-id="la1.es" tvg-logo="https://a/b.png" group-title="ES | GENERALISTAS",ES: La 1 HD
http://host/1.m3u8
#EXTINF:-1 tvg-name="Con, coma" group-title="Cine, series",Canal, con coma
http://host/movie/u/p/2.mkv
#EXTINF:0,Sin grupo
#EXTGRP:Música
#EXTVLCOPT:http-user-agent=x
http://host/3

http://host/series/u/p/9.mp4\r
`;

test('lee nombre, logo, grupo e identificador', () => {
  const [first] = parseM3U(LIST);
  assert.equal(first.name, 'ES: La 1 HD');
  assert.equal(first.logo, 'https://a/b.png');
  assert.equal(first.group, 'ES | GENERALISTAS');
  assert.equal(first.tvgId, 'la1.es');
  assert.equal(first.url, 'http://host/1.m3u8');
});

test('admite comas en el nombre y en los atributos', () => {
  const second = parseM3U(LIST)[1];
  assert.equal(second.name, 'Canal, con coma');
  assert.equal(second.group, 'Cine, series');
});

test('usa EXTGRP, ignora otras directivas y acepta líneas sueltas', () => {
  const all = parseM3U(LIST);
  assert.equal(all.length, 4);
  assert.equal(all[2].group, 'Música');
  assert.equal(all[2].url, 'http://host/3');
  assert.equal(all[3].url, 'http://host/series/u/p/9.mp4');
});

test('una lista vacía o sin canales no falla', () => {
  assert.deepEqual(parseM3U(''), []);
  assert.deepEqual(parseM3U('#EXTM3U\n'), []);
});

test('clasifica directo, película y serie por la dirección', () => {
  assert.equal(kindOf('http://h/live/u/p/1.m3u8'), 'live');
  assert.equal(kindOf('http://h/1.ts'), 'live');
  assert.equal(kindOf('http://h/movie/u/p/1.mkv'), 'movie');
  assert.equal(kindOf('http://h/pelis/film.mp4?token=1'), 'movie');
  assert.equal(kindOf('http://h/series/u/p/1.mp4'), 'series');
  assert.deepEqual(parseM3U(LIST).map((c) => c.kind), ['live', 'movie', 'live', 'series']);
});

test('construye la dirección de Xtream', () => {
  assert.equal(
    xtreamUrl('servidor.com:8080/', ' a b ', 'p&1'),
    'http://servidor.com:8080/get.php?username=a%20b&password=p%261&type=m3u_plus&output=m3u8'
  );
  assert.ok(xtreamUrl('https://s.com', 'u', 'p').startsWith('https://s.com/get.php'));
});
