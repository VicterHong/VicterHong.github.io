import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { bacaArtikel, bacaNaskah, uraikan } from '../../scripts/blog-sumber.mjs';
import { about } from '../../assets/js/data/projects.js';

const akar = new URL('../../', import.meta.url);
const baca = (p) => readFileSync(new URL(p, akar), 'utf8');
const artikel = bacaArtikel();
const menu = (html) => html.match(/<nav class="site-nav"[\s\S]*?<\/nav>/)[0].replace(/ aria-current="page"/g, '');

test('HTML dan alamat berbahaya di naskah tidak pernah menjadi markup', () => {
  const { pembuka: [p] } = uraikan('Halo <script>alert(1)</script> "x" `<b>`');
  assert.equal(p, '<p>Halo &lt;script&gt;alert(1)&lt;/script&gt; &quot;x&quot; <code>&lt;b&gt;</code></p>');
  for (const alamat of ['javascript:alert(1)', 'data:text/html,x', '//jahat.example', 'http://jahat.example']) {
    assert.throws(() => uraikan(`[klik](${alamat})`), /tidak diizinkan/, alamat);
  }
  assert.doesNotMatch(uraikan('[a](/x"onmouseover="y)').pembuka[0], /"onmouseover/);
});

test('naskah yang keliru menghentikan build', () => {
  const benar = baca('docs/blog/brief-website.md');
  assert.equal(bacaNaskah('brief-website.md', benar).topik, 'Untuk klien');
  assert.throws(() => bacaNaskah('a.md', 'tanpa data'));
  assert.throws(() => bacaNaskah('a.md', benar.replace(/^topik: .*/m, 'topik: Lain')), /topik/);
  assert.throws(() => bacaNaskah('a.md', benar.replace(/^alt: .*/m, 'alt:')), /alt/);
  assert.throws(() => bacaNaskah('Nama Salah.md', benar), /nama berkas/);
  assert.throws(() => uraikan('## Satu\n\nisi\n\n## Satu\n\nisi'), /ganda/);
  assert.throws(() => bacaNaskah('a.md', benar.replace(/^tanggal: .*/m, 'tanggal: 2026-02-31')), /tanggal/);
  for (const mentah of ['Daftar:\n- satu', '- satu\n  sambungan\n- dua', 'teks\n## Judul\nisi', '* satu\n* dua', '**tebal `k` lagi**', '[`x`](/y)']) {
    assert.throws(() => uraikan(mentah), Error, mentah);
  }
});

test('setiap naskah punya halaman, dan setiap halaman punya naskah', () => {
  const halaman = readdirSync(new URL('blog/', akar)).filter((f) => f.endsWith('.html')).sort();
  assert.deepEqual(halaman, ['index.html', ...artikel.map((a) => `${a.slug}.html`)].sort());
  const indeks = baca('blog/index.html');
  const sitemap = baca('sitemap.xml');
  const rss = baca('blog/feed.xml');
  for (const a of artikel) {
    for (const [nama, isi] of Object.entries({ indeks, sitemap, rss })) assert.ok(isi.includes(`/blog/${a.slug}`), `${a.slug} di ${nama}`);
    const html = baca(`blog/${a.slug}.html`);
    assert.equal((html.match(/<h1/g) ?? []).length, 1, a.slug);
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.deepEqual([data['@type'], data.headline, data.datePublished], ['BlogPosting', a.judul, a.tanggal]);
    for (const b of a.bagian) assert.ok(html.includes(`href="#${b.id}"`) && html.includes(`id="${b.id}"`), `${a.slug}#${b.id}`);
  }
});

test('tulisan mengikuti gaya situs dan tautan dalamnya hidup', () => {
  for (const a of artikel) {
    const naskah = baca(`docs/blog/${a.slug}.md`);
    assert.doesNotMatch(naskah, /[—–→]|\bai\b/i, a.slug);
    for (const [, slug] of naskah.matchAll(/\]\(\/blog\/([^)#]+)\)/g)) assert.ok(artikel.some((x) => x.slug === slug), slug);
  }
});

test('menu di blog, jasa website dan rekrut sama dengan halaman lain', () => {
  const acuan = menu(baca('lisensi.html'));
  for (const p of ['blog/index.html', 'blog/brief-website.html', 'jasa-website.html', 'hire.html', 'pricing.html']) {
    assert.equal(menu(baca(p)), acuan, p);
  }
});

test('keahlian di halaman rekrut sama dengan data di beranda', () => {
  const daftar = baca('hire.html').match(/id="hireKeahlian">([\s\S]*?)<\/dl>/)[1];
  const tertulis = [...daftar.matchAll(/<dd>(.*?)<\/dd>/g)].flatMap((m) => m[1].split(', '));
  assert.deepEqual(tertulis.sort(), about.skills.flatMap((s) => s.items).sort());
});
