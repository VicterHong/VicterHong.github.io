/**
 * Bangun `_headers`: header keamanan, CSP dan cache.
 *
 * Situs memuat semuanya dari alamatnya sendiri: font, skrip, gambar dan API.
 * Satu-satunya pihak luar adalah Turnstile. Kalau halaman baru butuh sumber
 * lain, tambahkan di sini dan di backend/test/header-keamanan.test.mjs.
 */

import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DIST = join(ROOT, 'dist');

/**
 * Hash SHA-256 semua <script> inline di dist/, untuk CSP tanpa 'unsafe-inline'.
 *
 * ── KENAPA HASH, BUKAN 'unsafe-inline' ──────────────────────────────────────
 * 'unsafe-inline' mematikan proteksi XSS terpenting di CSP: skrip apa pun yang
 * berhasil disuntikkan ke HTML ikut dieksekusi. Hash membuat browser hanya
 * menjalankan blok yang isinya persis sama dengan saat build.
 *
 * ── KENAPA DIHITUNG DARI dist/, BUKAN DARI SUMBER ───────────────────────────
 * Minifier mengubah isi blok (spasi, tanda kutip). Hash dari sumber akan
 * selalu salah. Yang di-hash harus byte yang benar-benar dikirim ke browser.
 *
 * ── KENAPA SETELAH MINIFIKASI ───────────────────────────────────────────────
 * build-headers.mjs dipanggil di AKHIR build-css.mjs, setelah dist/ final.
 * Kalau dipanggil lebih awal, hash-nya basi dan SEMUA skrip inline diblokir —
 * halaman akan tampak rusak total tanpa error yang jelas.
 */
function hashSkripInline() {
  const hash = new Set();
  const berkas = [];
  const pola = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g;

  const walk = (dir) => {
    for (const nama of readdirSync(dir)) {
      const jalur = join(dir, nama);
      if (statSync(jalur).isDirectory()) walk(jalur);
      else if (nama.endsWith('.html')) berkas.push(jalur);
    }
  };
  walk(DIST);

  for (const jalur of berkas) {
    const isi = readFileSync(jalur, 'utf8');
    for (const m of isi.matchAll(pola)) {
      const attrs = m[1] || '';
      // Blok data (JSON-LD, importmap) tidak dieksekusi; CSP tidak menjaganya.
      if (/type\s*=\s*["']?(application\/(ld\+)?json|importmap)/i.test(attrs)) continue;
      const badan = m[2];
      if (!badan.trim()) continue;
      const digest = createHash('sha256').update(badan, 'utf8').digest('base64');
      hash.add(`'sha256-${digest}'`);
    }
  }
  return [...hash].sort();
}

const hashInline = hashSkripInline();
if (hashInline.length === 0) {
  console.error('✖ Tidak ada skrip inline ditemukan di dist/ — build belum jalan?');
  process.exit(1);
}


const TURNSTILE = 'https://challenges.cloudflare.com';
const csp = [
  "default-src 'self'",
  `script-src 'self' ${hashInline.join(' ')} ${TURNSTILE}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob:",
  `connect-src 'self' ${TURNSTILE}`,
  `frame-src ${TURNSTILE}`,
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  'upgrade-insecure-requests',
].join('; ');

const headers = `# ── Header keamanan & cache — DIHASILKAN OTOMATIS ───────────────────────────
#
# JANGAN sunting berkas ini langsung. Sumbernya:
#   scripts/build-headers.mjs
# Dijalankan oleh scripts/build-css.mjs setiap build.
#
# ── CATATAN: CLOUDFLARE MENYUNTIK SKRIP DI HOST PROXIED ─────────────────────
# victer.is-a.dev adalah CNAME proxied di zona is-a.dev. Zona itu menyuntikkan
# <script> inline (beacon Web Analytics + challenge-platform) SETELAH HTML
# meninggalkan Pages, jadi hash-nya tidak bisa dihitung saat build dan skrip
# itu diblokir oleh CSP di bawah.
#
# Itu disengaja: 'unsafe-inline' TIDAK ditambahkan. Di CSP3, 'unsafe-inline'
# diabaikan selama ada hash — jadi menambahkannya tidak akan menolong, hanya
# melemahkan halaman lain. Yang diblokir hanya milik Cloudflare, bukan skrip
# situs; halaman tetap berjalan (diuji: CF_GATE_CONFIG terdefinisi).
#
# Kalau nanti beacon Cloudflare ingin dihidupkan: lepas proxy (proxied:false)
# atau minta maintainer is-a.dev mematikan Web Analytics zona.

/*
  Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
  X-Frame-Options: SAMEORIGIN
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), magnetometer=(), gyroscope=(), accelerometer=()
  Cross-Origin-Opener-Policy: same-origin
  X-DNS-Prefetch-Control: on
  Content-Security-Policy: ${csp}

# ── Aset statis: selalu divalidasi ulang, JANGAN di-cache lama ───────────────
# Nama berkas TIDAK berisi hash isi (app.min.js, main.min.css) — nama yang sama
# dipakai ulang setiap deploy. Kalau di-cache setahun, pengunjung akan memakai
# JS/CSS lama sampai setahun sementara HTML-nya sudah baru: halaman rusak
# dengan cara yang sangat sulit didiagnosis.
#
# max-age=0 + must-revalidate berarti browser selalu bertanya "masih sama?".
# Dengan ETag, jawabannya sering "ya, pakai yang kamu punya" — hanya beberapa
# ratus byte per berkas, bukan unduhan ulang.
/assets/*
  Cache-Control: public, max-age=0, must-revalidate

# Huruf tidak pernah diganti dengan nama yang sama. Kalau isinya berubah, beri nama berkas baru.
/assets/fonts/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
`;

writeFileSync(join(DIST, '_headers'), headers);
writeFileSync(join(ROOT, '_headers'), headers);
console.log(`  _headers dibangun, ${hashInline.length} skrip inline`);
