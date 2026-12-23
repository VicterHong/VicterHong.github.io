/** Pintu masuk panel admin: passkey, lalu authenticator. Tanpa jalan lain. */
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { openDb, closeDb, getDb } from '../src/db.mjs';
import { siapkanTabelPengguna } from '../src/users.mjs';
import { config } from '../src/config.mjs';
import { initRoutes, resolveRoute } from '../src/routes.mjs';
import { aturUlangPanel, buatUndangan } from '../src/admin-sesi.mjs';
import { buatTotp } from '../src/totp.mjs';
import { passkeyTiruan, HADIR } from './bantu-passkey.mjs';

openDb(':memory:');
siapkanTabelPengguna();
initRoutes();
config.secret = 'rahasia-uji-admin-masuk-bukan-untuk-produksi';
after(closeDb);
const ASAL = 'http://localhost:8789';
beforeEach(() => {
  aturUlangPanel();
  getDb().exec('DELETE FROM totp_attempts');
});

/** Browser kecil: menyimpan cookie sesi di antara permintaan. */
function browser(tambahan = {}, alamat = '127.0.0.1') {
  let cookie = '';
  return {
    get cookie() { return cookie; },
    set cookie(c) { cookie = c; },
    async minta(jalur, isi) {
      const method = isi === undefined ? 'GET' : 'POST';
      const url = new URL(jalur, ASAL);
      const { route, params } = resolveRoute(method, url.pathname);
      const req = Readable.from(isi === undefined ? [] : [Buffer.from(JSON.stringify(isi))]);
      Object.assign(req, { method, url: jalur, headers: { host: 'localhost:8789', ...(cookie && { cookie }), ...tambahan }, socket: { remoteAddress: alamat } });
      let status;
      let data;
      const res = {
        getHeader() {},
        setHeader(n, v) { if (n === 'set-cookie') cookie = String(v).split(';')[0]; },
        writeHead(s) { status = s; },
        end(b) { try { data = JSON.parse(b); } catch { data = String(b); } },
      };
      await route.handler(req, res, params ?? {}, url);
      return { status, data };
    },
  };
}

async function daftarkan(b, kunci) {
  const undangan = buatUndangan();
  const { data } = await b.minta('/api/admin/daftar/mulai', { undangan });
  return { undangan, hasil: await b.minta('/api/admin/daftar/selesai', { undangan, nama: 'Uji', ...kunci.daftar(data.challenge) }) };
}

async function masukPenuh() {
  const b = browser();
  const kunci = passkeyTiruan({ asal: ASAL });
  await daftarkan(b, kunci);
  const { data } = await b.minta('/api/admin/masuk/pasang-mulai', {});
  const { data: jadi } = await b.minta('/api/admin/masuk/pasang', { kode: buatTotp(data.secret) });
  return { b, kunci, pemulihan: jadi.kode_pemulihan };
}
const passkey = async (b, kunci, opsi) => b.minta('/api/admin/masuk/passkey', kunci.masuk((await b.minta('/api/admin/masuk/mulai', {})).data.challenge, opsi));

test('data tertutup sampai passkey dan authenticator sama-sama selesai', async () => {
  const b = browser();
  const kunci = passkeyTiruan({ asal: ASAL });
  assert.equal((await b.minta('/api/admin/masuk')).data.langkah, 'undangan');
  assert.equal((await b.minta('/api/admin/tokens')).status, 401);
  const { hasil } = await daftarkan(b, kunci);
  assert.equal(hasil.data.langkah, 'pasang');
  assert.equal((await b.minta('/api/admin/tokens')).status, 401, 'passkey saja belum cukup');
  const { data } = await b.minta('/api/admin/masuk/pasang-mulai', {});
  assert.equal((await b.minta('/api/admin/masuk/pasang', { kode: '000000' })).status, 400);
  const setengah = b.cookie;
  const { data: jadi } = await b.minta('/api/admin/masuk/pasang', { kode: buatTotp(data.secret) });
  assert.equal(jadi.kode_pemulihan.length, 8);
  assert.equal((await b.minta('/api/admin/tokens')).status, 200);
  assert.notEqual(b.cookie, setengah, 'id sesi diganti saat naik tingkat');
});

test('masuk berikutnya: passkey, lalu kode', async () => {
  const { kunci, pemulihan } = await masukPenuh();
  const b = browser();
  assert.equal((await b.minta('/api/admin/masuk/kode', { kode: pemulihan[0] })).status, 401, 'kode tanpa passkey ditolak');
  assert.equal((await passkey(b, kunci)).data.langkah, 'kode');
  assert.equal((await b.minta('/api/admin/panel')).status, 401);
  assert.equal((await b.minta('/api/admin/masuk/pasang-mulai', {})).status, 403, 'authenticator tidak bisa ditimpa');
  assert.equal((await b.minta('/api/admin/masuk/kode', { kode: pemulihan[0] })).status, 200);
  assert.equal((await b.minta('/api/admin/panel')).status, 200);
  const c = browser();
  await passkey(c, kunci);
  assert.equal((await c.minta('/api/admin/masuk/kode', { kode: pemulihan[0] })).status, 401, 'kode pemulihan sekali pakai');
});

test('passkey dari alamat tiruan, tanpa verifikasi, atau milik orang lain ditolak', async () => {
  const { kunci } = await masukPenuh();
  const b = browser();
  for (const [nama, k, opsi] of [
    ['alamat tiruan', kunci, { origin: 'http://localhost.jahat.example' }],
    ['port lain', kunci, { origin: 'http://localhost:9999' }],
    ['domain lain', kunci, { rp: 'jahat.example' }],
    ['tanpa sidik jari atau PIN', kunci, { flags: HADIR }],
    ['passkey asing', passkeyTiruan({ asal: ASAL }), {}],
  ]) assert.equal((await passkey(b, k, opsi)).status, 401, nama);
  const { data } = await b.minta('/api/admin/masuk/mulai', {});
  const jawaban = kunci.masuk(data.challenge);
  assert.equal((await b.minta('/api/admin/masuk/passkey', jawaban)).status, 200);
  assert.equal((await b.minta('/api/admin/masuk/passkey', jawaban)).status, 401, 'jawaban lama tidak bisa diputar ulang');
});

test('undangan sekali pakai dan kedaluwarsa, tantangannya tidak bisa ditukar', async () => {
  const b = browser();
  const { undangan } = await daftarkan(b, passkeyTiruan({ asal: ASAL }));
  assert.equal((await b.minta('/api/admin/daftar/mulai', { undangan })).status, 403);
  const basi = buatUndangan();
  getDb().prepare('UPDATE admin_undangan SET kedaluwarsa = 1').run();
  assert.equal((await b.minta('/api/admin/daftar/mulai', { undangan: basi })).status, 403);
  const baru = buatUndangan();
  const { data } = await browser().minta('/api/admin/masuk/mulai', {});
  assert.equal((await b.minta('/api/admin/daftar/selesai', { undangan: baru, ...passkeyTiruan({ asal: ASAL }).daftar(data.challenge) })).status, 401);
});

test('lima kode salah menahan masuk, kode benar pun ditolak', async () => {
  const { kunci, pemulihan } = await masukPenuh();
  const b = browser();
  await passkey(b, kunci);
  for (let i = 0; i < 5; i++) assert.equal((await b.minta('/api/admin/masuk/kode', { kode: '000000' })).status, 401);
  assert.equal((await b.minta('/api/admin/masuk/kode', { kode: pemulihan[0] })).status, 429);
});

test('tindakan berisiko meminta passkey lagi setelah sepuluh menit', async () => {
  const { b, kunci } = await masukPenuh();
  const isi = { project: 'mina', tier: 'standard' };
  assert.equal((await b.minta('/api/admin/token/issue', isi)).status, 200);
  getDb().prepare('UPDATE admin_sesi SET yakin_sampai = 0').run();
  for (const [jalur, badan] of [['/api/admin/token/issue', isi], ['/api/admin/akun/setujui-hapus', { id: 'x' }], ['/api/admin/akun/bersihkan', {}],
    ['/api/admin/keamanan/passkey-hapus', { id: 'x' }], ['/api/admin/keamanan/kode-pemulihan', {}], ['/api/admin/daftar/mulai', {}]]) {
    assert.equal((await b.minta(jalur, badan)).status, 403, jalur);
  }
  const { data } = await b.minta('/api/admin/yakin/mulai', {});
  assert.equal((await b.minta('/api/admin/yakin', kunci.masuk(data.challenge))).status, 200);
  assert.equal((await b.minta('/api/admin/token/issue', isi)).status, 200);
});

test('sesi berakhir setelah 30 menit diam atau 8 jam, dan passkey terakhir terlindungi', async () => {
  for (const ubah of ['terakhir_at = terakhir_at - 1801000', 'dibuat_at = dibuat_at - 28801000']) {
    aturUlangPanel();
    const { b, kunci } = await masukPenuh();
    assert.equal((await b.minta('/api/admin/keamanan/passkey-hapus', { id: kunci.id })).status, 409);
    getDb().prepare(`UPDATE admin_sesi SET ${ubah}`).run();
    assert.equal((await b.minta('/api/admin/panel')).status, 401, ubah);
  }
});

test('dari luar server, dengan host lain, atau dengan kunci lama: tertutup', async () => {
  const { b } = await masukPenuh();
  for (const [nama, kepala, alamat] of [['Cloudflare', { 'cf-ray': 'x' }], ['proxy', { 'x-forwarded-for': '1.2.3.4' }], ['host lain', { host: 'jahat.example' }], ['alamat lain', {}, '10.0.0.9']]) {
    const luar = browser(kepala, alamat);
    luar.cookie = b.cookie;
    assert.equal((await luar.minta('/api/admin/panel')).status, 401, nama);
    assert.equal((await luar.minta('/api/sentinel/ringkasan')).status, 404, nama);
  }
  assert.equal((await browser({ 'x-admin-key': 'x'.repeat(40) }).minta('/api/admin/panel')).status, 401);
  assert.equal((await b.minta('/api/sentinel/ringkasan')).status, 200, 'inspector memakai sesi yang sama');
});
