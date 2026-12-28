/** Jasa website: diskon mengikuti paket di sesi, dan persennya hanya berasal dari panel admin. */
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { openDb, closeDb, getDb } from '../src/db.mjs';
import { siapkanTabelPengguna } from '../src/users.mjs';
import { config } from '../src/config.mjs';
import { initRoutes, resolveRoute } from '../src/routes.mjs';
import { aturUlangPanel, buatUndangan } from '../src/admin-sesi.mjs';
import { buatTotp } from '../src/totp.mjs';
import { issueToken } from '../src/tokens.mjs';
import { createSession } from '../src/sessions.mjs';
import { diskonLayanan, pengaturanLayanan, simpanPengaturanLayanan } from '../src/layanan-web.mjs';
import { hapusAkunPermanen } from '../src/purge-akun.mjs';
import { passkeyTiruan } from './bantu-passkey.mjs';

openDb(':memory:');
siapkanTabelPengguna();
initRoutes();
Object.assign(config, { secret: 'rahasia-uji-jasa-website-bukan-produksi', brevoApiKey: '', leadWebhookUrl: '', turnstileSecretKey: '' });
after(closeDb);

const ASAL = 'http://localhost:8789';
const HARI = 86_400_000;

async function panggil(cookie, jalur, isi) {
  const method = isi === undefined ? 'GET' : 'POST';
  const url = new URL(jalur, ASAL);
  const { route, params } = resolveRoute(method, url.pathname);
  const req = Readable.from(isi === undefined ? [] : [Buffer.from(JSON.stringify(isi))]);
  Object.assign(req, { method, url: jalur, headers: { host: 'localhost:8789', 'user-agent': 'Mozilla/5.0', ...(cookie && { cookie }) }, socket: { remoteAddress: '127.0.0.1' } });
  let status;
  let data;
  let cookieBaru;
  await route.handler(req, {
    getHeader() {}, setHeader(n, v) { if (n === 'set-cookie') cookieBaru = String(v).split(';')[0]; }, writeHead(s) { status = s; }, end(b) { data = JSON.parse(b); },
  }, params ?? {}, url);
  return { status, cookie: cookieBaru, ...data };
}

let urut = 0;
function akun(paket, selesai = Date.now() + 30 * HARI) {
  const id = `web-${++urut}`;
  const email = `${id}@example.invalid`;
  const token = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: email, issuedBy: 'oauth' });
  getDb().prepare('INSERT INTO users (id,email,password_hash,token_id,dibuat_at,nama) VALUES (?,?,?,?,?,?)').run(id, email, 'x', token.id, Date.now(), 'Rina Wijaya');
  if (paket) {
    getDb().prepare("INSERT INTO langganan (id,user_id,paket,periode,mulai_at,selesai_at,status,dibuat_at) VALUES (?,?,?,'bulanan',?,?,'aktif',?)")
      .run(`l-${id}`, id, paket, Date.now() - HARI, selesai, Date.now());
  }
  return { id, email, cookie: `portfolio_session=${createSession({ tokenId: token.id, secret: config.secret }).id}` };
}
const brief = (lain = {}) => ({
  name: 'Rina Wijaya', email: 'rina@example.invalid', message: 'Situs katering dengan daftar menu mingguan.',
  budget_range: 'Belum ditentukan', urgency: 'Bulan ini', project: 'website', elapsed_ms: 20_000, ...lain,
});
const terakhir = () => getDb().prepare('SELECT user_id, paket, diskon_persen FROM sales_leads ORDER BY id DESC LIMIT 1').get();

beforeEach(() => simpanPengaturanLayanan({ diskon: { standar: 5, profesional: 10, enterprise: 20 } }));

test('tanpa akun tetap bisa meminta, tanpa nama usaha dan tanpa diskon', async () => {
  const r = await panggil('', '/api/contact/sales', brief());
  assert.deepEqual([r.status, r.diskon], [200, 0]);
  assert.deepEqual({ ...terakhir() }, { user_id: null, paket: '', diskon_persen: 0 });
  assert.equal((await panggil('', '/api/contact/sales', brief({ project: 'mina' }))).status, 400, 'formulir lain tetap mewajibkan perusahaan');
  assert.equal((await panggil('', '/api/contact/sales', brief({ project: 'beranda' }))).status, 200, 'pesan dari beranda tidak menanyakan usaha');
  assert.equal((await panggil('', '/api/contact/sales', brief({ company: '12' }))).status, 400, 'yang diisi tetap diperiksa');
});

test('statistik permintaan hanya menghitung jumlah, tanpa data pengirim', async () => {
  await panggil('', '/api/contact/sales', brief({ project: 'beranda' }));
  const baris = getDb().prepare("SELECT * FROM analytics_events WHERE event_type = 'lead_submit' ORDER BY id DESC LIMIT 1").get();
  assert.equal(baris.project_slug, 'beranda');
  assert.ok(!baris.ip && !baris.user_agent && !baris.referrer, JSON.stringify(baris));
  assert.doesNotMatch(JSON.stringify(baris), /@/);
});

test('diskon mengikuti paket aktif di sesi, bukan isian peramban', async () => {
  const master = akun('profesional');
  assert.equal((await panggil(master.cookie, '/api/contact/sales', brief())).diskon, 10);
  assert.deepEqual({ ...terakhir() }, { user_id: master.id, paket: 'profesional', diskon_persen: 10 });

  const palsu = { paket: 'enterprise', diskon: 50, diskon_persen: 50, diskonPersen: 50, user_id: master.id, userId: master.id };
  assert.equal((await panggil('', '/api/contact/sales', brief(palsu))).diskon, 0);
  assert.deepEqual({ ...terakhir() }, { user_id: null, paket: '', diskon_persen: 0 });
  assert.equal((await panggil('portfolio_session=karangan.palsu', '/api/contact/sales', brief(palsu))).diskon, 0);
  assert.equal((await panggil(akun().cookie, '/api/contact/sales', brief(palsu))).diskon, 0);
});

test('paket yang sudah lewat tidak memberi diskon, dan yang tercatat tidak berubah belakangan', async () => {
  assert.deepEqual(diskonLayanan(akun('enterprise', Date.now() - 1000).id), { paket: 'gratis', persen: 0 });
  const a = akun('enterprise');
  await panggil(a.cookie, '/api/contact/sales', brief());
  simpanPengaturanLayanan({ diskon: { enterprise: 0 } });
  assert.equal(terakhir().diskon_persen, 20);
});

test('halaman jasa hanya menerima diskon yang benar-benar diatur', async () => {
  simpanPengaturanLayanan({ diskon: { profesional: 10 } });
  const umum = await panggil('', '/api/layanan/web');
  assert.deepEqual(umum.diskon, [{ paket: 'profesional', nama: 'Master Plan', persen: 10 }]);
  assert.equal(umum.saya, null);
  assert.equal((await panggil(akun('profesional').cookie, '/api/layanan/web')).saya.persen, 10);
});

test('persen diubah hanya lewat admin dengan passkey, dan nilainya dibatasi', async () => {
  assert.equal((await panggil('', '/api/admin/layanan-web', { diskon: { enterprise: 50 } })).status, 401);
  assert.equal((await panggil(akun('enterprise').cookie, '/api/admin/layanan-web', { diskon: { enterprise: 50 } })).status, 401);

  const kunci = passkeyTiruan({ asal: ASAL });
  aturUlangPanel();
  const undangan = buatUndangan();
  const mulai = await panggil('', '/api/admin/daftar/mulai', { undangan });
  const daftar = await panggil('', '/api/admin/daftar/selesai', { undangan, nama: 'Uji', ...kunci.daftar(mulai.challenge) });
  const { secret } = await panggil(daftar.cookie, '/api/admin/masuk/pasang-mulai', {});
  const { cookie } = await panggil(daftar.cookie, '/api/admin/masuk/pasang', { kode: buatTotp(secret) });
  getDb().prepare('UPDATE admin_sesi SET yakin_sampai = 0').run();
  assert.equal((await panggil(cookie, '/api/admin/layanan-web', { diskon: { enterprise: 50 } })).error, 'perlu_konfirmasi');
  assert.equal(pengaturanLayanan().diskon.enterprise, 20);

  const { challenge } = await panggil(cookie, '/api/admin/yakin/mulai', {});
  await panggil(cookie, '/api/admin/yakin', kunci.masuk(challenge));
  for (const buruk of [51, -1, 2.5, '10', null]) {
    assert.equal((await panggil(cookie, '/api/admin/layanan-web', { diskon: { enterprise: buruk } })).status, 400, String(buruk));
  }
  assert.equal((await panggil(cookie, '/api/admin/layanan-web', { diskon: { enterprise: 25, admin: 99 } })).status, 200);
  assert.deepEqual(pengaturanLayanan().diskon, { standar: 0, profesional: 0, enterprise: 25 });
  assert.equal((await panggil(cookie, '/api/admin/studio')).layanan.diskon.enterprise, 25);
});

test('menghapus akun ikut menghapus permintaan yang dikirim dengan email lain', async () => {
  const a = akun('standar');
  assert.equal((await panggil(a.cookie, '/api/contact/sales', brief({ email: 'kantor@example.invalid' }))).status, 200);
  hapusAkunPermanen(a.id);
  assert.equal(getDb().prepare('SELECT COUNT(*) n FROM sales_leads WHERE user_id = ?').get(a.id).n, 0);
});

test('persen diskon tidak ditulis di berkas publik', () => {
  for (const berkas of ['jasa-website.html', 'assets/js/jasa-website.js']) {
    assert.doesNotMatch(readFileSync(new URL(`../../${berkas}`, import.meta.url), 'utf8').replace(/<style[\s\S]*?<\/style>/g, ''), /\d\s*%/, berkas);
  }
});
