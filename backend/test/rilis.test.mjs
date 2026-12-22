import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { geserBulan, lembar, pasaran, tanggalPanjang, warnaBulan } from '../../assets/js/kalender.js';

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const source = JSON.parse(read('docs/rilis.json'));
const journal = read('changelog.html');
const docs = read('docs.html');
const feed = read('feed.xml');
const markdown = read('CHANGELOG.md');
const archive = JSON.parse(read('changelog.json'));
const escape = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

test('Catatan yang terbit konsisten di halaman statis, Markdown, arsip dan RSS', () => {
  const dates = source.map(item => item.tanggal).sort().reverse();
  assert.equal(dates.length, new Set(dates).size);
  assert.deepEqual(archive.rilis.map(item => item.tanggal), dates);
  assert.equal(archive.totalDicatat, source.flatMap(item => item.catatan).length);
  assert.deepEqual([...journal.matchAll(/id="tgl-([\d-]+)"/g)].map(m => m[1]), dates);
  assert.deepEqual([...feed.matchAll(/<link>[^<]+\/changelog#tgl-([\d-]+)<\/link>/g)].map(m => m[1]), dates.slice(0, 30));
  for (const item of source) {
    const release = archive.rilis.find(r => r.tanggal === item.tanggal);
    assert.equal(release.judul, item.judul);
    assert.equal(release.ringkasan, item.ringkasan);
    assert.ok(markdown.includes(item.judul));
    for (const { jenis, topik, teks, aksi, href } of item.catatan) {
      const group = release.kategori.find(g => g.kunci === jenis);
      assert.ok(group?.item.some(n => n.teks === teks && n.topik === topik && n.href === href && n.aksi === aksi), teks);
      assert.ok(journal.includes(escape(teks)), teks);
      if (href) assert.ok(journal.includes('href="' + href + '"'), href);
      assert.ok(markdown.includes(teks), teks);
    }
  }
});

test('Setiap tujuan rilis dan tautan lama panduan punya satu tujuan yang dapat dibuka', () => {
  for (const { href } of source.flatMap(item => item.catatan)) {
    if (!href) continue;
    const [path, anchor] = href.slice(1).split('#');
    const content = read(path === 'feed.xml' ? path : path.endsWith('/') ? path + 'index.html' : path + '.html');
    if (anchor) assert.equal(content.split('id="' + anchor + '"').length, 2, href);
  }
  // Alamat yang pernah dibagikan sejak panduan pertama terbit.
  for (const id of ['mulai', 'cara-login', 'metode-lain', 'belum-punya-akun', 'lupa-sandi', 'menggunakan-token', 'apa-itu-token',
    'cara-dapat', 'langkah-akses', 'sesi', 'paket', 'beda-paket', 'pilih-paket', 'pembayaran', 'invoice', 'keamanan', 'lapisan',
    'status-akun', 'auto-revoke', 'privasi', 'masalah', 'verifikasi-lama', 'token-ditolak', 'konten-tidak-lengkap', 'ganti-perangkat',
    'tim-teknis', 'validasi-token', 'cek-kesehatan', 'batas-laju', 'dokumentasi-lengkap', 'kontak']) {
    assert.equal(docs.split('id="' + id + '"').length, 2, id);
  }
  for (const [, id] of docs.matchAll(/href="#([^"]+)"/g)) assert.ok(docs.includes('id="' + id + '"'), id);
});

test('Daftar isi memuat setiap judul panduan tepat satu kali', () => {
  const index = docs.match(/<nav class="guide-index"[\s\S]*?<\/nav>/)[0];
  const copy = docs.slice(docs.indexOf('<div class="guide-copy">'), docs.indexOf('</main>'));
  const headings = [...copy.matchAll(/<h[23] id="([^"]+)">/g)].map(m => m[1]);
  assert.ok(headings.length > 40);
  assert.deepEqual([...index.matchAll(/href="#([^"]+)"/g)].map(m => m[1]), headings);
});

test('Kalender memakai hari, pasaran dan penanda rilis yang benar', () => {
  // Dua tanggal yang pasarannya tercatat dalam sejarah.
  assert.equal(pasaran('1945-08-17'), 'Legi');
  assert.equal(pasaran('1901-06-06'), 'Pon');
  assert.equal(tanggalPanjang('2026-10-01'), '1 Oktober 2026');
  assert.equal(geserBulan('2026-12', 1), '2027-01');
  const releases = new Map(source.map(item => [item.tanggal, { judul: item.judul }]));
  for (const month of new Set(source.map(item => item.tanggal.slice(0, 7)))) {
    const sheet = lembar(month, releases);
    const days = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();
    assert.equal(sheet.match(/<td/g).length, 42);
    assert.equal(sheet.match(/data-tgl="/g).length, days);
    assert.deepEqual([...sheet.matchAll(/href="#tgl-([\d-]+)"/g)].map(m => m[1]), [...releases.keys()].filter(d => d.startsWith(month)).sort());
  }
  // 22 Desember 2026 jatuh di hari Selasa, kolom ketiga.
  const row = lembar('2026-12', releases).split('<tr>').find(r => r.includes('data-tgl="2026-12-22"'));
  assert.equal(row.split('data-tgl="2026-12-22"')[0].match(/<td/g).length, 3);
  const latest = archive.hariTerakhir.slice(0, 7);
  assert.ok(journal.includes('data-bulan="' + latest + '"'), 'lembar bulan terbaru tertulis di HTML');
  for (let n = 1; n <= 12; n++) {
    const key = '2026-' + String(n).padStart(2, '0');
    assert.ok(existsSync(new URL('../../assets/img/bulan-' + key.slice(5) + '.webp', import.meta.url)), key);
    assert.match(warnaBulan(key).latar, /^#[0-9a-f]{6}$/);
  }
});

test('Batas yang ditulis di panduan sama dengan batas di layanan', () => {
  const routes = read('backend/src/routes.mjs');
  for (const path of ['/api/token/validate', '/api/token/session', '/api/token/2fa', '/api/ready', '/api/health']) {
    const limit = routes.match(new RegExp("'" + path + "': \\{ limit: (\\d+), windowMs: 60_000"))[1];
    assert.ok(docs.includes(`<tr><td><code>${path}</code></td><td>${limit}</td></tr>`), path);
  }
  const codes = [...docs.match(/id="kode-kesalahan"[\s\S]*?<\/table>/)[0].matchAll(/<td><code>([a-z_]+)<\/code><\/td>/g)].map(m => m[1]);
  const service = routes + read('backend/src/tokens.mjs');
  for (const code of codes) assert.ok(service.includes("'" + code + "'"), code);
  assert.equal(codes.length, 7);
});

test('Publikasi tidak menyertakan log internal, alamat tunnel atau judul otomatis', () => {
  for (const text of [read('changelog.json'), markdown, feed, journal, docs]) {
    assert.doesNotMatch(text, /trycloudflare\.com|localhost:\d+|\b[0-9a-f]{40}\b|\b(?:chore|feat|fix)(?:\([^)]*\))?:|\bai\b/i);
  }
  for (const text of [journal, docs, markdown]) assert.doesNotMatch(text.replace(/<!--[\s\S]*?-->/g, ''), /[—–→]/);
});
