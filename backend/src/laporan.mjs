/**
 * Laporan per proyek dan salinan kodenya, disaring menurut paket.
 *
 * Repo situs ini publik, jadi isinya hanya ada di direktori konten privat
 * (mode 600): `laporan.json`, `<slug>.json` untuk catatan arsitektur, dan
 * `kode/<slug>.json` yang dibuat scripts/salin-kode.mjs. Rute pemanggil yang
 * memeriksa akunnya.
 */
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { config } from './config.mjs';
import { loadLockedContent } from './content.mjs';
import { PAKET_BERBAYAR, PAKET_KODE } from './langganan.mjs';

export const BERKAS_PEMBUKA = 'README.md';

const simpanan = new Map();

/** Dibaca ulang kalau berkasnya berubah, tanpa memulai ulang layanan. */
function baca(nama) {
  const path = join(config.contentDir, nama);
  try {
    const versi = statSync(path).mtimeMs;
    const lama = simpanan.get(path);
    if (lama?.versi === versi) return lama.isi;
    const isi = JSON.parse(readFileSync(path, 'utf8'));
    simpanan.set(path, { versi, isi });
    return isi;
  } catch {
    return null;
  }
}

/** Laporan utuh satu proyek, atau null kalau belum ditulis. */
export function laporanProyek(slug) {
  const isi = baca('laporan.json');
  return isi && Object.hasOwn(isi, slug) ? isi[slug] : null;
}

/** Salinan kode satu proyek: versi, tanggal dan isi setiap berkasnya. Null kalau belum ada. */
export const kodeProyek = (slug) => (/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug) ? baca(`kode/${slug}.json`) : null);

/**
 * Yang boleh dilihat paket ini. Bagian yang belum terbuka tidak ikut dikirim,
 * hanya ukurannya, supaya pembaca tahu apa yang ada di paket berikutnya.
 */
export function isiLaporan(slug, paket, rilis) {
  const hak = { berkas: PAKET_BERBAYAR.has(paket), kode: PAKET_KODE.has(paket) };
  const utuh = laporanProyek(slug);
  const { alur = [], alurJudul, butuh = [], berkas: keterangan = {}, ...dasar } = utuh ?? {};
  const kode = rilis ? kodeProyek(slug) : null;
  return {
    hak,
    rilis,
    laporan: utuh ? {
      ...dasar,
      alurJudul,
      alur: alur.map(({ detail, kode: rujukan, ...langkah }) => ({
        ...langkah, ...(hak.berkas && { detail }), ...(hak.kode && rilis && rujukan && { kode: rujukan }),
      })),
      ...(hak.berkas && { butuh }),
    } : null,
    arsitektur: (hak.berkas && rilis && loadLockedContent(slug)?.sections) || null,
    berkas: kode && {
      versi: kode.versi,
      jumlah: kode.berkas.length,
      baris: kode.berkas.reduce((n, b) => n + b.baris, 0),
      daftar: hak.berkas ? kode.berkas.map(({ jalur, baris }) => ({ jalur, baris, ket: keterangan[jalur] ?? '' })) : null,
    },
  };
}

/** Isi satu berkas, atau null. Dicocokkan dengan daftar, tidak pernah dibaca dari disk memakai jalur dari luar. */
export function isiBerkas(slug, jalur) {
  const kode = kodeProyek(slug);
  const berkas = kode?.berkas.find((b) => b.jalur === jalur);
  return berkas ? { jalur, baris: berkas.baris, isi: berkas.isi, versi: kode.versi } : null;
}

/** Baris yang memuat kata itu, tanpa membedakan huruf besar dan kecil. */
export function cariKode(slug, kata, batas = 80) {
  const cari = kata.toLowerCase();
  const hasil = [];
  let total = 0;
  for (const { jalur, isi } of kodeProyek(slug)?.berkas ?? []) {
    isi.split('\n').forEach((teks, i) => {
      if (!teks.toLowerCase().includes(cari)) return;
      total += 1;
      if (hasil.length < batas) hasil.push({ jalur, baris: i + 1, teks: teks.trim().slice(0, 200) });
    });
  }
  return { total, hasil };
}
