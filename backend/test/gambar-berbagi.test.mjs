import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const ASAL = 'https://portfolio-victer.pages.dev';
const halaman = [
  ...readdirSync(root).filter((f) => f.endsWith('.html') && !f.startsWith('demo-')),
  ...readdirSync(join(root, 'blog')).filter((f) => f.endsWith('.html')).map((f) => 'blog/' + f),
  's/zsvjp554dkt4/index.html', 's/e7kz4swubfvg/index.html',
].map((berkas) => [berkas, readFileSync(join(root, berkas), 'utf8')]);
const isi = (html, nama) => html.match(new RegExp(`<meta (?:property|name)="${nama}" content="([^"]*)"`))?.[1];

test('setiap halaman yang bisa ditemukan mesin pencari punya gambar berbaginya sendiri', () => {
  const terpakai = new Map();
  // Alamat utama hanya mengantar ke beranda, jadi kartunya memang sama.
  assert.equal(isi(halaman.find(([b]) => b === 'index.html')[1], 'og:image'), isi(halaman.find(([b]) => b === 'home.html')[1], 'og:image'));
  for (const [berkas, html] of halaman) {
    if (berkas === 'index.html') continue;
    const gambar = isi(html, 'og:image');
    if (!gambar) {
      assert.match(html, /<meta name="robots" content="[^"]*noindex/, `${berkas}: halaman publik tanpa gambar berbagi`);
      continue;
    }
    assert.ok(gambar.startsWith(ASAL + '/assets/img/'), berkas);
    assert.ok(existsSync(join(root, gambar.slice(ASAL.length))), `${berkas}: ${gambar} tidak ada`);
    assert.ok(!terpakai.has(gambar), `${berkas} memakai gambar yang sama dengan ${terpakai.get(gambar)}`);
    terpakai.set(gambar, berkas);
    assert.equal(isi(html, 'og:image:width'), '1200', berkas);
    assert.ok(isi(html, 'og:image:alt')?.length > 12, `${berkas}: gambar tanpa keterangan`);
    assert.equal(isi(html, 'twitter:card'), 'summary_large_image', berkas);
    const kecil = isi(html, 'twitter:image');
    if (kecil) assert.equal(kecil, gambar, berkas);
  }
  assert.ok(terpakai.size >= 18, `baru ${terpakai.size} halaman`);
});

test('gambar berbagi berukuran 1200 x 630 dan cukup kecil untuk aplikasi pesan', () => {
  for (const nama of readdirSync(join(root, 'assets/img/berbagi'))) {
    const data = readFileSync(join(root, 'assets/img/berbagi', nama));
    let i = 2;
    while (data[i] === 0xff && ![0xc0, 0xc1, 0xc2].includes(data[i + 1])) i += 2 + data.readUInt16BE(i + 2);
    assert.deepEqual([data.readUInt16BE(i + 7), data.readUInt16BE(i + 5)], [1200, 630], nama);
    // Pratinjau di aplikasi pesan mudah gagal kalau gambarnya besar.
    assert.ok(data.length < 300_000, `${nama} ${data.length} byte`);
  }
});
