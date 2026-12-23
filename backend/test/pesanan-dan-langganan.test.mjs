/**
 * Pesanan yang webhook-nya hilang, dana yang dikembalikan, ganti paket, dan
 * pengingat sebelum akses berakhir. Midtrans dan pengirim email diganti tiruan.
 */
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { openDb, closeDb, getDb } from '../src/db.mjs';
import { siapkanTabelPengguna } from '../src/users.mjs';
import { config } from '../src/config.mjs';
import { cariHarga, cocokkanPesanan } from '../src/checkout.mjs';
import { aktifkanLangganan, langgananPengguna } from '../src/langganan-aktivasi.mjs';
import { paketPengguna } from '../src/akses-proyek.mjs';
import { issueToken } from '../src/tokens.mjs';
import { kirimPengingatLangganan } from '../src/pengingat-langganan.mjs';

openDb(':memory:');
siapkanTabelPengguna();
config.secret = 'rahasia-uji-pesanan-dan-langganan';
config.midtransServerKey = 'kunci-midtrans-uji';
config.brevoApiKey = config.resendApiKey = config.cfApiToken = '';
const fetchAsli = globalThis.fetch;
after(() => { globalThis.fetch = fetchAsli; closeDb(); });
beforeEach(() => {
  for (const t of ['langganan', 'payments', 'tokens', 'users']) getDb().exec(`DELETE FROM ${t}`);
});

const HARI = 86_400_000;
let urut = 0;
function pembeli() {
  const id = `u${++urut}`;
  const email = `${id}@contoh.invalid`;
  getDb().prepare("INSERT INTO users (id,email,nama,password_hash,token_id,status,dibuat_at) VALUES (?,?,'Rina','x',?,'aktif',?)")
    .run(id, email, `t-${id}`, Date.now());
  return { id, email };
}
function pesanan(email, { umurHari = 0.1, tier = 'standar', jumlah = 63200 } = {}) {
  const id = `pay_${String(++urut).padStart(24, '0')}`;
  const dibuat = Date.now() - umurHari * HARI;
  getDb().prepare(`INSERT INTO payments (id,idempotency_key,midtrans_order_id,tier,periode,jumlah,email,status,dibuat_pada,kedaluwarsa_pada)
    VALUES (?,?,?,?,'bulanan',?,?,'pending',?,?)`).run(id, `kunci-${id}`, id, tier, jumlah, email, dibuat, dibuat + HARI);
  return id;
}
const baris = (id) => getDb().prepare('SELECT * FROM payments WHERE id=?').get(id);
/** `jawaban` memetakan order_id ke status Midtrans. Yang tidak ada dijawab 404. */
function midtrans(jawaban) {
  globalThis.fetch = async (url) => {
    const id = decodeURIComponent(String(url).match(/\/v2\/([^/]+)\/status$/)[1]);
    if (jawaban instanceof Error) throw jawaban;
    return Response.json(jawaban[id]
      ? { order_id: id, status_code: '200', gross_amount: `${baris(id).jumlah}.00`, currency: 'IDR', transaction_id: `trx-${id}`, ...jawaban[id] }
      : { status_code: '404', status_message: "Transaction doesn't exist." });
  };
}

test('pesanan yang sudah dibayar diaktifkan walau webhook-nya tidak pernah sampai', async () => {
  const u = pembeli();
  const id = pesanan(u.email);
  midtrans({ [id]: { transaction_status: 'settlement' } });
  assert.equal((await cocokkanPesanan()).dibayar, 1);
  assert.equal(baris(id).status, 'dibayar');
  assert.equal(paketPengguna(u.id), 'standar');
  // Putaran berikutnya tidak memberi akses kedua.
  await cocokkanPesanan();
  assert.equal(getDb().prepare('SELECT COUNT(*) n FROM langganan').get().n, 1);
});

test('pesanan yang ditinggalkan menjadi kedaluwarsa hanya setelah batas waktunya', async () => {
  const u = pembeli();
  const [lama, baru] = [pesanan(u.email, { umurHari: 3 }), pesanan(u.email)];
  midtrans({});
  assert.equal((await cocokkanPesanan()).kedaluwarsa, 1);
  assert.equal(baris(lama).status, 'kedaluwarsa');
  assert.equal(baris(baru).status, 'pending');
});

test('Midtrans tidak terjangkau: status pesanan lama tidak ditebak', async () => {
  const id = pesanan(pembeli().email, { umurHari: 3 });
  midtrans(new Error('jaringan putus'));
  assert.equal((await cocokkanPesanan()).gagal, 1);
  assert.equal(baris(id).status, 'pending');
});

test('dana kembali: token pembelian, token dari kuota, dan langganan berakhir', async () => {
  const { prosesWebhook } = await import('../src/checkout.mjs');
  const { createHash } = await import('node:crypto');
  const u = pembeli();
  const id = pesanan(u.email);
  midtrans({ [id]: { transaction_status: 'settlement' } });
  await cocokkanPesanan();
  const kuota = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: u.email, issuedBy: 'klien' });
  const masuk = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: u.email });

  const p = { order_id: id, status_code: '200', gross_amount: '63200.00', transaction_status: 'refund', transaction_id: 'r1' };
  p.signature_key = createHash('sha512').update(`${p.order_id}${p.status_code}${p.gross_amount}${config.midtransServerKey}`).digest('hex');
  midtrans({ [id]: { transaction_status: 'refund' } });
  assert.equal((await prosesWebhook(JSON.stringify(p))).statusCode, 200);

  const dicabut = (t) => Boolean(getDb().prepare('SELECT revoked_at FROM tokens WHERE id=?').get(t).revoked_at);
  assert.equal(paketPengguna(u.id), 'gratis');
  assert.equal(dicabut(baris(id).token_id), true);
  assert.equal(dicabut(kuota.id), true);
  assert.equal(dicabut(masuk.id), false, 'token identitas akun tidak boleh ikut dicabut');
});

test('dana perpanjangan kembali: langganan sebelumnya tetap berjalan', async () => {
  const { batalkanLangganan } = await import('../src/langganan-aktivasi.mjs');
  const u = pembeli();
  const awal = aktifkanLangganan({ paymentId: 'p1', email: u.email, paket: 'standar' });
  aktifkanLangganan({ paymentId: 'p2', email: u.email, paket: 'standar' });
  assert.equal(batalkanLangganan('p2'), false, 'masih ada langganan berbayar');
  assert.equal(langgananPengguna(u.id).selesai_at, awal.langganan.selesai_at);
});

test('naik paket berlaku sekarang dan sisa masa dinilai menurut harga', () => {
  const u = pembeli();
  aktifkanLangganan({ paymentId: 'p1', email: u.email, paket: 'standar', periode: 'tahunan' });
  const naik = aktifkanLangganan({ paymentId: 'p2', email: u.email, paket: 'profesional', periode: 'bulanan' });
  const hari = (naik.langganan.selesai_at - Date.now()) / HARI;
  // 370 hari Tracklist dinilai menurut harga bulanan yang sedang berlaku, ditambah 35.
  const harapan = 370 * cariHarga('standar', 'bulanan').perBulan / cariHarga('profesional', 'bulanan').perBulan + 35;
  assert.ok(Math.abs(hari - harapan) < 1, `masa Master harus sekitar ${harapan.toFixed(1)} hari, dapat ${hari.toFixed(1)}`);
  assert.equal(paketPengguna(u.id), 'profesional');
});

test('akun yang dibatasi tetap menerima akses dari pembayarannya', () => {
  const u = pembeli();
  getDb().prepare("UPDATE users SET status='dibatasi' WHERE id=?").run(u.id);
  assert.equal(aktifkanLangganan({ paymentId: 'p1', email: u.email, paket: 'standar' }).aktif, true);
});

test('pengingat dikirim sekali, dan diulang kalau pengirimannya gagal', async () => {
  const u = pembeli();
  aktifkanLangganan({ paymentId: 'p1', email: u.email, paket: 'standar' });
  const kiriman = [];
  const opsi = { siap: () => true, kirim: async (x) => { kiriman.push(x); return { ok: kiriman.length > 1 }; } };
  assert.equal(await kirimPengingatLangganan(opsi), 0, 'belum waktunya');
  opsi.sekarang = Date.now() + 30 * HARI;
  assert.equal(await kirimPengingatLangganan(opsi), 0, 'gagal terkirim, jangan ditandai');
  assert.equal(await kirimPengingatLangganan(opsi), 1);
  assert.equal(await kirimPengingatLangganan(opsi), 0, 'tidak dikirim dua kali');
  assert.equal(kiriman[1].paket, 'Tracklist Plan');
  assert.equal(kiriman[1].sisaHari, 5);
  assert.match(kiriman[1].tautanPerpanjang, /\/pricing\?paket=standar&periode=bulanan$/);
});
