/**
 * PDF terkunci: siapa yang menerima sandinya, dan apakah berkasnya sungguh
 * tidak bisa dibaca tanpa sandi itu.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createDecipheriv } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { openDb, closeDb, getDb } from '../src/db.mjs';
import { siapkanTabelPengguna } from '../src/users.mjs';
import { config } from '../src/config.mjs';
import { issueToken, revokeToken } from '../src/tokens.mjs';
import { createSession } from '../src/sessions.mjs';
import { initRoutes, resolveRoute } from '../src/routes.mjs';
import { buildPricing } from '../src/pricing.mjs';
import { sandiPdf } from '../src/unduhan.mjs';
import { PDF_KODE_AT, uangKembaliSampai } from '../src/langganan-aktivasi.mjs';
import { hashSandi } from '../src/pdf-kunci.mjs';
import { potongBaris } from '../src/pdf-susun.mjs';

const dirAsli = config.contentDir;
const dir = mkdtempSync(join(tmpdir(), 'pdf-'));
mkdirSync(join(dir, 'kode'));
const LAPORAN = { judul: 'Contoh', diukur: '2026-12-23', versi: 'abc1234', ringkas: 'Ringkasnya', alurJudul: 'Perjalanan', batas: ['Satu batas'],
  angka: [{ nilai: '12', label: 'tes', ket: 'Keterangan' }], alur: [{ jenis: 'Masuk', judul: 'Kunci', ringkas: 'r', detail: 'd' }],
  butuh: [{ nama: 'Server', ket: 'k' }], berkas: { 'app/a.py': 'Fungsinya' } };
const KODE = { versi: 'abc1234', tanggal: '2026-12-23', berkas: [
  { jalur: 'README.md', baris: 1, isi: '# Pengantar 🚀 ├──' }, { jalur: 'app/a.py', baris: 2, isi: `# komentar\nx = "${'panjang '.repeat(40)}"` },
] };
writeFileSync(join(dir, 'laporan.json'), JSON.stringify({ mina: LAPORAN, 'whatsapp-bot': LAPORAN }));
for (const s of ['mina', 'whatsapp-bot']) {
  writeFileSync(join(dir, 'kode', `${s}.json`), JSON.stringify(KODE));
  writeFileSync(join(dir, `${s}.json`), JSON.stringify({ sections: [{ heading: 'Alur', body: 'Catatannya' }] }));
}

openDb(':memory:');
siapkanTabelPengguna();
initRoutes();
config.secret = 'synthetic-pdf-secret-never-use-in-production';
config.contentDir = dir;
after(() => { closeDb(); config.contentDir = dirAsli; rmSync(dir, { recursive: true, force: true }); });

const terbit = (tier, lain = {}) => issueToken({ secret: config.secret, projectSlug: 'mina', tier, issuedTo: 'mitra@contoh.invalid', ...lain });
const cookieProyek = (id) => `portfolio_proyek=${createSession({ tokenId: id, secret: config.secret }).id}`;

async function minta(jalur, cookie = '', headers = {}) {
  const { route, params } = resolveRoute('GET', jalur);
  const r = {};
  const req = { method: 'GET', url: jalur, headers: { cookie, ...headers }, socket: { remoteAddress: '127.0.0.1' } };
  await route.handler(req, { getHeader() {}, setHeader() {}, writeHead(s, h) { r.status = s; r.header = h; }, end(b) { r.isi = Buffer.isBuffer(b) ? b : JSON.parse(b); } }, params, new URL(jalur, 'https://contoh.invalid'));
  return r;
}
const DAFTAR = '/api/project/mina/unduhan';
const SANDI = /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){4}$/;

test('sandi hanya keluar untuk sesi yang dibuka dengan token', async () => {
  assert.equal((await minta(DAFTAR)).status, 401);
  assert.equal((await minta(DAFTAR, 'portfolio_proyek=karangan')).status, 403);
  // Token di header tidak cukup: jalurnya harus lewat pembukaan token.
  assert.equal((await minta(DAFTAR, '', { authorization: `Bearer ${terbit('enterprise').token}` })).status, 401);

  // Akun Studio Plan yang sudah masuk tetap diminta memakai token.
  const email = 'studio@contoh.invalid';
  const masuk = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: email, issuedBy: 'oauth', tier: 'enterprise' });
  getDb().prepare('INSERT INTO users (id,email,password_hash,token_id,dibuat_at) VALUES (?,?,?,?,?)').run('studio', email, 'x', masuk.id, Date.now());
  getDb().prepare("INSERT INTO langganan (id,user_id,paket,periode,mulai_at,status,dibuat_at) VALUES ('studio','studio','enterprise','bulanan',?,'aktif',?)").run(Date.now(), Date.now());
  const sesi = createSession({ tokenId: masuk.id, secret: config.secret }).id;
  assert.equal((await minta(DAFTAR, `portfolio_session=${sesi}`)).status, 401);
  const titipan = await minta(DAFTAR, `portfolio_proyek=${sesi}`);
  assert.deepEqual([titipan.status, titipan.isi.error], [403, 'perlu_token'], 'sesi akun yang dipindah ke cookie proyek');
  for (const jawaban of [titipan, await minta(`${DAFTAR}/kode`, `portfolio_session=${sesi}`)]) assert.doesNotMatch(JSON.stringify(jawaban.isi), /[A-Z2-9]{4}-[A-Z2-9]{4}/);
});

test('token Tracklist membuka arsitektur, token Master dan Studio juga kodenya', async () => {
  const { tabel, kolom } = buildPricing();
  const nilai = (fitur, id) => tabel.find((b) => b.fitur === fitur).nilai[kolom.findIndex((k) => k.id === id)];
  for (const [tier, paket, jenis] of [['standard', 'standar', ['arsitektur']], ['professional', 'profesional', ['kode', 'arsitektur']], ['enterprise', 'enterprise', ['kode', 'arsitektur']]]) {
    const c = cookieProyek(terbit(tier).id);
    const { status, isi } = await minta(DAFTAR, c);
    assert.equal(status, 200);
    assert.deepEqual(isi.pdf.map((p) => p.jenis), jenis, tier);
    for (const p of isi.pdf) assert.match(p.sandi, SANDI);
    assert.equal(new Set(isi.pdf.map((p) => p.sandi)).size, jenis.length, 'setiap PDF punya sandi sendiri');
    assert.equal(jenis.includes('kode'), nilai('PDF seluruh kode sumber', paket), `${paket}: tabel harga`);
    assert.equal(jenis.includes('arsitektur'), nilai('PDF arsitektur dan alur', paket), `${paket}: tabel harga`);
    const kode = await minta(`${DAFTAR}/kode`, c);
    assert.equal(kode.status, jenis.includes('kode') ? 200 : 403, tier);
    if (kode.status === 403) assert.equal(kode.isi.error, 'perlu-master');
    assert.equal((await minta(`${DAFTAR}/arsitektur`, c)).status, 200);
  }
  assert.equal(nilai('PDF arsitektur dan alur', 'gratis'), false);
  assert.equal(resolveRoute('GET', `${DAFTAR}/lainnya`), null);
});

test('token yang dicabut, kedaluwarsa atau untuk proyek lain tidak membuka apa pun', async () => {
  const dicabut = terbit('professional');
  const c = cookieProyek(dicabut.id);
  assert.equal((await minta(DAFTAR, c)).status, 200);
  revokeToken(dicabut.id, 'uji');
  assert.equal((await minta(DAFTAR, c)).status, 403);
  const lewat = terbit('professional');
  const cl = cookieProyek(lewat.id);
  getDb().prepare('UPDATE tokens SET expires_at = 1 WHERE id = ?').run(lewat.id);
  assert.equal((await minta(`${DAFTAR}/kode`, cl)).status, 403);
  assert.equal((await minta(DAFTAR, cookieProyek(terbit('professional', { projectSlug: 'spareparts' }).id))).status, 403);
  const belum = await minta('/api/project/whatsapp-bot/unduhan', cookieProyek(terbit('enterprise', { scopes: ['whatsapp-bot'] }).id));
  assert.equal(belum.status, 404, 'proyek yang belum rilis');
});

test('sandi tetap untuk token yang sama dan berbeda untuk token, proyek dan jenis lain', () => {
  const s = sandiPdf('tok_a', 'mina', 'kode');
  assert.match(s, SANDI);
  assert.equal(sandiPdf('tok_a', 'mina', 'kode'), s);
  assert.equal(new Set([s, sandiPdf('tok_b', 'mina', 'kode'), sandiPdf('tok_a', 'spareparts', 'kode'), sandiPdf('tok_a', 'mina', 'arsitektur')]).size, 4);
});

// ── Membuka PDF tanpa pustaka PDF, mengikuti ISO 32000-2 ──
const hex = (pdf, nama) => Buffer.from(new RegExp(`/${nama} <([0-9a-f]+)>`).exec(pdf.toString('latin1'))[1], 'hex');
const buka = (kunci, iv, isi, bantalan) => { const d = createDecipheriv('aes-256-cbc', kunci, iv).setAutoPadding(bantalan); return Buffer.concat([d.update(isi), d.final()]); };
const cocok = (pdf, sandi) => { const u = hex(pdf, 'U'); return hashSandi(Buffer.from(sandi), u.subarray(32, 40)).equals(u.subarray(0, 32)); };
function aliran(pdf, sandi) {
  const kunci = buka(hashSandi(Buffer.from(sandi), hex(pdf, 'U').subarray(40, 48)), Buffer.alloc(16), hex(pdf, 'UE'), false);
  const mentah = pdf.toString('latin1');
  return [...mentah.matchAll(/\/Length (\d+)[^]*?>>\nstream\n/g)].map((m) => {
    const isi = pdf.subarray(m.index + m[0].length, m.index + m[0].length + Number(m[1]));
    return buka(kunci, isi.subarray(0, 16), isi.subarray(16), true);
  });
}

test('kunci mengikuti AES-256 revisi 6, dicocokkan dengan berkas buatan qpdf', () => {
  const h = (s) => Buffer.from(s, 'hex');
  const U = h('2a463d34f061c0764a3c72395e02605b86357a711ff79ef393ab7b3a995031790f4344e914e2a9fd9ae701ae4609ad88');
  const O = h('f09c11bc90e6529b50b8a7d876096524aec7d9a27c69706d038f4a7ba804267d9d8a0124ed7ed2dca1e1bb894dfc76af');
  assert.ok(hashSandi(Buffer.from('BUKA-SANDI-UJI'), U.subarray(32, 40)).equals(U.subarray(0, 32)));
  assert.ok(hashSandi(Buffer.from('PEMILIK-UJI'), O.subarray(32, 40), U).equals(O.subarray(0, 32)));
  const kunci = buka(hashSandi(Buffer.from('BUKA-SANDI-UJI'), U.subarray(40, 48)), Buffer.alloc(16), h('80a666ec0f60fc4d79dbb2f305bcc669aae13b7471b483a1f08cba75079bb7ca'), false);
  assert.equal(kunci.toString('hex'), '84c60d45462bb202aa5c3fb28fb3a25a0c72e667319e2a902a496e5bcf6a8e50');
});

test('PDF yang dikirim terkunci penuh dan hanya terbuka dengan sandinya', async () => {
  const t = terbit('professional');
  const c = cookieProyek(t.id);
  const { isi: { pdf: daftar } } = await minta(DAFTAR, c);
  for (const { jenis, sandi, berkas } of daftar) {
    const { status, header, isi } = await minta(`${DAFTAR}/${jenis}`, c);
    assert.equal(status, 200);
    assert.deepEqual([header['content-type'], header['cache-control'], header['content-length']], ['application/pdf', 'private, no-store', isi.length]);
    assert.equal(header['content-disposition'], `attachment; filename="${berkas}"`);
    const mentah = isi.toString('latin1');
    assert.match(mentah, /^%PDF-1\.7/);
    assert.match(mentah, /\/V 5\n\/R 6\n/);
    assert.match(mentah, /\/CFM \/AESV3/);
    for (const terang of ['MINA', 'VIVASTIC', 'mitra@', 'app/a.py', 'README', t.id, sandi]) assert.equal(mentah.includes(terang), false, `${jenis}: "${terang}" terbaca tanpa sandi`);
    // Izin menyalin selalu mati, mencetak hanya untuk arsitektur. Pembaca layar tetap boleh.
    const p = Number(/\/P (-?\d+)/.exec(mentah)[1]);
    assert.deepEqual([p & 0x10, Boolean(p & 0x4), Boolean(p & 0x200)], [0, jenis === 'arsitektur', true]);
    for (const salah of ['', 'salah', sandi.toLowerCase(), sandi.replaceAll('-', '')]) assert.equal(cocok(isi, salah), false);
    assert.ok(cocok(isi, sandi));
    const terbuka = aliran(isi, sandi);
    assert.ok(terbuka.length > 5);
    assert.ok(terbuka.some((a) => { try { return /BT\n/.test(inflateSync(a).toString('latin1')); } catch { return false; } }), 'isi halaman bisa dibuka dengan sandinya');
  }
  const jejak = getDb().prepare("SELECT action, COUNT(*) n FROM access_events WHERE token_id = ? AND action LIKE 'pdf_%' GROUP BY action ORDER BY action").all(t.id);
  assert.deepEqual(jejak.map((j) => [j.action, j.n]), [['pdf_arsitektur', 1], ['pdf_kode', 1]]);
});

test('jaminan uang kembali berakhir saat PDF kode diunduh, bukan sebelumnya', async () => {
  const email = 'pembeli@contoh.invalid';
  const dibayar = Date.now() - 86_400_000;
  getDb().prepare(`INSERT INTO payments (id,idempotency_key,tier,periode,jumlah,email,status,dibuat_pada,dibayar_pada)
    VALUES ('bayar','bayar','profesional','bulanan',99000,?,'dibayar',?,?)`).run('Pembeli@contoh.invalid', dibayar, dibayar);
  const batas = dibayar + 7 * 86_400_000;
  const c = cookieProyek(terbit('professional', { issuedTo: email, issuedBy: 'klien' }).id);
  const sampai = async (cookie = c) => (await minta(DAFTAR, cookie)).isi.jaminanSampai;
  assert.equal(await sampai(), batas, 'tanggalnya tampil sebelum diunduh');
  assert.equal((await minta(`${DAFTAR}/arsitektur`, c)).status, 200);
  assert.equal(await sampai(), batas, 'PDF arsitektur tidak mengakhirinya');

  // Token pemberian admin bukan bagian dari paket yang dibeli.
  const hadiah = cookieProyek(terbit('professional', { issuedTo: email }).id);
  assert.equal(await sampai(hadiah), null);
  assert.equal((await minta(`${DAFTAR}/kode`, hadiah)).status, 200);
  assert.equal(uangKembaliSampai(email), batas);
  const terlacak = () => getDb().prepare(`SELECT ${PDF_KODE_AT} at FROM payments WHERE id = 'bayar'`).get().at;
  assert.equal(terlacak(), null);

  assert.equal((await minta(`${DAFTAR}/kode`, c)).status, 200);
  assert.equal(await sampai(), null);
  assert.equal(uangKembaliSampai(email), null);
  assert.ok(terlacak() >= dibayar, 'waktunya terlihat di panel admin');
  // Token Tracklist tidak bisa mengunduh kode, jadi tidak ada yang perlu diperingatkan.
  assert.equal(await sampai(cookieProyek(terbit('standard', { issuedTo: email, issuedBy: 'klien' }).id)), null);
});

test('unduhan dibatasi untuk setiap token', async () => {
  const c = cookieProyek(terbit('standard').id);
  let r;
  for (let i = 0; i < 11; i += 1) r = await minta(`${DAFTAR}/arsitektur`, c);
  assert.deepEqual([r.status, r.isi.error], [429, 'terlalu_sering']);
});

test('baris panjang dipotong tanpa kehilangan huruf', () => {
  for (const baris of ['', 'pendek', 'kata '.repeat(60), 'x'.repeat(250), `${' '.repeat(12)}${'nilai, '.repeat(40)}`]) {
    const potong = potongBaris(baris, 80);
    assert.equal(potong.join(''), baris);
    assert.ok(potong.every((p) => p.length <= 80));
  }
});
