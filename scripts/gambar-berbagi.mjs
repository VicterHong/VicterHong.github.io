/**
 * Gambar yang tampil saat halaman dibagikan di WhatsApp, LinkedIn dan sejenisnya.
 *
 *   node scripts/gambar-berbagi.mjs [nama ...]
 *
 * Hasilnya assets/img/berbagi/<nama>.jpg, 1200 x 630. Artikel blog diambil dari
 * docs/blog, halaman lain dari daftar di bawah. Jalankan lagi kalau judul, sampul
 * atau hurufnya berubah. Butuh Chromium (CHROME_PATH) dan sharp dari backend.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bacaArtikel } from './blog-sumber.mjs';

const ROOT = process.env.AKAR ?? resolve(import.meta.dirname, '..');
const KELUAR = process.env.KELUAR ?? join(ROOT, 'assets/img/berbagi');
const CHROME = process.env.CHROME_PATH ?? '/home/ubuntu/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome';
const sharp = createRequire(join(ROOT, 'backend/package.json'))('sharp');
const berkas = (jalur) => pathToFileURL(join(ROOT, jalur)).href;
const esc = (teks) => teks.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * `foto` memakai foto studio proyek. Fotonya digeser ke kanan supaya bendanya tidak
 * tertimpa judul, lalu sisi kirinya disambung dengan cermin lantainya sendiri.
 * `benda` berdiri di atas kertas.
 */
const HALAMAN = {
  'jasa-website': { atas: 'Jasa website', judul: 'Website untuk usaha Anda', foto: 'situs' },
  hire: { atas: 'Rekrut saya', judul: 'Kael Anderson, pembuat sistem web', foto: 'mina' },
  blog: { atas: 'Blog', judul: 'Catatan dari proyek yang saya kerjakan', foto: 'whatsapp-bot' },
  pricing: { atas: 'Paket dan harga', judul: 'Buka kode dan cara kerja proyeknya', benda: 'edition-standar.webp', gaya: 'sampul' },
  'studio-plan': { atas: 'Studio Plan', judul: 'Pakai kode proyeknya di produk Anda sendiri', benda: 'edition-enterprise.webp', gaya: 'sampul' },
  docs: { atas: 'Panduan klien', judul: 'Dari membuat akun sampai menghubungkan API', benda: 'pressing.webp', gaya: 'piringan' },
  changelog: { atas: 'Catatan rilis', judul: 'Apa yang baru dan apa yang diperbaiki', benda: 'journal.webp', gaya: 'sampul' },
  komunitas: { atas: 'Komunitas', judul: 'Tanyakan cara kerja sebuah proyek', foto: 'aura' },
  'kasus-spareparts': { atas: 'Studi kasus', judul: 'Spareparts Inventory', foto: 'spareparts' },
  'kasus-mina': { atas: 'Studi kasus', judul: 'MINA', foto: 'mina' },
  privasi: { judul: 'Kebijakan Privasi', benda: 'monogram.webp', gaya: 'monogram' },
  syarat: { judul: 'Syarat dan Ketentuan', benda: 'monogram.webp', gaya: 'monogram' },
  lisensi: { judul: 'Lisensi Komersial', benda: 'monogram.webp', gaya: 'monogram' },
};
for (const a of bacaArtikel()) {
  const foto = a.sampul.match(/\/panggung\/([a-z-]+)\.webp$/)?.[1];
  HALAMAN['blog-' + a.slug] = { atas: 'Blog', judul: a.judul, ...(foto ? { foto } : { benda: a.sampul.split('/').pop(), gaya: 'piringan' }) };
}

const halaman = ({ atas, judul, foto, benda, gaya = '' }) => `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: J; src: url(${berkas('assets/fonts/bricolage-grotesque-latin-600-normal.woff2')}); }
@font-face { font-family: I; font-weight: 400 700; src: url(${berkas('assets/fonts/instrument-sans-latin-wght-normal.woff2')}); }
* { box-sizing: border-box; margin: 0; }
body { position: relative; width: 1200px; height: 630px; overflow: hidden; background: #eceff1; color: #14181b; font: 500 26px/1.3 I; }
body.foto { background: #14181b; color: #fff; }
.latar { position: absolute; top: -20px; left: 150px; width: 1050px; }
.latar.cermin { left: -900px; scale: -1 1; }
.isi { position: absolute; inset: 60px auto 60px 68px; width: ${foto ? 420 : 600}px; display: flex; flex-direction: column; }
.merek { display: flex; align-items: center; gap: 12px; font-weight: 700; font-size: 27px; letter-spacing: -.045em; }
.merek img { width: 40px; height: 40px; }
p { margin-top: auto; margin-bottom: 16px; font-size: 25px; letter-spacing: -.01em; }
body:not(.foto) p { color: #b93208; }
h1 { font: 600 ${foto ? (judul.length > 34 ? 50 : 56) : judul.length > 34 ? 60 : 74}px/1.04 J; letter-spacing: -.036em; text-wrap: balance; }
.benda { position: absolute; }
.sampul { right: 64px; top: 104px; width: 420px; border-radius: 4px; rotate: 4deg; box-shadow: -2px 2px 0 #3b444b, 0 34px 60px -26px #14181b99; }
.piringan { right: -150px; top: 20px; width: 640px; border-radius: 50%; box-shadow: 0 34px 60px -26px #14181b99; }
.label { position: absolute; left: 924px; top: 234px; width: 212px; height: 212px; border-radius: 50%; background: radial-gradient(circle, #eceff1 0 5%, #14181b 5.6% 6.4%, #ee511c 7%); }
.monogram { right: 60px; top: 116px; width: 420px; }
</style><body class="${foto ? 'foto' : ''}">
${foto ? `<img class="latar" src="${berkas(`assets/img/panggung/${foto}.webp`)}"><img class="latar cermin" src="${berkas(`assets/img/panggung/${foto}.webp`)}">` : `<img class="benda ${gaya}" src="${berkas('assets/img/' + benda)}">${gaya === 'piringan' ? '<i class="label"></i>' : ''}`}
<div class="isi"><div class="merek"><img src="${berkas('favicon.svg')}">VIVASTIC</div><p>${esc(atas ?? '')}</p><h1>${esc(judul)}</h1></div>`;

const diminta = process.argv.slice(2);
mkdirSync(KELUAR, { recursive: true });
const sementara = mkdtempSync(join(tmpdir(), 'berbagi-'));
try {
  for (const [nama, isi] of Object.entries(HALAMAN)) {
    if (diminta.length && !diminta.includes(nama)) continue;
    const html = join(sementara, nama + '.html');
    const png = join(sementara, nama + '.png');
    writeFileSync(html, halaman(isi));
    execFileSync(CHROME, ['--headless=new', '--no-sandbox', '--hide-scrollbars', '--allow-file-access-from-files', '--virtual-time-budget=3000', '--window-size=1200,630', `--screenshot=${png}`, pathToFileURL(html).href], { stdio: 'pipe', timeout: 60_000 });
    writeFileSync(join(KELUAR, nama + '.jpg'), await sharp(readFileSync(png)).resize(1200, 630).jpeg({ quality: 88, mozjpeg: true }).toBuffer());
    console.log(`✓ ${nama}`);
  }
} finally {
  rmSync(sementara, { recursive: true, force: true });
}
