/**
 * Tes: pembatasan akun (dibatasi, ditangguhkan, diblokir).
 *
 * Yang dijaga:
 *   1. Ketiga status punya perilaku masuk yang berbeda dan benar.
 *   2. Penangguhan bertanggal pulih sendiri saat masa berlakunya lewat.
 *   3. Menangguhkan atau memblokir memutus sesi yang sudah terbuka.
 *   4. Halaman masuk menerima kode galat yang bisa diterjemahkan.
 *   5. Alasan pembatasan tidak pernah dikirim sebelum kredensial terbukti.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openDb, closeDb, getDb, migrateUlang } from '../src/db.mjs';
import { config } from '../src/config.mjs';
import { siapkanTabelPengguna, buatPengguna, penggunaById } from '../src/users.mjs';
import { issueToken } from '../src/tokens.mjs';
import { createSession, validateAccountSession } from '../src/sessions.mjs';
import {
  bolehMasuk, cabutPembatasan, keteranganStatus, responsPembatasan,
  ringkasanPembatasan, segarkanStatusAkun, terapkanPembatasan,
} from '../src/akun-status.mjs';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ruteKlien } from '../src/klien-routes.mjs';
import { keadaanMetrik, periksaAksesMetrik } from '../src/akses-proyek.mjs';
import { galatStatusOauth } from '../src/auth-routes.mjs';

const baca = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const secretSebelumnya = config.secret;

openDb(':memory:');
siapkanTabelPengguna();
migrateUlang();
config.secret = 'synthetic-akun-pembatasan-secret-never-use-in-production';
after(() => {
  closeDb();
  config.secret = secretSebelumnya;
});

let urut = 0;
async function akunBaru() {
  urut += 1;
  const email = `pembatasan-${urut}@example.invalid`;
  const token = issueToken({
    secret: config.secret, projectSlug: 'mina',
    label: 'fixture', issuedTo: email, issuedBy: 'test',
  });
  const { id } = await buatPengguna({
    email, nama: 'Fixture', perusahaan: '', sandi: 'sandi-fixture-panjang-sekali-12', tokenId: token.id,
  });
  return penggunaById(id);
}

test('akun aktif boleh masuk; tiga status pembatasan berperilaku berbeda', async () => {
  const aktif = await akunBaru();
  assert.equal(bolehMasuk(aktif), true);

  const dibatasi = await akunBaru();
  terapkanPembatasan({ userId: dibatasi.id, status: 'dibatasi', alasan: 'Tagihan tertunda.' });
  assert.equal(bolehMasuk(penggunaById(dibatasi.id)), true, 'dibatasi tetap boleh masuk');
  assert.equal(galatStatusOauth(penggunaById(dibatasi.id)), '', 'OAuth tidak menolak akun dibatasi');

  const ditangguhkan = await akunBaru();
  terapkanPembatasan({
    userId: ditangguhkan.id, status: 'ditangguhkan', alasan: 'Aktivitas tidak wajar.',
    sampai: Date.now() + 3 * 86_400_000,
  });
  assert.equal(bolehMasuk(penggunaById(ditangguhkan.id)), false);
  assert.equal(galatStatusOauth(penggunaById(ditangguhkan.id)), 'akun_ditangguhkan');

  const diblokir = await akunBaru();
  terapkanPembatasan({ userId: diblokir.id, status: 'diblokir', alasan: 'Pelanggaran ketentuan.' });
  assert.equal(bolehMasuk(penggunaById(diblokir.id)), false);
  assert.equal(galatStatusOauth(penggunaById(diblokir.id)), 'akun_diblokir');
});

test('blokir permanen mengabaikan tanggal berakhir', async () => {
  const akun = await akunBaru();
  const hasil = terapkanPembatasan({
    userId: akun.id, status: 'diblokir', alasan: 'Pelanggaran berat.',
    sampai: Date.now() + 86_400_000,
  });
  assert.equal(hasil.berakhir_pada, null);
  const r = ringkasanPembatasan(penggunaById(akun.id));
  assert.equal(r.sementara, false);
  assert.equal(r.bisa_banding, false);
  assert.equal(r.berakhir_pada, null);
});

test('penangguhan yang lewat masa berlaku pulih sendiri saat dibaca', async () => {
  const akun = await akunBaru();
  terapkanPembatasan({
    userId: akun.id, status: 'ditangguhkan', alasan: 'Sementara.',
    sampai: Date.now() + 60_000,
  });
  assert.equal(bolehMasuk(penggunaById(akun.id)), false);

  // Majukan jam: masa tangguh sudah lewat.
  const nanti = Date.now() + 120_000;
  const pulih = segarkanStatusAkun(penggunaById(akun.id), nanti);
  assert.equal(pulih.status, 'aktif');
  assert.equal(penggunaById(akun.id).status, 'aktif', 'pemulihan harus tersimpan, bukan hanya di memori');
  assert.equal(penggunaById(akun.id).batas_alasan, '');
});

test('menangguhkan memutus semua sesi; membatasi tidak', async () => {
  const ditangguhkan = await akunBaru();
  const sesiA = createSession({ tokenId: ditangguhkan.token_id, secret: config.secret });
  createSession({ tokenId: ditangguhkan.token_id, secret: config.secret });
  assert.ok(validateAccountSession(sesiA.id, config.secret), 'sesi sah sebelum penangguhan');

  const hasil = terapkanPembatasan({
    userId: ditangguhkan.id, status: 'ditangguhkan', alasan: 'Uji.',
    sampai: Date.now() + 86_400_000,
  });
  assert.equal(hasil.sesi_diputus, 2);
  assert.equal(validateAccountSession(sesiA.id, config.secret), null);

  const dibatasi = await akunBaru();
  const sesiB = createSession({ tokenId: dibatasi.token_id, secret: config.secret });
  const hasilB = terapkanPembatasan({ userId: dibatasi.id, status: 'dibatasi', alasan: 'Uji.' });
  assert.equal(hasilB.sesi_diputus, 0);
  assert.ok(validateAccountSession(sesiB.id, config.secret), 'akun dibatasi tetap memegang sesi');
});

test('respons pembatasan memuat judul, alasan, rujukan; null untuk akun yang boleh masuk', async () => {
  const akun = await akunBaru();
  assert.equal(responsPembatasan(akun), null);

  terapkanPembatasan({
    userId: akun.id, status: 'ditangguhkan', alasan: 'Pembayaran ditolak bank.',
    sampai: Date.now() + 2 * 86_400_000,
  });
  const r = responsPembatasan(penggunaById(akun.id));
  assert.equal(r.ok, false);
  assert.equal(r.error, 'akun_ditangguhkan');
  assert.equal(r.pembatasan.judul, keteranganStatus('ditangguhkan').judul);
  assert.equal(r.pembatasan.alasan, 'Pembayaran ditolak bank.');
  assert.match(r.pembatasan.rujukan, /^VS-[0-9A-Z]+-[0-9A-Z]{4}$/);
  assert.ok(r.pembatasan.sisa_jam > 24 && r.pembatasan.sisa_jam <= 48);
});

test('mencabut pembatasan mengembalikan akun ke aktif dan menghapus jejak alasan', async () => {
  const akun = await akunBaru();
  terapkanPembatasan({ userId: akun.id, status: 'diblokir', alasan: 'Salah sasaran.' });
  assert.equal(cabutPembatasan(akun.id).diubah, true);
  const sekarang = penggunaById(akun.id);
  assert.equal(sekarang.status, 'aktif');
  assert.equal(sekarang.batas_rujukan, '');
  assert.equal(cabutPembatasan(akun.id).diubah, false, 'mencabut dua kali tidak mengubah apa pun');
});

test('akun menunggu hapus tidak bisa ditimpa oleh pembatasan', async () => {
  const akun = await akunBaru();
  getDb().prepare("UPDATE users SET status = 'menunggu_hapus', dihapus_pada = ? WHERE id = ?")
    .run(Date.now(), akun.id);
  const hasil = terapkanPembatasan({ userId: akun.id, status: 'diblokir', alasan: 'Uji.' });
  assert.equal(hasil.diubah, false);
  assert.equal(penggunaById(akun.id).status, 'menunggu_hapus');
});

test('status tak dikenal ditolak saat diterapkan, dan gagal-tertutup saat dibaca', async () => {
  const akun = await akunBaru();
  assert.throws(() => terapkanPembatasan({ userId: akun.id, status: 'beku', alasan: 'x' }));
  assert.equal(bolehMasuk({ ...akun, status: 'beku' }), false);
  assert.equal(keteranganStatus('beku').bisaMasuk, false);
});

test('halaman masuk menerjemahkan setiap kode pembatasan', () => {
  const authJs = baca('../../assets/js/auth.js');
  for (const kode of ['akun_dibatasi', 'akun_ditangguhkan', 'akun_diblokir']) {
    assert.match(authJs, new RegExp(`${kode}\\s*:`), `auth.js harus punya pesan untuk ${kode}`);
  }
});

test('alasan pembatasan hanya dikirim setelah sandi terbukti', () => {
  const routes = baca('../src/routes.mjs');
  const mulai = routes.indexOf("pattern: '/api/auth/masuk'");
  const blok = routes.slice(mulai, routes.indexOf('pattern:', mulai + 40));
  const sandi = blok.indexOf('verifyPassword(');
  const pembatasan = blok.indexOf('responsPembatasan(');
  assert.ok(sandi > 0, 'rute masuk harus memverifikasi sandi');
  assert.ok(pembatasan > sandi, 'respons pembatasan harus berada setelah verifikasi sandi');
});

test('penangguhan wajib bertanggal dan keputusan baru tidak ditimpa pembacaan lama', async () => {
  const { id: userId } = await akunBaru();
  const status = 'ditangguhkan';
  const awal = Date.now();
  for (const sampai of [null, awal, Infinity]) {
    assert.throws(() => terapkanPembatasan({ userId, status, sampai }));
  }
  terapkanPembatasan({ userId, status, sampai: awal + 10000 });
  const lama = penggunaById(userId);
  terapkanPembatasan({ userId, status, sampai: awal + 60000 });
  assert.equal(bolehMasuk(lama, awal + 20000), false);
  assert.equal(penggunaById(userId).batas_sampai, awal + 60000);
  terapkanPembatasan({ userId, status: 'diblokir' });
  assert.equal(segarkanStatusAkun(lama, awal + 90000).status, 'diblokir');
  assert.equal(penggunaById(userId).status, 'diblokir');
});

test('pembatasan menjaga akses lama dan menolak pemakaian kuota lewat POST langsung', async (t) => {
  const sebelumnya = config.contentDir;
  const dir = mkdtempSync(join(tmpdir(), 'metrik-'));
  t.after(() => { config.contentDir = sebelumnya; rmSync(dir, { recursive: true }); });
  const contoh = { metrics: [], highlights: [] };
  writeFileSync(join(dir, 'presentation.json'), JSON.stringify({ mina: contoh, spareparts: contoh }));
  config.contentDir = dir;
  const akun = await akunBaru();
  const sesi = createSession({ tokenId: akun.token_id, secret: config.secret });
  assert.ok(periksaAksesMetrik(akun.id, 'mina').boleh);
  terapkanPembatasan({ userId: akun.id, status: 'dibatasi', alasan: 'Perlu peninjauan.' });
  const sebelum = keadaanMetrik(akun.id);
  for (const [method, slug, kode] of [['GET', 'mina', 200], ['POST', 'spareparts', 403]]) {
    const rute = ruteKlien().find(r => r.method === method && r.pattern.endsWith('/:slug/metrik'));
    const req = { method, headers: { cookie: 'portfolio_session=' + sesi.id } };
    let status, isi;
    const res = { setHeader() {}, writeHead(c) { status = c; }, end(data) { isi = JSON.parse(data); } };
    await rute.handler(req, res, { slug });
    assert.equal(status, kode, JSON.stringify(isi));
    if (kode === 403) assert.equal(isi.error, 'akun_dibatasi');
  }
  assert.deepEqual(keadaanMetrik(akun.id).proyek, sebelum.proyek);
  assert.equal(keadaanMetrik(akun.id).sisa, sebelum.sisa);
});
