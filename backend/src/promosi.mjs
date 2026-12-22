/**
 * Kirim satu email promosi ke akun yang mengizinkannya.
 *
 * Izinnya datang dari kotak centang saat mendaftar atau dari pengaturan akun.
 * Izin cookie tidak dipakai: ia hanya mencakup analitik dan tersimpan di
 * peramban, jadi tidak menunjuk ke alamat email siapa pun.
 */
import { getDb, now } from './db.mjs';
import { kirimSalamAkhirTahun } from './email.mjs';

export const KAMPANYE = {
  'salam-2026': kirimSalamAkhirTahun,
};

const BOLEH = "status = 'aktif' AND notif_promosi = 1 AND email NOT LIKE '%.invalid'";

/** Akun yang boleh dikirimi dan belum menerima kampanye ini. */
export function penerimaPromosi(kampanye) {
  return getDb().prepare(`
    SELECT id, email, nama FROM users
    WHERE ${BOLEH} AND id NOT IN (SELECT user_id FROM kiriman_promosi WHERE kampanye = ?)
    ORDER BY dibuat_at
  `).all(kampanye);
}

export async function kirimKampanye(kampanye, { kirim = KAMPANYE[kampanye] } = {}) {
  if (!kirim) throw new Error(`kampanye tidak dikenal: ${kampanye}`);
  const ringkas = { terkirim: 0, dilewati: 0, gagal: 0 };
  // Jatah dicatat sebelum email dikirim, dan izinnya diperiksa di perintah yang
  // sama. Dua proses yang berjalan bersamaan tidak bisa mengirim ganda, dan orang
  // yang baru saja mencabut izin tidak ikut menerima.
  const klaim = getDb().prepare(`
    INSERT OR IGNORE INTO kiriman_promosi (user_id, kampanye, dikirim_at)
    SELECT id, ?, ? FROM users WHERE id = ? AND ${BOLEH}
  `);
  for (const { id, email, nama } of penerimaPromosi(kampanye)) {
    if (!klaim.run(kampanye, now(), id).changes) { ringkas.dilewati += 1; continue; }
    const hasil = await kirim({ ke: email, nama });
    if (hasil?.ok) { ringkas.terkirim += 1; continue; }
    ringkas.gagal += 1;
    getDb().prepare('DELETE FROM kiriman_promosi WHERE user_id = ? AND kampanye = ?').run(id, kampanye);
  }
  return ringkas;
}
