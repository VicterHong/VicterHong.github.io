/**
 * Laporan proyek: isinya hanya sampai ke akun yang berhak, dan beranda tidak
 * lagi memuat bagian yang bergantung pada status masuk.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb, closeDb, getDb } from '../src/db.mjs';
import { siapkanTabelPengguna } from '../src/users.mjs';
import { config } from '../src/config.mjs';
import { issueToken } from '../src/tokens.mjs';
import { createSession } from '../src/sessions.mjs';
import { initRoutes, resolveRoute } from '../src/routes.mjs';
import { laporanProyek } from '../src/laporan.mjs';
import { simpanStatusRilis } from '../src/projects.mjs';
import { buildPricing } from '../src/pricing.mjs';
import { salinKode } from '../scripts/salin-kode.mjs';
import { bacaRentang, perFolder } from '../../assets/js/kode-proyek.js';
import { sideProjects, proyekLatihan } from '../../assets/js/data/projects.js';

const dirAsli = config.contentDir;
const baca = (jalur) => readFileSync(new URL('../../' + jalur, import.meta.url), 'utf8');
const LAPORAN = { judul: 'Contoh', diukur: '2026-12-23', versi: 'abc1234', ringkas: 'r', angka: [], alurJudul: 'a', batas: [],
  alur: [{ jenis: 'Diperiksa', judul: 'Kunci', ringkas: 'Ringkasnya', detail: 'RINCIAN-RAHASIA', kode: [{ jalur: 'app/a.py', dari: 2, sampai: 3 }] }],
  butuh: [{ nama: 'Server', ket: 'KEBUTUHAN' }], berkas: { 'app/a.py': 'FUNGSI-BERKAS' } };
const KODE = { versi: 'abc1234', tanggal: '2026-12-23', berkas: [
  { jalur: 'README.md', baris: 1, isi: '# Pengantar' },
  { jalur: 'app/a.py', baris: 3, isi: 'import os\ndef Kunci():\n    return "ISI-KODE"' },
] };
const dir = mkdtempSync(join(tmpdir(), 'laporan-'));
writeFileSync(join(dir, 'presentation.json'), JSON.stringify(Object.fromEntries(['mina', 'spareparts', 'whatsapp-bot'].map((s) => [s, { metrics: [], highlights: [{ title: 'SOROTAN' }] }]))));
writeFileSync(join(dir, 'laporan.json'), JSON.stringify({ mina: LAPORAN, 'whatsapp-bot': LAPORAN }));
writeFileSync(join(dir, 'mina.json'), JSON.stringify({ sections: [{ heading: 'Alur', body: 'CATATAN-ARSITEKTUR' }] }));
mkdirSync(join(dir, 'kode'));
for (const slug of ['mina', 'whatsapp-bot']) writeFileSync(join(dir, 'kode', `${slug}.json`), JSON.stringify(KODE));

openDb(':memory:');
siapkanTabelPengguna();
initRoutes();
config.secret = 'synthetic-laporan-secret-never-use-in-production';
config.contentDir = dir;
after(() => { closeDb(); config.contentDir = dirAsli; rmSync(dir, { recursive: true, force: true }); });

function akun(id, paket) {
  const email = `${id}@example.invalid`;
  const token = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: email });
  getDb().prepare('INSERT INTO users (id,email,password_hash,token_id,dibuat_at) VALUES (?,?,?,?,?)').run(id, email, 'x', token.id, Date.now());
  if (paket) getDb().prepare("INSERT INTO langganan (id,user_id,paket,periode,mulai_at,status,dibuat_at) VALUES (?,?,?,'bulanan',?,'aktif',?)").run(id, id, paket, Date.now(), Date.now());
  return `portfolio_session=${createSession({ tokenId: token.id, secret: config.secret }).id}`;
}

async function minta(method, jalur, cookie = '') {
  const cocok = resolveRoute(method, jalur.split('?')[0]);
  if (!cocok) return { status: 404 };
  let status, isi;
  const req = { method, url: jalur, headers: { cookie }, socket: { remoteAddress: '127.0.0.1' } };
  await cocok.route.handler(req, { setHeader() {}, writeHead(s) { status = s; }, end(b) { isi = JSON.parse(b); } }, cocok.params, new URL(jalur, 'https://example.invalid'));
  return { status, isi };
}

test('laporan butuh akun, dan akun gratis harus membukanya lebih dulu', async () => {
  const jalur = '/api/klien/proyek/mina/metrik';
  assert.equal((await minta('GET', jalur)).status, 401);
  const gratis = akun('gratis');
  const tertutup = await minta('GET', jalur, gratis);
  assert.equal(tertutup.status, 403);
  assert.equal(JSON.stringify(tertutup.isi).includes('abc1234'), false);
  assert.equal((await minta('POST', jalur, gratis)).isi.laporan.versi, 'abc1234');
  assert.equal((await minta('GET', jalur, gratis)).isi.laporan.versi, 'abc1234');
  assert.equal(getDb().prepare('SELECT COUNT(*) n FROM metrik_terbuka WHERE user_id = ?').get('gratis').n, 1);
});

test('paket berbayar membaca semua laporan tanpa memakai kuota', async () => {
  const r = await minta('GET', '/api/klien/proyek/mina/metrik', akun('berbayar', 'standar'));
  assert.equal(r.status, 200);
  assert.equal(r.isi.laporan.versi, 'abc1234');
  assert.equal(r.isi.kode, 'e7kz4swubfvg');
  const tanpa = await minta('GET', '/api/klien/proyek/spareparts/metrik', akun('berbayar2', 'enterprise'));
  assert.equal(tanpa.status, 200);
  assert.equal(tanpa.isi.laporan, null, 'proyek tanpa laporan tetap bisa dibuka');
});

// Setiap penanda di bawah hanya boleh muncul mulai paket yang dijanjikan halaman harga.
test('isi laporan mengikuti paket, dan yang tertutup tidak ikut dikirim', async () => {
  const PENANDA = { 'RINCIAN-RAHASIA': 1, KEBUTUHAN: 1, 'FUNGSI-BERKAS': 1, 'CATATAN-ARSITEKTUR': 1, '"dari":2': 2, 'ISI-KODE': 9, SOROTAN: 9 };
  for (const [tingkat, paket] of [[0, null], [1, 'standar'], [2, 'profesional'], [2, 'enterprise']]) {
    const { isi } = await minta('POST', '/api/klien/proyek/mina/metrik', akun(`isi-${paket}`, paket));
    const teks = JSON.stringify(isi);
    assert.equal(isi.laporan.alur[0].ringkas, 'Ringkasnya', 'ringkasan alur terbuka di semua paket');
    assert.equal(isi.berkas.jumlah, 2);
    for (const [penanda, mulai] of Object.entries(PENANDA)) assert.equal(teks.includes(penanda), tingkat >= mulai, `${paket}: ${penanda}`);
  }
});

test('README terbuka mulai Tracklist, isi kode dan pencarian mulai Master', async () => {
  const dasar = '/api/klien/proyek/mina/';
  for (const [paket, readme, kode] of [[null, 403, 403], ['standar', 200, 403], ['profesional', 200, 200], ['enterprise', 200, 200]]) {
    const c = akun(`kode-${paket}`, paket);
    assert.equal((await minta('GET', `${dasar}berkas?jalur=README.md`, c)).status, readme, `${paket}: README`);
    const isi = await minta('GET', `${dasar}berkas?jalur=app%2Fa.py`, c);
    assert.equal(isi.status, kode, `${paket}: kode`);
    const cari = await minta('GET', `${dasar}cari?kata=kunci`, c);
    assert.equal(cari.status, kode, `${paket}: cari`);
    if (kode === 403) assert.equal(JSON.stringify([isi, cari]).includes('ISI-KODE'), false);
    else assert.deepEqual(cari.isi.hasil, [{ jalur: 'app/a.py', baris: 2, teks: 'def Kunci():' }]);
  }
  for (const j of ['berkas?jalur=README.md', 'cari?kata=kunci']) assert.equal((await minta('GET', dasar + j)).status, 401, j);
  const master = akun('kode-jalur', 'profesional');
  for (const jalur of ['../laporan.json', '../../service.env', 'app/tidak-ada.py', '']) {
    assert.equal((await minta('GET', `${dasar}berkas?jalur=${encodeURIComponent(jalur)}`, master)).status, 404, jalur);
  }
  assert.equal((await minta('GET', `${dasar}cari?kata=a`, master)).status, 400);
});

test('proyek yang belum rilis tidak membuka kodenya, dan terbuka begitu rilis', async () => {
  const c = akun('belum-rilis', 'enterprise');
  const jalur = '/api/klien/proyek/whatsapp-bot/';
  const { isi } = await minta('GET', `${jalur}metrik`, c);
  assert.deepEqual([isi.rilis, isi.berkas, isi.arsitektur], [false, null, null]);
  assert.equal(JSON.stringify(isi).includes('app/a.py'), false);
  assert.equal((await minta('GET', `${jalur}berkas?jalur=README.md`, c)).status, 403);
  assert.equal((await minta('GET', `${jalur}cari?kata=kunci`, c)).status, 403);
  simpanStatusRilis('whatsapp-bot', true);
  try { assert.equal((await minta('GET', `${jalur}berkas?jalur=README.md`, c)).status, 200); } finally { simpanStatusRilis('whatsapp-bot', false); }
});

test('pemilik membaca semuanya tanpa paket', async () => {
  const lama = config.ownerEmails;
  config.ownerEmails = ['pemilik-lap@example.invalid'];
  try {
    const c = akun('pemilik-lap');
    assert.equal((await minta('POST', '/api/klien/proyek/mina/metrik', c)).isi.hak.kode, true);
    assert.equal((await minta('GET', '/api/klien/proyek/mina/berkas?jalur=app%2Fa.py', c)).status, 200);
  } finally { config.ownerEmails = lama; }
});

test('tabel harga menjanjikan persis yang dibuka server', async () => {
  const { tabel, kolom } = buildPricing();
  const nilai = (fitur) => tabel.find((b) => b.fitur === fitur).nilai;
  for (const [i, { id }] of kolom.entries()) {
    const c = akun(`janji-${id}`, id === 'gratis' ? null : id);
    const { isi } = await minta('POST', '/api/klien/proyek/mina/metrik', c);
    assert.equal(Boolean(isi.arsitektur), nilai('Catatan arsitektur')[i], id);
    assert.equal(Boolean(isi.berkas.daftar), nilai('README dan daftar berkas')[i], id);
    assert.equal('detail' in isi.laporan.alur[0], nilai('Rincian setiap langkah alur')[i], id);
    assert.equal('butuh' in isi.laporan, nilai('Daftar kebutuhan pemasangan')[i], id);
    assert.equal('kode' in isi.laporan.alur[0], nilai('Alur terhubung ke baris kode')[i], id);
    assert.equal((await minta('GET', '/api/klien/proyek/mina/berkas?jalur=app%2Fa.py', c)).status === 200, nilai('Baca seluruh kode sumber')[i], id);
    assert.equal((await minta('GET', '/api/klien/proyek/mina/cari?kata=kunci', c)).status === 200, nilai('Cari di semua berkas')[i], id);
  }
});

test('membaca berkas dibatasi per akun', async () => {
  const c = akun('rakus', 'profesional');
  let status = 200;
  for (let i = 0; i < 91; i++) ({ status } = await minta('GET', '/api/klien/proyek/mina/berkas?jalur=README.md', c));
  assert.equal(status, 429);
});

test('penyalin kode hanya mengambil isi commit dan menolak kunci asli', () => {
  const repo = mkdtempSync(join(tmpdir(), 'salin-'));
  const git = (...a) => execFileSync('git', ['-C', repo, '-c', 'user.name=Uji', '-c', 'user.email=uji@example.invalid', ...a], { stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    git('init', '-q');
    writeFileSync(join(repo, 'a.py'), 'x = 1\ny = 2\n');
    writeFileSync(join(repo, 'kosong.py'), '');
    writeFileSync(join(repo, 'gambar.png'), Buffer.from([1, 0, 2]));
    git('add', '.'); git('commit', '-qm', 'satu');
    writeFileSync(join(repo, '.env'), 'RAHASIA=1');
    assert.deepEqual(salinKode(repo).berkas, [{ jalur: 'a.py', baris: 2, isi: 'x = 1\ny = 2' }]);
    writeFileSync(join(repo, 'b.py'), `kunci = "ghp_${'a'.repeat(36)}"`);
    git('add', 'b.py'); git('commit', '-qm', 'dua');
    assert.throws(() => salinKode(repo), /b\.py terlihat memuat kunci asli/);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});

test('alamat baris dan pengelompokan folder di pembaca kode', () => {
  assert.deepEqual([bacaRentang('12'), bacaRentang('30-12'), bacaRentang('a'), bacaRentang(null)], [[12, 12], [12, 30], null, null]);
  assert.deepEqual(perFolder([{ jalur: 'b/x.py' }, { jalur: 'README.md' }, { jalur: 'b/y.py' }]).map(([f, b]) => [f, b.length]), [['', 1], ['b', 2]]);
});

test('laporan.json rusak atau hilang tidak merusak halaman', () => {
  const kosong = mkdtempSync(join(tmpdir(), 'laporan-kosong-'));
  try {
    config.contentDir = kosong;
    assert.equal(laporanProyek('mina'), null);
    writeFileSync(join(kosong, 'laporan.json'), '{rusak');
    assert.equal(laporanProyek('mina'), null);
  } finally { config.contentDir = dir; rmSync(kosong, { recursive: true, force: true }); }
  assert.equal(laporanProyek('constructor'), null);
});

test('jalur lama yang hanya dipakai beranda sudah tidak ada', () => {
  for (const jalur of ['/api/akses', '/api/eksperimen', '/api/klien/evidence']) assert.equal(resolveRoute('GET', jalur), null, jalur);
});

test('beranda sama untuk semua pengunjung, dan proyek pendukung hanya di arsip', () => {
  const html = baca('home.html');
  assert.doesNotMatch(html, /metrikHost|diagramHost|sandboxHost|eksperimenHost|heroStats|sideProjects/);
  assert.doesNotMatch(html + baca('assets/js/app.js'), /\/api\/(akses|eksperimen|klien)|EFMS|Monitoring/);
  assert.match(baca('arsip.html'), /id="arsipPendukung"/);
  assert.match(baca('assets/js/arsip.js'), /'arsipPendukung', sideProjects/);
  assert.deepEqual(sideProjects.map((p) => p.name), ['Monitoring', 'EFMS Fintech']);
  assert.equal(proyekLatihan.length, 3);
});

test('halaman laporan privat, tanpa isi laporan di berkas publik', () => {
  const html = baca('laporan.html');
  assert.match(html, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(html, /id="laporanIsi" hidden><\/div>/);
  for (const berkas of ['laporan.html', 'assets/js/laporan.js', 'assets/js/kode-proyek.js', 'assets/js/demo-stok.js']) {
    assert.doesNotMatch(baca(berkas), /BRG-\d|HMAC|tes otomatis lolos|innerHTML/, berkas);
  }
});

// Isi sebenarnya hanya ada di server. CI melewati pemeriksaan ini.
const asli = (() => { try { return JSON.parse(readFileSync(join(dirAsli, 'laporan.json'), 'utf8')); } catch { return null; } })();
test('isi laporan lengkap dan mengikuti aturan bahasa situs', { skip: !asli && 'konten privat tidak tersedia di checkout ini' }, () => {
  for (const [slug, l] of Object.entries(asli)) {
    assert.match(l.diukur, /^\d{4}-\d\d-\d\d$/, slug);
    assert.match(l.versi, /^[0-9a-f]{7}$/, slug);
    assert.ok(l.angka.length >= 3 && l.alur.length >= 3 && l.batas.length >= 1, slug);
    for (const a of l.angka) assert.ok(a.nilai && a.label && a.ket, `${slug}: ${a.label}`);
    for (const s of l.alur) assert.ok(s.jenis && s.judul && s.ringkas && s.detail, `${slug}: ${s.judul}`);
    assert.ok(l.alur.some((s) => s.jenis === 'Diperiksa'), `${slug}: alur tanpa pemeriksaan`);
    assert.ok(l.butuh.length >= 3 && l.butuh.every((b) => b.nama && b.ket), `${slug}: kebutuhan`);
    // Setiap rujukan harus menunjuk baris yang ada, di versi yang sama dengan laporannya.
    const kode = (() => { try { return JSON.parse(readFileSync(join(dirAsli, 'kode', `${slug}.json`), 'utf8')); } catch { return null; } })();
    if (l.berkas) {
      assert.equal(kode?.versi, l.versi, `${slug}: versi kode`);
      assert.deepEqual(Object.keys(l.berkas).sort(), kode.berkas.map((b) => b.jalur).sort(), `${slug}: keterangan berkas`);
      for (const r of l.alur.flatMap((s) => s.kode)) assert.ok(r.dari <= r.sampai && r.sampai <= kode.berkas.find((b) => b.jalur === r.jalur).baris, `${slug}: ${r.jalur}`);
    }
    assert.doesNotMatch(JSON.stringify(l), /[–—→]|\bAI\b|github\.com/, slug);
    assert.doesNotMatch(JSON.stringify(l), /menghemat|pengurangan biaya|efisiensi/i, `${slug}: dampak bisnis tidak pernah diukur`);
  }
});
