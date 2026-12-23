/**
 * Batas umur cadangan R2. Bucket-nya juga berisi galeri dan foto profil, dan
 * penghapusan tidak bisa dibatalkan, jadi yang diuji terutama apa yang TIDAK
 * boleh terhapus.
 */
import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createCipheriv, randomBytes } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { bersihkanCadanganR2, pilihKedaluwarsa, MINIMAL_DISIMPAN } from '../scripts/retensi-r2.mjs';

const HARI = 86_400_000;
const SEKARANG = Date.UTC(2026, 11, 23, 4, 0, 10);

function cadangan(umurHari, { prefix = 'backups', akhiran = '.db.gz.enc' } = {}) {
  const waktu = new Date(SEKARANG - umurHari * HARI);
  const stempel = waktu.toISOString().replace(/\D/g, '').slice(0, 14);
  return { key: `${prefix}/tokens-${stempel}${akhiran}`, last_modified: waktu.toISOString() };
}
const harian = (n, mulai = 0) => Array.from({ length: n }, (_, i) => cadangan(i + mulai));

describe('memilih cadangan yang dihapus', () => {
  test('lebih tua dari 30 hari dipilih, tepat 30 hari tetap disimpan', () => {
    const terpilih = pilihKedaluwarsa(harian(40), { sekarang: SEKARANG });
    assert.deepEqual(
      terpilih.toSorted(),
      [31, 32, 33, 34, 35, 36, 37, 38, 39].map((h) => cadangan(h).key).toSorted(),
    );
  });

  test('format lama tanpa gzip ikut dihapus', () => {
    const lama = cadangan(60, { akhiran: '.db.enc' });
    assert.deepEqual(pilihKedaluwarsa([...harian(10), lama], { sekarang: SEKARANG }), [lama.key]);
  });

  test('tujuh terbaru tetap ada walau cadangan harian sudah lama macet', () => {
    const semua = harian(20, 90);
    const terpilih = pilihKedaluwarsa(semua, { sekarang: SEKARANG });
    assert.equal(semua.length - terpilih.length, MINIMAL_DISIMPAN);
    for (const o of semua.slice(0, MINIMAL_DISIMPAN)) assert.ok(!terpilih.includes(o.key));
  });

  test('berkas lain di bucket tidak pernah dipilih', () => {
    const lama = new Date(SEKARANG - 200 * HARI).toISOString();
    const lain = [
      'spotlight/proyek.webp', 'avatar/abc.webp', 'config/backend-url.json', 'backups/',
      'backups/catatan.txt', 'backups/tokens-20260101040000.db.gz.enc.bak',
      'backups/sub/tokens-20260101040000.db.gz.enc', 'backups-lain/tokens-20260101040000.db.gz.enc',
      'tokens-20260101040000.db.gz.enc',
    ].map((key) => ({ key, last_modified: lama }));
    assert.deepEqual(pilihKedaluwarsa([...harian(10), ...lain], { sekarang: SEKARANG }), []);
  });

  test('nama lama yang baru diunggah, atau waktunya tidak terbaca, dibiarkan', () => {
    const baru = { ...cadangan(100), last_modified: new Date(SEKARANG).toISOString() };
    const rusak = { ...cadangan(101), last_modified: undefined };
    assert.deepEqual(pilihKedaluwarsa([...harian(10), baru, rusak], { sekarang: SEKARANG }), []);
  });
});

describe('menghapus lewat API R2', () => {
  const NAMA = ['CLOUDFLARE_API_TOKEN', 'CF_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'R2_BACKUP_BUCKET', 'R2_BACKUP_PREFIX'];
  let semula;
  beforeEach(() => {
    semula = Object.fromEntries(NAMA.map((n) => [n, process.env[n]]));
    for (const n of NAMA) delete process.env[n];
    process.env.CLOUDFLARE_API_TOKEN = 'uji';
    process.env.CLOUDFLARE_ACCOUNT_ID = 'akun';
  });
  afterEach(() => {
    for (const n of NAMA) {
      if (semula[n] === undefined) delete process.env[n];
      else process.env[n] = semula[n];
    }
  });

  /** R2 tiruan: daftar dibagi per halaman, DELETE sungguh mengurangi isinya. */
  function r2(objek, { perHalaman = 1000, statusHapus = () => 200, statusDaftar = 200 } = {}) {
    const isi = new Map(objek.map((o) => [o.key, o]));
    const ambil = async (url, opsi = {}) => {
      const u = new URL(url);
      if (opsi.method === 'DELETE') {
        const key = decodeURIComponent(u.pathname.split('/objects/')[1]);
        const status = statusHapus(key);
        if (status === 200) isi.delete(key);
        return new Response('{}', { status });
      }
      const mulai = Number(u.searchParams.get('cursor') ?? 0);
      const cocok = objek.filter((o) => o.key.startsWith(u.searchParams.get('prefix')));
      const akhir = mulai + perHalaman;
      return Response.json({
        success: statusDaftar === 200,
        result: cocok.slice(mulai, akhir),
        result_info: { is_truncated: akhir < cocok.length, cursor: String(akhir) },
      }, { status: statusDaftar });
    };
    return { ambil, isi };
  }

  test('semua halaman dibaca, yang lama hilang, sisanya utuh', async () => {
    const galeri = { key: 'spotlight/a.webp', last_modified: '2026-01-01T00:00:00Z' };
    const { ambil, isi } = r2([...harian(72), galeri], { perHalaman: 10 });
    const h = await bersihkanCadanganR2({
      hapus: true, wajibAda: cadangan(0).key, sekarang: SEKARANG, ambil,
    });
    assert.equal(h.total, 72);
    assert.equal(h.terhapus.length, 41);
    assert.deepEqual([...isi.keys()], [...harian(31), galeri].map((o) => o.key));
  });

  test('tanpa izin menghapus, hanya melaporkan', async () => {
    const { ambil, isi } = r2(harian(40));
    const h = await bersihkanCadanganR2({ sekarang: SEKARANG, ambil });
    assert.equal(h.kedaluwarsa.length, 9);
    assert.equal(h.terhapus.length, 0);
    assert.equal(isi.size, 40);
  });

  test('cadangan baru tidak terlihat di daftar: tidak ada yang dihapus', async () => {
    const { ambil, isi } = r2(harian(40, 1));
    await assert.rejects(
      bersihkanCadanganR2({ hapus: true, wajibAda: cadangan(0).key, sekarang: SEKARANG, ambil }),
      /tidak ada yang dihapus/,
    );
    assert.equal(isi.size, 40);
  });

  test('daftar gagal: tidak ada yang dihapus', async () => {
    const { ambil, isi } = r2(harian(40), { statusDaftar: 500 });
    await assert.rejects(bersihkanCadanganR2({ hapus: true, sekarang: SEKARANG, ambil }), /daftar R2 gagal/);
    assert.equal(isi.size, 40);
  });

  test('satu gagal dihapus: sisanya tetap jalan dan yang gagal dilaporkan', async () => {
    const macet = cadangan(35).key;
    const { ambil } = r2(harian(40), { statusHapus: (k) => (k === macet ? 500 : 200) });
    const h = await bersihkanCadanganR2({ hapus: true, sekarang: SEKARANG, ambil });
    assert.deepEqual(h.gagal, [macet]);
    assert.equal(h.terhapus.length, 8);
  });
});

/** Jalankan skrip asli dengan wrangler dan curl tiruan yang memakai folder lokal. */
describe('uji pemulihan tidak meninggalkan salinan database', () => {
  function siapkan({ rusak = false } = {}) {
    const dir = mkdtempSync(join(tmpdir(), 'uji-verify-'));
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    const db = new DatabaseSync(join(dir, 'tokens.db'));
    db.exec('CREATE TABLE tokens (id TEXT); INSERT INTO tokens VALUES (\'a\')');
    db.close();
    const kunci = randomBytes(32);
    const iv = randomBytes(12);
    const sandi = createCipheriv('aes-256-gcm', kunci, iv);
    const isi = Buffer.concat([sandi.update(gzipSync(readFileSync(join(dir, 'tokens.db')))), sandi.final()]);
    const objek = Buffer.concat([iv, sandi.getAuthTag(), isi]);
    if (rusak) objek[40] ^= 255;
    writeFileSync(join(dir, 'objek.enc'), objek);
    writeFileSync(join(bin, 'curl'), '#!/bin/sh\necho \'{"success":true,"result":[{"key":"backups/tokens-20261223040001.db.gz.enc"}]}\'\n');
    writeFileSync(join(bin, 'wrangler'), `#!/bin/sh\ncat '${join(dir, 'objek.enc')}'\n`);
    chmodSync(join(bin, 'curl'), 0o755);
    chmodSync(join(bin, 'wrangler'), 0o755);
    const hasil = spawnSync(process.execPath, [
      fileURLToPath(new URL('../scripts/restore-offsite.mjs', import.meta.url)), '--verify',
    ], {
      encoding: 'utf8',
      timeout: 30_000,
      env: {
        PATH: `${bin}:${process.env.PATH ?? ''}`, HOME: dir, TOKEN_DATA_DIR: dir,
        BACKUP_ENCRYPTION_KEY: kunci.toString('hex'), CLOUDFLARE_API_TOKEN: 'uji', CLOUDFLARE_ACCOUNT_ID: 'akun',
      },
    });
    const sisa = readdirSync(join(dir, 'backups'));
    rmSync(dir, { recursive: true, force: true });
    return { hasil, sisa };
  }

  test('berhasil: kode 0 dan folder bersih', () => {
    const { hasil, sisa } = siapkan();
    assert.equal(hasil.status, 0, hasil.stdout + hasil.stderr);
    assert.match(hasil.stdout, /RESTORE TERVERIFIKASI/);
    assert.deepEqual(sisa, []);
  });

  test('gagal: kode 1 dan folder bersih', () => {
    const { hasil, sisa } = siapkan({ rusak: true });
    assert.equal(hasil.status, 1);
    assert.match(hasil.stdout, /RESTORE GAGAL/);
    assert.deepEqual(sisa, []);
  });
});
