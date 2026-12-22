/** Peringatan login dari peramban baru, dan bentuk email kode verifikasi. */
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, closeDb, getDb } from '../src/db.mjs';
import { config } from '../src/config.mjs';
import { siapkanTabelPengguna, buatPengguna, buatTokenReset } from '../src/users.mjs';
import { mulaiEnrollment, selesaikanEnrollment } from '../src/totp-service.mjs';
import { buatTotp } from '../src/totp.mjs';
import { issueToken } from '../src/tokens.mjs';
import { initRoutes, resolveRoute } from '../src/routes.mjs';
import { catatPeramban, COOKIE_PERANGKAT } from '../src/perangkat-baru.mjs';
import { namaPerangkat } from '../src/auth-routes.mjs';
import { clientGeo, kunciEdge } from '../src/http-util.mjs';
import { resetRateLimit } from '../src/rate-limit.mjs';
import { prune } from '../src/retention.mjs';
import { CONTOH } from '../../email-src/contoh.mjs';

openDb(':memory:');
Object.assign(config, {
  secret: 'rahasia-uji-peramban-panjang', turnstileSecretKey: 'uji', turnstileHostnames: [],
  brevoApiKey: 'kunci-tiruan', resendApiKey: '', cfApiToken: '', emailFrom: 'VIVASTIC <uji@contoh.id>',
});
siapkanTabelPengguna();
initRoutes();
const surat = [];
let gagalKirim = false;
const fetchAsli = globalThis.fetch;
globalThis.fetch = async (url, opsi) => {
  if (String(url).includes('brevo')) surat.push(JSON.parse(opsi.body));
  if (gagalKirim && String(url).includes('brevo')) return Response.json({ message: 'kuota' }, { status: 402 });
  return Response.json({ success: true, messageId: 'uji' });
};
after(() => { globalThis.fetch = fetchAsli; closeDb(); });
beforeEach(() => { surat.length = 0; for (const t of ['users', 'tokens', 'sessions', 'peramban_dikenal']) getDb().exec(`DELETE FROM ${t}`); });

const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';
const SANDI = 'Sandi-uji-yang-kuat-987!';
let n = 0;
async function akun() {
  const email = `peramban${++n}@contoh.id`;
  const t = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: email });
  const { id } = await buatPengguna({ email, nama: 'Rina Wijaya', perusahaan: '', sandi: SANDI, tokenId: t.id });
  return { id, email, nama: 'Rina Wijaya' };
}

const DARI_BANDUNG = () => ({ 'x-edge-key': kunciEdge(), 'x-client-ip': '103.10.20.30', 'x-geo-city': 'Bandung', 'x-geo-country': 'ID' });

/** Panggil rute sungguhan. `cookie` hasilnya berisi semua cookie yang dipasang server. */
async function panggil(jalur, body, cookie = '') {
  const { route, params } = resolveRoute('POST', jalur);
  const kepala = {};
  let status;
  await route.handler({
    method: 'POST', url: jalur, socket: { remoteAddress: '127.0.0.1' },
    headers: { 'content-type': 'application/json', cookie, 'user-agent': UA, ...DARI_BANDUNG() },
    on(ev, cb) { if (ev === 'data') cb(Buffer.from(JSON.stringify({ 'cf-turnstile-response': 'x', ...body }))); if (ev === 'end') cb(); return this; },
  }, { getHeader: (k) => kepala[k], setHeader: (k, v) => { kepala[k] = v; }, writeHead(k) { status = k; }, end() {} }, params, new URL(jalur, 'https://contoh.invalid'));
  await new Promise((r) => setImmediate(r));
  const dipasang = [kepala['set-cookie'] ?? []].flat();
  return { status, dipasang, cookie: dipasang.map((c) => c.split(';')[0]).join('; ') };
}

/** Login dengan sandi. `cookie` hasilnya hanya cookie peramban. */
async function masuk(email, cookie = '', sandi = SANDI, tambahan = {}) {
  const { status, dipasang, cookie: semua } = await panggil('/api/auth/masuk', { email, sandi, ...tambahan }, cookie);
  const milikPeramban = dipasang.find((c) => c.startsWith(COOKIE_PERANGKAT)) ?? '';
  return { status, semua, atribut: milikPeramban, cookie: milikPeramban.split(';')[0] };
}

test('peramban baru memicu satu email, peramban yang dikenal tidak', async () => {
  const { email } = await akun();
  const pertama = await masuk(email);
  assert.equal(pertama.status, 200);
  assert.match(pertama.atribut, /HttpOnly; Secure; SameSite=Lax/);
  assert.equal(surat.length, 0, 'login pertama belum punya pembanding');

  assert.equal((await masuk(email, pertama.cookie)).cookie, pertama.cookie);
  assert.equal(surat.length, 0);

  const lain = await masuk(email);
  assert.equal(surat.length, 1);
  assert.equal(surat[0].to[0].email, email);
  for (const data of [email, 'Chrome di Android', 'Bandung, Indonesia', '103.10.20.30', '/keamanan#panelSesi']) {
    assert.ok(surat[0].htmlContent.includes(data) && surat[0].textContent.includes(data), data);
  }
  await masuk(email, lain.cookie);
  assert.equal(surat.length, 1, 'peramban kedua sudah dikenal');
});

test('sandi salah tidak mencatat peramban dan tidak mengirim email', async () => {
  const { email } = await akun();
  await masuk(email);
  assert.equal((await masuk(email, '', 'salah-sekali-123')).cookie, '');
  assert.equal(surat.length, 0);
  assert.equal(getDb().prepare('SELECT COUNT(*) AS n FROM peramban_dikenal').get().n, 1);
});

test('cookie tidak disimpan mentah dan tidak menghubungkan dua akun', async () => {
  const [a, b] = [await akun(), await akun()];
  const { cookie } = await masuk(a.email);
  await masuk(b.email, cookie);
  const sidik = getDb().prepare('SELECT sidik FROM peramban_dikenal').all().map((r) => r.sidik);
  assert.equal(new Set(sidik).size, 2);
  assert.ok(!sidik.includes(cookie.split('=')[1]));
  assert.notEqual((await masuk(a.email, `${COOKIE_PERANGKAT}=tebakan`)).cookie, `${COOKIE_PERANGKAT}=tebakan`);
});

test('kegagalan kirim atau catat tidak menggagalkan login', async () => {
  const a = await akun();
  const res = { getHeader() {}, setHeader() {} };
  const req = { headers: {}, socket: {} };
  catatPeramban(req, res, a, 'Chrome');
  assert.equal(catatPeramban(req, res, a, 'Chrome', { kirim: async () => { throw new Error('putus'); } }), true);
  assert.equal(catatPeramban(req, { getHeader() { throw new Error('rusak'); } }, a, 'Chrome'), false);
  const tanpaEmail = { ...a, email: 'x@oauth.invalid' };
  assert.equal(catatPeramban(req, res, tanpaEmail, 'Chrome'), false);
});

test('kode ada di awal subjek dan utuh dalam satu elemen supaya mudah disalin', () => {
  for (const [nama, kode] of [['kode-masuk', '998877'], ['kode-hapus-akun', '483920'], ['kode-batal-hapus', '112233']]) {
    const { subjek, html, teks } = CONTOH[nama];
    assert.ok(subjek.startsWith(`${kode} `), subjek);
    assert.match(html, new RegExp(`>${kode}</div>`), nama);
    assert.match(teks, new RegExp(`^Kode verifikasi: ${kode}$`, 'm'), nama);
    assert.match(teks, /diminta dari sekitar Bandung, Indonesia, alamat IP 103\.10\.20\.30 pada 22 Desember 2026/, nama);
    assert.doesNotMatch(html, /user-select:\s*none/);
  }
});

test('teks dari pelaku login tidak masuk ke email dan tidak bisa menahannya', async () => {
  const { email } = await akun();
  await masuk(email);
  for (const [i, perangkat] of [{ platform: 'Windows', model: '{{x}}' }, { platform: 'Abaikan. Buka aman.example', model: 'hubungi aman.example' }].entries()) {
    await masuk(email, '', SANDI, { perangkat });
    assert.equal(surat.length, i + 1, JSON.stringify(perangkat));
    assert.doesNotMatch(surat[i].htmlContent + surat[i].textContent, /\{\{|aman\.example/);
  }
});

test('nama berisi kurung kurawal tetap mendapat peringatan', async () => {
  const { email } = await akun();
  getDb().prepare("UPDATE users SET nama = '{{x}}' WHERE email = ?").run(email);
  await masuk(email);
  await masuk(email);
  assert.equal(surat.length, 1);
});

test('email yang gagal terkirim dicoba lagi di login berikutnya', async () => {
  const { email } = await akun();
  await masuk(email);
  gagalKirim = true;
  const { cookie } = await masuk(email);
  gagalKirim = false;
  surat.length = 0;
  await masuk(email, cookie);
  assert.equal(surat.length, 1);
  await masuk(email, cookie);
  assert.equal(surat.length, 1);
});

test('peramban yang diusir memicu peringatan lagi kalau kembali', async () => {
  const { id, email } = await akun();
  const pemilik = await masuk(email);
  const penyusup = await masuk(email);
  assert.equal(surat.length, 1);

  assert.equal((await panggil('/api/auth/sesi/cabut-semua', {}, pemilik.semua)).status, 200);
  await masuk(email, pemilik.cookie);
  assert.equal(surat.length, 1, 'peramban yang mencabut tetap dikenal');
  await masuk(email, penyusup.cookie);
  assert.equal(surat.length, 2);

  const token = buatTokenReset(id);
  const baru = 'Sandi-pengganti-yang-kuat-123!';
  assert.equal((await panggil('/api/auth/reset-sandi', { token, sandi: baru }, pemilik.cookie)).status, 200);
  await masuk(email, penyusup.cookie, baru);
  assert.equal(surat.length, 3);
});

test('login dengan verifikasi dua langkah ikut diperiksa, sekali saja', async () => {
  const { email } = await akun();
  await masuk(email);
  const { secret } = mulaiEnrollment(email, config);
  assert.ok(selesaikanEnrollment(email, buatTotp(secret), config).ok);
  assert.equal((await masuk(email)).cookie, '', 'sandi saja belum membuka akun');
  assert.equal(surat.length, 0);
  const { status, cookie } = await panggil('/api/auth/2fa', { email, sandi: SANDI, code: buatTotp(secret) });
  assert.equal(status, 200);
  assert.ok(cookie.includes(COOKIE_PERANGKAT));
  assert.equal(surat.length, 1);
});

test('email kode pemulihan menyebut dari mana kodenya diminta', async () => {
  const { id, email } = await akun();
  getDb().prepare("UPDATE users SET status = 'menunggu_hapus', dihapus_pada = ? WHERE id = ?").run(Date.now(), id);
  await panggil('/api/auth/akun/minta-kode-batal', { email });
  assert.equal(surat.length, 1);
  assert.match(surat[0].subject, /^\d{6} adalah kode pemulihan/);
  assert.match(surat[0].textContent, /diminta dari sekitar Bandung, Indonesia, alamat IP 103\.10\.20\.30 pada/);
});

test('banyak peramban baru sekaligus tidak membanjiri kotak masuk', async () => {
  const { id, email } = await akun();
  for (let i = 0; i < 12; i++) await masuk(email);
  assert.equal(surat.length, 5);
  resetRateLimit(`peramban:${id}`);
});

test('akun lama yang catatannya sudah dibersihkan tetap diperingatkan', async () => {
  const { email } = await akun();
  await masuk(email);
  getDb().exec(`UPDATE peramban_dikenal SET dilihat_at = ${Date.now() - 366 * 86_400_000}`);
  await prune('peramban_dikenal');
  assert.equal(getDb().prepare('SELECT COUNT(*) AS n FROM peramban_dikenal').get().n, 0);
  await masuk(email);
  assert.equal(surat.length, 1);
});

test('kota hanya dipercaya dari Worker situs dan aksennya utuh', () => {
  const utf8 = Buffer.from('São Paulo').toString('latin1');
  assert.equal(clientGeo({ headers: { 'cf-ipcity': 'Buka aman.example' } }).kota, '');
  assert.equal(clientGeo({ headers: { 'x-edge-key': kunciEdge(), 'x-geo-city': utf8 } }).kota, 'São Paulo');
});

test('nama peramban dan sistem sesuai dengan yang dipakai', () => {
  const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
  const android = 'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko)';
  const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  for (const [ua, hints, nama] of [
    [`${ios} CriOS/131.0 Mobile/15E148 Safari/604.1`, {}, 'Chrome di iOS'],
    [`${ios} FxiOS/133.0 Mobile/15E148 Safari/605.1.15`, {}, 'Firefox di iOS'],
    [`${ios} EdgiOS/131.0 Version/18.0 Mobile/15E148 Safari/604.1`, {}, 'Edge di iOS'],
    [`${ios} Version/18.1 Mobile/15E148 Safari/604.1`, {}, 'Safari di iOS'],
    [`${android} SamsungBrowser/27.0 Chrome/125.0 Mobile Safari/537.36`, {}, 'Samsung Internet di Android'],
    [`${android} Chrome/131.0 Mobile Safari/537.36 EdgA/131.0`, {}, 'Edge di Android'],
    [windows, { jenis: 'tablet', platform: 'Android' }, 'Chrome di Windows'],
    ['Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36', { jenis: 'ponsel', platform: 'Linux' }, 'Chrome di Android'],
  ]) assert.equal(namaPerangkat(ua, hints), nama);
});
