#!/usr/bin/env node
/**
 * Build CSS: minifikasi semua berkas ke dist/, lalu tulis ulang rujukan
 * di HTML ke versi terminifikasi.
 *
 * ── KENAPA SKRIP, BUKAN EDIT LANGSUNG ───────────────────────────────────────
 *
 * Sumber di assets/css/*.css TETAP tidak terminifikasi — itu yang dibaca dan
 * diedit manusia. Minifikasi terjadi saat build, hasilnya ke dist/.
 * Kalau sumbernya yang diminifikasi, setiap perubahan berikutnya jadi mimpi
 * buruk: tidak ada komentar, tidak ada baris baru, sulit ditinjau.
 *
 * ── CARA KERJA ──────────────────────────────────────────────────────────────
 *
 *   1. Baca setiap assets/css/*.css
 *   2. Minifikasi dengan esbuild
 *   3. Tulis ke dist/assets/css/<nama>.min.css
 *   4. Untuk setiap HTML: ganti rujukan .css → .min.css
 *   5. Tulis HTML hasil ke dist/
 *
 * Deploy dari dist/, bukan dari root. Sumber tetap bersih di git.
 *
 * Jalankan: node scripts/build-css.mjs
 */
import { cpSync, readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync, statSync, copyFileSync } from 'node:fs';
import { resolve, dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { transformSync } from 'esbuild';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DIST = join(ROOT, 'dist');

// ── 1. Bersihkan dist ────────────────────────────────────────────────────────
if (existsSync(DIST)) rmSync(DIST, { recursive: true, force: true });
mkdirSync(join(DIST, 'assets', 'css'), { recursive: true });

// ── 1b. Bangun halaman React /akses/ SEBELUM penyalinan ─────────────────────
// Sumbernya .tsx, hasilnya akses/assets/app.js + app.css. Harus jalan lebih
// dulu supaya berkas hasil build sudah ada saat penyalinan berlangsung.
execFileSync(process.execPath, [join(ROOT, 'scripts', 'build-akses.mjs')], { stdio: 'inherit' });
execFileSync(process.execPath, [join(ROOT, 'scripts', 'build-studio.mjs')], { stdio: 'inherit' });
cpSync(join(ROOT, 'studio/assets'), join(DIST, 'studio/assets'), { recursive: true });

// Folder projects/ ada hanya di server. CI tidak memilikinya dan wajib
// mempertahankan katalog generated yang sudah di-commit, bukan mengosongkannya.
if (existsSync(join(ROOT, 'projects'))) {
  execFileSync(process.execPath, [join(ROOT, 'scripts', 'publish-projects.mjs')], { stdio: 'inherit' });
}

// Generate release notes before copying public files, including on a shallow checkout.
for (const generator of ['generate-changelog.mjs', 'generate-blog.mjs', 'generate-discovery.mjs']) {
  execFileSync(process.execPath, [join(ROOT, 'scripts', generator)], { stdio: 'inherit' });
}

// ── 2. Minifikasi setiap CSS ─────────────────────────────────────────────────
const cssDir = join(ROOT, 'assets', 'css');
const files = readdirSync(cssDir).filter((f) => f.endsWith('.css'));

let totalAsli = 0, totalMin = 0;
const peta = new Map();   // 'assets/css/main.css' → 'assets/css/main.min.css'

for (const f of files) {
  const src = join(cssDir, f);
  const isi = readFileSync(src);
  totalAsli += isi.length;

  let hasil;
  try {
    hasil = Buffer.from(transformSync(isi, { minify: true, loader: 'css', sourcefile: src }).code);
  } catch (e) {
    // Gagal minifikasi → pakai berkas asli. Situs tetap jalan.
    console.error(`  ⚠ gagal minifikasi ${f}, memakai asli`);
    hasil = isi;
  }

  const nama = f.replace(/\.css$/, '.min.css');
  writeFileSync(join(DIST, 'assets', 'css', nama), hasil);
  totalMin += hasil.length;
  peta.set(`assets/css/${f}`, `assets/css/${nama}`);
}

console.log(`  CSS: ${files.length} berkas · ${totalAsli} → ${totalMin} byte ` +
  `(hemat ${100 - Math.round((totalMin / totalAsli) * 100)}%)`);

// ── 3. Salin SEMUA berkas kecuali CSS, JS, dan HTML ─────────────────────────
// Pendekatan daftar-putih: apa pun yang bukan .css/.js/.html disalin apa adanya.
// Ini lebih aman daripada daftar-hitam — berkas baru otomatis ikut.
const LEWATI_DIR = new Set(['node_modules', '.git', '.github', '.wrangler', 'dist',
  'backend', 'workers', 'scripts', 'design', 'tests', 'docs', '.hermes']);

// ── BERKAS YANG TIDAK BOLEH IKUT DEPLOY ─────────────────────────────────────
const LEWATI_BERKAS = new Set([
  'demo-how-it-works.html',
  'demo-animasi-blackray.html',
  'demo-anthropic.html',
  // Alamat tunnel hanya untuk Worker. Peramban tidak pernah membacanya.
  'backend-url.json',
]);

/** Direktori sumber yang tidak boleh disalin: isinya dibangun, bukan dikirim. */
const LEWATI_SUMBER = new Set([
  'akses/app', 'studio', 'projects', 'domains', 'assets-original', 'design-system', 'email-src', 'functions',
]);

/**
 * Isi akar repo yang diabaikan Git: hasil alat lokal, catatan, unggahan mentah.
 * Tidak satu pun bagian dari situs, dan namanya berbeda di setiap mesin.
 */
const DIABAIKAN = new Set(execFileSync('git', ['ls-files', '-oi', '--exclude-standard', '--directory'], { cwd: ROOT, encoding: 'utf8' })
  .split('\n').map((jalur) => jalur.replace(/\/$/, '')).filter((jalur) => jalur && !jalur.includes('/')));

function salin(dir, rel = '') {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!rel && DIABAIKAN.has(entry.name)) continue;
    if (entry.name.startsWith('.') && entry.name !== '.well-known') continue;
    if (LEWATI_DIR.has(entry.name)) continue;
    if (LEWATI_SUMBER.has(rel ? `${rel}/${entry.name}` : entry.name)) continue;
    const full = join(dir, entry.name);
    const relPath = rel ? `${rel}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      mkdirSync(join(DIST, relPath), { recursive: true });
      salin(full, relPath);
      continue;
    }
    // CSS ditangani di langkah 2, JS di langkah 2b, HTML di langkah 4
    if (entry.name.endsWith('.css') || entry.name.endsWith('.html')) continue;
    if (entry.name.endsWith('.js')) continue;
    // ── SUMBER TYPESCRIPT TIDAK PERNAH IKUT DEPLOY ─────────────────────────
    // `akses/app/` adalah sumber React (.tsx/.ts). Yang dikirim ke browser
    // hanya hasil build di `akses/assets/`. Tanpa aturan ini, source lengkap
    // ikut ter-deploy dan bisa diunduh siapa pun dari /akses/app/App.tsx.
    if (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) continue;
    // Alat pengembang — jangan ikut deploy
    if (LEWATI_BERKAS.has(entry.name)) continue;
    if (!rel && /\.(?:md|mjs|sh)$/i.test(entry.name)) continue;
    // Berkas yang tidak perlu ikut deploy
    if (/^(package|package-lock|yarn|tsconfig|wrangler|eslint|prettier|commitlint|greptile)/.test(entry.name)) continue;
    // ── BERKAS KONFIGURASI ALAT BUILD ─────────────────────────────────────
    // `.ts` di akar proyek adalah konfigurasi alat build, bukan aset situs.
    // Yang benar-benar dipakai browser ada di workers/ dan assets/, dan
    // keduanya sudah ditangani terpisah.
    //
    // Daftar-hitam ini sengaja SEMPIT (hanya di akar, hanya .ts) supaya tidak
    // ikut membuang aset sah di subfolder.
    if (!rel && entry.name.endsWith('.ts')) continue;

    mkdirSync(join(DIST, dirname(relPath)), { recursive: true });
    // JSON di repo ditulis berbaris supaya enak dibaca di diff. Yang terbit cukup isinya.
    writeFileSync(join(DIST, relPath), entry.name.endsWith('.json') ? JSON.stringify(JSON.parse(readFileSync(full, 'utf8'))) : readFileSync(full));
  }
}
salin(ROOT);

// ── 3b. Minifikasi JS ───────────────────────────────────────────────────────
//
// ── KENAPA JS IKUT DIMINIFIKASI, PADAHAL DULU TIDAK ─────────────────────────
// CSS sudah diminifikasi sejak awal; JS hanya DISALIN apa adanya. Akibatnya
// 36% dari berkas JS yang dikirim ke browser adalah komentar — termasuk
// penjelasan panjang yang ditulis untuk PEMBACA KODE, bukan untuk pengunjung.
// Yang diukur: auth.js 93 KB → 24 KB, keamanan.js 64 KB → 23 KB.
//
// ── KENAPA ESBUILD, BUKAN TERSER ATAU YANG LAIN ─────────────────────────────
// esbuild sudah dipakai untuk CSS di langkah 2 — tidak menambah dependensi
// baru. Ia juga TIDAK mengubah nama variabel di dalam fungsi dengan cara yang
// merusak (mangle hanya lokal), jadi kode yang mengandalkan `document`
// querySelector dan nama properti tetap bekerja.
//
// ── YANG TIDAK DILAKUKAN: BUNDLING ──────────────────────────────────────────
// Berkas TIDAK digabung. Setiap halaman memuat hanya skrip yang dibutuhkannya,
// dan menggabungkan semuanya akan memaksa setiap halaman mengunduh kode
// halaman lain. Yang dilakukan hanya minifikasi per-berkas.
const jsDir = join(ROOT, 'assets', 'js');
const jsFiles = [];
(function kumpulkan(dir) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name);
    if (e.isDirectory()) kumpulkan(full);
    else if (e.name.endsWith('.js')) jsFiles.push(full);
  }
})(jsDir);

let totalJsAsli = 0, totalJsMin = 0;
const petaJs = new Map();   // 'assets/js/x.js' → 'assets/js/x.min.js'

// ── KENAPA PATH IMPORT DI DALAM JS JUGA DITULIS ULANG ───────────────────────
// 36 import antar-berkas memakai path relatif (`from './astra.js'`). Setelah
// minifikasi, berkasnya bernama `astra.min.js` — jadi import lama menunjuk
// berkas yang TIDAK ADA, dan seluruh halaman mati dengan 404 di konsol.
//
// Yang diperbaiki bukan hanya HTML (yang memuat skrip tingkat atas), tapi juga
// rujukan DI DALAM JS. Keduanya harus konsisten, kalau tidak modulnya putus.
function tulisUlangImportJs(isi) {
  let hasil = isi;
  for (const [asli, min] of petaJs) {
    // Ambil nama berkas saja — import memakai path relatif ('./astra.js'),
    // bukan path dari root ('assets/js/astra.js').
    const namaAsli = asli.split('/').pop();
    const namaMin = min.split('/').pop();

    // ── KENAPA PAKAI REGEX, BUKAN .split().join() ──────────────────────────
    // `split('./app.js')` juga cocok di dalam `./nav-app.js` — dan hasilnya
    // `./nav-app.min.js` yang TIDAK ADA. Pencocokan harus pada batas path:
    // karakter sebelum nama berkas adalah `/` atau awal string.
    //
    // `(^|[/'"])` menangkap batasnya, `(?=[/'"])` memastikan nama berkasnya
    // berakhir tepat di sana (bukan lanjutan seperti `app.js.map`).
    const re = new RegExp(`(^|[/'"])${namaAsli.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}(?=[/'"])`, 'g');
    hasil = hasil.replace(re, `$1${namaMin}`);
  }
  return hasil;
}

// Minifikasi berjalan dalam dua tahap: pertama semua berkas diminifikasi,
// lalu SEMUA hasilnya ditulis ulang importnya. Satu lintasan tidak cukup —
// saat memproses app.js, peta belum memuat berkas yang belum diproses.
const hasilJs = [];
for (const src of jsFiles) {
  const relative = src.slice(jsDir.length + 1).replace(/\\/g, '/');
  const isi = readFileSync(src);
  totalJsAsli += isi.length;

  let hasil;
  try {
    hasil = Buffer.from(transformSync(isi, { minify: true, loader: 'js', sourcefile: src }).code);
  } catch {
    // Gagal minifikasi → pakai berkas asli. Situs tetap jalan; yang hilang
    // hanya penghematan. Lebih baik daripada deploy gagal karena satu berkas.
    console.error(`  ⚠ gagal minifikasi ${src}, memakai asli`);
    hasil = isi;
  }

  const relAsli = 'assets/js/' + src.slice(jsDir.length + 1).replace(/\\/g, '/');
  const relMin = relAsli.replace(/\.js$/, '.min.js');
  petaJs.set(relAsli, relMin);
  hasilJs.push({ relMin, hasil });
}

// Lintasan kedua: tulis ulang import, lalu tulis berkasnya.
for (const { relMin, hasil } of hasilJs) {
  // Skrip juga bisa memuat gaya sendiri, misalnya nav-akun.js.
  let akhir = tulisUlangImportJs(hasil.toString('utf8'));
  for (const [asli, min] of peta) akhir = akhir.replaceAll(asli, min);
  const tujuan = join(DIST, relMin);
  mkdirSync(dirname(tujuan), { recursive: true });
  writeFileSync(tujuan, akhir);
  totalJsMin += Buffer.byteLength(akhir);
}

console.log(`  JS : ${jsFiles.length} berkas · ${totalJsAsli} → ${totalJsMin} byte ` +
  `(hemat ${100 - Math.round((totalJsMin / totalJsAsli) * 100)}%)`);

// ── 4. Tulis ulang HTML: .css → .min.css, .js → .min.js ─────────────────────
//
// ── KENAPA preview-email.html DIKECUALIKAN ──────────────────────────────────
// Berkas itu adalah alat pengembang: berisi SEMUA template email dengan data
// contoh, dan sengaja memuat komentar bersyarat Outlook (`<!--[if mso]>`).
// Minifier HTML menganggap komentar bersyarat itu "tidak seimbang" dan
// membatalkan build.
//
// Selain itu, isinya tidak boleh publik — bentuk email internal cukup untuk
// dilihat pengembang, tidak untuk pengunjung situs.
const htmlFiles = readdirSync(ROOT)
  .filter((f) => f.endsWith('.html'))
  .filter((f) => !LEWATI_BERKAS.has(f) && !DIABAIKAN.has(f));
let nHtml = 0;

function prosesHtml(isi) {
  // Ganti setiap rujukan ke berkas CSS/JS yang ada di peta.
  // Hanya yang benar-benar ada di peta — CDN dan berkas luar tidak disentuh.
  //
  // ── URUTAN PENTING: JS SEBELUM CSS ────────────────────────────────────────
  // Peta JS memuat 'assets/js/x.js' → 'assets/js/x.min.js'. Peta CSS memuat
  // 'assets/css/y.css' → 'assets/css/y.min.css'. Keduanya tidak tumpang
  // tindih, jadi urutannya tidak masalah untuk hasil — tapi JS didahulukan
  // supaya berkas .min.js yang BARU dibuat tidak ikut diproses ulang.
  let hasil = isi;
  for (const [asli, min] of petaJs) {
    hasil = hasil.split(asli).join(min);
  }
  for (const [asli, min] of peta) {
    hasil = hasil.split(asli).join(min);
  }
  return minifyHtml(hasil);
}

/**
 * Minifikasi HTML untuk berkas yang DIKIRIM ke pengunjung.
 *
 * ── KENAPA INI ADA ──────────────────────────────────────────────────────────
 * Berkas sumber di root TIDAK diminifikasi — itu yang dibaca manusia, dan
 * komentarnya menjelaskan keputusan desain. Yang diminifikasi hanya salinan
 * di dist/, yaitu yang benar-benar diunduh browser.
 *
 * Ini menghemat ~25%: 54 KB → 40 KB. Tanpa ini, halaman baru (masuk.html)
 * mendorong total melewati anggaran 90 KB dan preflight menolak deploy.
 *
 * ── YANG DILINDUNGI ─────────────────────────────────────────────────────────
 * Isi <pre>, <textarea>, <script>, dan <style> TIDAK disentuh. Spasi di
 * dalamnya bermakna: mengubahnya bisa merusak kode atau mengubah tampilan
 * teks yang sengaja diformat. Blok itu ditukar dengan penanda sementara,
 * lalu dikembalikan utuh setelah minifikasi selesai.
 *
 * Komentar kondisional IE (`<!--[if ...]>`) juga dibiarkan — beberapa
 * proxy lama masih membacanya, dan menghapusnya bisa mengubah perilaku.
 */
/** Elemen level-blok (dan elemen <head> yang tidak dirender). Spasi di antara
 *  dua tag blok diabaikan browser, jadi aman dihapus saat minifikasi.
 *  Spasi yang menyentuh elemen inline adalah KONTEN — harus dipertahankan.
 *  Daftar ini sengaja eksplisit: elemen yang tidak ada di sini diperlakukan
 *  inline (spasi dipertahankan) — lebih aman daripada sebaliknya. */
const ELEMEN_BLOK = new Set([
  'html', 'head', 'body', 'meta', 'link', 'base', 'title', 'style', 'script',
  'noscript', 'template',
  'address', 'article', 'aside', 'blockquote', 'details', 'dialog', 'div',
  'dl', 'dt', 'dd', 'fieldset', 'figcaption', 'figure', 'footer', 'form',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'li', 'main',
  'menu', 'nav', 'ol', 'p', 'pre', 'search', 'section', 'summary', 'ul',
  'table', 'caption', 'colgroup', 'col', 'thead', 'tbody', 'tfoot', 'tr',
  'td', 'th', 'legend',
]);

function minifyHtml(isi) {
  const simpan = new Map();

  // Tukar blok yang tidak boleh diubah dengan penanda unik.
  // \x00 tidak mungkin muncul di HTML sungguhan, jadi tidak akan bentrok.
  let hasil = isi.replace(
    /<(pre|textarea|script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,
    (m) => {
      const kunci = `\x00LINDUNG${simpan.size}\x00`;
      simpan.set(kunci, m);
      return kunci;
    },
  );

  hasil = hasil
    // Komentar HTML — kecuali kondisional IE
    .replace(/<!--(?!\[if)[\s\S]*?-->/g, '')
    // ── SPASI DI ANTARA TAG (BUG PRODUKSI YANG DIPERBAIKI) ─────────────────
    //
    // Sebelumnya: `>\s+<` → `><` untuk SEMUA pasangan tag. Itu menghapus
    // spasi yang merupakan KONTEN saat kedua tag bersifat inline —
    // browser merender spasi itu sebagai pemisah kata.
    //
    // Terukur di produksi: judul hero "perangkat lama</span> <span>berguna
    // kembali." kehilangan spasinya → tampil "perangkat lamaberguna kembali."
    // (celah antar kata normal 9,2px; di titik itu 0px). Bug yang sama
    // berpotensi di 142 pasangan inline-inline lain (tombol, label, ikon).
    //
    // Aturan sekarang: hapus spasi HANYA kalau salah satu tag elemen blok
    // (spasi di sekitar blok memang diabaikan browser). Kalau dua-duanya
    // inline, pertahankan satu spasi.
    .replace(
      /(<\/?([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*>)\s+(?=<\/?([a-zA-Z][a-zA-Z0-9-]*)\b)/g,
      (utuh, tag, nama1, nama2) => {
        const a = nama1.toLowerCase();
        const b = nama2.toLowerCase();
        return ELEMEN_BLOK.has(a) || ELEMEN_BLOK.has(b) ? tag : `${tag} `;
      },
    )
    // Beberapa spasi/baris baru berturut-turut → satu spasi
    .replace(/\s{2,}/g, ' ')
    // Spasi di awal baris
    .replace(/\n\s+/g, '\n')
    .trim();

  // Kembalikan blok yang dilindungi — tapi khusus <script>, strip komentar
  // JS terlebih dahulu. Komentar rinci (// ── KENAPA ...) berguna di sumber,
  // tapi di produksi hanya membuang byte dan mengekspos logika internal.
  for (const [kunci, asli] of simpan) {
    let nilai = asli;
    if (kunci.includes('\x00LINDUNG')) {
      // Hanya blok <script> dan <style> yang punya komentar (// atau /* */).
      if (/^<(script|style)\b/i.test(nilai)) {
        nilai = nilai
          // Hapus komentar satu baris (// ...) tapi BUKAN URL (// di dalam string)
          .replace(/(^|[^:'"])\/\/(?![a-zA-Z0-9]+\/)[^\n\r]*/g, (m, pre) => pre)
          // Hapus komentar blok /* ... */
          .replace(/\/\*[\s\S]*?\*\//g, '')
          // Bersihkan baris baru/spasi yang tersisa
          .replace(/\n\s*\n/g, '\n')
          .replace(/[ \t]{2,}/g, ' ');
      }
    }
    hasil = hasil.split(kunci).join(nilai);
  }
  return hasil;
}

for (const f of htmlFiles) {
  const isi = readFileSync(join(ROOT, f), 'utf8');
  writeFileSync(join(DIST, f), prosesHtml(isi));
  nHtml++;
}

// HTML di subfolder (mis. /s/<kode>/index.html)
const sDir = join(ROOT, 's');
if (existsSync(sDir)) {
  for (const sub of readdirSync(sDir, { withFileTypes: true })) {
    if (!sub.isDirectory()) continue;
    const idx = join(sDir, sub.name, 'index.html');
    if (!existsSync(idx)) continue;
    const isi = readFileSync(idx, 'utf8');
    mkdirSync(join(DIST, 's', sub.name), { recursive: true });
    writeFileSync(join(DIST, 's', sub.name, 'index.html'), prosesHtml(isi));
    nHtml++;
  }
}

// Halaman blog dari generate-blog.mjs. RSS-nya sudah ikut tersalin di langkah 3.
const blogDir = join(ROOT, 'blog');
for (const f of readdirSync(blogDir).filter((nama) => nama.endsWith('.html'))) {
  writeFileSync(join(DIST, 'blog', f), prosesHtml(readFileSync(join(blogDir, f), 'utf8')));
  htmlFiles.push(`blog/${f}`);
  nHtml++;
}

// ── 4b. /akses/: aset hasil build + halaman ─────────────────────────────────
// Berkas .js/.css di akses/assets/ SENGAJA tidak lewat minifier situs: bundle
// React sudah diminifikasi esbuild saat dibangun, dan memprosesnya lagi akan
// merusak nama chunk. Yang disalin apa adanya hanya hasil build itu.
const aksesDir = join(ROOT, 'akses');
if (existsSync(aksesDir)) {
  const dariAset = join(aksesDir, 'assets');
  const keAset = join(DIST, 'akses', 'assets');
  if (existsSync(dariAset)) {
    const salinPohon = (from, to) => {
      mkdirSync(to, { recursive: true });
      for (const entry of readdirSync(from, { withFileTypes: true })) {
        const src = join(from, entry.name);
        const dst = join(to, entry.name);
        if (entry.isDirectory()) salinPohon(src, dst);
        else if (entry.isFile()) copyFileSync(src, dst);
      }
    };
    salinPohon(dariAset, keAset);
  }

  const idx = join(aksesDir, 'index.html');
  if (existsSync(idx)) {
    const sumber = readFileSync(idx, 'utf8');
    mkdirSync(join(DIST, 'akses'), { recursive: true });
    writeFileSync(join(DIST, 'akses', 'index.html'), prosesHtml(sumber));
    htmlFiles.push('akses/index.html');
    nHtml++;
  }

  // Video latar. Disimpan di `akses/media/`, bukan di `akses/assets/`, karena
  // folder assets dibersihkan build-akses setiap kali dan berkas ini tidak
  // dihasilkan build.
  const dariMedia = join(aksesDir, 'media');
  if (existsSync(dariMedia)) {
    const keMedia = join(DIST, 'akses', 'media');
    mkdirSync(keMedia, { recursive: true });
    for (const entry of readdirSync(dariMedia, { withFileTypes: true })) {
      if (entry.isFile()) copyFileSync(join(dariMedia, entry.name), join(keMedia, entry.name));
    }
  }
}

console.log(`  HTML: ${nHtml} berkas · rujukan CSS dialihkan ke .min.css`);

// ── 5. Verifikasi: tidak ada rujukan .css non-min yang tersisa ───────────────
//
// ── KENAPA VERIFIKASI INI PENTING ───────────────────────────────────────────
// Tanpa ini, kesalahan rewrite hanya ketahuan setelah deploy — saat pengunjung
// melihat halaman tanpa gaya. Verifikasi di build menangkapnya lebih awal.
//
// ── BUG YANG PERNAH TERJADI DI SINI ────────────────────────────────────────
// Regex lama: /href="(assets\/css\/[^"]+\.css)"/
//
// Pola itu HANYA menangkap rujukan TANPA garis miring depan:
//   href="assets/css/auth.css"    ← tertangkap
//   href="/assets/css/auth.css"   ← LOLOS, tidak tertangkap
//
// sign-in.html memakai bentuk BERgaris-miring, jadi rujukan .css yang bocor
// tidak pernah dilaporkan — build selalu "lulus" walau halaman rusak.
//
// Regex baru memakai \/? supaya kedua bentuk tertangkap.
let bocor = 0;
function cekBocor(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) { cekBocor(full); continue; }
    if (!entry.name.endsWith('.html')) continue;
    const isi = readFileSync(full, 'utf8');
    // \/? menangkap rujukan dengan MAUPUN tanpa garis miring depan.
    for (const m of isi.matchAll(/href="(\/?assets\/css\/[^"]+\.css)"/g)) {
      if (!m[1].endsWith('.min.css')) {
        console.error(`  ❌ ${full.slice(ROOT.length + 1)} masih merujuk ${m[1]}`);
        bocor++;
      }
    }
  }
}
cekBocor(DIST);

if (bocor) {
  console.error(`\n  ❌ ${bocor} rujukan CSS belum diminifikasi — build GAGAL`);
  process.exit(1);
}

// ── 6. Verifikasi: komentar HTML seimbang ────────────────────────────────────
//
// ── BUG YANG PERNAH TERJADI DI SINI ────────────────────────────────────────
// Sebuah komentar ditutup dengan `*/` (gaya CSS) padahal di HTML harus `-->`.
// Akibatnya regex minifikasi komentar (`/<!--[\s\S]*?-->/`) menganggap SEMUA
// teks setelahnya masih bagian dari komentar — dan MENELAN seluruh blok HTML
// berikutnya, termasuk elemen yang baru saja ditambahkan.
//
// Gejalanya sangat menyesatkan: build melaporkan sukses, dist terlihat wajar,
// tapi elemen yang seharusnya ada HILANG tanpa pesan galat apa pun.
//
// ── KENAPA MEMERIKSA SUMBER, BUKAN DIST ────────────────────────────────────
// Percobaan pertama memeriksa dist — dan itu SELALU lulus, karena minifikasi
// sudah membuang semua komentar dari dist. Jumlah `<!--` di dist selalu 0,
// jadi tidak ada yang bisa dilaporkan.
//
// Pemeriksaan harus pada SUMBER, SEBELUM minifikasi. Di situlah komentar
// masih ada dan ketidakseimbangan bisa terdeteksi.
let komentarRusak = 0;
for (const f of htmlFiles) {
  const isi = readFileSync(join(ROOT, f), 'utf8');
  const buka = (isi.match(/<!--/g) || []).length;
  const tutup = (isi.match(/-->/g) || []).length;
  if (buka > tutup) {
    console.error(`  ❌ ${f}: ${buka} komentar dibuka, hanya ${tutup} ditutup`);
    komentarRusak++;
  }
}
// HTML di subfolder ikut diperiksa.
const sDirCek = join(ROOT, 's');
if (existsSync(sDirCek)) {
  for (const sub of readdirSync(sDirCek, { withFileTypes: true })) {
    if (!sub.isDirectory()) continue;
    const idx = join(sDirCek, sub.name, 'index.html');
    if (!existsSync(idx)) continue;
    const isi = readFileSync(idx, 'utf8');
    const buka = (isi.match(/<!--/g) || []).length;
    const tutup = (isi.match(/-->/g) || []).length;
    if (buka > tutup) {
      console.error(`  ❌ s/${sub.name}/index.html: ${buka} dibuka, ${tutup} ditutup`);
      komentarRusak++;
    }
  }
}
if (komentarRusak) {
  console.error(`\n  ❌ ${komentarRusak} berkas punya komentar HTML tidak seimbang — build GAGAL`);
  console.error('     Komentar HTML ditutup dengan `-->`, bukan `*/`.');
  console.error('     Kalau tidak, minifikasi akan menelan isi halaman setelahnya.\n');
  process.exit(1);
}

// ── 7. Tulis manifest build ──────────────────────────────────────────────────
//
// ── KENAPA MANIFEST, BUKAN PERBANDINGAN STEMPEL WAKTU ───────────────────────
// Percobaan pertama membandingkan mtime sumber vs dist DI DALAM skrip ini —
// dan itu tidak pernah bisa gagal, karena skrip ini sendiri yang baru saja
// menulis dist. Pemeriksaan yang selalu lulus tidak menjaga apa pun.
//
// Manifest mencatat mtime setiap sumber PADA SAAT BUILD. Pemeriksaan
// dilakukan skrip LAIN (verifikasi-dist.mjs), yang membandingkan mtime
// sumber SEKARANG dengan catatan di manifest. Kalau sumber lebih baru,
// berarti ada perubahan setelah build terakhir — dist basi.
//
// Jadi: build menulis catatan, verifikasi memeriksa catatan itu.
const manifest = {
  dibangun: new Date().toISOString(),
  berkas: {},
};
for (const f of htmlFiles) {
  manifest.berkas[f] = statSync(join(ROOT, f)).mtimeMs;
}
for (const f of files) {
  manifest.berkas[`assets/css/${f}`] = statSync(join(cssDir, f)).mtimeMs;
}
for (const js of readdirSync(join(ROOT, 'assets', 'js'))) {
  manifest.berkas[`assets/js/${js}`] = statSync(join(ROOT, 'assets', 'js', js)).mtimeMs;
}
for (const file of readdirSync(join(ROOT, 'studio/app'))) {
  manifest.berkas['studio/app/' + file] = statSync(join(ROOT, 'studio/app', file)).mtimeMs;
}
for (const file of [
  'docs/rilis.json', 'scripts/generate-changelog.mjs', 'scripts/generate-discovery.mjs',
  'scripts/generate-blog.mjs', 'scripts/blog-sumber.mjs',
  ...readdirSync(join(ROOT, 'docs/blog')).map(f => `docs/blog/${f}`),
  'scripts/build-studio.mjs', 'assets/img/aura-x1.webp', 'assets/img/contact-sheet.webp', 'package-lock.json',
  ...['mina', 'spareparts', 'whatsapp-bot', 'aura'].map(slug => 'assets/img/sleeve-' + slug + '.webp'),
  'assets/img/workstation.webp', 'assets/img/workstation-depth.png', 'assets/img/beranda-berbagi.jpg',
]) {
  manifest.berkas[file] = statSync(join(ROOT, file)).mtimeMs;
}
writeFileSync(join(DIST, '.build-manifest.json'), JSON.stringify(manifest, null, 2));

// ── Header keamanan ──────────────────────────────────────────────────────────
// Dijalankan terakhir: CSP memuat hash skrip inline dari dist/ yang sudah jadi.
execFileSync(process.execPath, [join(ROOT, 'scripts', 'build-headers.mjs')], { stdio: 'inherit' });

console.log(`  ✅ build selesai → dist/`);
