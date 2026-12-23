/**
 * Laporan per proyek: hasil uji, alur sistem, batasnya dan data demo.
 *
 * Repo situs ini publik, jadi isinya hanya ada di `laporan.json` di direktori
 * konten privat (mode 600). Rute pemanggil yang memeriksa hak aksesnya.
 */
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './config.mjs';

let cache = null;
let kunci = '';

/** Dibaca ulang kalau berkasnya berubah, tanpa memulai ulang layanan. */
function semua() {
  const path = join(config.contentDir, 'laporan.json');
  try {
    const baru = `${path}:${statSync(path).mtimeMs}`;
    if (baru !== kunci) {
      cache = JSON.parse(readFileSync(path, 'utf8'));
      kunci = baru;
    }
    return cache;
  } catch {
    return {};
  }
}

/** Laporan satu proyek, atau null kalau belum ditulis. */
export function laporanProyek(slug) {
  const isi = semua();
  return Object.hasOwn(isi, slug) ? isi[slug] : null;
}
