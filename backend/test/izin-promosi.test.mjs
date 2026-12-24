/**
 * Email promosi hanya untuk orang yang memintanya: izin saat daftar, lewat
 * penyedia masuk, dan di pengaturan akun. Pengirimnya selalu tiruan di sini.
 */
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb, closeDb, getDb } from '../src/db.mjs';
import { config } from '../src/config.mjs';
import { siapkanTabelPengguna, buatPengguna, aturIzinPromosi } from '../src/users.mjs';
import { createSession } from '../src/sessions.mjs';
import { issueToken } from '../src/tokens.mjs';
import { initRoutes, resolveRoute } from '../src/routes.mjs';
import { alurOauthDariState, temukanAtauBuatPengguna } from '../src/auth-routes.mjs';
import { penerimaPromosi, kirimKampanye } from '../src/promosi.mjs';

openDb(':memory:');
config.secret = 'rahasia-uji-izin-promosi-panjang';
config.turnstileSecretKey = 'kunci-turnstile-uji';
config.turnstileHostnames = [];
config.brevoApiKey = config.resendApiKey = config.cfApiToken = '';
siapkanTabelPengguna();
initRoutes();
const fetchAsli = globalThis.fetch;
globalThis.fetch = async () => Response.json({ success: true });
after(() => { globalThis.fetch = fetchAsli; closeDb(); });
beforeEach(() => { for (const t of ['users', 'tokens', 'kiriman_promosi', 'auth_identities']) getDb().exec(`DELETE FROM ${t}`); });

const izin = (email) => getDb().prepare('SELECT notif_promosi AS boleh, notif_promosi_pada AS pada FROM users WHERE email = ?').get(email);

async function panggil(method, jalur, body, cookie = '') {
  const { route, params } = resolveRoute(method, jalur);
  const hasil = {};
  const req = {
    method, url: jalur, headers: { 'content-type': 'application/json', cookie }, socket: { remoteAddress: '127.0.0.1' },
    on(ev, cb) { if (ev === 'data') cb(Buffer.from(JSON.stringify(body))); if (ev === 'end') cb(); return this; },
  };
  await route.handler(req, {
    getHeader() {}, setHeader() {}, writeHead(k) { hasil.status = k; }, end(isi) { hasil.body = JSON.parse(isi); },
  }, params, new URL(jalur, 'https://contoh.invalid'));
  return hasil;
}

const daftar = (email, tambahan) => panggil('POST', '/api/auth/daftar', {
  email, nama: 'Rina Wijaya', sandi: 'sandi-panjang-sekali-2026', 'cf-turnstile-response': 'jawaban', ...tambahan,
});

let n = 0;
async function akun(promosi) {
  const email = `akun${++n}@contoh.id`;
  const t = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: email });
  const { id } = await buatPengguna({ email, nama: 'Uji', perusahaan: '', sandi: 'Sandi-uji-yang-kuat-987!', tokenId: t.id, promosi });
  return { id, email, cookie: `portfolio_session=${createSession({ tokenId: t.id, secret: config.secret }).id}` };
}

test('mendaftar tanpa mencentang berarti tidak ada izin', async () => {
  assert.equal((await daftar('a@contoh.id')).status, 201);
  // Nilai selain true dari klien tidak dianggap izin.
  assert.equal((await daftar('b@contoh.id', { promosi: 'false' })).status, 201);
  for (const email of ['a@contoh.id', 'b@contoh.id']) assert.deepEqual({ ...izin(email) }, { boleh: 0, pada: null });
  assert.equal((await daftar('c@contoh.id', { promosi: true })).status, 201);
  assert.equal(izin('c@contoh.id').boleh, 1);
  assert.ok(izin('c@contoh.id').pada > 0, 'waktu izin harus tercatat');
});

test('kotak izin di halaman daftar tidak dicentang dari awal', () => {
  const html = readFileSync(new URL('../../sign-up.html', import.meta.url), 'utf8');
  const kotak = html.match(/<input[^>]*id="chkPromosi"[^>]*>/)[0];
  assert.doesNotMatch(kotak, /checked|required/);
});

test('izin ikut terbawa saat mendaftar lewat penyedia, bukan saat masuk', async () => {
  assert.equal(alurOauthDariState('google', 'google:signup:promosi'), 'signup');
  assert.equal(alurOauthDariState('google', 'github:signup:promosi'), '');
  const req = { headers: {}, socket: {} };
  const identitas = (email) => ({ providerUserId: email, email, emailTerverifikasi: true, nama: 'Rina' });
  await temukanAtauBuatPengguna({ identitas: identitas('g@contoh.id'), provider: 'google', req, allowCreate: true, promosi: true });
  assert.equal(izin('g@contoh.id').boleh, 1);

  await temukanAtauBuatPengguna({ identitas: identitas('h@contoh.id'), provider: 'google', req, allowCreate: true });
  await temukanAtauBuatPengguna({ identitas: identitas('h@contoh.id'), provider: 'google', req, allowCreate: true, promosi: true });
  assert.equal(izin('h@contoh.id').boleh, 0, 'akun yang sudah ada tidak diubah diam-diam');
});

test('pengaturan akun memberi dan mencabut izin beserta waktunya', async () => {
  const a = await akun(false);
  await panggil('POST', '/api/auth/preferensi-notifikasi', { promosi: true }, a.cookie);
  assert.ok(izin(a.email).boleh === 1 && izin(a.email).pada > 0);
  await panggil('POST', '/api/auth/preferensi-notifikasi', { promosi: false }, a.cookie);
  assert.deepEqual({ ...izin(a.email) }, { boleh: 0, pada: null });
});

test('kampanye hanya sampai ke akun aktif yang mengizinkan, satu kali', async () => {
  const [ya, tidak, blokir] = [await akun(true), await akun(false), await akun(true)];
  getDb().prepare("UPDATE users SET status = 'diblokir' WHERE id = ?").run(blokir.id);
  assert.deepEqual(penerimaPromosi('salam-2026').map((p) => p.email), [ya.email]);

  const tujuan = [];
  const kirim = async ({ ke }) => { tujuan.push(ke); return { ok: true }; };
  await Promise.all([kirimKampanye('salam-2026', { kirim }), kirimKampanye('salam-2026', { kirim })]);
  await kirimKampanye('salam-2026', { kirim });
  assert.deepEqual(tujuan, [ya.email]);
  assert.ok(!tujuan.includes(tidak.email));
});

test('pemberitahuan syarat sampai ke semua akun lama, kecuali akun uji dan yang tidak aktif', async () => {
  const [lama, baru, uji, tutup] = [await akun(false), await akun(true), await akun(true), await akun(true)];
  const ubah = (kolom, nilai, id) => getDb().prepare(`UPDATE users SET ${kolom} = ? WHERE id = ?`).run(nilai, id);
  for (const a of [lama, uji, tutup]) ubah('dibuat_at', Date.UTC(2026, 9, 17), a.id);
  ubah('dibuat_at', Date.UTC(2026, 11, 25), baru.id);
  ubah('email', 'uji@contoh.com', uji.id);
  ubah('status', 'menunggu_hapus', tutup.id);
  assert.deepEqual(penerimaPromosi('syarat-1.6').map((p) => p.email), [lama.email]);
});

test('kiriman gagal bisa diulang, dan izin yang baru dicabut dihormati', async () => {
  const [a, b] = [await akun(true), await akun(true)];
  const tujuan = [];
  const r = await kirimKampanye('salam-2026', {
    kirim: async ({ ke }) => { tujuan.push(ke); aturIzinPromosi(b.id, false); return { ok: false }; },
  });
  assert.deepEqual(r, { terkirim: 0, dilewati: 1, gagal: 1 });
  assert.deepEqual(tujuan, [a.email]);
  assert.deepEqual(penerimaPromosi('salam-2026').map((p) => p.email), [a.email]);
  await assert.rejects(kirimKampanye('tidak-ada'), /tidak dikenal/);
});
