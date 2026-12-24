/**
 * Kiriman komunitas: pertanyaan dan catatan pengguna tentang proyek.
 *
 * Kiriman baru berstatus `menunggu` dan hanya terlihat penulisnya. Setelah
 * disetujui di panel admin, isinya tampil untuk umum dengan nama profil
 * penulis. Email dan id akun tidak pernah ikut dikirim ke halaman.
 */
import { randomUUID } from 'node:crypto';
import { getDb, now } from './db.mjs';
import { proyekBisaDisimpan } from './tersimpan.mjs';

export const PANJANG_ISI = { min: 10, maks: 600 };
export const STATUS_KOMUNITAS = new Set(['menunggu', 'tampil', 'ditolak']);

/** Baris baru dipertahankan, karakter kendali lain dibuang. */
function rapikan(isi) {
  return String(isi ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f​-‏‪-‮⁦-⁩]/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function kirimKomunitas(userId, { topik, isi } = {}) {
  const teks = rapikan(isi);
  const panjang = Array.from(teks).length;
  if (panjang < PANJANG_ISI.min || panjang > PANJANG_ISI.maks) {
    return { ok: false, error: 'isi_tidak_sah', pesan: `Tulis ${PANJANG_ISI.min} sampai ${PANJANG_ISI.maks} karakter.` };
  }
  const slug = String(topik ?? '');
  if (slug !== 'umum' && !proyekBisaDisimpan().some((p) => p.slug === slug)) {
    return { ok: false, error: 'topik_tidak_dikenal', pesan: 'Pilih topik dari daftar.' };
  }
  const id = `kom_${randomUUID()}`;
  getDb().prepare("INSERT INTO komunitas (id, user_id, topik, isi, status, dibuat_at) VALUES (?, ?, ?, ?, 'menunggu', ?)")
    .run(id, userId, slug, teks, now());
  return { ok: true, id };
}

export function daftarKomunitas({ topik = '', sebelum = null, batas = 20 } = {}) {
  const baris = getDb().prepare(`
    SELECT k.id, k.topik, k.isi, k.dibuat_at, COALESCE(NULLIF(u.nama_tampil, ''), u.nama) AS nama
    FROM komunitas k JOIN users u ON u.id = k.user_id
    WHERE k.status = 'tampil' AND u.status = 'aktif'
      AND (? = '' OR k.topik = ?) AND (? IS NULL OR k.dibuat_at < ?)
    ORDER BY k.dibuat_at DESC, k.id DESC LIMIT ?
  `).all(topik, topik, sebelum, sebelum, batas + 1);
  return {
    kiriman: baris.slice(0, batas).map((b) => ({
      id: b.id, topik: b.topik, isi: b.isi, dibuatPada: b.dibuat_at, nama: b.nama || 'Anggota',
    })),
    masihAda: baris.length > batas,
  };
}

export function kirimanSaya(userId) {
  return getDb().prepare(`
    SELECT id, topik, isi, status, dibuat_at AS dibuatPada FROM komunitas
    WHERE user_id = ? ORDER BY dibuat_at DESC LIMIT 50
  `).all(userId);
}

export function hapusKiriman(userId, id) {
  return getDb().prepare('DELETE FROM komunitas WHERE id = ? AND user_id = ?').run(String(id ?? ''), userId).changes > 0;
}

// ── Panel admin ──────────────────────────────────────────────────────────────

export function antreanKomunitas(status = 'menunggu') {
  return getDb().prepare(`
    SELECT k.id, k.topik, k.isi, k.status, k.dibuat_at AS dibuatPada, COALESCE(NULLIF(u.nama_tampil, ''), u.nama) AS nama, u.email
    FROM komunitas k JOIN users u ON u.id = k.user_id
    WHERE k.status = ? ORDER BY k.dibuat_at DESC LIMIT 200
  `).all(status);
}

export function tinjauKiriman(id, status) {
  if (status !== 'tampil' && status !== 'ditolak') return false;
  return getDb().prepare('UPDATE komunitas SET status = ?, ditinjau_at = ? WHERE id = ?')
    .run(status, now(), String(id ?? '')).changes > 0;
}
