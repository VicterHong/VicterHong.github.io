#!/usr/bin/env node
/**
 * Menyusun blog/index.html dan blog/<slug>.html dari docs/blog/*.md.
 *
 * Halaman hasilnya ikut di-commit seperti changelog.html, tetapi tidak diedit
 * dengan tangan. Header situs diambil dari lisensi.html supaya menunya selalu
 * sama dengan halaman lain.
 *
 * Jalankan: npm run blog
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOPIK, bacaArtikel, escHtml, jadiSlug } from './blog-sumber.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TUJUAN = join(ROOT, 'blog');
const ORIGIN = (process.env.PUBLIC_ORIGIN || 'https://portfolio-victer.pages.dev').replace(/\/$/, '');
const PENULIS = 'Kael Anderson';
const JUMLAH_TERKAIT = 3;

const tanggalPanjang = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const bacaTanggal = (iso) => tanggalPanjang.format(new Date(`${iso}T00:00:00Z`));

function headerSitus() {
  const cocok = readFileSync(join(ROOT, 'lisensi.html'), 'utf8')
    .match(/<header class="site-header[\s\S]*?<\/header>\s*<div class="nav-scrim"[^>]*><\/div>/);
  if (!cocok) throw Error('header situs tidak ditemukan di lisensi.html');
  return cocok[0].replace(/ aria-current="[^"]*"/g, '')
    .replace('<a href="/blog/">', '<a href="/blog/" aria-current="page">');
}

const dataTerstruktur = (isi) => `<script type="application/ld+json">
${JSON.stringify(isi, null, 2).replaceAll('<', '\\u003c')}
</script>`;

function halaman({ judul, deskripsi, jalur, jenis, kelas, berbagi, altBerbagi, kepala = '', isi, skrip }) {
  const url = ORIGIN + jalur;
  // Dibuat oleh scripts/gambar-berbagi.mjs.
  const gambar = `${ORIGIN}/assets/img/berbagi/${berbagi}.jpg`;
  return `<!DOCTYPE html>
<!-- Dibuat oleh scripts/generate-blog.mjs dari docs/blog. Ubah naskahnya, bukan berkas ini. -->
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escHtml(judul)} | VIVASTIC</title>
<meta name="description" content="${escHtml(deskripsi)}">
<meta name="author" content="${PENULIS}">
<meta name="theme-color" content="#eceff1" data-tema-ikut>
<link rel="canonical" href="${url}">
<link rel="alternate" type="application/rss+xml" title="Blog VIVASTIC" href="/blog/feed.xml">

<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/assets/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/assets/favicon-180.png">
<link rel="manifest" href="/assets/site.webmanifest">

<meta property="og:title" content="${escHtml(judul)}, VIVASTIC">
<meta property="og:description" content="${escHtml(deskripsi)}">
<meta property="og:type" content="${jenis}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${gambar}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${escHtml(altBerbagi)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escHtml(judul)}, VIVASTIC">
<meta name="twitter:description" content="${escHtml(deskripsi)}">
<meta name="twitter:image" content="${gambar}">
${kepala}
<link rel="preload" href="/assets/fonts/bricolage-grotesque-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/instrument-sans-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<script src="/assets/js/tema.js"></script>
<link rel="stylesheet" href="/assets/css/main.css">
<link rel="stylesheet" href="/assets/css/logo.css">
<link rel="stylesheet" href="/assets/css/skip-link.css">
<link rel="stylesheet" href="/assets/css/atelier.css">
<link rel="stylesheet" href="/assets/css/publication.css">
<link rel="stylesheet" href="/assets/css/legal.css">
<link rel="stylesheet" href="/assets/css/foto-proyek.css">
<link rel="stylesheet" href="/assets/css/blog.css">
<script type="module" src="/assets/js/navigation.js"></script>
</head>
<body class="public-page publication">
<a class="skip-link" href="#konten-utama">Lompat ke konten</a>

${headerSitus()}

<main id="konten-utama" class="paper ${kelas}" tabindex="-1">
${isi}
</main>

<footer class="site-footer">
  <p>
    &copy; <span id="year"></span> VIVASTIC. Seluruh hak cipta dilindungi.
    <a href="/privasi">Privasi</a>
    <a href="/syarat">Syarat</a>
  </p>
</footer>

${skrip.map((s) => `<script type="module" src="/assets/js/${s}"></script>`).join('\n')}
<script type="module" src="/assets/js/logo-mount.js"></script>
<script src="/assets/js/nav-akun.js" defer></script>
<script src="/assets/js/footer.js" defer></script>
</body>
</html>
`;
}

const keterangan = (a) => `<p class="blog-ket">
        <time datetime="${a.tanggal}">${bacaTanggal(a.tanggal)}</time>
        <span>${a.menit} menit baca</span>
        <span>${a.topik}</span>
      </p>`;

const sampul = (a, { alt = '', muat = 'loading="lazy"', kelas = '' } = {}) => `<div class="blog-sampul${kelas}">
        <img src="${a.sampul}" alt="${escHtml(alt)}" width="2400" height="1500" ${muat} decoding="async">
      </div>`;

const barisArtikel = (a, tingkat = 'h2') => `<li class="blog-item" data-topik="${jadiSlug(a.topik)}">
      ${sampul(a)}
      <div>
        <${tingkat}><a href="/blog/${a.slug}">${escHtml(a.judul)}</a></${tingkat}>
        <p>${escHtml(a.ringkasan)}</p>
        ${keterangan(a)}
      </div>
    </li>`;

function halamanIndeks(artikel) {
  const [utama, ...sisa] = artikel;
  const topikTerpakai = TOPIK.filter((t) => artikel.some((a) => a.topik === t));
  const deskripsi = 'Catatan kerja dari proyek VIVASTIC: menyusun brief, membangun sistem, menjaga keamanan dan membuat situs tetap ringan.';
  return halaman({
    judul: 'Blog', deskripsi, jalur: '/blog/', jenis: 'website', kelas: 'blog', skrip: ['blog.js'],
    berbagi: 'blog', altBerbagi: 'Catatan dari proyek yang saya kerjakan. Gelombang suara hijau di atas perangkat yang terbuka.',
    kepala: dataTerstruktur({
      '@context': 'https://schema.org', '@type': 'Blog', name: 'Blog VIVASTIC', description: deskripsi,
      url: `${ORIGIN}/blog/`, inLanguage: 'id',
      blogPost: artikel.map((a) => ({ '@type': 'BlogPosting', headline: a.judul, datePublished: a.tanggal, url: `${ORIGIN}/blog/${a.slug}` })),
    }),
    isi: `  <header class="paper-head blog-kepala">
    <div class="paper-title">
      <h1>Blog</h1>
    </div>
    <p>Catatan dari proyek yang saya kerjakan: keputusan yang diambil, alasannya, dan yang bisa Anda pakai sebelum memesan website.</p>
  </header>

  <div class="blog-alat">
    <nav class="blog-saring" id="blogSaring" aria-label="Saring menurut topik" hidden>
      <a href="/blog/" data-saring="" aria-current="true">Semua</a>
      ${topikTerpakai.map((t) => `<a href="/blog/?topik=${jadiSlug(t)}" data-saring="${jadiSlug(t)}">${t}</a>`).join('\n      ')}
    </nav>
    <p><a href="/blog/feed.xml">Langganan RSS</a></p>
  </div>
  <p class="sr-only" id="blogJumlah" role="status"></p>

  <article class="blog-utama" data-topik="${jadiSlug(utama.topik)}">
      ${sampul(utama, { muat: 'fetchpriority="high"' })}
      <div>
        <h2><a href="/blog/${utama.slug}">${escHtml(utama.judul)}</a></h2>
        <p>${escHtml(utama.ringkasan)}</p>
        ${keterangan(utama)}
      </div>
  </article>

  <ul class="blog-daftar blog-semua">
    ${sisa.map((a) => barisArtikel(a)).join('\n    ')}
  </ul>`,
  });
}

function terkait(artikel, ini) {
  const lain = artikel.filter((a) => a.slug !== ini.slug);
  const setopik = lain.filter((a) => a.topik === ini.topik);
  return [...setopik, ...lain.filter((a) => a.topik !== ini.topik)].slice(0, JUMLAH_TERKAIT);
}

/** Dilewati kalau paragraf terakhir artikelnya sudah mengajak ke halaman yang sama. */
const ajakan = (a) => (a.bagian.at(-1)?.isi.at(-1)?.includes('href="/jasa-website"') ? '' : `        <aside class="artikel-ajakan">
          <h2>Butuh website untuk usaha Anda?</h2>
          <p>Ceritakan kebutuhannya di halaman <a href="/jasa-website">jasa website</a>. Penawaran tertulis dikirim sebelum pekerjaan dimulai.</p>
        </aside>`);

function halamanArtikel(a, artikel) {
  const url = `${ORIGIN}/blog/${a.slug}`;
  return halaman({
    judul: a.judul, deskripsi: a.ringkasan, jalur: `/blog/${a.slug}`, jenis: 'article', kelas: 'artikel',
    skrip: ['legal.js', 'blog.js'], berbagi: `blog-${a.slug}`, altBerbagi: `${a.judul}. ${a.alt}`,
    kepala: `<meta property="article:published_time" content="${a.tanggal}">
<meta property="article:section" content="${a.topik}">
${dataTerstruktur({
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: a.judul, description: a.ringkasan,
    datePublished: a.tanggal, inLanguage: 'id', articleSection: a.topik, image: ORIGIN + a.sampul, mainEntityOfPage: url,
    author: { '@type': 'Person', name: PENULIS, url: `${ORIGIN}/hire` },
    publisher: { '@type': 'Organization', name: 'VIVASTIC', url: `${ORIGIN}/home` },
  })}`,
    isi: `  <article>
    <header class="artikel-kepala">
      <p><a href="/blog/">Blog</a></p>
      <h1>${escHtml(a.judul)}</h1>
      <p class="artikel-ringkas">${escHtml(a.ringkasan)}</p>
      <div class="artikel-info">
        <p>Oleh <a href="/hire">${PENULIS}</a></p>
        ${keterangan(a)}
        <button type="button" id="salinTautan" hidden>Salin tautan</button>
      </div>
      ${sampul(a, { alt: a.alt, muat: 'fetchpriority="high"', kelas: ' foto-tumbuh' })}
    </header>

    <div class="legal-layout">
      <nav class="legal-toc" aria-label="Isi artikel">
        <details>
          <summary>Isi artikel</summary>
          <ul class="legal-toc-list">
            ${a.bagian.map((b) => `<li><a href="#${b.id}">${escHtml(b.judul)}</a></li>`).join('\n            ')}
          </ul>
        </details>
      </nav>
      <div class="legal-isi">
        <div class="artikel-pembuka">
          ${a.pembuka.join('\n          ')}
        </div>
        ${a.bagian.map((b) => `<section class="legal-bagian" id="${b.id}">
          <h2>${escHtml(b.judul)}</h2>
          ${b.isi.join('\n          ')}
        </section>`).join('\n        ')}
${ajakan(a)}
      </div>
    </div>
  </article>

  <section class="blog-terkait" aria-labelledby="terkait">
    <h2 id="terkait">Baca juga</h2>
    <ul class="blog-daftar">
    ${terkait(artikel, a).map((x) => barisArtikel(x, 'h3')).join('\n    ')}
    </ul>
  </section>`,
  });
}

const artikel = bacaArtikel();
const hasil = new Map([['index.html', halamanIndeks(artikel)]]);
for (const a of artikel) hasil.set(`${a.slug}.html`, halamanArtikel(a, artikel));

mkdirSync(TUJUAN, { recursive: true });
for (const f of readdirSync(TUJUAN)) {
  if (f.endsWith('.html') && !hasil.has(f)) rmSync(join(TUJUAN, f));
}
for (const [nama, isi] of hasil) {
  const tujuan = join(TUJUAN, nama);
  if (!existsSync(tujuan) || readFileSync(tujuan, 'utf8') !== isi) writeFileSync(tujuan, isi);
}
console.log(`✓ blog (${artikel.length} artikel)`);
