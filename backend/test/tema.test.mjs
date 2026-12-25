import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const baca = (berkas) => readFileSync(join(root, berkas), 'utf8');
const halaman = [
  ...readdirSync(root).filter((f) => f.endsWith('.html') && !f.startsWith('demo-')),
  ...readdirSync(join(root, 'blog')).filter((f) => f.endsWith('.html')).map((f) => 'blog/' + f),
  'akses/index.html', 's/zsvjp554dkt4/index.html', 's/e7kz4swubfvg/index.html',
];

test('setiap halaman memilih temanya sebelum gaya pertama dimuat', () => {
  for (const berkas of halaman) {
    const html = baca(berkas);
    const skrip = html.search(/<script src="\/assets\/js\/tema\.js"><\/script>/);
    const gaya = html.search(/<link rel="stylesheet"/);
    assert.ok(skrip > 0 && skrip < gaya, `${berkas}: tema.js harus sebelum stylesheet`);
    assert.match(html, /<meta name="theme-color" content="#eceff1" data-tema-ikut>/, berkas);
  }
});

test('halaman berkepala situs dan halaman akun punya tombol ganti tema', () => {
  for (const berkas of halaman) {
    const html = baca(berkas);
    if (!/class="[^"]*(site-header|library-head|auth-nav)/.test(html)) continue;
    const tombol = html.match(/<button[^>]*data-tema-ganti[^>]*>/g) ?? [];
    assert.equal(tombol.length, 1, berkas);
    assert.match(tombol[0], /type="button"/, berkas);
    assert.match(tombol[0], /aria-label="Ganti ke tema/, berkas);
  }
});

// Kontras WCAG dari dua warna #rrggbb.
const terang = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4));
  return .2126 * r + .7152 * g + .0722 * b;
};
const kontras = (a, b) => { const [x, y] = [terang(a), terang(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
const token = (blok) => Object.fromEntries([...blok.matchAll(/--([a-z0-9-]+): (#[0-9a-f]{6});/g)].map(([, nama, nilai]) => [nama, nilai]));

test('teks di kedua tema terbaca di setiap permukaan', () => {
  const css = baca('assets/css/atelier.css');
  const gelap = css.indexOf(':root[data-tema="gelap"]');
  const temaTerang = token(css.slice(css.indexOf('--kertas:') - 1, gelap));
  const tema = { terang: temaTerang, gelap: { ...temaTerang, ...token(css.slice(gelap, css.indexOf('}', gelap))) } };
  for (const [nama, warna] of Object.entries(tema)) {
    for (const teks of ['tinta', 'tinta-2', 'tinta-3', 'merek', 'setuju']) {
      for (const alas of ['kertas', 'kertas-naik', 'kertas-turun']) {
        const nilai = kontras(warna[teks], warna[alas]);
        assert.ok(nilai >= 4.5, `${nama}: ${teks} di atas ${alas} hanya ${nilai.toFixed(2)}`);
      }
    }
  }
});

test('halaman tidak memakai latar krem', () => {
  // Krem: sangat terang, condong ke kuning. Kaki halaman dan karya cetak memang punya warnanya sendiri.
  const krem = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return r > 214 && r >= g && g > b && r - b > 7 && r - b < 46;
  };
  for (const berkas of readdirSync(join(root, 'assets/css')).filter((f) => f.endsWith('.css') && !f.endsWith('.min.css'))) {
    const isi = baca('assets/css/' + berkas).replace(/\.portfolio \.site-footer \{[^}]*\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [deklarasi, hex] of isi.matchAll(/(?:background(?:-color)?|--(?:kertas|paper|bg|latar|permukaan)[a-z-]*):[^;}]*?(#[0-9a-f]{6})\b[^;}]*/gi)) {
      assert.ok(!krem(hex), `${berkas}: ${deklarasi.slice(0, 90)}`);
    }
  }
});
