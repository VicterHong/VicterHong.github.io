/** Studio Plan dari ujung ke ujung: permintaan, penawaran, pembayaran, ruang pelanggan, dan pengembalian. */
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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
import { paketPengguna } from '../src/akses-proyek.mjs';
import { prosesWebhook } from '../src/checkout.mjs';
import { uangKembaliSampai } from '../src/langganan-aktivasi.mjs';
import { hapusAkunPermanen } from '../src/purge-akun.mjs';
import { nomorWhatsapp, VERSI_LISENSI } from '../src/studio.mjs';
import { passkeyTiruan } from './bantu-passkey.mjs';

openDb(':memory:');
siapkanTabelPengguna();
initRoutes();
Object.assign(config, {
  secret: 'rahasia-uji-studio-plan-bukan-untuk-produksi', midtransServerKey: 'kunci-midtrans-uji', midtransProduction: false,
  brevoApiKey: 'kunci-email-uji', emailFrom: 'VIVASTIC <uji@contoh.invalid>', leadWebhookUrl: '', siteUrl: 'https://contoh.invalid', turnstileSecretKey: '',
});
const HARI = 86_400_000;
const ASAL = 'http://localhost:8789';
const WA = '081200000000';

// ── Midtrans dan pengirim email diganti tiruan ───────────────────────────────
const fetchAsli = globalThis.fetch;
let surat = [];
let emailMati = false;
let trx = {};
globalThis.fetch = async (url, opsi) => {
  const u = String(url);
  if (u.includes('api.brevo.com')) {
    if (emailMati) return Response.json({ message: 'ditolak' }, { status: 401 });
    surat.push(JSON.parse(opsi.body));
    return Response.json({ messageId: 'uji' });
  }
  if (u.includes('/snap/')) {
    const { transaction_details: t } = JSON.parse(opsi.body);
    trx[t.order_id] = t.gross_amount;
    return Response.json({ token: `snap-${t.order_id}`, redirect_url: `https://app.sandbox.midtrans.com/snap/v4/redirection/${t.order_id}` }, { status: 201 });
  }
  const id = u.match(/\/v2\/([^/]+)\/status$/)?.[1];
  if (!id) throw new Error(`permintaan tak terduga: ${u}`);
  return Response.json({ order_id: id, status_code: '200', gross_amount: `${trx[id].jumlah ?? trx[id]}.00`, currency: 'IDR', transaction_id: 't', transaction_status: trx[id].status ?? 'pending' });
};
after(() => { globalThis.fetch = fetchAsli; closeDb(); });

async function panggil(cookie, jalur, isi, tambahan = {}) {
  const method = isi === undefined ? 'GET' : 'POST';
  const url = new URL(jalur, ASAL);
  const { route, params } = resolveRoute(method, url.pathname);
  const req = Readable.from(isi === undefined ? [] : [Buffer.from(JSON.stringify(isi))]);
  Object.assign(req, { method, url: jalur, headers: { host: 'localhost:8789', 'user-agent': 'Mozilla/5.0', ...(cookie && { cookie }), ...tambahan }, socket: { remoteAddress: '127.0.0.1' } });
  let status;
  let data;
  let cookieBaru;
  await route.handler(req, {
    getHeader() {}, setHeader(n, v) { if (n === 'set-cookie') cookieBaru = String(v).split(';')[0]; }, writeHead(s) { status = s; }, end(b) { data = JSON.parse(b); },
  }, params ?? {}, url);
  return { status, cookie: cookieBaru, ...data };
}

const kunciPanel = passkeyTiruan({ asal: ASAL });
async function masukPanel() {
  aturUlangPanel();
  const undangan = buatUndangan();
  const mulai = await panggil('', '/api/admin/daftar/mulai', { undangan });
  const daftar = await panggil('', '/api/admin/daftar/selesai', { undangan, nama: 'Uji', ...kunciPanel.daftar(mulai.challenge) });
  const { secret } = await panggil(daftar.cookie, '/api/admin/masuk/pasang-mulai', {});
  const { cookie } = await panggil(daftar.cookie, '/api/admin/masuk/pasang', { kode: buatTotp(secret) });
  return cookie;
}
/** Tegaskan passkey, seperti yang dilakukan panel sebelum tindakan penting. */
async function yakin(cookie) {
  const { challenge } = await panggil(cookie, '/api/admin/yakin/mulai', {});
  assert.equal((await panggil(cookie, '/api/admin/yakin', kunciPanel.masuk(challenge))).status, 200);
}
const panel = await masukPanel();
await yakin(panel);

let urut = 0;
function akun(nama = 'Rina Wijaya') {
  const id = `st-${++urut}`;
  const email = `${id}@example.invalid`;
  const token = issueToken({ secret: config.secret, projectSlug: 'mina', issuedTo: email, issuedBy: 'oauth' });
  getDb().prepare('INSERT INTO users (id,email,password_hash,token_id,dibuat_at,nama) VALUES (?,?,?,?,?,?)').run(id, email, 'x', token.id, Date.now(), nama);
  return { id, email, cookie: `portfolio_session=${createSession({ tokenId: token.id, secret: config.secret }).id}` };
}
const isian = (email, lain = {}) => ({ email, nama: 'Rina Wijaya', perusahaan: 'PT Contoh', lisensi: [{ slug: 'spareparts', harga: 12_000_000 }], pendampingan: 3_000_000, pesan: 'Halo', ...lain });
async function tawarkan(email, lain) {
  const r = await panggil(panel, '/api/admin/jawab/penawaran', isian(email, lain));
  assert.equal(r.status, 200, JSON.stringify(r));
  return { ...r, kunci: r.tautan.split('#penawaran=')[1] };
}
async function webhook(id, status) {
  const jumlah = trx[id].jumlah ?? trx[id];
  trx[id] = { jumlah, status };
  const p = { order_id: id, status_code: '200', gross_amount: `${jumlah}.00`, transaction_status: status, transaction_id: 't' };
  p.signature_key = createHash('sha512').update(`${p.order_id}${p.status_code}${p.gross_amount}${config.midtransServerKey}`).digest('hex');
  return prosesWebhook(JSON.stringify(p));
}
async function langganan(a, lain) {
  const p = await tawarkan(a.email, lain);
  const b = await panggil(a.cookie, '/api/penawaran/bayar', { kunci: p.kunci, setuju: true });
  assert.equal(b.status, 200, JSON.stringify(b));
  assert.equal((await webhook(b.pembayaran_id, 'settlement')).statusCode, 200);
  return { ...p, bayar: b.pembayaran_id };
}
beforeEach(() => { surat = []; emailMati = false; });

test('nomor WhatsApp dirapikan, dan yang bukan nomor ditolak', () => {
  for (const [masuk, hasil] of [['0812 3456 7890', '6281234567890'], ['+62 812-3456-7890', '6281234567890'], ['0812345678', '62812345678'], ['8123456789', '628123456789'], ['123', ''], ['', ''], ['abc', '']]) {
    assert.equal(nomorWhatsapp(masuk), hasil, masuk);
  }
});

test('formulir Studio masuk ke panel beserta proyek yang dipilih', async () => {
  const isi = { name: 'Rina Wijaya', company: 'PT Contoh', email: 'rina@example.invalid', message: 'Dua gudang, satu kasir.', budget_range: 'Belum ditentukan', urgency: 'Bulan ini', project: 'studio', projects: ['spareparts', '<b>', 'mina'], elapsed_ms: 20_000 };
  assert.equal((await panggil('', '/api/contact/sales', isi)).status, 200);
  const { leads } = await panggil(panel, '/api/admin/leads');
  assert.deepEqual([leads[0].project_slug, leads[0].minat, leads[0].status], ['studio', 'spareparts,mina', 'new']);

  const p = await tawarkan(isi.email, { lead_id: leads[0].id });
  assert.equal((await panggil(panel, '/api/admin/leads')).leads[0].status, 'approved');
  assert.match(p.nomor, /^VS-\d{4}-0001$/);
  assert.equal(surat[0].to[0].email, isi.email);
  assert.equal(surat[0].replyTo.email, 'vivastic.id@gmail.com');
  for (const s of [surat[0].textContent, surat[0].htmlContent]) assert.ok(s.includes(p.tautan) && s.includes('Rp15.000.000') && s.includes('Spareparts'));
});

test('isian penawaran yang keliru ditolak dengan alasan', async () => {
  for (const [lain, pola] of [
    [{ email: 'bukan-email' }, /email/i], [{ lisensi: [] }, /satu proyek/], [{ lisensi: [{ slug: 'tidak-ada', harga: 1e6 }] }, /tidak dikenal/],
    [{ lisensi: [{ slug: 'mina', harga: 0 }] }, /harga lisensi MINA/], [{ lisensi: [{ slug: 'mina', harga: 1.5 }] }, /harga/i], [{ potongan: 15_000_000 }, /batas pembayaran/],
    [{ potongan: -5 }, /angka rupiah/], [{ hari: 400 }, /90 hari/],
  ]) {
    const r = await panggil(panel, '/api/admin/jawab/penawaran', isian('a@example.invalid', lain));
    assert.equal(r.status, 400, JSON.stringify(lain));
    assert.match(r.pesan, pola);
  }
  assert.equal(surat.length, 0);
});

test('proyek yang belum rilis tetap tampil, tetapi tidak bisa ditawarkan, dipilih atau diberi token', async () => {
  const ditolak = await panggil(panel, '/api/admin/jawab/penawaran', isian('a@example.invalid', { lisensi: [{ slug: 'whatsapp-bot', harga: 5_000_000 }] }));
  assert.equal(ditolak.status, 400);
  assert.match(ditolak.pesan, /belum rilis/);
  assert.equal(surat.length, 0);

  const isi = { name: 'Rina Wijaya', company: 'PT Contoh', email: 'rilis@example.invalid', message: 'Dua gudang, satu kasir.', budget_range: 'Belum ditentukan', urgency: 'Bulan ini', project: 'studio', projects: ['whatsapp-bot', 'mina'], elapsed_ms: 20_000 };
  assert.equal((await panggil('', '/api/contact/sales', isi)).status, 200);
  assert.equal((await panggil(panel, '/api/admin/leads')).leads.find((l) => l.email === isi.email).minat, 'mina');

  for (const token of [{ project: 'whatsapp-bot' }, { project: 'mina', scopes: ['mina', 'whatsapp-bot'] }]) {
    assert.equal((await panggil(panel, '/api/admin/token/issue', { ...token, issued_to: 'a@example.invalid' })).error, 'proyek_belum_rilis');
  }
  const a = akun();
  await langganan(a);
  const milikKlien = await panggil(a.cookie, '/api/klien/token', { label: 'Tim', idempotencyKey: 'kunci-uji-belum-rilis-1' });
  assert.equal(milikKlien.status, 201);
  const { scopes } = getDb().prepare('SELECT scopes FROM tokens WHERE id = ?').get(milikKlien.id);
  assert.ok(scopes.includes('mina') && !scopes.includes('whatsapp-bot'), scopes);
  assert.equal((await panggil(a.cookie, '/api/klien/token', { proyek: 'whatsapp-bot', idempotencyKey: 'kunci-uji-belum-rilis-2' })).status, 400);
  assert.equal((await panggil(a.cookie, '/api/project/whatsapp-bot/locked')).error, 'proyek_belum_rilis');
  assert.equal((await panggil(a.cookie, '/api/project/mina/locked')).status, 200);

  const { proyek } = await panggil(a.cookie, '/api/klien/proyek');
  assert.ok(proyek.some((p) => p.slug === 'whatsapp-bot'), 'tetap tampil di Proyek Saya');
  const beranda = readFileSync(new URL('../../home.html', import.meta.url), 'utf8');
  const kasus = beranda.match(/id="case-whatsapp-bot"[\s\S]*?<\/article>/)[0];
  assert.match(kasus, /data-segera="whatsapp-bot">Segera hadir/);
  assert.match(kasus, /data-rilis="whatsapp-bot" hidden>/);
  assert.doesNotMatch(kasus, /belum (dijual|rilis)/i);
  assert.match(beranda, /<option value="whatsapp-bot" data-rilis="whatsapp-bot" hidden disabled>/);
});

test('rilis dari panel langsung berlaku di situs, penawaran dan token, lalu bisa ditunda lagi', async () => {
  const status = async () => (await panggil('', '/api/proyek/status')).segera;
  const atur = (slug, rilis) => panggil(panel, '/api/admin/studio/rilis', { slug, rilis });
  const tawar = () => panggil(panel, '/api/admin/jawab/penawaran', isian('rilis@example.invalid', { lisensi: [{ slug: 'whatsapp-bot', harga: 5_000_000 }] }));
  const tanyaBeda = async () => (await panggil('', '/api/pricing')).faq.find((f) => /Apa bedanya Master/.test(f.tanya)).jawab;
  assert.deepEqual(await status(), ['whatsapp-bot']);
  assert.match(await tanyaBeda(), /WhatsApp Family Assistant segera hadir/);

  assert.equal((await atur('tidak-ada', true)).status, 400);
  assert.equal((await atur('mina', 'ya')).status, 400);
  assert.equal((await atur('whatsapp-bot', true)).status, 200);
  assert.deepEqual(await status(), []);
  assert.doesNotMatch(await tanyaBeda(), /segera hadir/);
  const p = await tawar();
  assert.equal(p.status, 200, JSON.stringify(p));

  const terhalang = await atur('whatsapp-bot', false);
  assert.equal(terhalang.status, 400);
  assert.match(terhalang.pesan, /penawaran terbuka/);
  const { penawaran } = await panggil(panel, '/api/admin/studio');
  assert.equal((await panggil(panel, '/api/admin/studio/penawaran', { id: penawaran.find((x) => x.nomor === p.nomor).id, aksi: 'batal' })).status, 200);
  assert.equal((await atur('whatsapp-bot', false)).status, 200);
  assert.deepEqual(await status(), ['whatsapp-bot']);
  assert.equal((await tawar()).status, 400);

  assert.equal((await atur('mina', false)).status, 200);
  assert.deepEqual(await status(), ['mina', 'whatsapp-bot']);
  assert.equal((await atur('mina', true)).status, 200);
  const catatan = getDb().prepare("SELECT detail FROM access_events WHERE action = 'proyek_rilis' ORDER BY id").all().map((b) => b.detail);
  assert.deepEqual(catatan, ['whatsapp-bot dirilis', 'whatsapp-bot ditunda', 'mina ditunda', 'mina dirilis']);
});

test('nilai awal status di browser sama dengan di server', () => {
  const editions = readFileSync(new URL('../../assets/js/editions.js', import.meta.url), 'utf8');
  const bawaan = [...editions.matchAll(/id: '([^']+)'[^}]*belumRilis: true/g)].map((m) => m[1]);
  const data = readFileSync(new URL('../../assets/js/data/projects.js', import.meta.url), 'utf8');
  assert.deepEqual(bawaan, [...data.matchAll(/slug: '([^']+)'(?:(?!slug:)[\s\S])*?belumRilis: true/g)].map((m) => m[1]));
});

test('nomor penawaran berurutan dan pratinjau tidak menyimpan apa pun', async () => {
  const jumlah = () => getDb().prepare('SELECT COUNT(*) n FROM penawaran').get().n;
  const sebelum = jumlah();
  const r = await panggil(panel, '/api/admin/jawab/pratinjau', { jenis: 'penawaran', ...isian('a@example.invalid') });
  assert.match(r.teks, /Rp15\.000\.000/);
  assert.equal(jumlah(), sebelum);
  const [a, b] = [await tawarkan('a@example.invalid'), await tawarkan('a@example.invalid')];
  assert.equal(Number(b.nomor.slice(8)) - Number(a.nomor.slice(8)), 1);
  for (const jenis of ['tolak', 'akses']) {
    assert.equal((await panggil(panel, '/api/admin/jawab/pratinjau', { jenis, nama: 'Rina', pesan: 'Baris satu\nBaris dua', perihal: 'MINA', proyek: 'MINA', paket: 'Master Plan', hari: 30 })).status, 200, jenis);
  }
  assert.equal((await panggil(panel, '/api/admin/jawab/pratinjau', { jenis: 'constructor' })).status, 400);
});

test('tautan penawaran tidak bisa ditebak dan tidak membocorkan email', async () => {
  const p = await tawarkan('rahasia@example.invalid', { catatan: 'Satu perusahaan.' });
  const { status, penawaran } = await panggil('', '/api/penawaran', { kunci: p.kunci });
  assert.equal(status, 200);
  assert.deepEqual([penawaran.total, penawaran.status, penawaran.catatan], [15_000_000, 'terkirim', 'Satu perusahaan.']);
  assert.doesNotMatch(JSON.stringify(penawaran), /rahasia@|"id"|user_id|slug/);
  const [id, tanda] = p.kunci.split('.');
  for (const kunci of [undefined, null, 7, '', id, `${id}.`, `${id}.${tanda.slice(0, -1)}${tanda.endsWith('x') ? 'y' : 'x'}`, `${id}.${tanda}x`, `lain.${tanda}`, 'x'.repeat(5000)]) {
    assert.equal((await panggil('', '/api/penawaran', { kunci })).status, 404, String(kunci).slice(0, 40));
  }
});

test('membayar: perlu masuk dan persetujuan, harganya dari server, dan halaman bayarnya satu', async () => {
  const [a, lain] = [akun(), akun('Orang Lain')];
  const p = await tawarkan(a.email);
  const bayar = (c, isi) => panggil(c, '/api/penawaran/bayar', { kunci: p.kunci, setuju: true, ...isi });
  assert.equal((await bayar('')).error, 'belum_masuk');
  assert.equal((await bayar(a.cookie, { setuju: 'ya' })).error, 'perlu_persetujuan');
  const satu = await bayar(a.cookie, { total: 1, jumlah: 1 });
  assert.equal(trx[satu.pembayaran_id], 15_000_000);
  const dua = await bayar(a.cookie);
  assert.equal(dua.pembayaran_id, satu.pembayaran_id, 'tekan dua kali tidak membuat tagihan kedua');
  assert.equal((await bayar(lain.cookie)).error, 'dibayar_akun_lain');
  assert.equal(paketPengguna(a.id), 'gratis', 'belum aktif sebelum uangnya diterima');
});

test('setelah dibayar: Studio Plan aktif 12 bulan, ruangnya terbuka, dan nomor WhatsApp muncul', async () => {
  assert.equal((await panggil(panel, '/api/admin/studio/pengaturan', { whatsapp: WA, harga: { mina: 5_000_000, asing: 1 } })).status, 200);
  const a = akun();
  assert.equal((await panggil(a.cookie, '/api/klien/studio')).ruang, null);
  const p = await langganan(a);
  assert.equal(paketPengguna(a.id), 'enterprise');
  const { ruang } = await panggil(a.cookie, '/api/klien/studio');
  assert.ok(ruang.sampai > Date.now() + 360 * HARI);
  assert.deepEqual([ruang.nomor, ruang.lisensi], [p.nomor, ['Spareparts Inventory System']]);
  assert.match(ruang.whatsapp, /^https:\/\/wa\.me\/6281200000000\?text=Halo%20Kael/);
  assert.equal((await panggil('', '/api/penawaran', { kunci: p.kunci })).penawaran.status, 'dibayar');
  assert.equal((await panggil(a.cookie, '/api/penawaran/bayar', { kunci: p.kunci, setuju: true })).status, 409);

  const { pengaturan } = await panggil(panel, '/api/admin/studio');
  assert.deepEqual(pengaturan, { whatsapp: '6281200000000', harga: { mina: 5_000_000 } });
});

test('versi lisensi tercatat saat disetujui, dan sama di naskah maupun halamannya', async () => {
  const a = akun();
  const p = await langganan(a);
  assert.equal(getDb().prepare('SELECT versi_lisensi v FROM penawaran WHERE id = ?').get(p.id ?? p.kunci.split('.')[0]).v, VERSI_LISENSI);

  const naskah = readFileSync(new URL('../../assets/lisensi-komersial.txt', import.meta.url), 'utf8');
  const halaman = readFileSync(new URL('../../lisensi.html', import.meta.url), 'utf8');
  assert.ok(naskah.includes(`Versi ${VERSI_LISENSI},`));
  assert.ok(halaman.includes(`<dt>Versi</dt><dd>${VERSI_LISENSI}</dd>`));
  const teksHalaman = halaman.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  for (const baris of naskah.split('\n').slice(4).filter(Boolean)) {
    assert.ok(teksHalaman.includes(baris.replace(/^(- |\d+\. )/, '')), baris);
  }
});

test('nomor WhatsApp tidak keluar ke paket lain atau pengunjung', async () => {
  await panggil(panel, '/api/admin/studio/pengaturan', { whatsapp: WA, harga: {} });
  const master = akun();
  getDb().prepare("INSERT INTO langganan (id,user_id,paket,periode,mulai_at,selesai_at,status,dibuat_at) VALUES ('lm',?,'profesional','bulanan',?,?,'aktif',?)").run(master.id, Date.now(), Date.now() + 9 * HARI, Date.now());
  for (const c of [akun().cookie, master.cookie, '']) {
    for (const jalur of ['/api/klien/studio', '/api/klien/sambutan', '/api/pricing', '/api/config', '/api/klien/ringkasan', '/api/projects']) {
      assert.doesNotMatch(JSON.stringify(await panggil(c, jalur)), /81200000000/, jalur);
    }
  }
  assert.equal((await panggil(master.cookie, '/api/klien/studio', { merek: 'NUSA' })).status, 403);
});

test('sambutan berbeda per paket dan tampil sekali', async () => {
  const isi = {};
  for (const paket of ['standar', 'profesional', 'enterprise']) {
    const a = akun();
    getDb().prepare("INSERT INTO langganan (id,user_id,paket,periode,mulai_at,selesai_at,status,dibuat_at) VALUES (?,?,?,'tahunan',?,?,'aktif',?)").run(`sb-${a.id}`, a.id, paket, Date.now(), Date.now() + 99 * HARI, Date.now());
    const { sambutan } = await panggil(a.cookie, '/api/klien/sambutan');
    isi[paket] = sambutan.manfaat.join();
    assert.equal(Boolean(sambutan.studio), paket === 'enterprise');
    const b = akun();
    await panggil(b.cookie, '/api/klien/sambutan', { id: sambutan.id });
    assert.ok((await panggil(a.cookie, '/api/klien/sambutan')).sambutan, 'akun lain tidak bisa menutupnya');
    await panggil(a.cookie, '/api/klien/sambutan', { id: sambutan.id });
    assert.equal((await panggil(a.cookie, '/api/klien/sambutan')).sambutan, null);
  }
  assert.equal(new Set(Object.values(isi)).size, 3);
  assert.equal((await panggil(akun().cookie, '/api/klien/sambutan')).sambutan, null, 'paket gratis tidak disambut');
});

test('demo 3D: merek dan warna tersimpan, dibagikan tanpa akun, berhenti bersama paketnya', async () => {
  const a = akun();
  await langganan(a);
  assert.equal((await panggil(a.cookie, '/api/klien/studio', { merek: '  NUSANTARA JAYA ', warna: '#1D3F9F' })).status, 200);
  const { ruang } = await panggil(a.cookie, '/api/klien/studio');
  assert.deepEqual([ruang.demo.merek, ruang.demo.warna], ['NUSANTARA JA', '#1d3f9f']);
  const kode = new URL(ruang.demo.tautan).searchParams.get('demo');
  const demo = await panggil('', `/api/studio/demo/${kode}`);
  assert.deepEqual([demo.status, demo.merek, demo.warna], [200, 'NUSANTARA JA', '#1d3f9f']);
  assert.doesNotMatch(JSON.stringify(demo), /example\.invalid|user_id/);
  for (const warna of ['red', '#fff', 'url(x)', '#12345g']) assert.equal((await panggil(a.cookie, '/api/klien/studio', { warna })).status, 400, warna);
  getDb().prepare('UPDATE langganan SET selesai_at = ? WHERE user_id = ?').run(Date.now() - 1, a.id);
  assert.equal((await panggil('', `/api/studio/demo/${kode}`)).status, 404);
  assert.equal((await panggil(a.cookie, '/api/klien/studio')).ruang, null);
});

test('undangan repositori: muncul di antrean panel, dan mengganti akun meminta undangan baru', async () => {
  const a = akun();
  await langganan(a);
  const antrean = async () => (await panggil(panel, '/api/admin/panel')).antrean.studio;
  const awal = await antrean();
  assert.equal((await panggil(a.cookie, '/api/klien/studio', { github: 'bukan nama' })).status, 400);
  assert.equal((await panggil(a.cookie, '/api/klien/studio', { github: '@rina-dev' })).ruang.github, 'rina-dev');
  assert.equal(await antrean(), awal + 1);
  assert.ok(uangKembaliSampai(a.email), 'jaminan 7 hari masih berlaku sebelum kodenya diserahkan');
  await panggil(panel, '/api/admin/studio/pelanggan', { id: a.id, diundang: true });
  assert.equal(await antrean(), awal);
  assert.equal((await panggil(a.cookie, '/api/klien/studio')).ruang.diundang, true);
  assert.equal(uangKembaliSampai(a.email), null);
  assert.equal((await panggil(a.cookie, '/api/klien/studio', { github: 'rina-baru' })).ruang.diundang, false);
  assert.equal((await panggil(panel, '/api/admin/studio/pelanggan', { id: a.id, demo_url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await panggil(panel, '/api/admin/studio/pelanggan', { id: a.id, demo_url: 'https://demo.contoh.invalid/' })).status, 200);
  assert.equal((await panggil(panel, '/api/admin/studio/pelanggan', { id: akun().id, diundang: true })).status, 400);
});

test('penawaran baru yang belum dibayar tidak mengubah lisensi yang sedang berjalan', async () => {
  const a = akun();
  const lama = await langganan(a);
  const baru = await tawarkan(a.email, { lisensi: [{ slug: 'mina', harga: 5_000_000 }] });
  await panggil(a.cookie, '/api/penawaran/bayar', { kunci: baru.kunci, setuju: true });
  const { ruang } = await panggil(a.cookie, '/api/klien/studio');
  assert.deepEqual([ruang.nomor, ruang.lisensi], [lama.nomor, ['Spareparts Inventory System']]);
});

test('transfer manual: mengaktifkan akun yang benar, dan dananya bisa dikembalikan', async () => {
  const a = akun();
  const p = await tawarkan('keuangan@example.invalid');
  const id = getDb().prepare('SELECT id FROM penawaran WHERE nomor = ?').get(p.nomor).id;
  const ubah = (isi) => panggil(panel, '/api/admin/studio/penawaran', { id, ...isi });
  assert.equal((await ubah({ aksi: 'lunas' })).status, 400, 'akunnya belum ada');
  assert.equal(getDb().prepare('SELECT status FROM penawaran WHERE id = ?').get(id).status, 'terkirim');
  assert.equal((await ubah({ aksi: 'kembalikan' })).status, 400);
  assert.equal((await ubah({ aksi: 'lunas', email: a.email.toUpperCase() })).status, 200);
  assert.equal(paketPengguna(a.id), 'enterprise');
  assert.equal((await ubah({ aksi: 'lunas', email: a.email })).status, 409, 'tidak bisa dilunasi dua kali');
  await new Promise((r) => { setTimeout(r, 20); });
  assert.match(surat.at(-1).subject, /Pembayaran Studio Plan diterima/);
  assert.equal((await ubah({ aksi: 'kembalikan' })).status, 200);
  assert.equal(paketPengguna(a.id), 'gratis');
  assert.equal(getDb().prepare('SELECT status FROM penawaran WHERE id = ?').get(id).status, 'dikembalikan');
});

test('refund Midtrans mengakhiri Studio Plan beserta tokennya', async () => {
  const a = akun();
  const p = await langganan(a);
  assert.equal((await webhook(p.bayar, 'refund')).statusCode, 200);
  assert.equal(paketPengguna(a.id), 'gratis');
  assert.equal((await panggil('', '/api/penawaran', { kunci: p.kunci })).penawaran.status, 'dikembalikan');
  assert.ok(getDb().prepare('SELECT revoked_at FROM tokens t JOIN payments b ON b.token_id = t.id WHERE b.id = ?').get(p.bayar).revoked_at);
});

test('penawaran yang ditarik atau lewat masanya tidak bisa dibayar', async () => {
  const a = akun();
  for (const [nomor, siapkan, status] of [
    [await tawarkan(a.email), (id) => panggil(panel, '/api/admin/studio/penawaran', { id, aksi: 'batal' }), 'dibatalkan'],
    [await tawarkan(a.email), (id) => getDb().prepare('UPDATE penawaran SET berlaku_sampai = ? WHERE id = ?').run(Date.now() - 1, id), 'kedaluwarsa'],
  ]) {
    await siapkan(nomor.kunci.split('.')[0]);
    assert.equal((await panggil('', '/api/penawaran', { kunci: nomor.kunci })).penawaran.status, status);
    assert.equal((await panggil(a.cookie, '/api/penawaran/bayar', { kunci: nomor.kunci, setuju: true })).error, 'penawaran_tertutup');
  }
});

test('token dari panel: paket terbaru, dikirim ke penerima, dan email gagal tidak menghilangkannya', async () => {
  const isi = { project: 'mina', scopes: ['mina', 'spareparts'], tier: 'professional', expires_in_days: 30, issued_to: 'klien@example.invalid', nama: 'Rina', pesan: 'Halo\nBaris dua', kirim_email: true };
  const r = await panggil(panel, '/api/admin/token/issue', isi);
  assert.deepEqual([r.status, r.terkirim], [200, true]);
  assert.ok(surat[0].textContent.includes(r.token) && surat[0].textContent.includes('Master Plan') && /https:\/\/contoh\.invalid\/s\/\w+\//.test(surat[0].textContent));
  assert.match(surat[0].htmlContent, /Halo<br>Baris dua/);
  emailMati = true;
  const gagal = await panggil(panel, '/api/admin/token/issue', isi);
  assert.deepEqual([gagal.status, gagal.terkirim], [200, false]);
  assert.match(gagal.token, /^VP-/);
  assert.equal((await panggil(panel, '/api/admin/token/issue', { ...isi, tier: 'emas' })).status, 400);
  assert.equal((await panggil(panel, '/api/admin/token/issue', { ...isi, issued_to: 'Rina' })).status, 400);
});

test('penolakan: statusnya hanya berubah kalau emailnya terkirim', async () => {
  const id = Number(getDb().prepare("INSERT INTO sales_leads (name,email,created_at) VALUES ('Budi','budi@example.invalid',?)").run(Date.now()).lastInsertRowid);
  const status = () => getDb().prepare('SELECT status FROM sales_leads WHERE id = ?').get(id).status;
  emailMati = true;
  assert.equal((await panggil(panel, '/api/admin/jawab/tolak', { lead_id: id, pesan: 'Maaf', perihal: 'MINA' })).status, 502);
  assert.equal(status(), 'new');
  emailMati = false;
  assert.equal((await panggil(panel, '/api/admin/jawab/tolak', { lead_id: id, pesan: '<script>x</script>', perihal: 'MINA' })).status, 200);
  assert.equal(status(), 'declined');
  assert.doesNotMatch(surat[0].htmlContent, /<script>x/);
});

test('akun dihapus: penawaran terbuka hilang, yang dibayar tinggal angkanya', async () => {
  const a = akun();
  const p = await langganan(a, { catatan: 'Rahasia dagang' });
  await tawarkan(a.email);
  hapusAkunPermanen(a.id);
  const sisa = getDb().prepare('SELECT * FROM penawaran WHERE nomor = ?').get(p.nomor);
  assert.deepEqual([sisa.nama, sisa.perusahaan, sisa.catatan, sisa.user_id, sisa.total], ['', '', '', null, 15_000_000]);
  assert.doesNotMatch(JSON.stringify(getDb().prepare('SELECT * FROM penawaran').all()), new RegExp(a.email));
  assert.equal(getDb().prepare('SELECT COUNT(*) n FROM studio_ruang WHERE user_id = ?').get(a.id).n, 0);
});

test('rute panel tertutup tanpa sesi admin, dan yang penting meminta passkey lagi', async () => {
  const rute = readFileSync(new URL('../src/studio-rute.mjs', import.meta.url), 'utf8');
  const semua = [...rute.matchAll(/jaga\('(GET|POST)', '([^']+)'/g)];
  assert.ok(semua.length >= 7);
  const klien = akun().cookie;
  for (const [, method, jalur] of semua) for (const c of ['', klien]) assert.equal((await panggil(c, jalur, method === 'POST' ? {} : undefined)).status, 401, jalur);

  getDb().exec('UPDATE admin_sesi SET yakin_sampai = 0');
  for (const jalur of ['/api/admin/studio/rilis', '/api/admin/studio/pengaturan', '/api/admin/studio/penawaran', '/api/admin/jawab/penawaran', '/api/admin/token/issue']) {
    assert.equal((await panggil(panel, jalur, {})).error, 'perlu_konfirmasi', jalur);
  }
});
