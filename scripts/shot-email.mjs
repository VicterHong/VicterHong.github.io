/**
 * Gambar setiap email pada lebar ponsel dan desktop.
 *
 *   node scripts/shot-email.mjs [folder keluaran]
 *
 * Aset dibaca dari repo, bukan dari situs, jadi gambar yang belum dirilis pun
 * terlihat. CHROME_PATH menunjuk Chromium kalau tidak ada di lokasi bawaan.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONTOH } from '../email-src/contoh.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const KELUAR = resolve(process.argv[2] ?? '/tmp/email-shot');
const CHROME = process.env.CHROME_PATH ?? '/home/ubuntu/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome';
const JENIS = { gif: 'image/gif', jpg: 'image/jpeg', png: 'image/png', woff2: 'font/woff2' };

const sematkan = (html) => html.replace(/https:\/\/[^"')]+?(\/assets\/[^"')]+\.(gif|jpg|png|woff2))/g, (url, jalur, ext) =>
  `data:${JENIS[ext]};base64,${readFileSync(join(ROOT, jalur)).toString('base64')}`);

mkdirSync(KELUAR, { recursive: true });
for (const [nama, { html, teks, subjek }] of Object.entries(CONTOH)) {
  const berkas = join(KELUAR, `${nama}.html`);
  writeFileSync(berkas, sematkan(html));
  writeFileSync(join(KELUAR, `${nama}.txt`), `Subjek: ${subjek}\n\n${teks}\n`);
  for (const [layar, lebar] of [['ponsel', 390], ['desktop', 760]]) {
    // Chromium tanpa layar tidak mau lebih sempit dari 500 piksel, jadi email
    // dibuka di dalam bingkai selebar ponsel.
    const bingkai = join(KELUAR, `${nama}-${layar}.html`);
    writeFileSync(bingkai, `<!doctype html><body style="margin:0;background:#777"><iframe src="file://${berkas}" style="display:block;border:0;width:${lebar}px;height:1900px"></iframe>`);
    execFileSync(CHROME, ['--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
      `--window-size=${Math.max(lebar, 500)},1900`, `--screenshot=${join(KELUAR, `${nama}-${layar}.png`)}`, `file://${bingkai}`], { stdio: 'pipe', timeout: 60_000 });
  }
  console.log(nama);
}
console.log(`Hasil: ${KELUAR}`);
