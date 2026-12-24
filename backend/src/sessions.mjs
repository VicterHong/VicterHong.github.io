/**
 * Manajemen sesi cookie-based.
 *
 * Session = httpOnly Secure SameSite cookie yang berisi session ID acak.
 * Setiap sesi terhubung ke satu token. maxDevices = batas sesi aktif per token.
 *
 * Tidak pakai dependency eksternal — hanya modul bawaan Node.
 */

import { randomBytes, createHash } from 'node:crypto';
import { getDb, now, transaction } from './db.mjs';

/**
 * Jendela sudo — berapa lama satu verifikasi 2FA berlaku untuk aksi sensitif.
 *
 * Dipakai di dua tempat: sesi baru yang BARU melewati 2FA (langsung sudo),
 * dan step-up yang memverifikasi ulang sebelum pembayaran. Satu konstanta
 * supaya kedua jalur tidak pernah berbeda jendela.
 */
export const SUDO_MS = 30 * 60 * 1000;

/** Pilihan lama tetap masuk, dalam jam: sehari, seminggu, sebulan. */
export const PILIHAN_SESI = [24, 168, 720];

/** Lama sesi akun ini. Pilihan pemiliknya, atau bawaan server. */
export const jamSesi = (pengguna, bawaan) => (PILIHAN_SESI.includes(pengguna?.sesi_jam) ? pengguna.sesi_jam : bawaan);

/**
 * Simpan pilihan lama sesi.
 *
 * Memperpendek langsung berlaku untuk semua sesi. Memperpanjang baru berlaku saat
 * masuk berikutnya, supaya cookie yang dicuri tidak bisa memperpanjang dirinya.
 */
export function aturLamaSesi({ userId, tokenId, jam, sesiIni = '' }) {
  const lama = jam * 3_600_000;
  transaction(() => {
    getDb().prepare('UPDATE users SET sesi_jam = ? WHERE id = ?').run(jam, userId);
    getDb().prepare(`
      UPDATE sessions SET expires_at = min(expires_at, CASE WHEN id = ? THEN ? ELSE created_at END + ?)
      WHERE token_id = ?
    `).run(sesiIni, now(), lama, tokenId);
  });
}

/** ID acak untuk sesi (256-bit, hex). */
function sessionId() {
  return 'sess_' + randomBytes(32).toString('hex');
}

/**
 * Hash session ID untuk penyimpanan (tidak simpan plaintext session ID).
 *
 * ── KENAPA DIEKSPOR ─────────────────────────────────────────────────────────
 * Halaman akun perlu tahu sesi MANA yang sedang dipakai browser ini, supaya
 * bisa menandainya "Perangkat ini" dan mencegahnya dicabut dari daftar.
 *
 * Untuk itu, session_id dari cookie harus di-hash dengan cara yang PERSIS
 * sama seperti saat pembuatan sesi — kalau tidak, hash-nya tidak akan cocok
 * dengan kolom `id` dan pencocokan gagal.
 *
 * Menyalin logikanya ke berkas lain akan berbahaya: mengubah format hash di
 * sini (misalnya menambah salt) akan membuat salinannya diam-diam tidak
 * cocok lagi. Mengekspornya membuat hanya ada SATU definisi.
 */
export function hashSession(id, secret) {
  return createHash('sha256').update(`${secret}:${id}`).digest('hex');
}

/**
 * Buat sesi baru untuk token.
 * Kalau sudah mencapai maxDevices, hapus sesi paling lama (FIFO).
 *
 * `gantikan` adalah ID sesi lama dari cookie peramban ini. Tanpa itu, peramban
 * yang masuk dua kali tercatat sebagai dua perangkat dan memakan dua jatah.
 */
export function createSession({
  tokenId, secret, deviceFp = '', ip = '', country = '', userAgent = '',
  kota = '', wilayah = '', asn = '', zonaWaktu = '', org = '',
  platform = '', model = '', jenis = '',
  durationHours = 24, maxDevices = null,
  sudoMs = 0, gantikan = '',
}) {
  const id = sessionId();
  const at = now();
  const expiresAt = at + durationHours * 3_600_000;

  // ── SUDO MODE ─────────────────────────────────────────────────────────────
  // Login yang BARU SAJA melewati 2FA sudah membuktikan faktor kedua, jadi
  // sesinya langsung "sudo" — pengguna tidak diminta memasukkan kode dua kali
  // berturut-turut. Login tanpa 2FA (atau sesi token biasa) memulai dengan 0:
  // aksi sensitif akan meminta verifikasi lebih dulu.
  const sudoUntil = sudoMs > 0 ? at + sudoMs : 0;

  // Kalau maxDevices tidak disediakan, baca dari token row
  let effectiveMaxDevices = maxDevices;
  if (effectiveMaxDevices === null || effectiveMaxDevices === undefined) {
    const tokenRow = getDb().prepare('SELECT max_devices FROM tokens WHERE id = ?').get(tokenId);
    effectiveMaxDevices = tokenRow?.max_devices ?? 3;
  }

  transaction(() => {
    if (gantikan) {
      getDb().prepare('DELETE FROM sessions WHERE id = ? AND token_id = ?').run(hashSession(gantikan, secret), tokenId);
    }
    // Hitung sesi aktif token ini (yang belum expired)
    const at = now();
    const active = getDb().prepare(
      'SELECT COUNT(*) as n FROM sessions WHERE token_id = ? AND expires_at > ?'
    ).get(tokenId, at).n;

    // Kalau penuh, hapus sesi paling lama (yang belum expired)
    if (active >= effectiveMaxDevices) {
      const toRemove = getDb().prepare(
        'SELECT id FROM sessions WHERE token_id = ? AND expires_at > ? ORDER BY created_at ASC LIMIT ?'
      ).all(tokenId, at, active - effectiveMaxDevices + 1);
      for (const row of toRemove) {
        getDb().prepare('DELETE FROM sessions WHERE id = ?').run(row.id);
      }
    }

    getDb().prepare(`
      INSERT INTO sessions (
        id, token_id, device_fp, ip, country, user_agent,
        kota, wilayah, asn, zona_waktu, org,
        platform, model, jenis,
        created_at, last_seen, expires_at, sudo_until
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      hashSession(id, secret), tokenId, deviceFp, ip, country, userAgent,
      kota, wilayah, asn, zonaWaktu, org,
      platform, model, jenis,
      at, at, expiresAt, sudoUntil,
    );
  });

  return { id, expiresAt };
}

/**
 * Validasi session ID dari cookie.
 * Mengembalikan { tokenRow, sessionRow } atau null kalau tidak valid.
 */
export function validateSession(sessionId, secret) {
  if (!sessionId || !secret) return null;
  const hash = hashSession(sessionId, secret);
  const at = now();

  const session = getDb().prepare('SELECT * FROM sessions WHERE id = ? AND expires_at > ?').get(hash, at) ?? null;
  if (!session) return null;

  // Update last_seen — TAPI hanya kalau sudah lebih dari 60 detik.
  //
  // A5: sebelumnya baris ini menulis pada SETIAP request terautentikasi.
  // Setiap tulis = satu commit = satu fsync (dengan synchronous=FULL).
  // Di disk VPS, fsync memakan 1-10 ms dan selama itu event loop BLOKIR.
  // Pada 8 req/detik itu berarti lantai latensi yang tidak perlu.
  //
  // 60 detik dipilih karena: last_seen dipakai untuk menampilkan "terakhir
  // aktif" dan membersihkan sesi kedaluwarsa — resolusi 1 menit sudah lebih
  // dari cukup untuk keduanya. Presisi detik tidak memberi manfaat apa pun
  // yang sebanding dengan biaya fsync per request.
  if (at - Number(session.last_seen ?? 0) > 60_000) {
    getDb().prepare('UPDATE sessions SET last_seen = ? WHERE id = ?').run(at, hash);
  }

  // Ambil token terkait
  const token = getDb().prepare('SELECT * FROM tokens WHERE id = ?').get(session.token_id) ?? null;
  if (!token) return null;

  if (token.scopes) {
    try { token.scopes = JSON.parse(token.scopes); } catch { token.scopes = [token.project_slug]; }
  }

  return { tokenRow: token, sessionRow: session };
}

/** A shareable project/payment token is not an account login credential. */
export function validateAccountSession(sessionId, secret) {
  const result = validateSession(sessionId, secret);
  if (!result) return null;
  // 'dibatasi' masih memegang sesi akun (lihat akun-status.mjs). Status
  // ditulis di sini sebagai daftar SQL, bukan lewat bolehMasuk(), supaya
  // modul sesi tidak bergantung pada modul status akun.
  const user = getDb().prepare(
    "SELECT token_id FROM users WHERE email=? AND status IN ('aktif','dibatasi')"
  ).get(result.tokenRow.issued_to);
  return user?.token_id === result.tokenRow.id ? result : null;
}

/**
 * Hapus sesi (logout atau revoke).
 */
export function destroySession(sessionId, secret) {
  if (!sessionId || !secret) return false;
  const hash = hashSession(sessionId, secret);
  const info = getDb().prepare('DELETE FROM sessions WHERE id = ?').run(hash);
  return info.changes > 0;
}

/**
 /**
  * Beri jendela sudo pada satu sesi (step-up 2FA berhasil).
  *
  * `sessionId` adalah ID MENTAH dari cookie — di-hash di sini supaya pemanggil
  * tidak perlu tahu format penyimpanannya.
  */
 export function setSudoUntil(sessionId, secret, ms) {
   if (!sessionId || !secret || !(ms > 0)) return false;
   const hash = hashSession(sessionId, secret);
   const info = getDb().prepare(
     'UPDATE sessions SET sudo_until = ? WHERE id = ? AND expires_at > ?'
   ).run(now() + ms, hash, now());
   return info.changes > 0;
 }

 /** Apakah sesi ini sedang dalam jendela sudo? */
 export function sudoAktif(sessionRow) {
   if (!sessionRow) return false;
   return Number(sessionRow.sudo_until ?? 0) > now();
 }

 /**
 * Hapus semua sesi expired (cleanup).
 */
export function cleanupExpiredSessions() {
  const at = now();
  const info = getDb().prepare('DELETE FROM sessions WHERE expires_at <= ?').run(at);
  return info.changes;
}

/**
 * Hitung sesi aktif per token.
 */
export function countSessions(tokenId) {
  const at = now();
  return getDb().prepare(
    'SELECT COUNT(*) as n FROM sessions WHERE token_id = ? AND expires_at > ?'
  ).get(tokenId, at).n;
}
