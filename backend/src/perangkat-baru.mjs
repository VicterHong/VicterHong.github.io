/**
 * Kabari pemilik akun saat akunnya dibuka dari peramban yang belum dikenal.
 *
 * Peramban dikenali dari cookie acak, bukan dari User-Agent: dua orang dengan
 * Chrome di Android terlihat sama di User-Agent. Yang disimpan hanya hash per
 * akun, jadi satu peramban yang dipakai dua akun tidak bisa dihubungkan lewat
 * database.
 */
import { createHash, randomBytes } from 'node:crypto';
import { config } from './config.mjs';
import { getDb, now } from './db.mjs';
import { clientGeo, clientIp, parseCookies, setCookie } from './http-util.mjs';
import { kirimPeringatanMasukBaru } from './email.mjs';
import { namaTempat } from './email/templates.mjs';
import { checkRateLimit } from './rate-limit.mjs';

export const COOKIE_PERANGKAT = 'vivastic_peramban';
const SETAHUN_DETIK = 365 * 86_400;

const sidikPeramban = (userId, id) => createHash('sha256').update(`${config.secret}:peramban:${userId}:${id}`).digest('hex');
const idPeramban = (req) => {
  const id = parseCookies(req)[COOKIE_PERANGKAT];
  return /^[0-9a-f]{32}$/.test(id ?? '') ? id : '';
};

/**
 * Panggil setelah sesi akun dibuat. Tidak pernah menggagalkan login, dan email
 * dikirim tanpa ditunggu.
 *
 * Login pertama sejak fitur ini ada dicatat tanpa email, karena belum ada
 * pembandingnya. Tandanya disimpan di akun, bukan dihitung dari catatan
 * peramban: catatan itu bisa kosong lagi setelah dibersihkan.
 *
 * @param {string} perangkat - hasil namaPerangkat()
 * @returns {boolean} true kalau peringatan dikirim
 */
export function catatPeramban(req, res, pengguna, perangkat, { kirim = kirimPeringatanMasukBaru } = {}) {
  try {
    const id = idPeramban(req) || randomBytes(16).toString('hex');
    setCookie(res, COOKIE_PERANGKAT, id, { maxAgeSeconds: SETAHUN_DETIK, sameSite: 'Lax' });

    const db = getDb();
    const sidik = sidikPeramban(pengguna.id, id);
    const kenal = db.prepare('SELECT 1 FROM peramban_dikenal WHERE user_id = ? AND sidik = ?').get(pengguna.id, sidik);
    const pertama = db.prepare('UPDATE users SET peramban_sejak = ? WHERE id = ? AND peramban_sejak IS NULL').run(now(), pengguna.id).changes > 0;
    db.prepare(`
      INSERT INTO peramban_dikenal (user_id, sidik, dilihat_at) VALUES (?, ?, ?)
      ON CONFLICT (user_id, sidik) DO UPDATE SET dilihat_at = excluded.dilihat_at
    `).run(pengguna.id, sidik, now());
    if (kenal || pertama || pengguna.email.endsWith('.invalid')) return false;

    // Peringatan yang tidak sampai dicoba lagi saat peramban ini masuk berikutnya.
    const lupakan = () => db.prepare('DELETE FROM peramban_dikenal WHERE user_id = ? AND sidik = ?').run(pengguna.id, sidik);
    if (!checkRateLimit(`peramban:${pengguna.id}`, { limit: 5, windowMs: 3_600_000 }).allowed) {
      lupakan();
      return false;
    }
    Promise.resolve(kirim({
      ke: pengguna.email,
      nama: pengguna.nama,
      // Model perangkat ditulis oleh peramban, jadi pelaku bisa mengisinya
      // dengan kalimat apa pun. Hanya peramban dan sistemnya yang dipakai.
      perangkat: perangkat.split(' · ')[0],
      lokasi: namaTempat(clientGeo(req)),
      ip: clientIp(req),
      waktu: now(),
    })).then((hasil) => { if (hasil?.ok === false) lupakan(); }).catch((err) => {
      console.error('[peramban-baru] email gagal:', err?.message ?? err);
      lupakan();
    });
    return true;
  } catch (err) {
    console.error('[peramban-baru] gagal mencatat:', err?.message ?? err);
    return false;
  }
}

/**
 * Lupakan semua peramban selain yang mengirim permintaan ini. Panggil saat sesi
 * dicabut atau sandi diganti, supaya peramban yang baru diusir memicu peringatan
 * lagi kalau berhasil kembali.
 */
export function lupakanPeramban(req, userId) {
  getDb().prepare('DELETE FROM peramban_dikenal WHERE user_id = ? AND sidik != ?')
    .run(userId, sidikPeramban(userId, idPeramban(req)));
}
