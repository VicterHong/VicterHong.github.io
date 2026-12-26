/** Ganti email, ganti sandi, sambung penyedia, bukti pembayaran, nama tampilan dan sambutan paket. */
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, closeDb, getDb } from '../src/db.mjs';
import { config } from '../src/config.mjs';
import { issueToken } from '../src/tokens.mjs';
import { createSession } from '../src/sessions.mjs';
import { buatPengguna, penggunaById, verifyPassword } from '../src/users.mjs';
import { sambungkanIdentitas, identitasPengguna, simpanStateOauth } from '../src/auth-identities.mjs';
import { initRoutes, resolveRoute } from '../src/routes.mjs';
import { mulaiEnrollment, selesaikanEnrollment, totpAktif } from '../src/totp-service.mjs';
import { buatTotp } from '../src/totp.mjs';
import { dataBukti } from '../src/bukti-bayar.mjs';
import { susunBukti } from '../src/pdf-bukti.mjs';

openDb(':memory:');
Object.assign(config, { secret: 'rahasia-uji-akun-rute-panjang', brevoApiKey: 'uji', emailFrom: 'VIVASTIC <uji@contoh.id>', brevoSenderEmail: 'uji@contoh.id', ownerEmails: ['pemilik@contoh.id'] });
initRoutes();
const fetchAsli = globalThis.fetch;
let kiriman = [];
let emailRusak = false;
globalThis.fetch = async (_url, opsi) => {
  if (emailRusak) return new Response('{}', { status: 500 });
  const isi = JSON.parse(opsi.body);
  kiriman.push({ ke: isi.to[0].email, subjek: isi.subject, teks: isi.textContent });
  return new Response('{}', { status: 201 });
};
after(() => { globalThis.fetch = fetchAsli; closeDb(); });
beforeEach(() => { kiriman = []; emailRusak = false; });

const SANDI = 'Sandi-uji-yang-kuat-987!';
const HARI = 86_400_000;
let n = 0;
async function akun({ sandiAcak = false, email = `rute${++n}@contoh.id` } = {}) {
  const t = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: email, issuedBy: 'oauth' });
  const { id } = await buatPengguna({ email, nama: 'Rina', sandi: SANDI, tokenId: t.id, sandiAcak });
  return { id, email, tokenId: t.id, sesi: createSession({ tokenId: t.id, secret: config.secret }).id };
}
async function panggil(method, jalur, sesi, body = {}) {
  const url = new URL(jalur, 'https://contoh.invalid');
  const { route, params } = resolveRoute(method, url.pathname);
  let status, isi, kepala;
  await route.handler({
    method, url: jalur, socket: { remoteAddress: '127.0.0.1' },
    headers: { 'content-type': 'application/json', cookie: sesi ? `portfolio_session=${sesi}` : '' },
    on(ev, cb) { if (ev === 'data') cb(Buffer.from(JSON.stringify(body))); if (ev === 'end') cb(); return this; },
  }, { getHeader() {}, setHeader() {}, writeHead(k, h) { status = k; kepala = h; }, end(b) { isi = b; } }, params, url);
  return { status, kepala, mentah: isi, isi: typeof isi === 'string' ? JSON.parse(isi) : {} };
}
const kodeUntuk = (email) => kiriman.findLast((k) => k.ke === email && /kode ganti email/.test(k.subjek))?.subjek.slice(0, 6);
function pasang2fa(email) {
  const { secret } = mulaiEnrollment(email, config);
  selesaikanEnrollment(email, buatTotp(secret), config);
  return () => buatTotp(secret);
}

test('ganti email: semua yang terikat ke alamat lama ikut pindah', async () => {
  const a = await akun();
  const baru = 'rina.baru@contoh.id';
  const db = getDb();
  db.prepare("INSERT INTO payments (id, idempotency_key, tier, periode, jumlah, email, status, dibuat_pada, dibayar_pada) VALUES ('pay_a', 'k-a', 'standar', 'bulanan', 39000, ?, 'dibayar', 1, 2)").run(a.email.toUpperCase());
  const tokenKlien = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: a.email, issuedBy: 'klien' });
  const lain = createSession({ tokenId: a.tokenId, secret: config.secret }).id;

  assert.equal((await panggil('POST', '/api/auth/email/mulai', a.sesi, { email: baru, sandi: 'salah' })).isi.error, 'sandi_salah');
  assert.equal(kiriman.length, 0, 'tanpa bukti tidak ada email yang keluar');
  const mulai = await panggil('POST', '/api/auth/email/mulai', a.sesi, { email: ` ${baru.toUpperCase()} `, sandi: SANDI });
  assert.deepEqual([mulai.status, mulai.isi.email, mulai.isi.kode_lama], [200, baru, false]);
  assert.doesNotMatch(kiriman.at(-1).teks, /Rina/, 'nama akun tidak dicetak ke alamat yang belum terbukti');
  assert.equal(penggunaById(a.id).email, a.email, 'belum berubah sebelum kodenya benar');

  const kode = kodeUntuk(baru);
  assert.equal((await panggil('POST', '/api/auth/email/selesai', a.sesi, { kode: String((Number(kode) + 1) % 1e6).padStart(6, '0') })).isi.error, 'kode_salah');
  assert.equal((await panggil('POST', '/api/auth/email/selesai', a.sesi, { kode })).status, 200);

  assert.equal(penggunaById(a.id).email, baru);
  assert.equal(db.prepare("SELECT email FROM payments WHERE id = 'pay_a'").get().email, baru);
  assert.equal(db.prepare('SELECT issued_to FROM tokens WHERE id = ?').get(tokenKlien.id).issued_to, baru);
  for (const s of [a.sesi, lain]) assert.equal((await panggil('GET', '/api/auth/profil', s)).isi.email, baru, 'semua perangkat tetap masuk');
  assert.match(kiriman.at(-1).teks, /sekarang memakai r\*\*\*u@contoh\.id/);
  assert.equal(kiriman.at(-1).ke, a.email, 'pemilik alamat lama dikabari');
  assert.equal((await panggil('POST', '/api/auth/email/selesai', a.sesi, { kode })).status, 410, 'kodenya sekali pakai');
});

test('ganti email: verifikasi dua langkah tetap aktif dan ikut diminta', async () => {
  const a = await akun();
  const kode = pasang2fa(a.email);
  const baru = 'dua.langkah@contoh.id';
  assert.equal((await panggil('GET', '/api/auth/profil', a.sesi)).isi.bukti, '2fa');
  assert.equal((await panggil('POST', '/api/auth/email/mulai', a.sesi, { email: baru, sandi: SANDI })).isi.error, 'perlu_2fa', 'sandi saja tidak cukup');
  assert.equal((await panggil('POST', '/api/auth/email/mulai', a.sesi, { email: baru, kode_2fa: '000000' })).status, 400);
  assert.equal((await panggil('POST', '/api/auth/email/mulai', a.sesi, { email: baru, kode_2fa: kode() })).status, 200);
  assert.equal((await panggil('POST', '/api/auth/email/selesai', a.sesi, { kode: kodeUntuk(baru) })).status, 200);
  assert.deepEqual([totpAktif(a.email), totpAktif(baru)], [false, true]);
});

test('ganti email: akun dari Google butuh persetujuan dari kedua alamat', async () => {
  const a = await akun({ sandiAcak: true });
  const baru = 'google.baru@contoh.id';
  assert.equal((await panggil('POST', '/api/auth/email/mulai', a.sesi, { email: baru })).isi.kode_lama, true);
  const [kode, lama] = [kodeUntuk(baru), kodeUntuk(a.email)];
  assert.equal((await panggil('POST', '/api/auth/email/selesai', a.sesi, { kode })).isi.error, 'kode_salah', 'kode alamat baru saja tidak cukup');
  assert.equal((await panggil('POST', '/api/auth/email/selesai', a.sesi, { kode, kode_lama: kode })).status, kode === lama ? 200 : 400);
  assert.equal((await panggil('POST', '/api/auth/email/selesai', a.sesi, { kode, kode_lama: lama })).status, 200);
});

test('ganti email: yang tidak boleh', async () => {
  const [a, b] = [await akun(), await akun()];
  const minta = (x, isi) => panggil('POST', '/api/auth/email/mulai', x.sesi, { sandi: SANDI, ...isi });
  assert.equal((await minta(a, { email: b.email })).isi.error, 'email_dipakai');
  assert.equal((await minta(a, { email: b.email, sandi: 'tebakan' })).isi.error, 'sandi_salah', 'sesi curian tidak bisa mencari email terdaftar');
  assert.equal((await minta(a, { email: a.email })).isi.error, 'email_sama');
  for (const email of ['', 'bukan-email', 'x@oauth.invalid']) assert.equal((await minta(a, { email })).isi.error, 'email_tidak_valid', email);
  const pemilik = await akun({ email: 'pemilik@contoh.id' });
  assert.equal((await minta(pemilik, { email: 'lain@contoh.id' })).isi.error, 'email_pemilik', 'hak pemilik terikat ke emailnya');
  assert.equal((await minta({ sesi: '' }, { email: 'x@contoh.id' })).status, 401);

  // Lima kode salah membatalkan permintaannya, jadi enam angka tidak bisa ditebak habis.
  const c = await akun();
  await minta(c, { email: 'tebak@contoh.id' });
  const kode = kodeUntuk('tebak@contoh.id');
  const salah = kode === '111111' ? '222222' : '111111';
  for (let i = 0; i < 5; i += 1) await panggil('POST', '/api/auth/email/selesai', c.sesi, { kode: salah });
  assert.equal((await panggil('POST', '/api/auth/email/selesai', c.sesi, { kode })).status, 410);

  // Kode milik akun lain tidak berlaku.
  const [d, e] = [await akun(), await akun()];
  await minta(d, { email: 'milik.d@contoh.id' });
  await minta(e, { email: 'milik.e@contoh.id' });
  const punyaD = kodeUntuk('milik.d@contoh.id');
  if (punyaD !== kodeUntuk('milik.e@contoh.id')) assert.equal((await panggil('POST', '/api/auth/email/selesai', e.sesi, { kode: punyaD })).status, 400);

  // Alamatnya keburu didaftarkan orang lain sebelum kodenya dimasukkan.
  await akun({ email: 'milik.d@contoh.id' });
  assert.equal((await panggil('POST', '/api/auth/email/selesai', d.sesi, { kode: punyaD })).isi.error, 'email_dipakai');
  assert.equal(penggunaById(d.id).email, d.email);

  emailRusak = true;
  const f = await akun();
  assert.equal((await minta(f, { email: 'rusak@contoh.id' })).status, 502);
  assert.equal(getDb().prepare('SELECT COUNT(*) n FROM ganti_email WHERE user_id = ?').get(f.id).n, 0);
});

test('ganti sandi: perangkat lain keluar, perangkat ini tetap masuk', async () => {
  const [a, orang] = [await akun(), await akun()];
  const lain = createSession({ tokenId: a.tokenId, secret: config.secret }).id;
  const baru = 'Kalimat-sandi-baru-2026!';
  const ganti = (isi) => panggil('POST', '/api/auth/sandi/ganti', a.sesi, isi);
  assert.equal((await ganti({ sandi_lama: 'salah', sandi_baru: baru })).isi.bidang, 'sandi_lama');
  assert.equal((await ganti({ sandi_lama: SANDI, sandi_baru: 'pendek' })).isi.bidang, 'sandi_baru');
  assert.equal((await ganti({ sandi_lama: SANDI, sandi_baru: SANDI })).isi.error, 'sandi_sama');
  const hasil = await ganti({ sandi_lama: SANDI, sandi_baru: baru });
  assert.deepEqual([hasil.status, hasil.isi.perangkat_keluar], [200, 1]);
  assert.equal((await panggil('GET', '/api/auth/profil', a.sesi)).status, 200);
  assert.equal((await panggil('GET', '/api/auth/profil', lain)).status, 401);
  assert.equal((await panggil('GET', '/api/auth/profil', orang.sesi)).status, 200);
  assert.ok(await verifyPassword(baru, penggunaById(a.id).password_hash));
  assert.match(kiriman.at(-1).subjek, /Sandi akun Anda diganti/);

  const kode = pasang2fa(orang.email);
  const g2 = (isi) => panggil('POST', '/api/auth/sandi/ganti', orang.sesi, { sandi_lama: SANDI, sandi_baru: baru, ...isi });
  assert.equal((await g2({})).isi.error, 'perlu_2fa');
  assert.equal((await g2({ kode_2fa: kode() })).status, 200);
  assert.equal((await panggil('POST', '/api/auth/sandi/ganti', (await akun({ sandiAcak: true })).sesi, { sandi_lama: 'x', sandi_baru: baru })).isi.error, 'belum_ada_sandi');
});

test('tautan membuat sandi dikirim ke email akun, bukan ke alamat dari permintaan', async () => {
  const a = await akun({ sandiAcak: true });
  assert.equal((await panggil('POST', '/api/auth/sandi/tautan', a.sesi, { email: 'pencuri@contoh.id' })).status, 200);
  assert.deepEqual(kiriman.map((k) => k.ke), [a.email]);
  assert.match(kiriman[0].teks, /reset-sandi\?token=/);
});

test('sambung penyedia: hanya untuk akun yang memulainya', async () => {
  Object.assign(config, { googleClientId: 'uji', googleClientSecret: 'uji' });
  const [a, b] = [await akun(), await akun()];
  const mulai = await panggil('POST', '/api/auth/identitas/sambung', a.sesi, { provider: 'google' });
  assert.equal(mulai.status, 200, JSON.stringify(mulai.isi));
  assert.match(mulai.isi.url, /^https:\/\/accounts\.google\.com\//);
  const { provider } = getDb().prepare('SELECT provider FROM oauth_states ORDER BY dibuat_at DESC').get();
  assert.equal(provider, `google:sambung:${a.id}`);
  assert.equal((await panggil('POST', '/api/auth/identitas/sambung', '', { provider: 'google' })).status, 401);
  assert.equal((await panggil('POST', '/api/auth/identitas/sambung', a.sesi, { provider: 'constructor' })).status, 400);
  sambungkanIdentitas({ userId: b.id, jenis: 'oauth', provider: 'google', providerUserId: 'g-b' });
  assert.equal((await panggil('POST', '/api/auth/identitas/sambung', b.sesi, { provider: 'google' })).status, 409);

  // Batal di halaman penyedia kembali ke pengaturan, bukan ke halaman masuk.
  simpanStateOauth({ state: 'batal', provider: `google:sambung:${a.id}`, codeVerifier: 'v' });
  const batal = await panggil('GET', '/api/auth/google/callback?error=access_denied&state=batal', a.sesi);
  assert.equal(batal.kepala.Location, '/keamanan?galat=ditolak_pengguna#panelMasuk');
  assert.equal(identitasPengguna(a.id).length, 0);
});

test('bukti pembayaran hanya untuk pemiliknya, dan hanya kalau sudah dibayar', async () => {
  const [a, b] = [await akun(), await akun()];
  const id = `pay_${'a1'.repeat(12)}`;
  const tunggu = `pay_${'b2'.repeat(12)}`;
  const isi = getDb().prepare("INSERT INTO payments (id, idempotency_key, tier, periode, jumlah, email, nama, status, dibuat_pada, dibayar_pada, midtrans_order_id) VALUES (?, ?, 'profesional', 'tahunan', 1110000, ?, 'Rina', ?, ?, ?, ?)");
  isi.run(id, 'k1', a.email, 'dibayar', Date.now(), Date.now(), 'VP-1');
  isi.run(tunggu, 'k2', a.email, 'pending', Date.now(), null, 'VP-2');
  const unduh = (x, nomor) => panggil('GET', `/api/auth/pembelian/${nomor}/bukti`, x.sesi);
  assert.equal((await unduh(b, id)).status, 404);
  assert.equal((await unduh(a, tunggu)).status, 404);
  assert.equal((await unduh({ sesi: '' }, id)).status, 401);
  const pdf = await unduh(a, id);
  assert.equal(pdf.status, 200);
  assert.equal(pdf.kepala['content-type'], 'application/pdf');
  assert.equal(pdf.mentah.subarray(0, 5).toString(), '%PDF-');

  const data = dataBukti(a, id);
  assert.deepEqual(data.item, [{ nama: 'Master Plan, 12 bulan', harga: 1110000 }]);
  assert.ok((await susunBukti({ ...data, item: [{ nama: 'Lisensi dengan nama yang sangat panjang '.repeat(6), harga: 5 }, { nama: 'Potongan', harga: -2 }], pembeli: ['Rina', 'x'.repeat(180)] })).length > 5000);
});

test('nama tampilan dipakai di Komunitas dan tidak bisa menyamar sebagai pengelola', async () => {
  const a = await akun();
  const simpan = (nama_tampil) => panggil('POST', '/api/auth/profil', a.sesi, { nama: 'Rina Wijaya', nama_tampil });
  assert.equal((await simpan('  rina \n w ')).isi.nama_tampil, 'rina w');
  assert.equal((await panggil('GET', '/api/klien/komunitas', a.sesi)).isi.nama, 'rina w');
  getDb().prepare("INSERT INTO komunitas (id, user_id, isi, status, dibuat_at) VALUES ('kom_a', ?, 'Halo semuanya di sini', 'tampil', 5)").run(a.id);
  assert.equal((await panggil('GET', '/api/komunitas', '')).isi.kiriman.find((k) => k.id === 'kom_a').nama, 'rina w');
  for (const nama of ['x', 'a'.repeat(41), 'Admin VIVASTIC', 'kael  anderson']) assert.equal((await simpan(nama)).status, 400, nama);
  await panggil('POST', '/api/auth/profil', a.sesi, { nama: 'Rina Wijaya' });
  assert.equal(penggunaById(a.id).nama_tampil, 'rina w', 'halaman versi lama tidak menghapusnya');
  await simpan('');
  assert.equal((await panggil('GET', '/api/klien/komunitas', a.sesi)).isi.nama, 'Rina Wijaya');
});

test('sambutan membawa pembayaran dan mengenali perpanjangan', async () => {
  const a = await akun();
  const db = getDb();
  const lang = db.prepare('INSERT INTO langganan (id, user_id, paket, periode, mulai_at, selesai_at, status, dibuat_at, payment_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const t = Date.now();
  db.prepare("INSERT INTO payments (id, idempotency_key, tier, periode, jumlah, email, status, dibuat_pada, dibayar_pada) VALUES ('pay_s', 'ks', 'standar', 'bulanan', 39000, ?, 'dibayar', ?, ?)").run(a.email, t, t);
  lang.run('l1', a.id, 'standar', 'bulanan', t, t + 35 * HARI, 'aktif', t, 'pay_s');
  const ambil = async () => (await panggil('GET', '/api/klien/sambutan', a.sesi)).isi.sambutan;
  let s = await ambil();
  assert.deepEqual([s.bayar, s.perpanjangan, s.pembeli], [{ id: 'pay_s', jumlah: 39000 }, false, 'Rina']);
  db.prepare("UPDATE langganan SET status = 'diperpanjang' WHERE id = 'l1'").run();
  lang.run('l2', a.id, 'standar', 'bulanan', t + 35 * HARI, t + 70 * HARI, 'aktif', t, null);
  s = await ambil();
  assert.deepEqual([s.bayar, s.perpanjangan], [null, true]);
});

test('tamu di kepala halaman dijawab 200 tanpa data apa pun', async () => {
  const biasa = await panggil('GET', '/api/auth/profil', '');
  assert.deepEqual([biasa.status, biasa.isi], [401, { ok: false, error: 'belum_masuk' }]);
  const tamu = await panggil('GET', '/api/auth/profil?tamu=1', '');
  assert.deepEqual([tamu.status, tamu.isi], [200, { ok: false, error: 'belum_masuk' }]);
  const a = await akun();
  assert.equal((await panggil('GET', '/api/auth/profil?tamu=1', a.sesi)).isi.ok, true, 'yang sudah masuk tetap dikenali');
});
