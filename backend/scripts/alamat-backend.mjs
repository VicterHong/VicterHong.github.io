/**
 * Umumkan alamat tunnel ke Worker situs lewat R2.
 *
 *   node backend/scripts/alamat-backend.mjs https://nama.trycloudflare.com
 *   node backend/scripts/alamat-backend.mjs          tampilkan alamat sekarang
 *
 * Dipanggil tunnel.sh setiap kali cloudflared mendapat alamat baru. Objeknya
 * ada di config/, folder yang tidak dilayani /media/, jadi alamat backend tidak
 * lagi ditulis ke repo publik.
 */
import { pathToFileURL } from 'node:url';
import { r2Get, r2Put } from '../src/media.mjs';

export const KUNCI_ALAMAT = 'config/backend.json';

export function alamatSah(nilai) {
  try {
    const url = new URL(String(nilai));
    return url.protocol === 'https:' && url.pathname === '/' && !url.search && !url.username ? url.origin : null;
  } catch {
    return null;
  }
}

export async function umumkanAlamat(nilai, { put = r2Put, get = r2Get } = {}) {
  const base = alamatSah(nilai);
  if (!base) throw new Error('alamat harus https://host tanpa path');
  await put(KUNCI_ALAMAT, Buffer.from(JSON.stringify({ api_base: base, updated_at: new Date().toISOString() })), 'application/json');
  const tersimpan = JSON.parse((await get(KUNCI_ALAMAT)).buffer.toString('utf8'));
  if (tersimpan.api_base !== base) throw new Error('alamat di R2 belum berubah');
  return base;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const base = process.argv[2]
      ? await umumkanAlamat(process.argv[2])
      : JSON.parse((await r2Get(KUNCI_ALAMAT))?.buffer.toString('utf8') ?? '{}').api_base ?? '(belum ada)';
    console.log(base);
  } catch (err) {
    console.error(`alamat backend gagal: ${err.message}`);
    process.exitCode = 1;
  }
}
