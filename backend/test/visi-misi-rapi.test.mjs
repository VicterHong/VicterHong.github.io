import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../../home.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../../assets/css/main.css', import.meta.url), 'utf8');
const badge = readFileSync(new URL('../../assets/js/ci-badge.js', import.meta.url), 'utf8');

test('prinsip kerja terbaca tanpa penghitung dan animasi angka', () => {
  const section = html.match(/<section[^>]+id="prinsip-kerja"[\s\S]*?<\/section>/)?.[0];
  assert.ok(section);
  assert.doesNotMatch(section, /data-count|data-target|class="angka"/);
  const paragraphs = [...section.matchAll(/<article[^>]*>[\s\S]*?<p>(.*?)<\/p>/g)];
  assert.equal(paragraphs.length, 4);
  for (const [, content] of paragraphs) assert.doesNotMatch(content.replace(/<[^>]*>/g, ''), /\d/);
});

// Kalimat penjelas bukan angka; gaya .angka (nowrap) membuatnya keluar kartu.
test('kalimat panjang tidak memakai gaya angka nowrap', () => {
  assert.doesNotMatch(html, /<span class="angka">Hasil uji tersedia/);
});

// Rincian CI dipecah per bagian; tiap bagian tidak boleh terpotong di tengah.
test('rincian CI pecah di antara bagian, bukan di tengah frasa', () => {
  assert.match(badge, /ci-badge-bagian/);
  assert.match(css, /\.ci-badge-bagian\s*{[^}]*white-space:\s*nowrap/);
});

test('kata ulang di judul tidak terpecah di tanda hubung', () => {
  assert.match(html, /<span class="utuh">benar-benar<\/span>/);
  const vm = readFileSync(new URL('../../assets/css/visi-misi.css', import.meta.url), 'utf8');
  assert.match(vm, /\.vm-judul \.utuh\s*{\s*white-space:\s*nowrap/);
});

test('kartu miring tidak membuat halaman bisa digeser ke samping', () => {
  const vm = readFileSync(new URL('../../assets/css/visi-misi.css', import.meta.url), 'utf8');
  assert.match(vm, /\.section-visi\s*{[^}]*overflow-x:\s*clip/);
});
