/**
 * Sesi token proyek berdampingan dengan sesi akun di origin yang sama.
 *
 * Membuka proyek dengan token, termasuk token milik orang lain, tidak boleh
 * mengeluarkan pengunjung dari akunnya atau memberinya identitas pemilik token.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, closeDb } from '../src/db.mjs';
import { config } from '../src/config.mjs';
import { siapkanTabelPengguna, buatPengguna } from '../src/users.mjs';
import { issueToken } from '../src/tokens.mjs';
import { createSession } from '../src/sessions.mjs';
import { initRoutes, resolveRoute } from '../src/routes.mjs';
import { mulaiEnrollment, selesaikanEnrollment } from '../src/totp-service.mjs';
import { buatTotp } from '../src/totp.mjs';

openDb(':memory:');
config.secret = 'rahasia-uji-sesi-proyek-panjang';
config.turnstileSecretKey = 'kunci-turnstile-uji';
config.turnstileHostnames = [];
siapkanTabelPengguna();
initRoutes();
const fetchAsli = globalThis.fetch;
globalThis.fetch = async () => Response.json({ success: true });
after(() => { globalThis.fetch = fetchAsli; closeDb(); });

async function panggil(method, jalur, { body = {}, cookie = '' } = {}) {
  const { route, params } = resolveRoute(method, jalur);
  const hasil = { status: 0, body: null, cookie: {} };
  const header = {};
  const req = {
    method, url: jalur, headers: { 'content-type': 'application/json', cookie }, socket: { remoteAddress: '127.0.0.1' },
    on(ev, cb) { if (ev === 'data') cb(Buffer.from(JSON.stringify(body))); if (ev === 'end') cb(); return this; },
  };
  await route.handler(req, {
    getHeader: (k) => header[k], setHeader: (k, v) => { header[k] = v; },
    writeHead(k) { hasil.status = k; }, end(isi) { hasil.body = JSON.parse(isi); },
  }, params, new URL(jalur, 'https://contoh.invalid'));
  for (const c of [header['set-cookie'] ?? []].flat()) hasil.cookie[c.split('=')[0]] = c;
  return hasil;
}
const nilai = (setCookie) => setCookie.split(';')[0];
const buka = (token, tambahan = {}) => ({ body: { token, project: 'mina', 'cf-turnstile-response': 'jawaban', ...tambahan } });

async function akun(email) {
  const t = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: email });
  await buatPengguna({ email, nama: 'Uji', perusahaan: '', sandi: 'Sandi-uji-yang-kuat-987!', tokenId: t.id });
  return `portfolio_session=${createSession({ tokenId: t.id, secret: config.secret }).id}`;
}

test('token proyek memakai cookie sendiri dan tidak menyentuh sesi akun', async () => {
  const sesiAkun = await akun('pembaca@contoh.invalid');
  const { token } = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: 'mitra@contoh.invalid' });

  const masuk = await panggil('POST', '/api/token/session', { ...buka(token), cookie: sesiAkun });
  assert.equal(masuk.status, 200);
  assert.deepEqual(Object.keys(masuk.cookie), ['portfolio_proyek']);
  assert.match(masuk.cookie.portfolio_proyek, /HttpOnly; Secure; SameSite=Lax/);

  const berdua = `${sesiAkun}; ${nilai(masuk.cookie.portfolio_proyek)}`;
  assert.equal((await panggil('GET', '/api/project/mina/locked', { cookie: berdua })).status, 200);
  assert.equal((await panggil('GET', '/api/auth/profil', { cookie: berdua })).body.profil?.email
    ?? (await panggil('GET', '/api/auth/profil', { cookie: berdua })).body.email, 'pembaca@contoh.invalid');

  const tutup = await panggil('POST', '/api/token/logout', { cookie: berdua, body: { lingkup: 'proyek' } });
  assert.deepEqual(Object.keys(tutup.cookie), ['portfolio_proyek']);
  assert.equal((await panggil('GET', '/api/project/mina/locked', { cookie: berdua })).status, 403);
  assert.equal((await panggil('GET', '/api/auth/profil', { cookie: berdua })).status, 200, 'akun tetap masuk');
});

test('keluar dari akun ikut menutup sesi proyek di perangkat itu', async () => {
  const sesiAkun = await akun('keluar@contoh.invalid');
  const { token } = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: 'mitra2@contoh.invalid' });
  const masuk = await panggil('POST', '/api/token/session', buka(token));
  const berdua = `${sesiAkun}; ${nilai(masuk.cookie.portfolio_proyek)}`;
  const keluar = await panggil('POST', '/api/token/logout', { cookie: berdua });
  assert.deepEqual(Object.keys(keluar.cookie).sort(), ['portfolio_proyek', 'portfolio_session']);
  assert.equal((await panggil('GET', '/api/auth/profil', { cookie: berdua })).status, 401);
  assert.equal((await panggil('GET', '/api/project/mina/locked', { cookie: berdua })).status, 403);
});

test('token milik akun ber-2FA baru membuka sesi setelah kodenya benar', async () => {
  const email = 'dua-langkah@contoh.invalid';
  await akun(email);
  const { secret } = mulaiEnrollment(email, config);
  selesaikanEnrollment(email, buatTotp(secret), config);
  const { token } = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: email });

  const pertama = await panggil('POST', '/api/token/session', buka(token));
  assert.equal(pertama.body.perlu_2fa, true);
  assert.deepEqual(pertama.cookie, {}, 'belum boleh ada sesi');

  const salah = await panggil('POST', '/api/token/2fa', buka(token, { code: '000000' }));
  assert.equal(salah.status, 401);
  assert.deepEqual(salah.cookie, {});

  const benar = await panggil('POST', '/api/token/2fa', buka(token, { code: buatTotp(secret) }));
  assert.equal(benar.status, 200, JSON.stringify(benar.body));
  assert.equal((await panggil('GET', '/api/project/mina/locked', { cookie: nilai(benar.cookie.portfolio_proyek) })).status, 200);
});

test('pengunjung tanpa sesi tidak menerima isi terkunci', async () => {
  assert.equal((await panggil('GET', '/api/project/mina/locked')).status, 401);
  // Akun gratis yang sudah masuk juga tidak, dan tidak diminta memasukkan token.
  const r = await panggil('GET', '/api/project/mina/locked', { cookie: await akun('gratis@contoh.invalid') });
  assert.equal(r.status, 403);
  assert.equal(r.body.error, 'perlu_entitlement_internal');
});

test('materi yang dibuka lewat akun memakai nama paket akunnya', async () => {
  const cookie = await akun('label@contoh.invalid');
  const { aktifkanLangganan } = await import('../src/langganan-aktivasi.mjs');
  aktifkanLangganan({ paymentId: 'p-label', email: 'label@contoh.invalid', paket: 'profesional' });
  assert.equal((await panggil('GET', '/api/project/mina/locked', { cookie })).body.tier, 'professional');
});

test('paket yang lebih rendah tidak menggantikan paket lebih tinggi yang masih berjalan', async () => {
  const cookie = await akun('master@contoh.invalid');
  const { aktifkanLangganan } = await import('../src/langganan-aktivasi.mjs');
  aktifkanLangganan({ paymentId: 'p-master', email: 'master@contoh.invalid', paket: 'profesional' });
  const beli = (tier) => panggil('POST', '/api/checkout', {
    cookie, body: { tier, periode: 'bulanan', idempotency_key: `kunci-uji-${tier}-panjang` },
  });
  const turun = await beli('standar');
  assert.equal(turun.status, 409);
  assert.equal(turun.body.error, 'paket_lebih_tinggi_aktif');
  assert.match(turun.body.message, /^Master Plan Anda masih aktif sampai \d+ \w+ \d{4}\./);
  // Perpanjangan paket yang sama lolos sampai penyedia pembayaran, yang mati di tes ini.
  config.midtransServerKey = '';
  assert.equal((await beli('profesional')).body.error, 'pembayaran_nonaktif');
});
