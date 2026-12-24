/** Sisi server halaman pengaturan: sesi, passkey, sandi dan riwayat aktivitas. */
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, closeDb, getDb, migrateUlang } from '../src/db.mjs';
import { config } from '../src/config.mjs';
import { issueToken } from '../src/tokens.mjs';
import { createSession, hashSession } from '../src/sessions.mjs';
import { buatPengguna, penggunaById, ubahSandi } from '../src/users.mjs';
import { sambungkanIdentitas, identitasPengguna } from '../src/auth-identities.mjs';
import { initRoutes, resolveRoute } from '../src/routes.mjs';
import { temukanAtauBuatPengguna } from '../src/auth-routes.mjs';

openDb(':memory:');
config.secret = 'rahasia-uji-pengaturan-panjang';
initRoutes();
after(closeDb);
beforeEach(() => { for (const t of ['users', 'tokens', 'sessions', 'auth_identities', 'access_events', 'password_resets']) getDb().exec(`DELETE FROM ${t}`); });

const JAM = 3_600_000;
let n = 0;
async function akun({ sandiAcak = false } = {}) {
  const email = `atur${++n}@contoh.id`;
  const t = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: email, issuedBy: 'oauth' });
  const { id } = await buatPengguna({ email, nama: 'Rina', sandi: 'Sandi-uji-yang-kuat-987!', tokenId: t.id, sandiAcak });
  return { id, email, tokenId: t.id, sesi: createSession({ tokenId: t.id, secret: config.secret }).id };
}

async function panggil(method, jalur, sesi, body = {}) {
  const url = new URL(jalur, 'https://contoh.invalid');
  const { route, params } = resolveRoute(method, url.pathname);
  let status, isi;
  await route.handler({
    method, url: jalur, socket: { remoteAddress: '127.0.0.1' },
    headers: { 'content-type': 'application/json', cookie: sesi ? `portfolio_session=${sesi}` : '' },
    on(ev, cb) { if (ev === 'data') cb(Buffer.from(JSON.stringify(body))); if (ev === 'end') cb(); return this; },
  }, { getHeader() {}, setHeader() {}, writeHead(k) { status = k; }, end(b) { isi = JSON.parse(b); } }, params, url);
  return { status, isi };
}
const berakhir = (sesi) => getDb().prepare('SELECT expires_at FROM sessions WHERE id = ?').get(hashSession(sesi, config.secret))?.expires_at;

test('akun dari Google tidak tercatat punya sandi, sampai pemiliknya membuatnya', async () => {
  const { pengguna } = await temukanAtauBuatPengguna({
    identitas: { providerUserId: 'g1', email: 'google@contoh.id', emailTerverifikasi: true, nama: 'Rina' },
    provider: 'google', req: { headers: {}, socket: {} }, allowCreate: true,
  });
  const sesi = createSession({ tokenId: pengguna.token_id, secret: config.secret }).id;
  assert.equal((await panggil('GET', '/api/auth/profil', sesi)).isi.punya_sandi, false);

  const [google] = identitasPengguna(pengguna.id);
  const hapus = () => panggil('POST', '/api/auth/identitas/hapus', sesi, { id: google.id });
  assert.equal((await hapus()).isi.error, 'cara_masuk_terakhir', 'menghapusnya mengunci akun');

  await ubahSandi(pengguna.id, 'Sandi-baru-yang-kuat-123!');
  assert.equal((await panggil('GET', '/api/auth/profil', sesi)).isi.punya_sandi, true);
  assert.equal((await hapus()).status, 200);
});

test('migrasi menebak sandi akun lama dari jejaknya', async () => {
  const [acak, masuk, atur, daftar] = [await akun(), await akun(), await akun(), await akun()];
  const db = getDb();
  db.exec('ALTER TABLE users DROP COLUMN sandi_pada');
  db.prepare("INSERT INTO access_events (user_id, action, outcome, at) VALUES (?, 'auth_masuk', 'gagal', 5), (?, 'auth_masuk', 'ok', 7)").run(acak.id, masuk.id);
  db.prepare("INSERT INTO password_resets (id, user_id, token_hash, dibuat_at, kedaluwarsa, dipakai_at) VALUES ('r', ?, 'h', 1, 2, 9)").run(atur.id);
  db.prepare("UPDATE tokens SET issued_by = 'pendaftaran' WHERE id = ?").run(daftar.tokenId);
  migrateUlang();
  assert.deepEqual([acak, masuk, atur].map((a) => penggunaById(a.id).sandi_pada), [null, 7, 9]);
  assert.equal(penggunaById(daftar.id).sandi_pada, penggunaById(daftar.id).dibuat_at);
});

test('memendekkan sesi langsung berlaku, memanjangkan menunggu masuk berikutnya', async () => {
  const a = await akun();
  const orang = await akun();
  const lain = createSession({ tokenId: a.tokenId, secret: config.secret, durationHours: 720 }).id;
  const dua = createSession({ tokenId: orang.tokenId, secret: config.secret, durationHours: 720 }).id;
  getDb().prepare('UPDATE sessions SET created_at = created_at - ? WHERE id = ?').run(48 * JAM, hashSession(lain, config.secret));
  const semula = [berakhir(a.sesi), berakhir(dua)];

  assert.equal((await panggil('POST', '/api/auth/sesi/lama', a.sesi, { jam: 720 })).status, 200);
  assert.equal(berakhir(a.sesi), semula[0], 'sesi berjalan tidak memanjangkan dirinya');
  assert.equal((await panggil('GET', '/api/auth/sesi', a.sesi)).isi.lama_jam, 720);

  await panggil('POST', '/api/auth/sesi/lama', a.sesi, { jam: 24 });
  assert.ok(berakhir(lain) < Date.now(), 'perangkat yang masuk dua hari lalu keluar');
  assert.ok(berakhir(a.sesi) > Date.now(), 'perangkat ini tetap masuk');
  assert.equal(berakhir(dua), semula[1], 'akun lain tidak tersentuh');

  for (const jam of [0, 1, 9999, '24', null]) assert.equal((await panggil('POST', '/api/auth/sesi/lama', a.sesi, { jam })).status, 400);
  assert.equal((await panggil('POST', '/api/auth/sesi/lama', '', { jam: 24 })).status, 401);
});

test('masuk ulang di peramban yang sama menggantikan sesinya', async () => {
  const [a, b] = [await akun(), await akun()];
  const jumlah = (x) => getDb().prepare('SELECT COUNT(*) n FROM sessions WHERE token_id = ?').get(x.tokenId).n;
  createSession({ tokenId: a.tokenId, secret: config.secret, gantikan: a.sesi });
  assert.equal(jumlah(a), 1);
  createSession({ tokenId: a.tokenId, secret: config.secret, gantikan: b.sesi });
  assert.deepEqual([jumlah(a), jumlah(b)], [2, 1], 'cookie akun lain tidak menghapus sesinya');
});

test('hanya pemiliknya yang bisa menamai passkey', async () => {
  const [a, b] = [await akun(), await akun()];
  const id = sambungkanIdentitas({ userId: a.id, jenis: 'passkey', provider: 'passkey', providerUserId: 'k1' });
  const google = sambungkanIdentitas({ userId: a.id, jenis: 'oauth', provider: 'google', providerUserId: 'g9' });
  const namai = (sesi, isi) => panggil('POST', '/api/auth/identitas/nama', sesi, isi);
  assert.equal((await namai(a.sesi, { id, nama: '  Laptop\n kantor ' })).isi.nama, 'Laptop kantor');
  assert.equal((await namai(b.sesi, { id, nama: 'Milik saya' })).status, 404);
  assert.equal((await namai(a.sesi, { id: google, nama: 'x' })).status, 404);
  for (const nama of ['', '   ', 'a'.repeat(61)]) assert.equal((await namai(a.sesi, { id, nama })).status, 400);
  assert.equal(identitasPengguna(a.id).find((i) => i.id === id).nama_perangkat, 'Laptop kantor');
});

test('riwayat bisa dibuka sampai habis tanpa catatan ganda atau terlewat', async () => {
  const [a, b] = [await akun(), await akun()];
  const catat = getDb().prepare("INSERT INTO access_events (user_id, token_id, action, outcome, detail, at) VALUES (?, ?, ?, 'ok', ?, ?)");
  // Banyak catatan di milidetik yang sama, sebagian memakai kolom lama token_id.
  for (let i = 0; i < 95; i++) catat.run(i % 3 ? a.id : null, i % 3 === 1 ? null : a.tokenId, i % 2 ? 'auth_masuk' : 'profil_diperbarui', String(i), 1000 + Math.floor(i / 30));
  catat.run(b.id, null, 'auth_masuk', 'orang lain', 1001);
  const semua = async (jenis) => {
    const hasil = [];
    for (let lanjut = ''; lanjut !== null;) {
      const { isi } = await panggil('GET', `/api/auth/aktivitas?jenis=${jenis}${lanjut && `&sebelum=${lanjut}`}`, a.sesi);
      assert.ok(isi.aktivitas.length <= 40);
      hasil.push(...isi.aktivitas);
      lanjut = isi.lanjut;
    }
    return hasil.map((x) => Number(x.detail));
  };
  assert.deepEqual(await semua(''), Array.from({ length: 95 }, (_, i) => 94 - i));
  assert.equal((await semua('masuk')).length, 47);
  assert.equal((await semua('lain')).length, 48);
  assert.equal((await semua('keamanan')).length, 0);
  for (const cari of ['jenis=x', 'jenis=constructor', 'sebelum=abc', "sebelum=1-1' OR 1=1"]) {
    assert.equal((await panggil('GET', `/api/auth/aktivitas?${cari}`, a.sesi)).status, 400, cari);
  }
});

test('pencarian per akun memakai indeks, bukan membaca seluruh tabel', () => {
  for (const q of [
    'SELECT 1 FROM users WHERE token_id = ?',
    'SELECT 1 FROM users WHERE lower(email) = ?',
    'SELECT 1 FROM tokens WHERE issued_to = ? ORDER BY issued_at DESC',
    'SELECT 1 FROM tokens WHERE lower(issued_to) = ?',
    'SELECT 1 FROM payments WHERE LOWER(email) = ? ORDER BY dibuat_pada DESC',
  ]) {
    const rencana = getDb().prepare(`EXPLAIN QUERY PLAN ${q}`).all('x').map((r) => r.detail).join('; ');
    assert.match(rencana, /SEARCH/, q);
    assert.doesNotMatch(rencana, /SCAN|TEMP B-TREE/, q);
  }
});
