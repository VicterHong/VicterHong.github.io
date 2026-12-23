/**
 * Batas umur cadangan database di Cloudflare R2: 30 hari.
 *
 * Akun yang dihapus permanen masih tersimpan di cadangan lama. Tanpa batas
 * umur, salinannya bertahan selamanya.
 *
 * ── KENAPA BUKAN ATURAN LIFECYCLE R2 ────────────────────────────────────────
 * Aturan R2 menghapus menurut umur saja. Kalau cadangan harian macet sebulan,
 * aturan itu menghabiskan semua cadangan yang tersisa. Di sini penghapusan
 * hanya berjalan setelah cadangan baru terbukti ada di R2, dan sejumlah
 * cadangan terbaru selalu disimpan berapa pun umurnya.
 *
 * Bucket yang sama juga menyimpan gambar galeri, foto profil dan alamat
 * backend. Karena itu hanya nama yang persis berpola cadangan yang disentuh.
 *
 *   node retensi-r2.mjs            daftar yang akan dihapus, tanpa menghapus
 *   node retensi-r2.mjs --hapus    hapus sungguhan
 */

import { pathToFileURL } from 'node:url';

export const HARI_SIMPAN = 30;
export const MINIMAL_DISIMPAN = 7;

const HARI = 86_400_000;
const POLA = /^tokens-(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\.db(?:\.gz)?\.enc$/;

/**
 * Umur dihitung dari yang lebih baru antara waktu di nama dan waktu unggah.
 * Kalau salah satunya tidak terbaca, objek dianggap bukan cadangan yang dikenal.
 */
function waktuCadangan(objek, prefix) {
  const key = String(objek?.key ?? '');
  if (!key.startsWith(`${prefix}/`)) return null;
  const cocok = POLA.exec(key.slice(prefix.length + 1));
  if (!cocok) return null;
  const [, th, bl, tg, jam, mnt, dtk] = cocok.map(Number);
  const dariNama = Date.UTC(th, bl - 1, tg, jam, mnt, dtk);
  const diunggah = Date.parse(objek.last_modified);
  return Number.isFinite(dariNama) && Number.isFinite(diunggah)
    ? Math.max(dariNama, diunggah)
    : null;
}

/** Pilih cadangan yang melewati batas umur, di luar sejumlah yang terbaru. */
export function pilihKedaluwarsa(objek, { prefix = 'backups', sekarang = Date.now() } = {}) {
  const batas = sekarang - HARI_SIMPAN * HARI;
  return objek
    .map((o) => ({ key: o?.key, waktu: waktuCadangan(o, prefix) }))
    .filter((o) => o.waktu !== null)
    .sort((a, b) => b.waktu - a.waktu)
    .slice(MINIMAL_DISIMPAN)
    .filter((o) => o.waktu < batas)
    .map((o) => o.key);
}

function pengaturan() {
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim() || process.env.CF_API_TOKEN?.trim();
  const akun = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  if (!token || !akun) {
    throw new Error('CLOUDFLARE_API_TOKEN dan CLOUDFLARE_ACCOUNT_ID harus ada');
  }
  const bucket = process.env.R2_BACKUP_BUCKET ?? 'portfolio-assets';
  return {
    prefix: process.env.R2_BACKUP_PREFIX ?? 'backups',
    alamat: `https://api.cloudflare.com/client/v4/accounts/${akun}/r2/buckets/${bucket}/objects`,
    header: { Authorization: `Bearer ${token}` },
  };
}

async function daftarObjek({ alamat, header, prefix }, ambil) {
  const semua = [];
  let kursor = '';
  do {
    const cari = new URLSearchParams({ prefix: `${prefix}/`, per_page: '1000' });
    if (kursor) cari.set('cursor', kursor);
    const res = await ambil(`${alamat}?${cari}`, {
      headers: header, signal: AbortSignal.timeout(60_000),
    });
    const isi = await res.json();
    if (!res.ok || !isi.success) throw new Error(`daftar R2 gagal (${res.status})`);
    semua.push(...(isi.result ?? []));
    kursor = isi.result_info?.is_truncated ? isi.result_info.cursor : '';
  } while (kursor);
  return semua;
}

/**
 * Hapus cadangan yang melewati batas umur.
 *
 * `wajibAda` adalah cadangan yang baru diunggah. Kalau tidak muncul di daftar,
 * daftarnya tidak bisa dipercaya dan tidak ada yang dihapus.
 */
export async function bersihkanCadanganR2({
  hapus = false, wajibAda = null, sekarang = Date.now(), ambil = fetch,
} = {}) {
  const atur = pengaturan();
  const objek = await daftarObjek(atur, ambil);
  if (wajibAda && !objek.some((o) => o.key === wajibAda)) {
    throw new Error('cadangan terbaru tidak ada di daftar R2, tidak ada yang dihapus');
  }

  const kedaluwarsa = pilihKedaluwarsa(objek, { prefix: atur.prefix, sekarang });
  const terhapus = [];
  const gagal = [];
  for (const key of hapus ? kedaluwarsa : []) {
    try {
      const jalur = key.split('/').map(encodeURIComponent).join('/');
      const res = await ambil(`${atur.alamat}/${jalur}`, {
        method: 'DELETE', headers: atur.header, signal: AbortSignal.timeout(60_000),
      });
      (res.ok || res.status === 404 ? terhapus : gagal).push(key);
    } catch {
      gagal.push(key);
    }
  }
  return { total: objek.length, kedaluwarsa, terhapus, gagal };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const hapus = process.argv.includes('--hapus');
  try {
    const h = await bersihkanCadanganR2({ hapus });
    for (const key of hapus ? h.terhapus : h.kedaluwarsa) console.log(`  ${key}`);
    console.log(hapus
      ? `${h.terhapus.length} dari ${h.total} cadangan dihapus, ${h.gagal.length} gagal`
      : `${h.kedaluwarsa.length} dari ${h.total} cadangan lebih tua dari ${HARI_SIMPAN} hari. Belum ada yang dihapus.`);
    process.exitCode = h.gagal.length ? 1 : 0;
  } catch (err) {
    console.error(`❌ retensi R2 gagal: ${err.message}`);
    process.exitCode = 1;
  }
}
