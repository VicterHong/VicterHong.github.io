/**
 * Generate berkas discovery: sitemap.xml, robots.txt, llms.txt.
 *
 * Jalankan: node scripts/generate-discovery.mjs
 * Dipanggil otomatis sebelum deploy (lihat package.json).
 *
 * Ini yang membuat SEO/AEO "hidup": setiap kali konten berubah, berkas
 * discovery ikut berubah — tanpa ada yang perlu ingat memperbaruinya.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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

function buildSitemap() {
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${ORIGIN}/home`, lastmod: today, changefreq: 'weekly', priority: '1.0' },
    { loc: `${ORIGIN}/docs`, lastmod: today, changefreq: 'monthly', priority: '0.7' },
    { loc: `${ORIGIN}/changelog`, lastmod: today, changefreq: 'weekly', priority: '0.6' },
    { loc: `${ORIGIN}/studio-plan`, lastmod: today, changefreq: 'monthly', priority: '0.7' },
    { loc: `${ORIGIN}/komunitas`, lastmod: today, changefreq: 'weekly', priority: '0.5' },
    { loc: `${ORIGIN}/privasi`, lastmod: today, changefreq: 'yearly', priority: '0.2' },
    { loc: `${ORIGIN}/syarat`, lastmod: today, changefreq: 'yearly', priority: '0.2' },
    { loc: `${ORIGIN}/lisensi`, lastmod: today, changefreq: 'yearly', priority: '0.2' },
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
    'User-agent: *',
    'Allow: /',
    'Disallow: /s/',
    'Disallow: /api/',
    '',
    '# Perayap yang diizinkan',
    'User-agent: GPTBot',
    'Allow: /',
    '',
    'User-agent: ClaudeBot',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: Google-Extended',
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
    else if (p.belumRilis) parts.push('Segera hadir. Studi kasusnya sudah bisa dibaca.');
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

function buildRss() {
  const data = JSON.parse(readFileSync(resolve(ROOT, 'changelog.json'), 'utf8'));
  const rilis = data.rilis.slice(0, 30);
  if (!rilis.length) throw Error('Arsip rilis kosong');
  const items = rilis.map((r) => {
    return [
      '    <item>',
      `      <title>${escXml(r.judul)}</title>`,
      `      <link>${ORIGIN}/changelog#tgl-${r.tanggal}</link>`,
      `      <guid isPermaLink="false">changelog-${r.tanggal}</guid>`,
      `      <pubDate>${rfc822(r.tanggal)}</pubDate>`,
      `      <description>${escXml(r.ringkasan)}</description>`,
      '    </item>',
    ].join('\n');
  });

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>Catatan rilis VIVASTIC</title>',
    `    <link>${ORIGIN}/changelog</link>`,
    '    <description>Perubahan pada proyek, akun, pembayaran dan panduan VIVASTIC.</description>',
    '    <language>id</language>',
    `    <lastBuildDate>${rfc822(rilis[0].tanggal)}</lastBuildDate>`,
    `    <atom:link href="${ORIGIN}/feed.xml" rel="self" type="application/rss+xml"/>`,
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
  return { xml, count: items.length };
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

const rss = buildRss();
if (rss) {
  writeFileSync(resolve(ROOT, 'feed.xml'), rss.xml, 'utf8');
  console.log(`✓ feed.xml (${rss.count} item)`);
}

console.log(`\nOrigin: ${ORIGIN}`);
console.log(`Proyek terdaftar: ${data.projects.length}`);
