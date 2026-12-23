/**
 * Laporan proyek: isinya hanya sampai ke akun yang berhak, dan beranda tidak
 * lagi memuat bagian yang bergantung pada status masuk.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb, closeDb, getDb } from '../src/db.mjs';
import { siapkanTabelPengguna } from '../src/users.mjs';
import { config } from '../src/config.mjs';
import { issueToken } from '../src/tokens.mjs';
import { createSession } from '../src/sessions.mjs';
import { initRoutes, resolveRoute } from '../src/routes.mjs';
import { laporanProyek } from '../src/laporan.mjs';
import { sideProjects, proyekLatihan } from '../../assets/js/data/projects.js';

const dirAsli = config.contentDir;
const baca = (jalur) => readFileSync(new URL('../../' + jalur, import.meta.url), 'utf8');
const LAPORAN = { judul: 'Contoh', diukur: '2026-12-23', versi: 'abc1234', ringkas: 'r', angka: [], alurJudul: 'a', alur: [], batas: [] };
const dir = mkdtempSync(join(tmpdir(), 'laporan-'));
writeFileSync(join(dir, 'presentation.json'), JSON.stringify({ mina: { metrics: [], highlights: [] }, spareparts: { metrics: [], highlights: [] } }));
writeFileSync(join(dir, 'laporan.json'), JSON.stringify({ mina: LAPORAN }));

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
  const cocok = resolveRoute(method, jalur);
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
  assert.deepEqual((await minta('POST', jalur, gratis)).isi.laporan, LAPORAN);
  assert.deepEqual((await minta('GET', jalur, gratis)).isi.laporan, LAPORAN);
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
  for (const berkas of ['laporan.html', 'assets/js/laporan.js', 'assets/js/demo-stok.js']) {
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
    assert.doesNotMatch(JSON.stringify(l), /[–—→]|\bAI\b|github\.com/, slug);
    assert.doesNotMatch(JSON.stringify(l), /menghemat|pengurangan biaya|efisiensi/i, `${slug}: dampak bisnis tidak pernah diukur`);
  }
});
