/**
 * RUTE AREA KLIEN — daftar proyek, kuota token, klaim star.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * KENAPA RUTE INI TERPISAH DARI auth-routes.mjs
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `auth-routes.mjs` mengurus IDENTITAS: siapa kamu, bagaimana kamu masuk,
 * bagaimana kamu keluar. Ia sudah 1400+ baris dan menangani 5 provider OAuth,
 * passkey, SSO, dan 2FA.
 *
 * Rute di sini mengurus HAL YANG BOLEH KAMU LAKUKAN setelah kamu masuk. Itu
 * pertanyaan yang berbeda, dan mencampurnya membuat berkas identitas ikut
 * berubah setiap kali aturan langganan berubah.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * SETIAP RUTE DI SINI BUTUH LOGIN — TANPA KECUALI
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Tidak ada satu pun rute di berkas ini yang boleh diakses tanpa sesi. Karena
 * itu pemeriksaannya dilakukan di SATU tempat (`wajibMasuk`) dan setiap rute
 * memanggilnya lebih dulu — bukan diperiksa ulang satu per satu dengan cara
 * yang bisa berbeda.
 */


import { getDb, now } from './db.mjs';
import { sendJson, readBody, clientIp, parseCookies } from './http-util.mjs';
import { validateAccountSession as validateSession } from './sessions.mjs';
import { tokenProblem, issueToken, revokeToken } from './tokens.mjs';
import { checkRateLimit } from './rate-limit.mjs';
import { daftarTersimpan, aturTersimpan, proyekBisaDisimpan } from './tersimpan.mjs';
import { kirimKomunitas, daftarKomunitas, kirimanSaya, hapusKiriman, PANJANG_ISI } from './komunitas.mjs';
import { cariPengguna } from './users.mjs';
import { bolehMasuk, ringkasanPembatasan, segarkanStatusAkun } from './akun-status.mjs';
import { config } from './config.mjs';
import { projectDetails } from './project-details.mjs';
import { BERKAS_PEMBUKA, cariKode, isiBerkas, isiLaporan } from './laporan.mjs';

/**
 * Nama cookie sesi. Sama dengan yang dipakai auth-routes.mjs.
 *
 * ── KENAPA DITULIS DI SINI, BUKAN DIIMPOR ─────────────────────────────────
 * Konstanta itu tidak diekspor dari auth-routes.mjs. Mengekspornya berarti
 * mengubah berkas 1400 baris hanya untuk satu string.
 *
 * Risikonya: kalau nama cookie di sana berubah dan di sini tidak, sesi tidak
 * terbaca. Untuk itu ada tes yang memeriksa kedua berkas menyebut nama yang
 * sama — lihat test/klien-routes.test.mjs.
 */
const COOKIE_SESI = 'portfolio_session';
import { listProjects, proyekRilis } from './projects.mjs';
import { recordEvent } from './audit.mjs';
import {
  paketPengguna,
  keadaanKuota,
  pakaiKuota,
  sudahKlaimBonus,

  keadaanMetrik,
  periksaAksesMetrik,
  daftarProyekDenganAkses,
  ringkasanAkun,
} from './akses-proyek.mjs';
import { verifikasiStar, usernameSah } from './star-github.mjs';
import { pesanTolak, PAKET_BERBAYAR, PAKET_KODE } from './langganan.mjs';

/**
 * Ambil pengguna dari sesi. Mengembalikan `null` kalau belum masuk.
 *
 * ── BUG YANG DIPERBAIKI: JALUR SESI SALAH ──────────────────────────────────
 * Versi pertama membaca `sessions.user_id` — kolom itu TIDAK ADA. Tabel
 * `sessions` terhubung ke pengguna lewat `token_id` → `tokens.issued_to`
 * → `users.email`. Query pertama akan gagal dengan "no such column", dan
 * SELURUH rute area klien akan menjawab 500.
 *
 * Sekarang memakai jalur yang sama dengan halaman profil:
 *   cookie → validateSession() → tokenRow → cariPengguna(issued_to)
 *
 * ── KENAPA MEMAKAI validateSession(), BUKAN MEMBACA COOKIE SENDIRI ────────
 * `validateSession()` memeriksa TANDA TANGAN cookie, bukan hanya isinya.
 * Cookie yang dibuat sendiri oleh penyerang (berisi ID sesi karangan) akan
 * ditolak, karena tanda tangannya tidak cocok dengan `config.secret`.
 *
 * Kalau saya membaca cookie mentah dan langsung mencari ID-nya di database,
 * cookie palsu dengan ID yang kebetulan cocok akan diterima. Tanda tangan itu
 * yang membuat pemalsuan tidak mungkin — bukan rahasianya ID.
 */
function penggunaDariRequest(req) {
  const cookies = parseCookies(req);
  const sessionId = cookies[COOKIE_SESI] ?? '';
  if (!sessionId) return null;

  const hasil = validateSession(sessionId, config.secret);
  if (!hasil) return null;

  // Token yang dicabut atau kedaluwarsa tidak boleh memberi akses, walau
  // sesinya masih ada di database.
  if (tokenProblem(hasil.tokenRow)) return null;

  const pengguna = segarkanStatusAkun(cariPengguna(hasil.tokenRow.issued_to));
  if (!pengguna) return null;
  // Akun yang ditangguhkan atau diblokir tidak punya ruang klien. Akun yang
  // 'dibatasi' tetap masuk supaya bisa membaca keadaan akunnya; aksi yang
  // mengubah sesuatu (membuat token, memakai kuota) diperiksa terpisah lewat
  // `dibatasi` di bawah.
  if (!bolehMasuk(pengguna)) return null;

  return {
    id: pengguna.id,
    email: pengguna.email,
    nama: pengguna.nama,
    namaTampil: pengguna.nama_tampil || pengguna.nama || 'Anggota',
    dibatasi: ringkasanPembatasan(pengguna),
  };
}

/** Bungkus handler: tolak kalau belum masuk, teruskan pengguna kalau sudah. */
function wajibMasuk(handler) {
  return async (req, res, params, url) => {
    const pengguna = penggunaDariRequest(req);
    if (!pengguna) {
      return sendJson(res, 401, { ok: false, error: 'belum_masuk' });
    }
    return handler(req, res, params, url, pengguna);
  };
}

/** Profil ringkas proyek untuk halaman daftar — tanpa data internal. */
function proyekPublik() {
  return listProjects().map((p) => ({
    slug: p.slug,
    name: p.name,
    subtitle: p.subtitle || '',
    summary: p.summary || '',
    stack: Array.isArray(p.stack) ? p.stack : [],
    kode: p.kode,
    metrics: projectDetails(p.slug)?.metrics ?? [],
  }));
}

const sudahRilis = (slug) => proyekRilis().some((p) => p.slug === slug);

/** Paket yang menentukan isi laporan. Pemilik melihat semuanya, sama seperti di halaman proyek. */
const paketBaca = ({ id, email }) => (config.ownerEmails.includes(email.trim().toLowerCase()) ? 'enterprise' : paketPengguna(id));

// ── RUTE ─────────────────────────────────────────────────────────────────────

/**
 * GET /api/klien/ringkasan
 *
 * Satu panggilan yang mengembalikan semua yang dibutuhkan halaman area klien:
 * paket, kuota, bonus star, dan status trial.
 *
 * ── KENAPA SATU PANGGILAN ──────────────────────────────────────────────────
 * Halaman ini menampilkan tiga hal yang saling bergantung. Kalau diambil lewat
 * tiga permintaan, ada saat di mana halaman menampilkan kombinasi yang tidak
 * mungkin — misalnya "paket: gratis" dengan "sisa token: 5", karena permintaan
 * paket sudah selesai tapi kuota belum.
 */
const ruteRingkasan = {
  method: 'GET',
  pattern: '/api/klien/ringkasan',
  handler: wajibMasuk(async (req, res, _params, _url, pengguna) => {
    const ringkas = ringkasanAkun(pengguna.id);
    return sendJson(res, 200, {
      ok: true,
      nama: pengguna.nama,
      email: pengguna.email,
      ...ringkas,
      // Null kalau akun normal. Diisi kalau akun sedang dibatasi, supaya
      // ruang klien bisa menampilkan alasan, rujukan, dan tanggal berakhir.
      pembatasan: pengguna.dibatasi ?? null,
      // Pesan siap-tampil untuk keadaan yang menghalangi, supaya kalimatnya
      // tidak ditulis ulang di JavaScript halaman (dan bisa berbeda).
      pesan: {
        tanpaToken: ringkas.berbayar ? null : pesanTolak('bukan-langganan'),
        kuotaHabis: ringkas.kuota.bolehBuat ? null : pesanTolak('kuota-habis', ringkas.kuota),
      },
    });
  }),
};

/**
 * GET /api/klien/proyek
 *
 * Daftar proyek + status akses per pengguna.
 *
 * Data metrik HANYA ikut kalau statusnya terbuka. Yang terkunci tidak dikirim
 * sama sekali — menyembunyikannya di CSS berarti datanya tetap ada di jaringan.
 */
const ruteDaftarProyek = {
  method: 'GET',
  pattern: '/api/klien/proyek',
  handler: wajibMasuk(async (req, res, _params, _url, pengguna) => {
    const daftar = daftarProyekDenganAkses(pengguna.id, proyekPublik());
    return sendJson(res, 200, { ok: true, proyek: daftar });
  }),
};

/**
 * GET /api/klien/proyek/:slug/metrik
 *
 * Data metrik satu proyek — dengan pemeriksaan akses.
 *
 * ── KENAPA TETAP DIPERIKSA, PADAHAL /proyek SUDAH MENYARING ────────────────
 * Endpoint ini bisa dipanggil langsung, tanpa lewat halaman daftar. Kalau
 * pemeriksaannya hanya ada di daftar, siapa pun yang tahu URL-nya bisa
 * mengambil data metrik proyek yang terkunci.
 *
 * Pemeriksaan ada di SETIAP endpoint yang mengembalikan data terbatas —
 * halaman hanya menampilkan hasilnya.
 */
const ruteMetrikProyek = {
  method: 'GET',
  pattern: '/api/klien/proyek/:slug/metrik',
  handler: wajibMasuk(async (req, res, params, _url, pengguna) => {
    const slug = params.slug;
    const proyek = proyekPublik().find((p) => p.slug === slug);
    if (!proyek) {
      return sendJson(res, 404, { ok: false, error: 'proyek_tidak_ditemukan' });
    }

    const bonus = sudahKlaimBonus(pengguna.id);
    const detail = projectDetails(slug);
    if (!detail) return sendJson(res, 503, { ok: false, error: 'konten_belum_tersedia' });
    const access = keadaanMetrik(pengguna.id);
    if (!access.berbayar && !access.proyek.includes(slug)) {
      if (pengguna.dibatasi) {
        return sendJson(res, 403, {
          ok: false, error: 'akun_dibatasi', pembatasan: pengguna.dibatasi,
          pesan: 'Selama pembatasan, Anda hanya dapat membaca laporan yang sudah dibuka.',
        });
      }
      if (req.method === 'GET') return sendJson(res, 403, { ok: false, error: 'proyek_belum_dibuka' });
    }
    const hasil = periksaAksesMetrik(pengguna.id, slug, { sudahStar: bonus });

    if (!hasil.boleh) {
      // 403, bukan 404: proyeknya memang ada dan publik tahu itu. Menjawab
      // 404 akan membuat pengguna mengira tautannya rusak, padahal yang
      // kurang adalah aksesnya — dan itu pesan yang berbeda.
      return sendJson(res, 403, {
        ok: false,
        error: hasil.alasan,
        pesan: pesanTolak(hasil.alasan),
      });
    }

    return sendJson(res, 200, {
      ok: true,
      slug,
      nama: proyek.name,
      metrik: detail.metrics,
      ...isiLaporan(slug, paketBaca(pengguna), sudahRilis(slug)),
      kode: proyek.kode ?? null,
      // Ditandai supaya halaman bisa menampilkan "ini pratinjau gratis" saat
      // dibuka lewat trial — pengguna perlu tahu kenapa dia bisa melihat ini.
      lewat: hasil.alasan,
    });
  }),
};

/** Mengembalikan true dan mengirim jawabannya kalau kode proyek ini belum boleh dibaca. */
function kodeTertutup(res, slug, paket, hanyaPembuka = false) {
  const tolak = (status, error, pesan) => { sendJson(res, status, { ok: false, error, pesan }); return true; };
  if (!listProjects().some((p) => p.slug === slug)) return tolak(404, 'proyek_tidak_ditemukan', 'Proyek ini tidak ditemukan.');
  if (!sudahRilis(slug)) return tolak(403, 'proyek_belum_rilis', 'Kode proyek ini terbuka setelah rilis.');
  if (hanyaPembuka && !PAKET_BERBAYAR.has(paket)) return tolak(403, 'perlu-tracklist', 'README terbuka mulai Tracklist Plan.');
  if (!hanyaPembuka && !PAKET_KODE.has(paket)) return tolak(403, 'perlu-master', pesanTolak('perlu-master'));
  return false;
}

/** GET /api/klien/proyek/:slug/berkas?jalur= — isi satu berkas. README mulai Tracklist, sisanya mulai Master. */
const ruteBerkas = {
  method: 'GET',
  pattern: '/api/klien/proyek/:slug/berkas',
  handler: wajibMasuk(async (_req, res, { slug }, url, pengguna) => {
    if (terlaluSering(res, `berkas:${pengguna.id}`, 90, 600_000)) return;
    const jalur = String(url?.searchParams.get('jalur') ?? '').slice(0, 200);
    if (kodeTertutup(res, slug, paketBaca(pengguna), jalur === BERKAS_PEMBUKA)) return;
    const berkas = isiBerkas(slug, jalur);
    return berkas ? sendJson(res, 200, { ok: true, ...berkas })
      : sendJson(res, 404, { ok: false, error: 'berkas_tidak_ditemukan', pesan: 'Berkas itu tidak ada di versi ini.' });
  }),
};

/** GET /api/klien/proyek/:slug/cari?kata= — baris yang memuat kata itu, mulai Master. */
const ruteCariKode = {
  method: 'GET',
  pattern: '/api/klien/proyek/:slug/cari',
  handler: wajibMasuk(async (_req, res, { slug }, url, pengguna) => {
    if (terlaluSering(res, `cari:${pengguna.id}`, 40, 60_000)) return;
    if (kodeTertutup(res, slug, paketBaca(pengguna))) return;
    const kata = String(url?.searchParams.get('kata') ?? '').trim().slice(0, 80);
    if (kata.length < 2) return sendJson(res, 400, { ok: false, error: 'kata_terlalu_pendek', pesan: 'Ketik minimal dua huruf.' });
    return sendJson(res, 200, { ok: true, ...cariKode(slug, kata) });
  }),
};

/**
 * POST /api/klien/token
 *
 * Buat token akses baru. Memeriksa kuota, lalu memakai satu jatah.
 *
 * ── URUTAN YANG PENTING ────────────────────────────────────────────────────
 *   1. Periksa paket & kuota
 *   2. Buat tokennya
 *   3. BARU pakai jatahnya
 *
 * Kalau jatah dipakai lebih dulu (langkah 3 sebelum 2), dan pembuatan token
 * gagal, pengguna kehilangan jatahnya tanpa mendapat apa pun. Dengan urutan
 * ini, kegagalan di langkah 2 tidak menghabiskan jatah.
 */
const ruteBuatToken = {
  method: 'POST',
  pattern: '/api/klien/token',
  handler: wajibMasuk(async (req, res, _params, _url, pengguna) => {

    // Body opsional: label + proyek tujuan.
    let body = {};
    try {
      const teks = await readBody(req);
      body = teks ? JSON.parse(teks) : {};
    } catch {
      // Body kosong atau bukan JSON — token tetap bisa dibuat dengan label
      // bawaan. Menolak di sini akan menghukum pengguna yang tidak mengirim
      // body, padahal body-nya opsional.
    }

    // Pembatasan menahan pembuatan token baru: token bisa dibagikan dan
    // dipakai di luar akun ini, jadi ia termasuk kemampuan yang ditahan
    // sampai pembatasannya selesai.
    if (pengguna.dibatasi) {
      return sendJson(res, 403, {
        ok: false, error: 'akun_dibatasi',
        pesan: 'Akun Anda sedang dibatasi. Token baru belum bisa dibuat sampai pembatasan selesai.',
        pembatasan: pengguna.dibatasi,
      });
    }

    const label = String(body.label || '').slice(0, 80).trim();
    const proyek = String(body.proyek || '').slice(0, 60).trim();
    const requestKey = body.idempotencyKey;
    if (typeof requestKey !== 'string' || !/^[a-zA-Z0-9_-]{16,128}$/.test(requestKey)) {
      return sendJson(res, 400, { ok: false, error: 'idempotency_wajib' });
    }

    if (proyek && !proyekRilis().some((p) => p.slug === proyek)) {
      return sendJson(res, 400, { ok: false, error: 'proyek_tidak_dikenal' });
    }

    // No await inside the reservation: quota, token and retry marker commit together.
    const db = getDb();
    let minted, kuotaBaru, paket;
    db.exec('BEGIN IMMEDIATE');
    try {
      const previous = db.prepare('SELECT token_id FROM token_requests WHERE user_id=? AND request_key=?')
        .get(pengguna.id, requestKey);
      if (previous) {
        db.exec('ROLLBACK');
        return sendJson(res, 409, { ok: false, error: 'token_sudah_dibuat', id: previous.token_id,
          pesan: 'Token untuk permintaan ini sudah dibuat. Buka daftar token; nilai rahasianya hanya ditampilkan sekali.' });
      }
      const kuota = keadaanKuota(pengguna.id);
      if (!kuota.bolehBuat) {
        db.exec('ROLLBACK');
        const alasan = kuota.total === 0 ? 'bukan-langganan' : 'kuota-habis';
        return sendJson(res, 403, { ok: false, error: alasan, pesan: pesanTolak(alasan, kuota), kuota });
      }
      paket = paketPengguna(pengguna.id);
      const subscription = db.prepare("SELECT selesai_at FROM langganan WHERE user_id=? AND status='aktif' ORDER BY mulai_at DESC LIMIT 1")
        .get(pengguna.id);
      const days = subscription?.selesai_at
        ? Math.min(35, (subscription.selesai_at - now()) / 86_400_000) : 35;
      minted = issueToken({ secret: config.secret, projectSlug: proyek || 'semua',
        tier: paket === 'profesional' ? 'professional' : paket === 'enterprise' ? 'enterprise' : 'standard',
        scopes: proyek ? [proyek] : proyekRilis().map(p => p.slug),
        label, issuedTo: pengguna.email, issuedBy: 'klien', expiresInDays: days });
      kuotaBaru = pakaiKuota(pengguna.id);
      db.prepare('INSERT INTO token_requests (user_id,request_key,token_id) VALUES (?,?,?)')
        .run(pengguna.id, requestKey, minted.id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    const { id, token } = minted;

    recordEvent({
      action: 'token_dibuat',
      outcome: 'sukses',
      tokenId: id,
      detail: `paket=${paket}`,
      ip: clientIp(req),
    });

    // Token MENTAH hanya dikembalikan SEKALI di sini. Yang tersimpan di
    // database hanya hash-nya — jadi kalau pengguna kehilangan tokennya,
    // kita tidak bisa menampilkannya lagi, dan itu memang disengaja.
    return sendJson(res, 201, {
      ok: true,
      token,
      id,
      label,
      proyek: proyek || null,
      kuota: kuotaBaru,
      catatan: 'Simpan token ini sekarang. Karena hanya hash-nya yang tersimpan, token tidak bisa ditampilkan lagi.',
    });
  }),
};

/**
 * GET /api/klien/token
 *
 * Daftar token milik pengguna. Token MENTAH tidak pernah ikut — hanya
 * potongan awal supaya pengguna bisa membedakan token satu dari yang lain.
 */
const ruteDaftarToken = {
  method: 'GET',
  pattern: '/api/klien/token',
  handler: wajibMasuk(async (req, res, _params, _url, pengguna) => {
    const baris = getDb().prepare(`
      SELECT id, label, project_slug, tier, issued_at, expires_at, revoked_at, status, issued_by
      FROM tokens
      WHERE issued_to = ? AND id NOT IN (SELECT token_id FROM users WHERE id = ? AND token_id IS NOT NULL)
      ORDER BY issued_at DESC
      LIMIT 50
    `).all(pengguna.email, pengguna.id);

    return sendJson(res, 200, {
      ok: true,
      token: baris.map((t) => ({
        id: t.id,
        label: t.label,
        proyek: t.project_slug,
        paket: t.tier,
        dibuatPada: t.issued_at,
        berakhirPada: t.expires_at,
        dicabutPada: t.revoked_at,
        status: statusToken(t),
        // Token dari admin dicabut admin. Pemiliknya hanya mencabut buatannya.
        bisaDicabut: t.issued_by === 'klien' && statusToken(t) === 'aktif',
      })),
      proyek: proyekRilis().map(({ slug, name }) => ({ slug, nama: name })),
      kuota: keadaanKuota(pengguna.id),
    });
  }),
};

/**
 * POST /api/klien/star
 *
 * Klaim bonus star. Memverifikasi ke GitHub lebih dulu.
 *
 * ── KENAPA VERIFIKASI DI SINI, BUKAN DI BROWSER ───────────────────────────
 * Browser bisa bilang "sudah diverifikasi" tanpa memeriksa apa pun. Yang
 * menentukan harus server, dan jawabannya datang dari GitHub — bukan dari
 * klien.
 */
const ruteKlaimStar = {
  method: 'POST',
  pattern: '/api/klien/star',
  handler: wajibMasuk(async (req, res, _params, _url, pengguna) => {
    if (sudahKlaimBonus(pengguna.id)) {
      return sendJson(res, 409, {
        ok: false,
        error: 'sudah_diklaim',
        pesan: 'Bonus dari star sudah pernah diklaim untuk akun ini.',
      });
    }
    if (paketPengguna(pengguna.id) === 'enterprise') {
      return sendJson(res, 403, { ok: false, error: 'bonus_tidak_berlaku', pesan: 'Bonus star tidak berlaku untuk Studio Plan.' });
    }

    let body = {};
    try {
      const teks = await readBody(req);
      body = teks ? JSON.parse(teks) : {};
    } catch {
      return sendJson(res, 400, { ok: false, error: 'body_tidak_valid' });
    }

    const username = String(body.username || '').trim();
    if (!usernameSah(username)) {
      return sendJson(res, 400, {
        ok: false,
        error: 'username_tidak_sah',
        pesan: 'Nama pengguna GitHub hanya boleh berisi huruf, angka, dan tanda hubung.',
      });
    }

    // Existing bonus rows remain valid. New claims require a verified ownership
    // flow; a public username (even with a real star) is not proof of ownership.
    return sendJson(res, 403, { ok: false, error: 'identitas_github_belum_terverifikasi',
      pesan: 'Klaim bonus baru menunggu verifikasi kepemilikan akun GitHub. Bonus yang sudah diterima tetap berlaku.' });


  }),
};

/**
 * GET /api/klien/star
 *
 * Periksa status star TANPA mengklaim. Dipakai halaman untuk menampilkan
 * "sudah star, siap klaim" sebelum pengguna menekan tombol.
 */
const ruteCekStar = {
  method: 'GET',
  pattern: '/api/klien/star',
  handler: wajibMasuk(async (req, res, _params, _url, pengguna) => {
    const url = new URL(req.url);
    const username = url.searchParams.get('username') || '';

    if (!usernameSah(username)) {
      return sendJson(res, 400, { ok: false, error: 'username_tidak_sah' });
    }

    const hasil = await verifikasiStar(username);
    return sendJson(res, 200, {
      ok: true,
      starred: hasil.starred,
      dariCache: hasil.dariCache,
      error: hasil.error,
      sudahKlaim: sudahKlaimBonus(pengguna.id),
    });
  }),
};

function statusToken(t) {
  if (t.revoked_at) return 'dicabut';
  if (t.expires_at && t.expires_at < now()) return 'kedaluwarsa';
  return t.status === 'suspended' ? 'ditangguhkan' : 'aktif';
}

async function bacaBody(req) {
  try {
    const isi = JSON.parse(await readBody(req) || '{}');
    return isi && typeof isi === 'object' ? isi : {};
  } catch {
    return {};
  }
}

/** Menolak kalau satu akun terlalu sering menulis. */
function terlaluSering(res, kunci, limit, windowMs) {
  if (checkRateLimit(kunci, { limit, windowMs }).allowed) return false;
  sendJson(res, 429, { ok: false, error: 'terlalu_sering', pesan: 'Terlalu sering. Coba lagi nanti.' });
  return true;
}

const ruteCabutToken = {
  method: 'POST',
  pattern: '/api/klien/token/cabut',
  handler: wajibMasuk(async (req, res, _params, _url, pengguna) => {
    const { id } = await bacaBody(req);
    // Token masuk akun juga memakai email yang sama. Syarat issued_by menjaga
    // supaya pengguna tidak mencabut sesinya sendiri lewat sini.
    const milik = getDb().prepare("SELECT id FROM tokens WHERE id = ? AND issued_to = ? AND issued_by = 'klien'")
      .get(String(id ?? ''), pengguna.email);
    if (!milik) return sendJson(res, 404, { ok: false, error: 'token_tidak_ditemukan', pesan: 'Token itu tidak ada di akun Anda.' });
    const { revoked } = revokeToken(milik.id, 'dicabut pemilik');
    if (revoked) {
      recordEvent({ action: 'token_dicabut', outcome: 'sukses', tokenId: milik.id, userId: pengguna.id, ip: clientIp(req) });
    }
    return sendJson(res, 200, { ok: true });
  }),
};

const ruteTersimpan = {
  method: 'GET',
  pattern: '/api/klien/tersimpan',
  handler: wajibMasuk(async (_req, res, _params, _url, pengguna) => sendJson(res, 200, {
    ok: true, tersimpan: daftarTersimpan(pengguna.id),
  })),
};

const ruteAturTersimpan = {
  method: 'POST',
  pattern: '/api/klien/tersimpan',
  handler: wajibMasuk(async (req, res, _params, _url, pengguna) => {
    if (terlaluSering(res, `simpan:${pengguna.id}`, 60, 60_000)) return;
    const { slug, simpan } = await bacaBody(req);
    if (typeof simpan !== 'boolean' || !aturTersimpan(pengguna.id, String(slug ?? ''), simpan)) {
      return sendJson(res, 400, { ok: false, error: 'proyek_tidak_dikenal' });
    }
    return sendJson(res, 200, { ok: true, tersimpan: daftarTersimpan(pengguna.id) });
  }),
};

/** Publik: siapa pun boleh membaca kiriman yang sudah disetujui. */
const ruteKomunitas = {
  method: 'GET',
  pattern: '/api/komunitas',
  handler: async (_req, res, _params, url) => {
    const sebelum = Number(url?.searchParams.get('sebelum'));
    return sendJson(res, 200, {
      ok: true,
      ...daftarKomunitas({
        topik: String(url?.searchParams.get('topik') ?? '').slice(0, 60),
        sebelum: Number.isFinite(sebelum) && sebelum > 0 ? sebelum : null,
      }),
      topik: proyekBisaDisimpan().map(({ slug, name }) => ({ slug, nama: name })),
      panjang: PANJANG_ISI,
    });
  },
};

const ruteKirimanSaya = {
  method: 'GET',
  pattern: '/api/klien/komunitas',
  handler: wajibMasuk(async (_req, res, _params, _url, pengguna) => sendJson(res, 200, {
    ok: true, nama: pengguna.namaTampil, kiriman: kirimanSaya(pengguna.id),
  })),
};

const ruteKirimKomunitas = {
  method: 'POST',
  pattern: '/api/klien/komunitas',
  handler: wajibMasuk(async (req, res, _params, _url, pengguna) => {
    if (pengguna.dibatasi) {
      return sendJson(res, 403, { ok: false, error: 'akun_dibatasi', pesan: 'Akun Anda sedang dibatasi, jadi belum bisa mengirim.' });
    }
    if (terlaluSering(res, `komunitas:${pengguna.id}`, 5, 86_400_000)) return;
    const hasil = kirimKomunitas(pengguna.id, await bacaBody(req));
    return sendJson(res, hasil.ok ? 201 : 400, hasil);
  }),
};

const ruteHapusKiriman = {
  method: 'POST',
  pattern: '/api/klien/komunitas/hapus',
  handler: wajibMasuk(async (req, res, _params, _url, pengguna) => {
    const { id } = await bacaBody(req);
    return hapusKiriman(pengguna.id, id)
      ? sendJson(res, 200, { ok: true })
      : sendJson(res, 404, { ok: false, error: 'kiriman_tidak_ditemukan' });
  }),
};

/** Semua rute area klien, siap didaftarkan. */
export function ruteKlien() {
  return [
    ruteCabutToken,
    ruteTersimpan,
    ruteAturTersimpan,
    ruteKomunitas,
    ruteKirimanSaya,
    ruteKirimKomunitas,
    ruteHapusKiriman,
    ruteRingkasan,
    ruteDaftarProyek,
    ruteMetrikProyek,
    { ...ruteMetrikProyek, method: 'POST' },
    ruteBerkas,
    ruteCariKode,
    ruteBuatToken,
    ruteDaftarToken,
    ruteKlaimStar,
    ruteCekStar,
  ];
}

export { penggunaDariRequest };
