/** Token, proyek tersimpan dan komunitas: isi pengaturan akun di sisi server. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { openDb, closeDb, getDb } from '../src/db.mjs';
import { siapkanTabelPengguna } from '../src/users.mjs';
import { config } from '../src/config.mjs';
import { issueToken, findTokenByPlaintext, tokenProblem } from '../src/tokens.mjs';
import { createSession } from '../src/sessions.mjs';
import { initRoutes, resolveRoute } from '../src/routes.mjs';
import { tinjauKiriman } from '../src/komunitas.mjs';

openDb(':memory:');
siapkanTabelPengguna();
initRoutes();
config.secret = 'rahasia-uji-akun-lengkap-bukan-untuk-produksi';
after(closeDb);

let urut = 0;
function akun({ paket = 'gratis', nama = 'Rina Wijaya' } = {}) {
  const id = `ak-${++urut}`;
  const email = `${id}@example.invalid`;
  const token = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: email });
  getDb().prepare('INSERT INTO users (id,email,password_hash,token_id,dibuat_at,nama) VALUES (?,?,?,?,?,?)')
    .run(id, email, 'x', token.id, Date.now(), nama);
  if (paket !== 'gratis') {
    getDb().prepare("INSERT INTO langganan (id,user_id,paket,periode,mulai_at,status,dibuat_at) VALUES (?,?,?,'bulanan',?,'aktif',?)")
      .run(id, id, paket, Date.now(), Date.now());
  }
  const sesi = createSession({ tokenId: token.id, secret: config.secret });
  return { id, email, tokenMasuk: token.id, cookie: `portfolio_session=${sesi.id}` };
}

async function panggil(a, jalur, body) {
  const method = body === undefined ? 'GET' : 'POST';
  const url = new URL(jalur, 'https://example.invalid');
  const { route, params } = resolveRoute(method, url.pathname);
  const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))]);
  Object.assign(req, { method, url: jalur, headers: a ? { cookie: a.cookie } : {}, socket: { remoteAddress: '127.0.0.1' } });
  let status, isi;
  const res = { setHeader() {}, writeHead(s) { status = s; }, end(b) { isi = JSON.parse(b); } };
  await route.handler(req, res, params ?? {}, url);
  return { status, isi };
}
const buat = (a, n) => panggil(a, '/api/klien/token', { label: `Skrip ${n}`, idempotencyKey: `kunci-uji-nomor-${a.id}-${n}` });

test('jatah token mengikuti paket', async () => {
  for (const [paket, jatah] of [['gratis', 0], ['standar', 1], ['profesional', 5]]) {
    const a = akun({ paket });
    for (let i = 0; i < jatah; i++) assert.equal((await buat(a, i)).status, 201, `${paket} ke-${i + 1}`);
    assert.equal((await buat(a, 'lebih')).status, 403, `${paket} melewati jatah`);
    assert.equal((await panggil(a, '/api/klien/token')).isi.token.length, jatah);
  }
});

test('token bisa dicabut pemiliknya dan langsung tidak berlaku', async () => {
  const a = akun({ paket: 'standar' });
  const { isi } = await buat(a, 1);
  assert.equal(tokenProblem(findTokenByPlaintext(isi.token, config.secret)), null);
  assert.equal((await panggil(a, '/api/klien/token/cabut', { id: isi.id })).status, 200);
  assert.ok(tokenProblem(findTokenByPlaintext(isi.token, config.secret)));
  const [baris] = (await panggil(a, '/api/klien/token')).isi.token;
  assert.equal(baris.status, 'dicabut');
  assert.equal(baris.bisaDicabut, false);
  assert.equal((await buat(a, 2)).status, 403, 'mencabut tidak mengembalikan jatah bulan itu');
});

test('token orang lain dan token masuk sendiri tidak bisa dicabut', async () => {
  const a = akun({ paket: 'standar' });
  const b = akun({ paket: 'standar' });
  const { isi } = await buat(a, 1);
  assert.equal((await panggil(b, '/api/klien/token/cabut', { id: isi.id })).status, 404);
  assert.equal((await panggil(a, '/api/klien/token/cabut', { id: a.tokenMasuk })).status, 404);
  assert.equal(tokenProblem(findTokenByPlaintext(isi.token, config.secret)), null);
  assert.equal((await panggil(a, '/api/klien/token')).status, 200, 'sesinya tetap hidup');
  assert.ok(!JSON.stringify((await panggil(a, '/api/klien/token')).isi).includes(a.tokenMasuk));
});

test('proyek disimpan sekali, dilepas, dan terpisah per akun', async () => {
  const a = akun();
  const b = akun();
  for (const slug of ['mina', 'mina', 'aura']) await panggil(a, '/api/klien/tersimpan', { slug, simpan: true });
  assert.deepEqual((await panggil(a, '/api/klien/tersimpan')).isi.tersimpan.map((t) => t.slug).toSorted(), ['aura', 'mina']);
  assert.deepEqual((await panggil(b, '/api/klien/tersimpan')).isi.tersimpan, []);
  await panggil(a, '/api/klien/tersimpan', { slug: 'mina', simpan: false });
  assert.deepEqual((await panggil(a, '/api/klien/tersimpan')).isi.tersimpan.map((t) => t.slug), ['aura']);
  for (const body of [{ slug: 'karangan', simpan: true }, { slug: 'mina' }, {}]) {
    assert.equal((await panggil(a, '/api/klien/tersimpan', body)).status, 400);
  }
});

test('kiriman komunitas baru terlihat umum setelah disetujui', async () => {
  const a = akun();
  const isi = 'Apakah MINA bisa dipasang di Raspberry Pi?';
  const { status, isi: kirim } = await panggil(a, '/api/klien/komunitas', { topik: 'mina', isi });
  assert.equal(status, 201);
  assert.deepEqual((await panggil(null, '/api/komunitas')).isi.kiriman, []);
  assert.equal((await panggil(a, '/api/klien/komunitas')).isi.kiriman[0].status, 'menunggu');

  assert.ok(tinjauKiriman(kirim.id, 'tampil'));
  const umum = (await panggil(null, '/api/komunitas?topik=mina')).isi;
  assert.deepEqual(Object.keys(umum.kiriman[0]).toSorted(), ['dibuatPada', 'id', 'isi', 'nama', 'topik']);
  assert.equal(umum.kiriman[0].nama, 'Rina Wijaya');
  assert.ok(!JSON.stringify(umum).includes(a.email), 'email tidak boleh ikut tampil');
  assert.deepEqual((await panggil(null, '/api/komunitas?topik=aura')).isi.kiriman, []);

  tinjauKiriman(kirim.id, 'ditolak');
  assert.deepEqual((await panggil(null, '/api/komunitas')).isi.kiriman, []);
});

test('kiriman tidak sah ditolak, dan hanya penulisnya yang bisa menghapus', async () => {
  const a = akun();
  const b = akun();
  for (const body of [{ topik: 'umum', isi: 'pendek' }, { topik: 'umum', isi: 'x'.repeat(601) }, { topik: 'karangan', isi: 'Pesan yang cukup panjang' }]) {
    assert.equal((await panggil(a, '/api/klien/komunitas', body)).status, 400);
  }
  const { isi } = await panggil(b, '/api/klien/komunitas', { topik: 'umum', isi: 'Pesan yang cukup panjang' });
  assert.equal((await panggil(a, '/api/klien/komunitas/hapus', { id: isi.id })).status, 404);
  assert.equal((await panggil(b, '/api/klien/komunitas/hapus', { id: isi.id })).status, 200);
});

test('satu akun paling banyak mengirim lima kali sehari', async () => {
  const a = akun();
  for (let i = 0; i < 5; i++) {
    assert.equal((await panggil(a, '/api/klien/komunitas', { topik: 'umum', isi: `Kiriman nomor ${i} dari akun ini` })).status, 201);
  }
  assert.equal((await panggil(a, '/api/klien/komunitas', { topik: 'umum', isi: 'Kiriman keenam dari akun ini' })).status, 429);
});

test('tanpa sesi semuanya 401, dan rute admin butuh kunci', async () => {
  for (const [jalur, body] of [['/api/klien/token/cabut', { id: 'x' }], ['/api/klien/tersimpan'], ['/api/klien/tersimpan', { slug: 'mina', simpan: true }],
    ['/api/klien/komunitas'], ['/api/klien/komunitas', { isi: 'x' }], ['/api/klien/komunitas/hapus', { id: 'x' }],
    ['/api/admin/komunitas'], ['/api/admin/komunitas/tinjau', { id: 'x', status: 'tampil' }]]) {
    assert.equal((await panggil(null, jalur, body)).status, 401, jalur);
  }
});
