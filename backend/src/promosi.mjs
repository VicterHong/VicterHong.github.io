/**
 * Kirim satu email ke banyak akun, satu kali untuk setiap akun.
 *
 * Email promosi hanya untuk akun yang mengizinkannya. Izinnya datang dari kotak centang saat mendaftar atau dari pengaturan akun.
 * Izin cookie tidak dipakai: ia hanya mencakup analitik dan tersimpan di
 * peramban, jadi tidak menunjuk ke alamat email siapa pun.
 */
import { getDb, now } from './db.mjs';
import { kirimPerubahanSyarat, kirimSalamAkhirTahun } from './email.mjs';

export const KAMPANYE = {
  'salam-2026': { kirim: kirimSalamAkhirTahun, untuk: 'notif_promosi = 1' },
  // Email layanan: semua akun yang dibuat sebelum syarat 1.6 tayang, 24 Desember 2026 pukul 01.37 WIB.
  'syarat-1.6': { kirim: kirimPerubahanSyarat, untuk: `dibuat_at < ${Date.UTC(2026, 11, 23, 18, 37)}` },
};

// Alamat .invalid dan contoh.com milik akun uji.
const boleh = (kampanye) => `status = 'aktif' AND ${KAMPANYE[kampanye].untuk} AND email NOT LIKE '%.invalid' AND email NOT LIKE '%@contoh.com'`;

/** Akun yang boleh dikirimi dan belum menerima kampanye ini. */
export function penerimaPromosi(kampanye) {
  return getDb().prepare(`
    SELECT id, email, nama FROM users
    WHERE ${boleh(kampanye)} AND id NOT IN (SELECT user_id FROM kiriman_promosi WHERE kampanye = ?)
    ORDER BY dibuat_at
  `).all(kampanye);
}

export async function kirimKampanye(kampanye, { kirim = KAMPANYE[kampanye]?.kirim } = {}) {
  if (!kirim) throw new Error(`kampanye tidak dikenal: ${kampanye}`);
  const ringkas = { terkirim: 0, dilewati: 0, gagal: 0 };
  // Jatah dicatat sebelum email dikirim, dan izinnya diperiksa di perintah yang
  // sama. Dua proses yang berjalan bersamaan tidak bisa mengirim ganda, dan orang
  // yang baru saja mencabut izin tidak ikut menerima.
  const klaim = getDb().prepare(`
    INSERT OR IGNORE INTO kiriman_promosi (user_id, kampanye, dikirim_at)
    SELECT id, ?, ? FROM users WHERE id = ? AND ${boleh(kampanye)}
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
