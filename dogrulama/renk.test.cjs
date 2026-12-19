const test = require('node:test');
const assert = require('node:assert/strict');
const Komut = require('../uygulama/src/komut.js');
const Isleme = require('../uygulama/src/isleme.js');

const red = [190, 24, 24, 255];
const blue = [0, 64, 255, 255];
const gray = [100, 100, 100, 255];
const yellow = [190, 190, 24, 255];
function sample(...pixels) {
  return Isleme.frame(pixels.length, 1, new Uint8ClampedArray(pixels.flat()));
}
function edit(state, command) {
  return Isleme.execute(state.image, Komut.parse(command), state.colorEdit);
}
const start = {image: sample(red, blue, gray)};

test('Yazılan sarı hedefi seçilen kırmızı piksele uygulanır', () => {
  const result = edit(start, 'kırmızı alanları sarıya çevir');
  assert.deepEqual(result.image, sample(yellow, blue, gray));
  assert.equal(result.colorEdit.selected, 1);
});

test('Yeni hedef önceki seçimi kullanır ve özgün mavi alanı korur', () => {
  const first = edit(start, 'Kırmızı alanları maviye çevir');
  const second = edit(first, 'Kirmizi alanlari sariya cevir');
  assert.deepEqual(second.image, sample(yellow, blue, gray));
  const third = edit(second, 'Kırmızı alanları yeşile çevir');
  assert.deepEqual(third.image, sample([24, 190, 24, 255], blue, gray));
});

test('Yeni kaynak rengi güncel görüntüden seçilir', () => {
  const first = edit(start, 'Kırmızı alanları maviye çevir');
  const second = edit(first, 'Mavi alanları sarıya çevir');
  assert.deepEqual(second.image, sample(yellow, [255, 255, 0, 255], gray));
});

test('Araya başka işlem girince eski renk seçimi kullanılmaz', () => {
  const first = edit(start, 'Kırmızı alanları maviye çevir');
  const monochrome = edit(first, 'Gri yap');
  const result = edit(monochrome, 'Kırmızı alanları sarıya çevir');
  assert.equal(result.colorEdit.selected, 0);
  assert.deepEqual(result.image, monochrome.image);
});
