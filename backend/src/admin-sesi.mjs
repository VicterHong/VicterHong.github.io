/**
 * Pintu masuk panel admin: passkey, lalu kode authenticator. Tanpa sandi.
 *
 * Passkey terikat ke alamat `localhost`, jadi halaman tiruan di alamat lain
 * tidak mendapat apa pun darinya. Panelnya sendiri hanya menjawab permintaan
 * dari server ini (lewat SSH tunnel).
 *
 * Passkey pertama didaftarkan dengan undangan sekali pakai dari terminal
 * server: `npm run admin -- panel --aksi undang`. Siapa pun yang bisa membuat
 * undangan sudah memegang server, jadi tidak ada kunci cadangan yang bisa bocor.
 */
import { createHash, randomBytes } from 'node:crypto';
import { config } from './config.mjs';
import { getDb, now, transaction } from './db.mjs';
import { clearCookie, parseCookies, sendJson, setCookie } from './http-util.mjs';
import { recordEvent } from './audit.mjs';
import { bersihkanChallenge, pakaiChallenge, simpanChallenge } from './auth-identities.mjs';
import { challengeBaru, hashChallenge, verifikasiAutentikasi, verifikasiRegistrasi } from './webauthn.mjs';
import { cabut2fa, mulaiEnrollment, selesaikanEnrollment, totpAktif, verifikasi2fa } from './totp-service.mjs';
import { buatQrDataUrl } from './qr.mjs';

export const IDENTITAS_ADMIN = 'panel-admin';
export const COOKIE_ADMIN = 'vivastic_admin';
const RP = 'localhost';
const MENIT = 60_000;
export const UMUR_SESI = 8 * 60 * MENIT;
export const BATAS_DIAM = 30 * MENIT;
const UMUR_SETENGAH = 10 * MENIT;   // sudah passkey, belum kode
const MASA_YAKIN = 10 * MENIT;
export const UMUR_UNDANGAN = 15 * MENIT;

const hash = (nilai) => createHash('sha256').update(String(nilai), 'utf8').digest('hex');
const peramban = (req) => String(req.headers['user-agent'] ?? '').slice(0, 300);

/**
 * Permintaan dari komputer ini, bukan dari internet. cloudflared juga
 * terhubung dari 127.0.0.1, jadi header perantaranya ikut diperiksa. Nama host
 * diperiksa supaya domain lain yang diarahkan ke 127.0.0.1 tidak lolos.
 */
export function dariLokal(req) {
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket?.remoteAddress ?? '')) return false;
  if (['cf-connecting-ip', 'cf-ray', 'cf-ipcountry', 'x-forwarded-for'].some((n) => req.headers[n])) return false;
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host ?? '');
}

export const duaLangkahAktif = () => totpAktif(IDENTITAS_ADMIN);
export const daftarPasskey = () => getDb().prepare('SELECT * FROM admin_passkey ORDER BY dibuat_at').all();

export function catatAdmin(req, action, outcome, detail = '') {
  recordEvent({ action, outcome, detail, ip: '127.0.0.1', userAgent: peramban(req) });
}

// ── Sesi ─────────────────────────────────────────────────────────────────────

function bacaSesi(req, lengkap) {
  const id = parseCookies(req)[COOKIE_ADMIN];
  if (!id) return null;
  const s = getDb().prepare('SELECT * FROM admin_sesi WHERE id_hash = ? AND lengkap = ?').get(hash(id), lengkap);
  if (!s) return null;
  const umur = now() - s.dibuat_at;
  if (umur > (lengkap ? UMUR_SESI : UMUR_SETENGAH) || now() - s.terakhir_at > BATAS_DIAM) {
    getDb().prepare('DELETE FROM admin_sesi WHERE id_hash = ?').run(s.id_hash);
    return null;
  }
  if (now() - s.terakhir_at > MENIT) {
    getDb().prepare('UPDATE admin_sesi SET terakhir_at = ? WHERE id_hash = ?').run(now(), s.id_hash);
  }
  return s;
}

export const sesiAdmin = (req) => bacaSesi(req, 1);

/** Satu-satunya penjaga rute admin. Tidak ada jalur kunci atau sandi. */
export const isAdmin = (req) => dariLokal(req) && duaLangkahAktif() && Boolean(sesiAdmin(req));

/** Sesi selalu diganti saat naik tingkat, jadi id lama tidak bisa dipakai lagi. */
function buatSesi(req, res, { passkeyId, lengkap }) {
  const db = getDb();
  const id = randomBytes(32).toString('base64url');
  const lama = parseCookies(req)[COOKIE_ADMIN];
  if (lama) db.prepare('DELETE FROM admin_sesi WHERE id_hash = ?').run(hash(lama));
  db.prepare('DELETE FROM admin_sesi WHERE dibuat_at < ? OR terakhir_at < ? OR (lengkap = 0 AND dibuat_at < ?)')
    .run(now() - UMUR_SESI, now() - BATAS_DIAM, now() - UMUR_SETENGAH);
  db.prepare(`
    INSERT INTO admin_sesi (id_hash, passkey_id, lengkap, dibuat_at, terakhir_at, yakin_sampai, user_agent)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(hash(id), passkeyId, lengkap, now(), now(), lengkap ? now() + MASA_YAKIN : 0, peramban(req));
  // Tanpa Secure: panel dibuka lewat http://localhost di dalam SSH tunnel.
  setCookie(res, COOKIE_ADMIN, id, { maxAgeSeconds: UMUR_SESI / 1000, secure: false, sameSite: 'Strict' });
}

export function keluarAdmin(req, res) {
  const id = parseCookies(req)[COOKIE_ADMIN];
  if (id && getDb().prepare('DELETE FROM admin_sesi WHERE id_hash = ?').run(hash(id)).changes) catatAdmin(req, 'admin_keluar', 'ok');
  clearCookie(res, COOKIE_ADMIN, { secure: false, sameSite: 'Strict' });
  return sendJson(res, 200, { ok: true });
}

// ── Undangan, dibuat dari terminal server ────────────────────────────────────

export function buatUndangan() {
  const kode = randomBytes(24).toString('base64url');
  transaction(() => {
    getDb().prepare('DELETE FROM admin_undangan').run();
    getDb().prepare('INSERT INTO admin_undangan (kode_hash, kedaluwarsa) VALUES (?, ?)').run(hash(kode), now() + UMUR_UNDANGAN);
  });
  return kode;
}

const undanganSah = (kode) => Boolean(kode && getDb()
  .prepare('SELECT 1 FROM admin_undangan WHERE kode_hash = ? AND kedaluwarsa > ?').get(hash(kode), now()));

/** Hapus semua passkey, authenticator dan sesi. Dipakai saat perangkat hilang. */
export function aturUlangPanel() {
  transaction(() => {
    for (const t of ['admin_passkey', 'admin_sesi', 'admin_undangan']) getDb().prepare(`DELETE FROM ${t}`).run();
  });
  cabut2fa(IDENTITAS_ADMIN);
}

// ── Passkey ──────────────────────────────────────────────────────────────────

const asal = (req) => [`http://${req.headers.host}`];

function tantangan(jenis, pemilik = '') {
  bersihkanChallenge();
  const challenge = challengeBaru();
  simpanChallenge({ id: hashChallenge(challenge), userId: pemilik, jenis });
  return challenge;
}

/** Tantangan dari jawaban browser. Hanya sah sekali dan untuk tujuan yang sama. */
function ambilTantangan(kredensial, jenis, pemilik = '') {
  let isi = null;
  try {
    isi = JSON.parse(Buffer.from(String(kredensial?.clientDataJSON ?? ''), 'base64url').toString('utf8'));
  } catch { /* ditolak di bawah */ }
  const baris = isi?.challenge ? pakaiChallenge(hashChallenge(String(isi.challenge))) : null;
  if (baris?.jenis !== jenis || baris.user_id !== pemilik) throw new Error('tantangan tidak sah');
  return String(isi.challenge);
}

const permintaanMasuk = (jenis, pemilik) => ({
  ok: true, challenge: tantangan(jenis, pemilik), rpId: RP, izinkan: daftarPasskey().map((p) => p.id),
});

function periksaPasskey(req, kredensial, jenis, pemilik) {
  const challenge = ambilTantangan(kredensial, jenis, pemilik);
  const p = getDb().prepare('SELECT * FROM admin_passkey WHERE id = ?').get(String(kredensial.id ?? ''));
  if (!p) throw new Error('passkey tidak dikenal');
  const { signCountBaru, clone } = verifikasiAutentikasi({
    ...kredensial, kunciPublik: p.kunci_publik, alg: p.alg, signCountTersimpan: p.sign_count,
    challenge, originDiizinkan: asal(req), rpId: RP, wajibVerifikasi: true,
  });
  if (clone) throw new Error('passkey terdeteksi disalin');
  getDb().prepare('UPDATE admin_passkey SET sign_count = ?, dipakai_at = ? WHERE id = ?').run(signCountBaru, now(), p.id);
  return p.id;
}

function tolakPasskey(req, res, err) {
  catatAdmin(req, 'admin_masuk', 'gagal', err.message);
  return sendJson(res, 401, { ok: false, error: 'passkey_ditolak', pesan: 'Passkey ditolak. Coba lagi.' });
}

/** Langkah berikutnya bagi browser: masuk, kode, atau pasang authenticator. */
export function keadaanMasuk(req, res) {
  const setengah = bacaSesi(req, 0);
  let langkah = daftarPasskey().length ? 'passkey' : 'undangan';
  if (isAdmin(req)) langkah = 'selesai';
  else if (setengah) langkah = duaLangkahAktif() ? 'kode' : 'pasang';
  return sendJson(res, 200, { ok: true, langkah });
}

export const mulaiMasuk = (_req, res) => sendJson(res, 200, permintaanMasuk('admin-masuk', ''));

export function selesaiMasuk(req, res, kredensial) {
  try {
    const passkeyId = periksaPasskey(req, kredensial, 'admin-masuk', '');
    buatSesi(req, res, { passkeyId, lengkap: 0 });
    return sendJson(res, 200, { ok: true, langkah: duaLangkahAktif() ? 'kode' : 'pasang' });
  } catch (err) {
    return tolakPasskey(req, res, err);
  }
}

export function masukKode(req, res, { kode }) {
  const s = bacaSesi(req, 0);
  if (!s) return sendJson(res, 401, { ok: false, error: 'ulangi', pesan: 'Waktunya habis. Mulai lagi dengan passkey.' });
  const hasil = verifikasi2fa(IDENTITAS_ADMIN, String(kode ?? ''), config, { ip: '127.0.0.1' });
  if (!hasil.ok) {
    catatAdmin(req, 'admin_masuk', 'gagal', 'kode salah');
    return sendJson(res, hasil.alasan === 'diblokir_sementara' ? 429 : 401, { ok: false, error: hasil.alasan, pesan: hasil.pesan });
  }
  buatSesi(req, res, { passkeyId: s.passkey_id, lengkap: 1 });
  catatAdmin(req, 'admin_masuk', 'ok');
  return sendJson(res, 200, { ok: true });
}

/** Authenticator hanya bisa dipasang selama belum ada yang aktif. */
export async function mulaiPasang(req, res) {
  if (!bacaSesi(req, 0) || duaLangkahAktif()) return sendJson(res, 403, { ok: false, error: 'tidak_bisa' });
  const { uri, secret } = mulaiEnrollment(IDENTITAS_ADMIN, config, { issuer: 'VIVASTIC Admin' });
  const qr = await buatQrDataUrl(uri);
  return sendJson(res, 200, { ok: true, secret, qr: qr.ok ? qr.dataUrl : null });
}

export function selesaiPasang(req, res, { kode }) {
  const s = bacaSesi(req, 0);
  if (!s || duaLangkahAktif()) return sendJson(res, 403, { ok: false, error: 'tidak_bisa' });
  const hasil = selesaikanEnrollment(IDENTITAS_ADMIN, String(kode ?? ''), config, { ip: '127.0.0.1' });
  if (!hasil.ok) return sendJson(res, 400, { ok: false, error: hasil.alasan, pesan: hasil.pesan });
  buatSesi(req, res, { passkeyId: s.passkey_id, lengkap: 1 });
  catatAdmin(req, 'admin_2fa', 'ok', 'dipasang');
  return sendJson(res, 200, { ok: true, kode_pemulihan: hasil.kode_pemulihan });
}

/**
 * Daftarkan passkey dengan undangan, atau dari dalam panel setelah konfirmasi.
 * Pemiliknya ikut disimpan di tantangan, jadi keduanya tidak bisa tertukar.
 */
function pendaftar(req, undangan) {
  if (undanganSah(undangan)) return `u:${hash(undangan)}`;
  const s = isAdmin(req) ? sesiAdmin(req) : null;
  return s && s.yakin_sampai > now() ? `s:${s.id_hash}` : null;
}

export function mulaiDaftar(req, res, { undangan }) {
  const pemilik = pendaftar(req, undangan);
  if (!pemilik) return sendJson(res, 403, { ok: false, error: 'undangan_tidak_sah', pesan: 'Undangan tidak berlaku lagi. Buat yang baru dari terminal server.' });
  return sendJson(res, 200, { ok: true, challenge: tantangan('admin-daftar', pemilik), rpId: RP, kecuali: daftarPasskey().map((p) => p.id) });
}

export function selesaiDaftar(req, res, { undangan, nama, ...kredensial }) {
  const pemilik = pendaftar(req, undangan);
  if (!pemilik) return sendJson(res, 403, { ok: false, error: 'undangan_tidak_sah', pesan: 'Undangan tidak berlaku lagi. Buat yang baru dari terminal server.' });
  let p;
  try {
    p = verifikasiRegistrasi({
      ...kredensial, challenge: ambilTantangan(kredensial, 'admin-daftar', pemilik),
      originDiizinkan: asal(req), rpId: RP, wajibVerifikasi: true,
    });
  } catch (err) {
    return tolakPasskey(req, res, err);
  }
  getDb().prepare('INSERT INTO admin_passkey (id, nama, kunci_publik, alg, sign_count, dibuat_at, dipakai_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(p.credentialId, String(nama ?? '').trim().slice(0, 60) || 'Passkey', p.kunciPublik, p.alg, p.signCount, now(), now());
  catatAdmin(req, 'admin_passkey', 'ok', 'didaftarkan');
  if (pemilik.startsWith('u:')) {
    getDb().prepare('DELETE FROM admin_undangan').run();
    buatSesi(req, res, { passkeyId: p.credentialId, lengkap: 0 });
  }
  return sendJson(res, 200, { ok: true, langkah: duaLangkahAktif() ? 'kode' : 'pasang' });
}

export function hapusPasskey(req, res, { id }) {
  if (daftarPasskey().length < 2) return sendJson(res, 409, { ok: false, error: 'passkey_terakhir', pesan: 'Tambahkan passkey lain dulu. Yang terakhir tidak bisa dihapus.' });
  getDb().prepare('DELETE FROM admin_passkey WHERE id = ?').run(String(id ?? ''));
  getDb().prepare('DELETE FROM admin_sesi WHERE passkey_id = ? AND id_hash <> ?').run(String(id ?? ''), sesiAdmin(req).id_hash);
  catatAdmin(req, 'admin_passkey', 'ok', 'dihapus');
  return sendJson(res, 200, { ok: true });
}

// ── Konfirmasi ulang sebelum tindakan yang tidak bisa dibatalkan ─────────────

/** Menjawab 403 dan mengembalikan false kalau passkey-nya perlu diminta lagi. */
export function sudahYakin(req, res) {
  if (sesiAdmin(req)?.yakin_sampai > now()) return true;
  sendJson(res, 403, { ok: false, error: 'perlu_konfirmasi' });
  return false;
}

export const mulaiYakin = (req, res) => sendJson(res, 200, permintaanMasuk('admin-yakin', sesiAdmin(req).id_hash));

export function selesaiYakin(req, res, kredensial) {
  const s = sesiAdmin(req);
  try {
    periksaPasskey(req, kredensial, 'admin-yakin', s.id_hash);
  } catch (err) {
    return tolakPasskey(req, res, err);
  }
  getDb().prepare('UPDATE admin_sesi SET yakin_sampai = ? WHERE id_hash = ?').run(now() + MASA_YAKIN, s.id_hash);
  return sendJson(res, 200, { ok: true });
}
