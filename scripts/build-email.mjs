/**
 * Kompilasi MJML → HTML email + versi teks.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * ── KENAPA BUILD-TIME, BUKAN RUNTIME ────────────────────────────────────────
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * Server email berjalan TANPA `node_modules` (lihat ExecStart di
 * portfolio-token.service — ia menjalankan `node src/server.mjs` langsung).
 * Itu keputusan yang disengaja: layanan tetap hidup walau direktori
 * dependensi rusak atau terhapus, dan tidak ada rantai pasok pihak ketiga
 * yang bisa menghentikannya.
 *
 * Kalau `email.mjs` mengimpor `mjml` saat berjalan, server butuh node_modules
 * — dan keunggulan itu hilang. Karena itu:
 *
 *   BUILD  : MJML dikompilasi di sini → HTML ditulis ke src/email/html.mjs
 *   RUNTIME: email.mjs hanya membaca string HTML yang sudah jadi
 *
 * Hasil kompilasi DI-COMMIT, jadi server yang baru di-deploy langsung punya
 * HTML tanpa perlu menjalankan build.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * ── VARIABEL {{...}} ────────────────────────────────────────────────────────
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * Placeholder seperti `{{nama}}` DIBIARKAN APA ADANYA di HTML hasil kompilasi.
 * Penggantian nilai terjadi saat email dikirim (lihat isiVariabel() di
 * src/email/variabel.mjs).
 *
 * Kenapa tidak diganti di sini: satu template dipakai untuk semua penerima,
 * dengan nilai berbeda-beda (nama, kode, tautan). Mengganti di build berarti
 * butuh file terkompilasi per kombinasi nilai — mustahil.
 *
 * Versi teks disusun blok demi blok di sumbernya, bersama MJML-nya. Build gagal
 * kalau ada tag MJML yang tidak terkompilasi, variabel yang tidak terdaftar,
 * atau data yang hanya muncul di salah satu versi.
 *
 * Jalankan: node scripts/build-email.mjs
 */

import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

const SUMBER = join(ROOT, 'email-src', 'templates.mjml.mjs');
const KELUARAN = join(ROOT, 'backend', 'src', 'email', 'html.mjs');

// ── 1. Muat sumber MJML ───────────────────────────────────────────────────────

if (!existsSync(SUMBER)) {
  console.error(`❌ Sumber MJML tidak ditemukan: ${SUMBER}`);
  process.exit(1);
}

const { TEMPLATE } = await import(SUMBER);

// ── 2. Siapkan compiler MJML ──────────────────────────────────────────────────
//
// `mjml` diimpor dari node_modules root (devDependency). Kalau tidak ada,
// pesannya harus jelas — bukan stack trace "Cannot find module".

let mjml2html;
try {
  ({ default: mjml2html } = await import('mjml'));
} catch {
  console.error('');
  console.error('  ❌ Paket `mjml` tidak terpasang.');
  console.error('');
  console.error('  Pasang dengan:');
  console.error('    cd ' + ROOT);
  console.error('    npm install --save-dev mjml');
  console.error('');
  console.error('  MJML hanya dibutuhkan untuk BUILD. Server tidak memakainya.');
  console.error('');
  process.exit(1);
}

// ── 3. Pemeriksaan hasil ──────────────────────────────────────────────────────

/** Diisi templates.mjs untuk setiap email, jadi tidak perlu ada di variabelWajib. */
const BAWAAN = new Set(['judul', 'sapaan', 'situs']);
const placeholder = (teks) => [...teks.matchAll(/\{\{([a-z_]+)\}\}/g)].map((m) => m[1]);

/** Masalah yang hanya terlihat setelah email sampai ke penerima. */
function periksa(def, { html, subjek, teks }) {
  const masalah = [];
  const mentah = html.match(/<mj-[a-z]+/g);
  if (mentah) masalah.push(`tag tidak terkompilasi: ${[...new Set(mentah)].join(', ')}`);

  const dikenal = new Set([...BAWAAN, ...def.variabelWajib]);
  const asing = [...new Set(placeholder(html + subjek + teks))].filter((v) => !dikenal.has(v));
  if (asing.length) masalah.push(`variabel tidak terdaftar: ${asing.join(', ')}`);

  // Pembaca versi teks harus menerima data dan tautan yang sama. Alamat gambar
  // dan font tidak dihitung.
  const terlihat = html.replace(/<head[\s\S]*?<\/head>/i, '').replace(/ (?:src|style)="[^"]*"/g, '');
  const hilang = [...new Set(placeholder(terlihat))].filter((v) => v !== 'situs' && v !== 'sampul' && !placeholder(teks).includes(v));
  if (hilang.length) masalah.push(`tidak ada di versi teks: ${hilang.join(', ')}`);
  const tautan = [...terlihat.matchAll(/ href="(?:mailto:)?([^"]+)"/g)].map((m) => m[1]).filter((v) => !teks.includes(v));
  if (tautan.length) masalah.push(`tautan tidak ada di versi teks: ${[...new Set(tautan)].join(', ')}`);
  if (/<[a-z!/]/i.test(teks)) masalah.push('versi teks masih memuat tag HTML');
  return masalah;
}

// ── 4. Kompilasi setiap template ──────────────────────────────────────────────

const hasil = {};
let gagal = 0;

console.log('');
console.log('  ══ KOMPILASI MJML → HTML ══');
console.log('');

for (const [nama, def] of Object.entries(TEMPLATE)) {
  const mjml = def.mjml();

  let html;
  try {
    // ── KENAPA `await` WAJIB DI SINI ────────────────────────────────────────
    // MJML 5.4.1 mendefinisikan `mjml2html` sebagai fungsi ASYNC:
    //
    //     async function mjml2html(input, options = {}) { ... }
    //     module.exports = exports.default;   // ← CommonJS, tanpa .default
    //
    // Tanpa `await`, yang diterima adalah Promise — dan `promise.html`
    // bernilai `undefined`. Pemeriksaan panjang di bawah lalu melempar
    // "HTML terlalu pendek", sehingga pesan errornya menyesatkan: seolah
    // template-nya salah, padahal cuma lupa menunggu hasilnya.
    //
    // Versi MJML lama mengembalikan objek langsung; versi 5.x mengembalikan
    // Promise. Perbedaan ini tidak terlihat dari dokumentasi.
    const keluaran = await mjml2html(mjml, {
      // ── KENAPA validationLevel 'strict' ────────────────────────────────────
      // Tingkat longgar membiarkan tag yang salah dan menghasilkan HTML yang
      // rusak secara diam-diam. Lebih baik build gagal di sini — saat
      // pengembang melihatnya — daripada email rusak sampai ke pengguna.
      validationLevel: 'strict',
      minify: false,   // HTML terbaca lebih berguna daripada hemat beberapa byte
    });

    html = keluaran.html;

    if (!html || html.length < 500) {
      throw new Error(
        `HTML hasil kompilasi terlalu pendek (${html?.length ?? 0} char). ` +
        `Error MJML: ${JSON.stringify(keluaran.errors ?? [])}`
      );
    }
  } catch (e) {
    console.error(`  ❌ ${nama}: ${String(e.message).split('\n')[0].slice(0, 160)}`);
    gagal += 1;
    continue;
  }

  const jadi = { subjek: def.subjek, html, teks: def.teks(), variabel: def.variabelWajib };
  const masalah = periksa(def, jadi);
  if (masalah.length) {
    console.error(`  ❌ ${nama}: ${masalah.join('; ')}`);
    gagal += 1;
    continue;
  }
  hasil[nama] = jadi;

  const kb = Math.round(html.length / 1024);
  console.log(`  ✅ ${nama.padEnd(22)} ${String(kb).padStart(4)} KB html · ${String(jadi.teks.length).padStart(4)} char teks`);
}

console.log('');

if (gagal > 0) {
  console.error(`  ❌ ${gagal} template gagal dikompilasi — berkas TIDAK ditulis.`);
  console.error('');
  process.exit(1);
}

// ── 5. Tulis hasil ────────────────────────────────────────────────────────────

mkdirSync(dirname(KELUARAN), { recursive: true });

const isiBerkas = `/**
 * HTML email hasil kompilasi MJML — JANGAN EDIT BERKAS INI.
 *
 * ══════════════════════════════════════════════════════════════════════════════
 * ── BERKAS HASIL BUILD ──────────────────────────────────────────────────────
 * ══════════════════════════════════════════════════════════════════════════════
 *
 * Isi berkas ini dihasilkan oleh:
 *
 *     node scripts/build-email.mjs
 *
 * dari sumber: email-src/templates.mjml.mjs
 *
 * Perubahan di sini akan HILANG saat build berikutnya. Edit sumbernya, lalu
 * jalankan build ulang.
 *
 * ── KENAPA HASILNYA DI-COMMIT ───────────────────────────────────────────────
 * Server email berjalan tanpa node_modules (lihat ExecStart di
 * portfolio-token.service). Dengan hasil kompilasi di-commit, deploy baru
 * langsung punya HTML tanpa perlu menjalankan build — dan server tetap tidak
 * butuh MJML saat berjalan.
 *
 * ── PLACEHOLDER {{...}} SENGAJA DIBIARKAN ───────────────────────────────────
 * Penggantian nilai terjadi saat email dikirim (src/email/variabel.mjs).
 * Satu template melayani semua penerima; mengganti di build berarti butuh
 * file terkompilasi per kombinasi nilai.
 */

export const HTML_EMAIL = ${JSON.stringify(hasil, null, 2)};
`;

writeFileSync(KELUARAN, isiBerkas, 'utf8');

const totalKb = Math.round(isiBerkas.length / 1024);
console.log(`  ✅ Ditulis: backend/src/email/html.mjs (${totalKb} KB, ${Object.keys(hasil).length} template)`);
console.log('');
console.log('  Langkah berikutnya:');
console.log('    node --test backend/test/          # pastikan tidak ada yang rusak');
console.log('    git add backend/src/email/html.mjs && git commit');
console.log('');
