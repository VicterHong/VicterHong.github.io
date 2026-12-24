/**
 * Mengganti email dan sandi dari pengaturan akun.
 *
 * Masuk ke akun saja tidak cukup untuk keduanya: cookie sesi yang dicuri akan
 * bisa memindahkan akun ke tangan pencurinya. Pemiliknya membuktikan diri dengan
 * bukti terkuat yang ia punya, lihat buktiAkun().
 */
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { recordEvent } from './audit.mjs';
import { config } from './config.mjs';
import { getDb, now, transaction } from './db.mjs';
import { kirimEmailResetSandi, kirimKabarAkun, kirimKodeGantiEmail } from './email.mjs';
import { namaTempat } from './email/templates.mjs';
import { clientGeo, clientIp, parseCookies, readJson, safe, sendJson } from './http-util.mjs';
import { penggunaDariRequest } from './klien-routes.mjs';
import { lupakanPeramban } from './perangkat-baru.mjs';
import { checkRateLimit } from './rate-limit.mjs';
import { hashSession } from './sessions.mjs';
import { totpAktif, verifikasi2fa } from './totp-service.mjs';
import { buatTokenReset, cariPengguna, emailValid, normalEmail, penggunaById, periksaSandi, ubahSandi, verifyPassword } from './users.mjs';

const KODE_MENIT = 15;
const PALING_SALAH = 5;
const KIRIM = { limit: 5, windowMs: 3_600_000 };
const TEBAK = { limit: 10, windowMs: 15 * 60_000 };

const tolak = (res, status, error, message, lain = {}) => sendJson(res, status, { ok: false, error, message, ...lain });
const terlaluSering = (res) => tolak(res, 429, 'terlalu_sering', 'Terlalu banyak percobaan. Tunggu sebentar, lalu coba lagi.');
const jejak = (req) => ({ ip: clientIp(req), userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300) });

/** "rina@contoh.id" menjadi "r***a@contoh.id". */
export function samarkan(email) {
  const [lokal, domain] = String(email).split('@');
  return `${lokal[0]}***${lokal.length > 2 ? lokal.at(-1) : ''}@${domain}`;
}

/**
 * Bukti yang diminta sebelum email akun diganti.
 *   pemilik  haknya terikat ke email di konfigurasi server, jadi tidak bisa pindah
 *   2fa      kode dari aplikasi authenticator
 *   sandi    sandi yang sekarang
 *   email    kode yang dikirim ke email lama
 *   bantuan  akun tanpa kotak masuk (alamat buatan .invalid)
 */
export function buktiAkun({ email, sandi_pada: sandi }) {
  if (config.ownerEmails.includes(email)) return 'pemilik';
  if (totpAktif(email)) return '2fa';
  if (sandi) return 'sandi';
  return email.endsWith('.invalid') ? 'bantuan' : 'email';
}

/** Kabar ke pemilik setelah akunnya berubah. Tidak ditunggu dan tidak menggagalkan apa pun. */
export function kabari(req, { ke, nama, judul, keterangan }) {
  if (ke.endsWith('.invalid')) return;
  Promise.resolve(kirimKabarAkun({ ke, nama, judul, keterangan, waktu: now(), lokasi: namaTempat(clientGeo(req)), ip: clientIp(req) }))
    .catch((err) => console.error('[akun] kabar gagal dikirim:', err?.message ?? err));
}

/** True setelah penolakannya dikirim, false kalau kodenya cocok. */
function gagal2fa(req, res, email, kode) {
  if (!String(kode ?? '').trim()) {
    tolak(res, 403, 'perlu_2fa', 'Masukkan kode dari aplikasi authenticator Anda.');
    return true;
  }
  const hasil = verifikasi2fa(email, kode, config, { ip: clientIp(req), cekReplay: false });
  if (!hasil.ok) tolak(res, 400, hasil.alasan ?? 'kode_salah', hasil.pesan ?? 'Kode tidak cocok.', { bidang: 'kode_2fa' });
  return !hasil.ok;
}

const hashKode = (userId, email, kode) => createHmac('sha256', config.secret).update(`ganti-email:${userId}:${email}:${kode}`).digest('hex');
const sama = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const kodeBaru = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

/**
 * Pindahkan semua yang terikat ke alamat email. Token, pembayaran, penawaran dan
 * verifikasi dua langkah dicari lewat email, jadi semuanya ikut dalam satu
 * transaksi: kalau satu gagal, tidak ada yang berubah.
 */
export function pindahkanEmail(userId, lama, baru) {
  transaction(() => {
    const db = getDb();
    db.prepare('UPDATE users SET email = ? WHERE id = ? AND email = ?').run(baru, userId, lama);
    db.prepare('UPDATE tokens SET issued_to = ? WHERE lower(issued_to) = ?').run(baru, lama);
    db.prepare('UPDATE payments SET email = ? WHERE lower(email) = ?').run(baru, lama);
    db.prepare('UPDATE penawaran SET email = ? WHERE lower(email) = ?').run(baru, lama);
    db.prepare('UPDATE sales_leads SET email = ? WHERE lower(email) = ?').run(baru, lama);
    for (const tabel of ['totp_secrets', 'totp_recovery', 'totp_attempts']) {
      // Sisa milik alamat baru, misalnya dari akun yang sudah dihapus, tidak boleh ikut terpakai.
      db.prepare(`DELETE FROM ${tabel} WHERE identity = ?`).run(baru);
      db.prepare(`UPDATE ${tabel} SET identity = ? WHERE identity = ?`).run(baru, lama);
    }
    // Dicari dengan email saat akun dihapus permanen (purge-akun.mjs).
    db.prepare(`
      UPDATE analytics_events SET metadata = json_set(metadata, '$.email', ?)
      WHERE CASE WHEN json_valid(metadata) THEN lower(json_extract(metadata, '$.email')) END = ?
    `).run(baru, lama);
    // Tautan atur ulang sandi yang terkirim ke alamat lama tidak berlaku lagi.
    db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM ganti_email WHERE user_id = ?').run(userId);
  });
}

/** Alamat baru yang tidak pernah dikonfirmasi tidak perlu disimpan. Dipanggil setiap jam dari server.mjs. */
export const bersihkanGantiEmail = () => getDb().prepare('DELETE FROM ganti_email WHERE kedaluwarsa < ?').run(now()).changes;

export function ruteAkun() {
  const wajibMasuk = (fn) => safe(async (req, res) => {
    const sesi = penggunaDariRequest(req);
    if (!sesi) return tolak(res, 401, 'belum_masuk', 'Sesi Anda berakhir. Masuk lagi untuk melanjutkan.');
    return fn(req, res, { ...penggunaById(sesi.id), dibatasi: sesi.dibatasi });
  });

  return [
    {
      method: 'POST', pattern: '/api/auth/email/mulai',
      handler: wajibMasuk(async (req, res, p) => {
        const isi = await readJson(req).catch(() => ({}));
        const email = normalEmail(isi.email);
        const bukti = buktiAkun(p);
        if (p.dibatasi) return tolak(res, 403, 'akun_dibatasi', 'Akun Anda sedang dibatasi, jadi emailnya belum bisa diganti.');
        if (bukti === 'pemilik') return tolak(res, 409, 'email_pemilik', 'Email pemilik situs diatur di server, jadi tidak bisa diganti dari sini.');
        if (bukti === 'bantuan') return tolak(res, 409, 'perlu_bantuan', 'Akun ini belum punya email. Tulis ke vivastic.id@gmail.com supaya kami bantu.');
        if (!emailValid(email) || email.endsWith('.invalid')) return tolak(res, 400, 'email_tidak_valid', 'Periksa alamat emailnya.', { bidang: 'email' });
        if (email === p.email) return tolak(res, 400, 'email_sama', 'Itu email yang sekarang dipakai.', { bidang: 'email' });

        if (!checkRateLimit(`bukti:${p.id}`, TEBAK).allowed) return terlaluSering(res);
        if (bukti === '2fa' && gagal2fa(req, res, p.email, isi.kode_2fa)) return;
        if (bukti === 'sandi' && !await verifyPassword(String(isi.sandi ?? ''), p.password_hash)) {
          return tolak(res, 400, 'sandi_salah', 'Sandinya tidak cocok.', { bidang: 'sandi' });
        }
        // Diperiksa setelah buktinya, supaya sesi curian tidak bisa dipakai mencari email yang terdaftar.
        if (cariPengguna(email)) return tolak(res, 409, 'email_dipakai', 'Email itu sudah dipakai akun lain.', { bidang: 'email' });
        if (!checkRateLimit(`ganti-email:${p.id}`, KIRIM).allowed || !checkRateLimit(`ganti-email-ke:${email}`, KIRIM).allowed) return terlaluSering(res);

        const [kode, kodeLama] = [kodeBaru(), bukti === 'email' ? kodeBaru() : null];
        const asal = { ...clientGeo(req), ip: clientIp(req) };
        const db = getDb();
        db.prepare('DELETE FROM ganti_email WHERE user_id = ? OR kedaluwarsa < ?').run(p.id, now());
        db.prepare('INSERT INTO ganti_email (user_id, email_baru, kode_hash, kode_lama_hash, kedaluwarsa) VALUES (?, ?, ?, ?, ?)')
          .run(p.id, email, hashKode(p.id, email, kode), kodeLama && hashKode(p.id, p.email, kodeLama), now() + KODE_MENIT * 60_000);
        // Nama akun tidak dicetak ke alamat baru: siapa pun bisa menulis pesan di nama, lalu mengirimnya ke orang lain.
        const kiriman = await Promise.all([
          kirimKodeGantiEmail({ ke: email, kode, berlakuMenit: KODE_MENIT, asal, keterangan: 'Masukkan kode di atas di pengaturan akun untuk memakai alamat ini sebagai email akun VIVASTIC Anda.' }),
          kodeLama && kirimKodeGantiEmail({ ke: p.email, nama: p.nama, kode: kodeLama, berlakuMenit: KODE_MENIT, asal, keterangan: `Masukkan kode di atas untuk menyetujui penggantian email akun ini ke ${samarkan(email)}.` }),
        ]);
        const terkirim = kiriman.every((k) => !k || k.ok);
        recordEvent({ userId: p.id, action: 'auth_email_minta', outcome: terkirim ? 'dikirim' : 'email_gagal', ...jejak(req) });
        if (!terkirim) {
          db.prepare('DELETE FROM ganti_email WHERE user_id = ?').run(p.id);
          return tolak(res, 502, 'email_gagal', 'Kodenya belum bisa dikirim. Email akun Anda tidak berubah. Coba lagi nanti.');
        }
        return sendJson(res, 200, { ok: true, email, kode_lama: Boolean(kodeLama), email_lama: p.email, berlaku_menit: KODE_MENIT });
      }),
    },
    {
      method: 'POST', pattern: '/api/auth/email/selesai',
      handler: wajibMasuk(async (req, res, p) => {
        const isi = await readJson(req).catch(() => ({}));
        const db = getDb();
        const minta = db.prepare('SELECT * FROM ganti_email WHERE user_id = ? AND kedaluwarsa > ?').get(p.id, now());
        if (!minta || p.dibatasi) return tolak(res, 410, 'kode_kedaluwarsa', 'Kodenya sudah tidak berlaku. Minta kode baru.');

        const cocok = (kode, email, hash) => sama(hashKode(p.id, email, String(kode ?? '').replace(/\D/g, '')), hash);
        if (!cocok(isi.kode, minta.email_baru, minta.kode_hash) || (minta.kode_lama_hash && !cocok(isi.kode_lama, p.email, minta.kode_lama_hash))) {
          const sisa = PALING_SALAH - minta.salah - 1;
          if (sisa > 0) db.prepare('UPDATE ganti_email SET salah = salah + 1 WHERE user_id = ?').run(p.id);
          else db.prepare('DELETE FROM ganti_email WHERE user_id = ?').run(p.id);
          return sisa > 0
            ? tolak(res, 400, 'kode_salah', `Kodenya tidak cocok. Sisa ${sisa} percobaan.`, { bidang: 'kode' })
            : tolak(res, 410, 'kode_kedaluwarsa', 'Terlalu banyak kode yang salah. Minta kode baru.');
        }
        // Alamatnya bisa terdaftar di antara dua langkah ini. UNIQUE di database yang memutuskan.
        try {
          pindahkanEmail(p.id, p.email, minta.email_baru);
        } catch (err) {
          if (!/UNIQUE/i.test(err.message)) throw err;
          return tolak(res, 409, 'email_dipakai', 'Email itu sudah dipakai akun lain.');
        }
        recordEvent({ userId: p.id, action: 'auth_email_ganti', outcome: 'ok', ...jejak(req) });
        kabari(req, {
          ke: p.email, nama: p.nama, judul: 'Email akun Anda diganti',
          keterangan: `Akun VIVASTIC ini sekarang memakai ${samarkan(minta.email_baru)}. Email dari kami dikirim ke sana mulai sekarang.`,
        });
        return sendJson(res, 200, { ok: true, email: minta.email_baru });
      }),
    },
    {
      method: 'POST', pattern: '/api/auth/sandi/ganti',
      handler: wajibMasuk(async (req, res, p) => {
        const { sandi_lama: lama, sandi_baru: baru, kode_2fa: kode } = await readJson(req).catch(() => ({}));
        if (!p.sandi_pada) return tolak(res, 409, 'belum_ada_sandi', 'Akun ini belum punya sandi.');
        const periksa = periksaSandi(String(baru ?? ''));
        if (!periksa.ok) return tolak(res, 400, 'sandi_tidak_valid', periksa.pesan, { bidang: 'sandi_baru' });
        if (!checkRateLimit(`bukti:${p.id}`, TEBAK).allowed) return terlaluSering(res);
        if (!await verifyPassword(String(lama ?? ''), p.password_hash)) return tolak(res, 400, 'sandi_salah', 'Sandi sekarang tidak cocok.', { bidang: 'sandi_lama' });
        if (lama === baru) return tolak(res, 400, 'sandi_sama', 'Sandi baru harus berbeda dari yang sekarang.', { bidang: 'sandi_baru' });
        if (totpAktif(p.email) && gagal2fa(req, res, p.email, kode)) return;

        await ubahSandi(p.id, baru);
        const sesiIni = hashSession(parseCookies(req).portfolio_session ?? '', config.secret);
        const keluar = getDb().prepare('DELETE FROM sessions WHERE token_id = ? AND id <> ?').run(p.token_id, sesiIni).changes;
        getDb().prepare('DELETE FROM password_resets WHERE user_id = ?').run(p.id);
        lupakanPeramban(req, res, p.id);
        recordEvent({ userId: p.id, action: 'auth_sandi_ganti', outcome: 'ok', ...jejak(req) });
        kabari(req, { ke: p.email, nama: p.nama, judul: 'Sandi akun Anda diganti', keterangan: 'Sandi akun VIVASTIC Anda baru saja diganti. Perangkat lain otomatis keluar.' });
        return sendJson(res, 200, { ok: true, perangkat_keluar: Number(keluar) });
      }),
    },
    {
      // Akun yang sudah masuk tidak perlu mengetik emailnya lagi di halaman Lupa sandi.
      method: 'POST', pattern: '/api/auth/sandi/tautan',
      handler: wajibMasuk(async (req, res, p) => {
        if (p.email.endsWith('.invalid')) return tolak(res, 409, 'perlu_bantuan', 'Akun ini belum punya email untuk menerima tautannya.');
        if (!checkRateLimit(`tautan-sandi:${p.id}`, KIRIM).allowed) return terlaluSering(res);
        const { ok } = await kirimEmailResetSandi({ ke: p.email, nama: p.nama, token: buatTokenReset(p.id) });
        recordEvent({ userId: p.id, action: 'auth_lupa_sandi', outcome: ok ? 'dikirim' : 'email_gagal', ...jejak(req) });
        return ok ? sendJson(res, 200, { ok: true, email: p.email }) : tolak(res, 502, 'email_gagal', 'Tautannya belum bisa dikirim. Coba lagi nanti.');
      }),
    },
  ];
}
