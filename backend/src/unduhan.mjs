/**
 * PDF terkunci untuk pemegang token.
 *
 * Token Tracklist membuka PDF arsitektur dan alur. Token Master dan Studio juga
 * membuka PDF seluruh kode sumber. Sandinya hanya keluar lewat sesi yang dibuka
 * dengan token proyek; masuk ke akun saja tidak cukup, apa pun paketnya.
 *
 * Sandi dihitung dari id token, proyek dan jenis PDF-nya, jadi tidak disimpan di
 * database dan tetap sama kalau PDF-nya diunduh ulang dengan token yang sama.
 */
import { createHmac } from 'node:crypto';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { recordEvent } from './audit.mjs';
import { config } from './config.mjs';
import { loadLockedContent } from './content.mjs';
import { enforceAbuseRules, revokeMessage } from './guard.mjs';
import { clientIp, safe, sendJson } from './http-util.mjs';
import { uangKembaliSampai } from './langganan-aktivasi.mjs';
import { kodeProyek, laporanProyek } from './laporan.mjs';
import { proyekRilis } from './projects.mjs';
import { checkRateLimit } from './rate-limit.mjs';
import { cariPengguna } from './users.mjs';

/** Yang dibuka setiap jenis token, dari isi terlengkap. */
export const PDF_TOKEN = { standard: ['arsitektur'], professional: ['kode', 'arsitektur'], enterprise: ['kode', 'arsitektur'] };

// Token yang memang dibuat untuk membuka proyek. Token masuk akun tidak termasuk.
const ASAL_TOKEN = new Set(['klien', 'admin', 'cli', 'midtrans']);
const HURUF = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const JUDUL = { kode: 'Seluruh kode sumber', arsitektur: 'Arsitektur dan alur sistem' };

/** Lima kelompok empat huruf, sekitar 99 bit. */
export function sandiPdf(tokenId, slug, jenis) {
  const acak = createHmac('sha256', config.secret).update(`pdf:${tokenId}:${slug}:${jenis}`).digest();
  return Array.from({ length: 5 }, (_, i) => Array.from(acak.subarray(i * 4, i * 4 + 4), (b) => HURUF[b % HURUF.length]).join('')).join('-');
}

const namaBerkas = (slug, jenis, versi) => `vivastic-${slug}-${jenis}-${versi}.pdf`;

function daftarPdf(token, slug) {
  const kode = kodeProyek(slug);
  if (!kode) return [];
  const isi = {
    kode: `${kode.berkas.length} berkas, ${kode.berkas.reduce((n, b) => n + b.baris, 0).toLocaleString('id-ID')} baris, versi ${kode.versi}`,
    arsitektur: 'Hasil uji, alur, catatan arsitektur, daftar berkas dan README',
  };
  return PDF_TOKEN[token.tier].map((jenis) => ({
    jenis, judul: JUDUL[jenis], ket: isi[jenis], sandi: sandiPdf(token.id, slug, jenis), berkas: namaBerkas(slug, jenis, kode.versi),
  }));
}

const sampul = new Map();
/** Sampul proyek sebagai JPEG. PDF tetap jadi tanpa gambar kalau sampulnya tidak ada. */
async function gambarSampul(slug) {
  if (!sampul.has(slug)) {
    const { default: sharp } = await import('sharp');
    sampul.set(slug, await sharp(join(import.meta.dirname, `../../assets/img/sleeve-${slug}.webp`)).resize(700).flatten({ background: '#f7f5ee' }).jpeg({ quality: 86 }).toBuffer().catch(() => null));
  }
  return sampul.get(slug);
}

export const jalankan = (data) => new Promise((resolve, reject) => {
  const pekerja = new Worker(new URL('./pdf-pekerja.mjs', import.meta.url), { workerData: data, resourceLimits: { maxOldGenerationSizeMb: 384 } });
  const batas = setTimeout(() => { reject(new Error('PDF tidak selesai dalam 30 detik')); pekerja.terminate(); }, 30_000);
  pekerja.once('message', (isi) => resolve(Buffer.from(isi)));
  pekerja.once('error', reject);
  pekerja.once('exit', (kode) => { clearTimeout(batas); reject(new Error(`Penyusun PDF berhenti (${kode})`)); });
});

const PALING_ANTRE = 6;
let antre = 0;
let giliran = Promise.resolve();
/** Satu PDF disusun pada satu waktu. Null kalau antreannya penuh. */
export async function bergiliran(kerja) {
  if (antre >= PALING_ANTRE) return null;
  antre += 1;
  const hasil = giliran.then(kerja);
  giliran = hasil.catch(() => {});
  try { return await hasil; } finally { antre -= 1; }
}

/** `sesiToken(req, slug)` memeriksa cookie sesi proyek, cakupan token dan pemiliknya. */
export function ruteUnduhan({ sesiToken }) {
  /** Token yang boleh mengunduh, atau null setelah jawabannya dikirim. */
  function periksa(req, res, slug) {
    const tolak = (status, error, message) => { sendJson(res, status, { ok: false, error, message }); return null; };
    if (!proyekRilis().some((p) => p.slug === slug)) return tolak(404, 'pdf_tidak_ada', 'PDF proyek ini belum tersedia.');
    const { tokenRow, error } = sesiToken(req, slug);
    if (error) { sendJson(res, error.status, error.body); return null; }
    if (!ASAL_TOKEN.has(tokenRow.issued_by) || !Object.hasOwn(PDF_TOKEN, tokenRow.tier)
      || cariPengguna(tokenRow.issued_to)?.token_id === tokenRow.id) {
      return tolak(403, 'perlu_token', 'Masukkan token akses untuk membuka PDF ini.');
    }
    return tokenRow;
  }

  return [
    {
      method: 'GET',
      pattern: '/api/project/:slug/unduhan',
      handler: safe(async (req, res, { slug }) => {
        const token = periksa(req, res, slug);
        if (!token) return;
        const kodeTerbuka = PDF_TOKEN[token.tier].includes('kode');
        // Mengunduh kodenya mengakhiri jaminan uang kembali. Tanggalnya dikirim supaya tertulis sebelum tombolnya ditekan.
        const jaminanSampai = kodeTerbuka && ['klien', 'midtrans'].includes(token.issued_by) ? uangKembaliSampai(token.issued_to) : null;
        sendJson(res, 200, { ok: true, pdf: daftarPdf(token, slug), kodeTerbuka, jaminanSampai });
      }),
    },
    {
      method: 'GET',
      pattern: '/api/project/:slug/unduhan/:jenis',
      handler: safe(async (req, res, { slug, jenis }) => {
        const token = periksa(req, res, slug);
        if (!token) return;
        if (!PDF_TOKEN[token.tier].includes(jenis)) {
          return sendJson(res, 403, { ok: false, error: 'perlu-master', message: 'PDF kode sumber terbuka dengan token Master Plan atau Studio Plan.' });
        }
        const pdf = daftarPdf(token, slug).find((p) => p.jenis === jenis);
        if (!pdf) return sendJson(res, 404, { ok: false, error: 'pdf_tidak_ada', message: 'PDF proyek ini belum tersedia.' });
        const jejak = { projectSlug: slug, ip: clientIp(req), userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300) };
        const dicabut = enforceAbuseRules(token, jejak);
        if (dicabut.revoked) return sendJson(res, 403, { ok: false, error: dicabut.reason, message: revokeMessage(dicabut.reason) });
        if (!checkRateLimit(`pdf:${token.id}`, { limit: 10, windowMs: 3_600_000 }).allowed) {
          return sendJson(res, 429, { ok: false, error: 'terlalu_sering', message: 'Sudah 10 kali diunduh dalam satu jam. Coba lagi nanti.' });
        }
        const gambar = await gambarSampul(slug);
        const isi = await bergiliran(() => jalankan({
          jenis, sandi: pdf.sandi, sampul: gambar, nomor: token.id, dibuat: Date.now(),
          nama: proyekRilis().find((p) => p.slug === slug).name,
          penerima: token.issued_to || token.company || 'Pemegang token',
          laporan: laporanProyek(slug), arsitektur: loadLockedContent(slug)?.sections, kode: kodeProyek(slug),
        }));
        if (!isi) return sendJson(res, 503, { ok: false, error: 'antrean_penuh', message: 'Banyak PDF sedang disiapkan. Coba lagi sebentar lagi.' });
        recordEvent({ tokenId: token.id, action: `pdf_${jenis}`, outcome: 'ok', ...jejak });
        res.writeHead(200, {
          'content-type': 'application/pdf', 'content-length': isi.length, 'cache-control': 'private, no-store',
          'content-disposition': `attachment; filename="${pdf.berkas}"`, 'x-content-type-options': 'nosniff',
        });
        res.end(isi);
      }),
    },
  ];
}
