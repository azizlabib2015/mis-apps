import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectCountry, detectPrefix } from '../../src/country';
import { detectTopic } from '../../src/topics';

const country = (text: string) => detectCountry(text).country?.name;

test('reconoce el país por código con separador', () => {
  assert.equal(country('ES | DEPORTES'), 'España');
  assert.equal(country('|FR| CINEMA'), 'Francia');
  assert.equal(country('[DE] Sky'), 'Alemania');
  assert.equal(country('UK: Sports'), 'Reino Unido');
  assert.equal(country('IT - RAI'), 'Italia');
  assert.equal(country('PT ➤ Sport TV'), 'Portugal');
  assert.equal(country('ESP ▎LaLiga'), 'España');
});

test('reconoce el país por nombre', () => {
  assert.equal(country('ESPAÑA FHD'), 'España');
  assert.equal(country('MAROC TNT'), 'Marruecos');
  assert.equal(country('USA ENTERTAINMENT'), 'Estados Unidos');
  assert.equal(country('Reino Unido | Kids'), 'Reino Unido');
});

test('no inventa países', () => {
  for (const text of ['DE PELICULAS', 'HD | Varios', '4K UHD', 'TV | Series', 'Deportes', 'CINE', 'IN CINEMA', 'افلام عربية حديثة']) {
    assert.equal(country(text), undefined, text);
  }
});

test('"AR" es árabe (sin bandera); Argentina va por nombre o ARG', () => {
  assert.equal(country('AR | beIN SPORTS'), undefined);
  assert.equal(detectCountry('AR | beIN SPORTS').label, 'beIN SPORTS');
  assert.equal(country('AR - Argentina TV'), 'Argentina');
  assert.equal(country('ARG | DEPORTES'), 'Argentina');
});

test('quita el prefijo del nombre mostrado', () => {
  assert.equal(detectCountry('ES | DEPORTES').label, 'DEPORTES');
  assert.equal(detectPrefix('ES: La 1 HD').label, 'La 1 HD');
  assert.equal(detectPrefix('La Sexta').label, 'La Sexta');
  assert.equal(detectPrefix('NO SIGNAL').country, undefined);
});

test('detecta el tema en varios idiomas', () => {
  const topic = (text: string) => detectTopic(text)?.label;
  assert.equal(topic('ES | DEPORTES'), 'Deportes');
  assert.equal(topic('AR | beIN SPORTS'), 'Deportes');
  assert.equal(topic('قنوات رياضية'), 'Deportes');
  assert.equal(topic('ARABIC NEWS'), 'Noticias');
  assert.equal(topic('اخبار'), 'Noticias');
  assert.equal(topic('UK: Kids'), 'Infantil');
  assert.equal(topic('افلام عربية حديثة'), 'Cine');
  assert.equal(topic('مسلسلات رمضان'), 'Series');
  assert.equal(topic('القرآن الكريم'), 'Religión');
  assert.equal(topic('ES | GENERALISTAS'), undefined);
});
