/**
 * Batas kepercayaan antara internet, Worker, dan backend.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { config } from '../src/config.mjs';
import { clientIp, clientGeo, kunciEdge } from '../src/http-util.mjs';
import { alamatSah, umumkanAlamat, KUNCI_ALAMAT } from '../scripts/alamat-backend.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
config.secret = 'rahasia-uji-edge-yang-cukup-panjang';
const req = (headers) => ({ headers, socket: { remoteAddress: '127.0.0.1' } });

test('alamat dan lokasi kiriman klien tidak dipercaya tanpa kunci Worker', () => {
  const palsu = { 'x-client-ip': '9.9.9.9', 'x-geo-city': 'Palsu', 'cf-connecting-ip': '103.1.2.3' };
  assert.equal(clientIp(req(palsu)), '103.1.2.3');
  assert.equal(clientIp(req({ ...palsu, 'x-edge-key': 'salah' })), '103.1.2.3');
  assert.equal(clientGeo(req(palsu)).kota, '');
  const sah = { ...palsu, 'x-edge-key': kunciEdge() };
  assert.equal(clientIp(req(sah)), '9.9.9.9');
  assert.equal(clientGeo(req(sah)).kota, 'Palsu');
});

test('alamat backend hanya menerima origin HTTPS dan dibaca ulang setelah ditulis', async () => {
  assert.equal(alamatSah('https://a.trycloudflare.com/'), 'https://a.trycloudflare.com');
  for (const buruk of ['http://a.com', 'https://a.com/x', 'https://u@a.com', 'halo', '']) assert.equal(alamatSah(buruk), null);
  const r2 = new Map();
  const io = { put: async (k, v) => r2.set(k, v), get: async (k) => ({ buffer: r2.get(k) }) };
  assert.equal(await umumkanAlamat('https://a.trycloudflare.com', io), 'https://a.trycloudflare.com');
  assert.ok(r2.has(KUNCI_ALAMAT) && KUNCI_ALAMAT.startsWith('config/'));
  await assert.rejects(umumkanAlamat('https://b.com', { ...io, put: async () => {} }), /belum berubah/);
});

// ── Worker dijalankan sungguhan, dengan R2 dan jaringan tiruan ────────────────
let esbuild = null;
try { esbuild = await import('esbuild'); } catch { /* job backend di CI tidak memasang esbuild */ }
const dir = mkdtempSync(join(tmpdir(), 'uji-worker-'));
const fetchAsli = globalThis.fetch;
after(() => { globalThis.fetch = fetchAsli; rmSync(dir, { recursive: true, force: true }); });
let nomor = 0;
async function worker() {
  const berkas = join(dir, `w${++nomor}.mjs`);
  await esbuild.build({ entryPoints: [join(ROOT, 'workers/site.ts')], outfile: berkas, format: 'esm', logLevel: 'silent' });
  return (await import(pathToFileURL(berkas).href)).default;
}
const r2 = (isi) => ({ get: async (k) => (k in isi ? { httpEtag: '"x"', body: 'isi', json: async () => isi[k] } : null) });
const minta = (jalur, opsi) => new Request(`https://situs.invalid${jalur}`, opsi);
const uji = (nama, fn) => test(nama, { skip: !esbuild && 'esbuild tidak terpasang' }, fn);

uji('Worker: hanya folder galeri yang bisa diunduh', async () => {
  const w = await worker();
  const ASSETS = r2({ 'backups/tokens.db.gz.enc': 1, 'avatar/a.webp': 1, 'config/backend.json': 1, 'spotlight/a.webp': 1 });
  for (const kunci of ['backups/tokens.db.gz.enc', 'avatar/a.webp', 'config/backend.json', 'spotlight/..%2fbackups/tokens.db.gz.enc', '']) {
    assert.equal((await w.fetch(minta(`/media/${kunci}`), { ASSETS })).status, 404, kunci);
  }
  assert.equal((await w.fetch(minta('/media/spotlight/a.webp'), { ASSETS })).status, 200);
});

uji('Worker: alamat klien diambil dari hop yang terbukti', async () => {
  const w = await worker();
  const env = { ASSETS: r2({ 'config/backend.json': { api_base: 'https://hidup.invalid' } }), EDGE_KEY: 'kunci' };
  let terkirim;
  globalThis.fetch = async (url, init) => { terkirim = new Headers(init.headers); return Response.json({ ok: true, url }); };
  const palsu = { 'X-Client-IP': '9.9.9.9', 'X-Geo-City': 'Palsu', 'X-Edge-Key': 'curian', 'CF-Connecting-IP': '103.1.2.3' };
  await w.fetch(minta('/api/x', { headers: palsu }), env);
  assert.equal(terkirim.get('x-client-ip'), '103.1.2.3');
  assert.equal(terkirim.get('x-geo-city'), null);
  assert.equal(terkirim.get('x-edge-key'), 'kunci');
  await w.fetch(minta('/api/x', { headers: { ...palsu, 'CF-Worker': 'portfolio-victer.pages.dev' } }), env);
  assert.equal(terkirim.get('x-client-ip'), '9.9.9.9');
});

uji('Worker: tunnel berganti di tengah jalan tidak terlihat pembaca', async () => {
  const w = await worker();
  const isi = { 'config/backend.json': { api_base: 'https://lama.invalid' } };
  const env = { ASSETS: r2(isi) };
  const dipanggil = [];
  globalThis.fetch = async (url) => {
    dipanggil.push(String(url));
    return String(url).startsWith('https://lama') ? new Response('<html>', { status: 530 }) : Response.json({ ok: true });
  };
  const putus = await w.fetch(minta('/api/x'), env);
  assert.equal(putus.status, 503);
  assert.equal((await putus.json()).error, 'layanan_terputus');

  isi['config/backend.json'] = { api_base: 'https://baru.invalid' };
  assert.equal((await w.fetch(minta('/api/x'), env)).status, 200);

  // R2 gagal ditulis: alamat lamanya masih di sana, alamat baru ada di cadangan.
  const w3 = await worker();
  isi['config/backend.json'] = { api_base: 'https://lama.invalid' };
  const biasa = globalThis.fetch;
  globalThis.fetch = async (url, init) => (String(url).includes('raw.githubusercontent')
    ? Response.json({ api_base: 'https://baru.invalid' }) : biasa(url, init));
  assert.equal((await w3.fetch(minta('/api/x'), env)).status, 200);
  assert.equal((await w3.fetch(minta('/api/checkout', { method: 'POST', body: '{}', duplex: 'half' }), env)).status, 200);
  globalThis.fetch = biasa;

  // POST tidak pernah diulang: pesanan bisa tercatat dua kali.
  const w2 = await worker();
  isi['config/backend.json'] = { api_base: 'https://lama.invalid' };
  dipanggil.length = 0;
  assert.equal((await w2.fetch(minta('/api/checkout', { method: 'POST', body: '{}', duplex: 'half' }), env)).status, 503);
  assert.equal(dipanggil.filter(u => u.includes('/api/checkout')).length, 1);
});

test('alamat utama diteruskan ke beranda, halaman lain tetap dilayani Pages', async () => {
  const { onRequest } = await import(pathToFileURL(join(ROOT, 'functions/[[path]].js')).href);
  const buka = (alamat) => onRequest({ request: new Request(alamat), env: {}, next: () => new Response('statis') });
  const akar = await buka('https://contoh.example/?ref=wa');
  assert.equal(akar.status, 302);
  assert.equal(akar.headers.get('location'), 'https://contoh.example/home?ref=wa');
  assert.equal(await (await buka('https://contoh.example/home')).text(), 'statis');
});

test('halaman hanya disembunyikan kalau gerbangnya memang akan diperiksa', () => {
  const gerbang = readFileSync(join(ROOT, 'assets/js/cf-gate.js'), 'utf8');
  const angka = (nama) => gerbang.match(new RegExp(`var ${nama} = ([\\d *]+);`))[1].split('*').reduce((a, b) => a * Number(b), 1);
  assert.ok(gerbang.indexOf('if (dalamTenggang())') < gerbang.indexOf('await passed()'), 'pengunjung baru tidak menunggu server');
  for (const berkas of ['home', 'klien', 'laporan', 'pesanan', 'pricing', 'studio-plan', 's/e7kz4swubfvg/index', 's/zsvjp554dkt4/index']) {
    const skrip = readFileSync(join(ROOT, berkas + '.html'), 'utf8').match(/umur\('cf_mulai_'\) >= (\S+) && umur\('cf_akhir_'\) <= (\S+) /);
    assert.deepEqual([Number(skrip[1]), Number(skrip[2])], [angka('TENGGANG_MS'), angka('KUNJUNGAN_BARU_MS')], berkas);
  }
});
