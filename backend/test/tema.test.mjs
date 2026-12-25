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
    for (const isi of ['merek', 'merek-terang']) {
      const nilai = kontras(warna['atas-merek'], warna[isi]);
      assert.ok(nilai >= 4.5, `${nama}: teks di atas ${isi} hanya ${nilai.toFixed(2)}`);
    }
    for (const teks of ['tinta', 'tinta-2', 'tinta-3', 'merek', 'merek-terang', 'setuju']) {
      for (const alas of ['kertas', 'kertas-naik', 'kertas-turun']) {
        const nilai = kontras(warna[teks], warna[alas]);
        assert.ok(nilai >= 4.5, `${nama}: ${teks} di atas ${alas} hanya ${nilai.toFixed(2)}`);
      }
    }
  }
});

const gaya = readdirSync(join(root, 'assets/css')).filter((f) => f.endsWith('.css') && !f.endsWith('.min.css'))
  .map((f) => ['assets/css/' + f, baca('assets/css/' + f)]).concat([['akses/app/app.css', baca('akses/app/app.css')]])
  .map(([berkas, isi]) => [berkas, isi.replace(/\/\*[\s\S]*?\*\//g, '')]);

test('nama dan garis tiap paket terbaca di atas kertas kedua tema', () => {
  const css = baca('assets/css/session.css');
  const spot = [...css.matchAll(/--spot-teks: (#[0-9a-f]{6});/g)].map((m) => m[1]);
  assert.equal(spot.length, 6);
  const [terangnya, gelapnya] = [spot.slice(0, 3), spot.slice(3)];
  for (const warna of terangnya) assert.ok(kontras(warna, '#eceff1') >= 4.5, `terang ${warna}`);
  for (const warna of gelapnya) assert.ok(kontras(warna, '#101315') >= 4.5, `gelap ${warna}`);
});

test('halaman tidak memakai latar krem', () => {
  // Krem: sangat terang, condong ke kuning. Kaki halaman memang punya warnanya sendiri.
  const krem = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return r > 214 && r >= g && g > b && r - b > 7 && r - b < 46;
  };
  const pengalih = ['s/w8r69sbx/index.html', 's/xthef8ur/index.html'];
  const sumber = gaya.map(([berkas, isi]) => [berkas, isi.replace(/\.portfolio \.site-footer \{[^}]*\}/g, '')])
    .concat([...halaman, ...pengalih].map((berkas) => [berkas, [...baca(berkas).matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('')]));
  for (const [berkas, isi] of sumber) {
    for (const [deklarasi] of isi.matchAll(/(?:background(?:-color)?|--(?:kertas|paper|bg|latar|permukaan)[a-z-]*):[^;}]*/gi)) {
      for (const [, hex, alfa = 'ff'] of deklarasi.matchAll(/(#[0-9a-f]{6})([0-9a-f]{2})?\b/gi)) assert.ok(parseInt(alfa, 16) < 64 || !krem(hex), `${berkas}: ${deklarasi.slice(0, 90)}`);
    }
  }
  assert.ok(krem('#f3f0e9') && !krem('#eceff1') && !krem('#fff000'), 'ukurannya sendiri harus mengenali krem');
});

test('latar yang warnanya tetap tidak dipasangkan dengan teks yang ikut tema, dan sebaliknya', () => {
  const ikutTema = /var\(--(?:atas-merek|kertas|tinta|ink|paper|text|soft|faint|red|merek|accent|bg|surface|muted|setuju|teks|emas|latar|permukaan)[a-z0-9-]*\s*[,)]/;
  const tetap = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/i;
  // Buku proses dan tombol film mengatur kertas dan tintanya sendiri, sama di kedua tema.
  const sendiri = ['.handbook', '.film .film-cta'];
  // Berkas ini hanya dipakai halaman contoh, bukan halaman publik.
  const contoh = ['bento', 'roi', 'visi-misi', 'how-it-works', 'spotlight', 'showcase', 'depth'].map((f) => `assets/css/${f}.css`);
  const salah = [];
  for (const [berkas, isi] of gaya) {
    if (contoh.includes(berkas)) continue;
    for (const [, pemilih, badan] of isi.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
      if (sendiri.includes(pemilih.trim())) continue;
      const nilai = (nama) => [...badan.replace(/(var\(--[a-z0-9-]+),[^()]*\)/g, '$1)').matchAll(new RegExp(`(?:^|[;\\s])${nama}:\\s*([^;]+)`, 'g'))].map((m) => m[1]).join(' ');
      const latar = nilai('background(?:-color)?');
      const teks = nilai('color');
      if (!latar || !teks) continue;
      if ((tetap.test(latar) && !ikutTema.test(latar) && ikutTema.test(teks)) || (tetap.test(teks) && !ikutTema.test(teks) && ikutTema.test(latar))) salah.push(`${berkas}: ${pemilih.trim().slice(0, 80)}`);
    }
  }
  assert.deepEqual(salah, []);
});
