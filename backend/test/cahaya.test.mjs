import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { captionAt, length, restAt, sceneAt, scenes } from '../../assets/js/cahaya-alur.js';
import { readCat, scatterCat } from '../../assets/js/cahaya-kucing.js';

const root = resolve(import.meta.dirname, '../..');
const home = readFileSync(join(root, 'home.html'), 'utf8');
const section = home.slice(home.indexOf('id="cahaya"'), home.indexOf('id="aura"'));

test('setiap adegan punya satu teks yang terbaca penuh di titik istirahatnya', () => {
  assert.equal(section.match(/<h2>/g).length, scenes.length);
  for (let index = 0; index < scenes.length; index++) {
    const rest = restAt(index);
    assert.ok(rest >= 0 && rest <= length);
    const scene = sceneAt(rest);
    assert.equal(scene.step < 1 && scene.from ? scene.from : scene.to, index + 1);
    for (let other = 0; other < scenes.length; other++) {
      const { opacity } = captionAt(rest, other);
      if (other === index) assert.ok(opacity > .99, `teks ${index} belum utuh`);
      else assert.ok(opacity < .01, `teks ${other} menimpa teks ${index}`);
    }
  }
});

test('dunia cahaya bisa dibaca tanpa skrip dan selalu punya jalan keluar', () => {
  assert.match(section, /class="cahaya-kembali cahaya-pojok" href="#studio"/);
  for (const [, hash] of section.matchAll(/href="#([^"]+)"/g)) assert.ok(home.includes(`id="${hash}"`), hash);
  const css = readFileSync(join(root, 'assets/css/cahaya.css'), 'utf8');
  assert.match(css, /\.cahaya:not\(:target\)/);
  assert.doesNotMatch(css.slice(0, css.indexOf('.is-live {')), /visibility: hidden|opacity: 0[;\s]/);
  // Tautan komputer di HTML tetap ke studi kasus. Skrip yang mengubahnya bila gerak diizinkan.
  assert.match(home, /class="computer-art" href="#kisah-spareparts"/);
});

test('berkas model utuh dan titiknya menempel di badan kucing', () => {
  const file = readFileSync(join(root, 'assets/cahaya/kucing.dat'));
  const cat = readCat(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
  assert.equal(file.length, 40 + cat.count * 16 + cat.indices * 2);
  assert.ok(cat.furry < cat.indices && cat.index.every(value => value < cat.count));
  const rows = scatterCat(cat, 32768);
  for (let i = 0; i < rows.length; i += 8) {
    for (let k = 0; k < 3; k++) {
      assert.ok(rows[i + k] >= cat.low[k] - 1e-4 && rows[i + k] <= cat.low[k] + cat.span[k] + 1e-4);
    }
    assert.ok(Math.hypot(rows[i + 4], rows[i + 5], rows[i + 6]) > .1, 'titik kosong');
  }
  assert.equal(readFileSync(join(root, 'assets/cahaya/aura.dat')).length, 24 + 32768 * 6);
});
