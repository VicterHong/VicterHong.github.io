/**
 * Generate berkas discovery: sitemap.xml, robots.txt, llms.txt.
 *
 * Jalankan: node scripts/generate-discovery.mjs
 * Dipanggil otomatis sebelum deploy (lihat package.json).
 *
 * Ini yang membuat SEO/AEO "hidup": setiap kali konten berubah, berkas
 * discovery ikut berubah — tanpa ada yang perlu ingat memperbaruinya.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bacaArtikel } from './blog-sumber.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const ORIGIN = (process.env.PUBLIC_ORIGIN || 'https://portfolio-victer.pages.dev').replace(/\/$/, '');

// ── Muat data portofolio (satu sumber kebenaran) ─────────────────────────────

async function loadData() {
  const file = resolve(ROOT, 'assets/js/data/projects.js');
  try {
    const mod = await import(pathToFileURL(file).href);
    return {
      profile: mod.profile ?? null,
      projects: Array.isArray(mod.projects) ? mod.projects : [],
      sideProjects: Array.isArray(mod.sideProjects) ? mod.sideProjects : [],
      services: Array.isArray(mod.services) ? mod.services : [],
    };
  } catch (err) {
    console.error('gagal memuat data proyek:', err.message);
    return { profile: null, projects: [], sideProjects: [], services: [] };
  }
}

// ── SITEMAP ──────────────────────────────────────────────────────────────────

const artikel = bacaArtikel();

/** Tanggal halaman terakhir diubah: hari ini kalau belum di-commit, selain itu tanggal commit-nya. */
function tanggal(berkas) {
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const hariIni = new Date().toISOString().slice(0, 10);
  try {
    if (git('status', '--porcelain', '--', berkas)) return hariIni;
    return git('log', '-1', '--format=%cs', '--', berkas) || hariIni;
  } catch {
    return hariIni;
  }
}

function buildSitemap() {
  const urls = [
    { loc: `${ORIGIN}/home`, lastmod: tanggal('home.html'), changefreq: 'weekly', priority: '1.0' },
    { loc: `${ORIGIN}/docs`, lastmod: tanggal('docs.html'), changefreq: 'monthly', priority: '0.7' },
    { loc: `${ORIGIN}/changelog`, lastmod: tanggal('changelog.html'), changefreq: 'weekly', priority: '0.6' },
    { loc: `${ORIGIN}/studio-plan`, lastmod: tanggal('studio-plan.html'), changefreq: 'monthly', priority: '0.7' },
    { loc: `${ORIGIN}/jasa-website`, lastmod: tanggal('jasa-website.html'), changefreq: 'monthly', priority: '0.8' },
    { loc: `${ORIGIN}/hire`, lastmod: tanggal('hire.html'), changefreq: 'monthly', priority: '0.8' },
    { loc: `${ORIGIN}/blog/`, lastmod: artikel[0].tanggal, changefreq: 'weekly', priority: '0.7' },
    ...artikel.map((a) => ({ loc: `${ORIGIN}/blog/${a.slug}`, lastmod: a.tanggal, changefreq: 'yearly', priority: '0.6' })),
    { loc: `${ORIGIN}/komunitas`, lastmod: tanggal('komunitas.html'), changefreq: 'weekly', priority: '0.5' },
    { loc: `${ORIGIN}/privasi`, lastmod: tanggal('privasi.html'), changefreq: 'yearly', priority: '0.2' },
    { loc: `${ORIGIN}/syarat`, lastmod: tanggal('syarat.html'), changefreq: 'yearly', priority: '0.2' },
    { loc: `${ORIGIN}/lisensi`, lastmod: tanggal('lisensi.html'), changefreq: 'yearly', priority: '0.2' },
  ];

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map(u => [
      '  <url>',
      `    <loc>${u.loc}</loc>`,
      `    <lastmod>${u.lastmod}</lastmod>`,
      `    <changefreq>${u.changefreq}</changefreq>`,
      `    <priority>${u.priority}</priority>`,
      '  </url>',
    ].join('\n')),
    '</urlset>',
    '',
  ].join('\n');

  return { xml, count: urls.length };
}

// ── ROBOTS ───────────────────────────────────────────────────────────────────

function buildRobots() {
  return [
    '# Aturan perayapan VIVASTIC',
    '# Jangan edit manual: perubahan akan hilang saat build berikutnya.',
    '',
    // Satu kelompok untuk semua: perayap yang punya kelompok sendiri mengabaikan
    // aturan umum. Larangan ditulis dulu karena sebagian perayap berhenti di aturan
    // pertama yang cocok.
    ...['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended', '*'].map((nama) => `User-agent: ${nama}`),
    'Disallow: /s/',
    'Disallow: /api/',
    'Allow: /',
    '',
    `Sitemap: ${ORIGIN}/sitemap.xml`,
    `# llms.txt: ${ORIGIN}/llms.txt`,
    `# feed.xml: ${ORIGIN}/feed.xml`,
    '',
  ].join('\n');
}

// ── LLMS.TXT (AEO) ───────────────────────────────────────────────────────────

function buildLlmsTxt({ profile, projects, services }) {
  const lines = [];
  lines.push(`# ${profile?.name ?? 'VIVASTIC'}`);
  lines.push('');
  lines.push(`> ${profile?.tagline ?? 'Portofolio automation & self-hosted tools.'}`);
  lines.push('');

  lines.push('## Ringkasan');
  lines.push('');
  for (const p of (profile?.bio ?? [])) lines.push(p);
  lines.push('');
  if (profile?.founder) lines.push(`Penanggung jawab: ${profile.founder}, ${profile.role}.`);
  if (profile?.email) lines.push(`Dukungan dan pengaduan: ${profile.email}. Estimasi respons awal maksimal 1×24 jam pada hari kerja.`);
  lines.push('');

  lines.push('## Proyek');
  lines.push('');
  for (const p of projects) {
    const parts = [`### ${p.name}`];
    if (p.subtitle) parts.push(`${p.subtitle}.`);
    if (p.summary) parts.push(p.summary);
    if (p.stack?.length) parts.push(`Teknologi: ${p.stack.join(', ')}.`);
    // Repo TIDAK lagi dicantumkan sebagai tautan: kode sumber proyek bersifat
    // privat. Akses diberikan lewat token setelah permintaan disetujui —
    // lihat /docs. Mencantumkan URL repo di sini akan mengarahkan AI dan
    // mesin pencari ke halaman 404.
    if (p.gated) parts.push('Bagian privat memerlukan token proyek setelah persetujuan. Hak membaca dan memakai ulang kode mengikuti paket (lihat /docs).');
    else parts.push('Studi kasus publik. Hubungi VIVASTIC untuk membahas akses teknis.');
    lines.push(parts.join(' '));
    lines.push('');
  }

  lines.push(`### [AURA X1](${ORIGIN}/home#aura) Demo produk headphone 3D. Bisa dicoba tanpa akun atau token.`);
  lines.push('');
  lines.push('## Layanan');
  lines.push('');
  for (const s of (services ?? [])) {
    if (s?.title && s?.body) lines.push(`- **${s.title}**: ${s.body}`);
  }
  lines.push('');

  lines.push('## Halaman penting');
  lines.push('');
  lines.push(`- [Beranda](${ORIGIN}/home): portofolio lengkap.`);
  lines.push(`- [Visi dan misi](${ORIGIN}/home#prinsip-kerja): tujuan, cara menguji sistem, dan serah terima.`);
  lines.push(`- [Panduan Penggunaan](${ORIGIN}/docs): cara mengakses proyek, menggunakan token, sistem keamanan.`);
  lines.push(`- [Studio Plan](${ORIGIN}/studio-plan): permintaan penawaran lisensi untuk memakai kode proyek.`);
  lines.push(`- [Jasa website](${ORIGIN}/jasa-website): permintaan penawaran pembuatan website, dengan atau tanpa paket.`);
  lines.push(`- [Rekrut saya](${ORIGIN}/hire): keahlian, contoh pekerjaan dan cara menghubungi Kael Anderson.`);
  lines.push(`- [Blog](${ORIGIN}/blog/) dan [RSS blog](${ORIGIN}/blog/feed.xml):`);
  for (const a of artikel) lines.push(`  - [${a.judul}](${ORIGIN}/blog/${a.slug}): ${a.ringkasan}`);
  lines.push(`- [Komunitas](${ORIGIN}/komunitas): pertanyaan dan catatan pengguna tentang proyek.`);
  lines.push(`- [Catatan rilis](${ORIGIN}/changelog) dan [RSS](${ORIGIN}/feed.xml).`);
  lines.push(`- [Pembayaran](${ORIGIN}/docs#pembayaran): pembayaran rupiah melalui Midtrans. Stripe Link dan Bitcoin hanya preferensi pada permintaan invoice internasional lewat email.`);
  lines.push(`- [Privasi](${ORIGIN}/privasi), [Ketentuan jasa](${ORIGIN}/syarat#jasa) dan [Lisensi Komersial](${ORIGIN}/lisensi).`);
  lines.push(`- [Sitemap](${ORIGIN}/sitemap.xml): daftar semua halaman.`);
  lines.push('');

  lines.push('## Membaca studi kasus');
  lines.push('');
  lines.push('Target proyek dan hasil pengukuran dilaporkan terpisah.');
  lines.push('Repositori privat. Metrik yang tersedia mengikuti hak akses akun.');
  lines.push('');

  return lines.join('\n');
}

// ── RSS CHANGELOG ────────────────────────────────────────────────────────────
//
// Sumber: changelog.json (sudah terstruktur per tanggal + kategori). Membaca
// JSON lebih andal daripada mem-parsing CHANGELOG.md — formatnya stabil.
// Feed ini statis: ikut berubah setiap `generate-discovery.mjs` dijalankan,
// sama seperti sitemap.xml.

function escXml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** RFC 822 untuk pubDate RSS — tanggal rilis, tengah malam WIB. */
function rfc822(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const hari = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][dt.getUTCDay()];
  const bln = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][dt.getUTCMonth()];
  return `${hari}, ${String(d).padStart(2, '0')} ${bln} ${y} 00:00:00 +0700`;
}

function buildRss({ judul, deskripsi, halaman, berkas, item }) {
  if (!item.length) throw Error(`${berkas} tidak punya isi`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escXml(judul)}</title>`,
    `    <link>${ORIGIN}${halaman}</link>`,
    `    <description>${escXml(deskripsi)}</description>`,
    '    <language>id</language>',
    `    <lastBuildDate>${rfc822(item[0].tanggal)}</lastBuildDate>`,
    `    <atom:link href="${ORIGIN}/${berkas}" rel="self" type="application/rss+xml"/>`,
    ...item.map((i) => [
      '    <item>',
      `      <title>${escXml(i.judul)}</title>`,
      `      <link>${ORIGIN}${i.jalur}</link>`,
      `      <guid isPermaLink="false">${i.guid}</guid>`,
      `      <pubDate>${rfc822(i.tanggal)}</pubDate>`,
      `      <description>${escXml(i.ringkasan)}</description>`,
      '    </item>',
    ].join('\n')),
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

// ── JALANKAN ─────────────────────────────────────────────────────────────────

const data = await loadData();

const sitemap = buildSitemap();
writeFileSync(resolve(ROOT, 'sitemap.xml'), sitemap.xml, 'utf8');
console.log(`✓ sitemap.xml (${sitemap.count} URL)`);

writeFileSync(resolve(ROOT, 'robots.txt'), buildRobots(), 'utf8');
console.log('✓ robots.txt');

writeFileSync(resolve(ROOT, 'llms.txt'), buildLlmsTxt(data), 'utf8');
console.log('✓ llms.txt');

const rilis = JSON.parse(readFileSync(resolve(ROOT, 'changelog.json'), 'utf8')).rilis.slice(0, 30);
const umpan = [
  {
    berkas: 'feed.xml', halaman: '/changelog', judul: 'Catatan rilis VIVASTIC',
    deskripsi: 'Perubahan pada proyek, akun, pembayaran dan panduan VIVASTIC.',
    item: rilis.map((r) => ({ ...r, jalur: `/changelog#tgl-${r.tanggal}`, guid: `changelog-${r.tanggal}` })),
  },
  {
    berkas: 'blog/feed.xml', halaman: '/blog/', judul: 'Blog VIVASTIC',
    deskripsi: 'Catatan kerja dari proyek VIVASTIC.',
    item: artikel.map((a) => ({ ...a, jalur: `/blog/${a.slug}`, guid: `blog-${a.slug}` })),
  },
];
for (const u of umpan) {
  writeFileSync(resolve(ROOT, u.berkas), buildRss(u), 'utf8');
  console.log(`✓ ${u.berkas} (${u.item.length} item)`);
}

console.log(`\nOrigin: ${ORIGIN}`);
console.log(`Proyek terdaftar: ${data.projects.length}`);
