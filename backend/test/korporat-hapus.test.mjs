/**
 * Uji alur penghapusan akun model korporat — 3 tahap.
 *
 * ── MODEL YANG DIMINTA ──────────────────────────────────────────────────────
 *
 * "Kalo mau otomatis itu akunnya di nonaktifkan. Kalo mau dihapus akunnya
 *  harus dari customer service atau admin yang menyetujui. Atau akunnya sudah
 *  lewat berapa bulan dari sistem korporasi baru bisa dihapus."
 *
 * Jadi tiga jalur:
 *
 *   TAHAP 1 — NONAKTIF (otomatis, langsung)
 *     Pengguna minta hapus → akun langsung nonaktif. Tidak bisa login.
 *     Data UTUH. Ini yang mencegah kerugian akibat klik salah.
 *
 *   TAHAP 2a — ADMIN MENYETUJUI (manual, jalur cepat)
 *     Customer service / admin meninjau permintaan dan menyetujui.
 *     Penghapusan permanen dijalankan setelah persetujuan.
 *
 *   TAHAP 2b — OTOMATIS (lewat masa tidak aktif)
 *     Tanpa persetujuan admin, akun dihapus otomatis setelah masa tertentu
 *     (30 hari sejak nonaktif, sama dengan yang dijanjikan ke pengguna).
 *
 * ── KENAPA MODEL INI LEBIH BAIK DARI "HAPUS LANGSUNG" ──────────────────────
 *
 *   1. Klik salah / akun diretas → data masih ada, bisa dipulihkan
 *   2. Admin bisa menolak penghapusan kalau ada kewajiban berjalan
 *      (tagihan, sengketa, investigasi)
 *   3. Ada jejak audit: siapa yang menyetujui, kapan
 *   4. Akun yang benar-benar ditinggalkan tetap dibersihkan otomatis
 *
 * ── KENAPA DB SEMENTARA ─────────────────────────────────────────────────────
 *
 * Uji ini membuat dan menghapus akun. Database produksi tidak boleh disentuh.
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// ── Akar repo dihitung dari lokasi berkas ini ────────────────────────────
//
// ── KENAPA TIDAK PATH ABSOLUT ────────────────────────────────────────────
// Path seperti '/home/ubuntu/portfolio-victer/...' hanya benar di SATU
// mesin. Di GitHub Actions, checkout berada di
// /home/runner/work/<repo>/<repo>/ — dan semua tes yang memakai path
// absolut GAGAL di sana meski lulus di lokal.
//
// Menghitung dari lokasi berkas membuat tes bekerja di mana pun.
const AKAR = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');


const DIR = mkdtempSync(join(tmpdir(), 'uji-korporat-'));
process.env.DB_PATH = join(DIR, 'uji.db');

const { openDb, getDb, migrateUlang } = await import(join(AKAR, 'backend', 'src', 'db.mjs'));
openDb(join(DIR, 'uji.db'));

const { siapkanTabelPengguna } = await import(join(AKAR, 'backend', 'src', 'users.mjs'));
siapkanTabelPengguna();
migrateUlang();

// ── TABEL DARI MODUL LAIN ───────────────────────────────────────────────────
//
// ── KENAPA HARUS DIPANGGIL SATU PER SATU ────────────────────────────────────
//
// Tabel aplikasi TIDAK semuanya dibuat oleh db.mjs. Masing-masing modul
// menyiapkan tabelnya sendiri:
//
//   • users.mjs            → users, password_resets
//   • auth-identities.mjs  → auth_identities, oauth_states, webauthn_challenges
//
// `hapusAkunPermanen()` menyentuh ketiganya. Kalau ada yang belum dibuat,
// penghapusan GAGAL dengan "no such table" — dan karena semuanya dalam satu
// transaksi, TIDAK ADA yang terhapus.
//
// Di produksi ini tidak terjadi karena semua modul sudah dimuat server. Yang
// terkena hanya uji — dan itu membuat hasilnya membingungkan: tes lain lulus,
// tapi pembersihan gagal.
const { siapkanTabelIdentitas } = await import(join(AKAR, 'backend', 'src', 'auth-identities.mjs'));
if (typeof siapkanTabelIdentitas === 'function') siapkanTabelIdentitas();

const {
  nonaktifkanAkun, setujuiPenghapusan, tolakPenghapusan,
  akunSiapHapusOtomatis, bersihkanAkunKedaluwarsa,
  hapusAkunPermanen, HARI_TENGGANG, AWAL_HAPUS_OTOMATIS, sisaHariHapus,
} = await import(join(AKAR, 'backend', 'src', 'purge-akun.mjs'));

let lulus = 0, gagal = 0;
const cek = (nama, dapat, harap) => {
  const ok = String(dapat) === String(harap);
  if (ok) { lulus++; console.log(`    ✅ ${nama}`); }
  else { gagal++; console.log(`    ❌ ${nama}\n       dapat: ${dapat}\n       harap: ${harap}`); }
};

const db = getDb();
const HARI = 86400000;
// Jam dimajukan melewati masa peralihan, supaya hasilnya tidak bergantung pada
// tanggal tes dijalankan. Bagian 9 memundurkannya lagi.
const sekarang = AWAL_HAPUS_OTOMATIS + 60 * HARI;
Date.now = () => sekarang;

function buatAkun(id, email, status = 'aktif', nonaktifSejak = null) {
  db.prepare(`INSERT INTO users (id, email, nama, password_hash, token_id, status, dibuat_at, dihapus_pada)
              VALUES (?, ?, 'Uji', 'hash', ?, ?, ?, ?)`)
    .run(id, email, 'tok-' + id, status, sekarang, nonaktifSejak);
}

// ══════════════════════════════════════════════════════════════════════════════
// 1. KONSTANTA
// ══════════════════════════════════════════════════════════════════════════════
console.log('\n  ══ 1. MASA TENGGANG OTOMATIS ══');
cek('masa pemulihan 30 hari', HARI_TENGGANG, 30);

// ══════════════════════════════════════════════════════════════════════════════
// 2. TAHAP 1 — NONAKTIF
// ══════════════════════════════════════════════════════════════════════════════
console.log('\n  ══ 2. TAHAP 1: NONAKTIF (bukan hapus) ══');

buatAkun('u1', 'tahap1@contoh.test');

const hasil1 = nonaktifkanAkun('u1', 'permintaan pengguna');
const a1 = db.prepare('SELECT * FROM users WHERE id = ?').get('u1');

cek('fungsi melaporkan berhasil', hasil1.dinonaktifkan, true);
cek('baris users MASIH ADA', !!a1, true);
cek('status jadi nonaktif', a1?.status, 'menunggu_hapus');

// ── KENAPA TIDAK MEMBANDINGKAN TIMESTAMP PERSIS ─────────────────────────────
//
// Versi pertama menulis `cek('tanggal nonaktif tercatat', a1?.dihapus_pada, sekarang)`
// — dan itu GAGAL karena selisih 4 milidetik: `sekarang` diambil sebelum
// INSERT, sementara `nonaktifkanAkun()` memanggil `now()` sendiri.
//
// Assertion yang membandingkan waktu persis akan rapuh setiap kali ada
// pemanggilan fungsi di antaranya. Yang penting BUKAN nilainya sama persis,
// tapi bahwa nilainya WAJAR — dekat dengan sekarang, bukan 0 atau null.
const selisihMs = Math.abs(Number(a1?.dihapus_pada) - sekarang);
cek('tanggal nonaktif tercatat (wajar)', selisihMs < 5000, true);
cek('alasan tercatat', a1?.alasan_hapus, 'permintaan pengguna');

// ── AKUN TIDAK BISA DIAKTIFKAN ULANG OLEH DIRINYA SENDIRI ───────────────────
cek('bukan status aktif', a1?.status !== 'aktif', true);

// ══════════════════════════════════════════════════════════════════════════════
// 3. TAHAP 2a — ADMIN MENYETUJUI
// ══════════════════════════════════════════════════════════════════════════════
console.log('\n  ══ 3. TAHAP 2a: PERSETUJUAN ADMIN ══');

const setuju = setujuiPenghapusan('u1', { oleh: 'admin@vivastic', catatan: 'sudah ditinjau' });
const a1b = db.prepare('SELECT * FROM users WHERE id = ?').get('u1');

cek('persetujuan berhasil', setuju.disetujui, true);
cek('status jadi siap_hapus', a1b?.status, 'siap_hapus');
cek('dicatat siapa yang menyetujui', a1b?.disetujui_oleh, 'admin@vivastic');

// ── AKUN YANG DISETUJUI MASUK DAFTAR HAPUS ──────────────────────────────────
const siapManual = db.prepare(`SELECT id FROM users WHERE status = 'siap_hapus'`).all().map((r) => r.id);
cek('akun disetujui masuk daftar hapus', siapManual.includes('u1'), true);

// ══════════════════════════════════════════════════════════════════════════════
// 4. PENOLAKAN ADMIN
// ══════════════════════════════════════════════════════════════════════════════
console.log('\n  ══ 4. ADMIN MENOLAK ══');

buatAkun('u2', 'tolak@contoh.test');
nonaktifkanAkun('u2', 'permintaan pengguna');

const tolak = tolakPenghapusan('u2', { oleh: 'cs@vivastic', alasan: 'ada tagihan berjalan' });
const a2 = db.prepare('SELECT * FROM users WHERE id = ?').get('u2');

cek('penolakan berhasil', tolak.ditolak, true);
cek('akun kembali aktif', a2?.status, 'aktif');
cek('tanggal nonaktif dikosongkan', a2?.dihapus_pada, null);
cek('alasan penolakan tercatat di audit', typeof tolak.alasan, 'string');

// ══════════════════════════════════════════════════════════════════════════════
// 5. TAHAP 2b — OTOMATIS SETELAH 30 HARI
// ══════════════════════════════════════════════════════════════════════════════
console.log('\n  ══ 5. TAHAP 2b: OTOMATIS SETELAH 30 HARI ══');

// Akun A: nonaktif 45 hari lalu → HARUS masuk daftar otomatis
buatAkun('uA', 'lama@contoh.test', 'menunggu_hapus', sekarang - 45 * HARI);

// Akun B: nonaktif 29 hari lalu → BELUM
buatAkun('uB', 'enam@contoh.test', 'menunggu_hapus', sekarang - 29 * HARI);

// Akun C: tepat 30 hari → HARUS masuk (batas tepat)
buatAkun('uC', 'tepat@contoh.test', 'menunggu_hapus', sekarang - 30 * HARI);

// Akun D: aktif, tidak pernah minta hapus → TIDAK
buatAkun('uD', 'aktif@contoh.test', 'aktif');

// Akun E: disetujui admin sehari setelah diminta → HARUS masuk (jalur cepat)
buatAkun('uE', 'disetujui@contoh.test', 'siap_hapus', sekarang - 1 * HARI);

// Akun G: lewat 30 hari, tapi ada pembayaran yang baru dibuat → tunggu dulu
buatAkun('uG', 'sedang-bayar@contoh.test', 'menunggu_hapus', sekarang - 40 * HARI);
db.prepare(`INSERT INTO payments (id, idempotency_key, tier, periode, jumlah, email, nama, status, dibuat_pada, kedaluwarsa_pada)
            VALUES ('p-g', 'idem-g', 'pro', 'bulanan', 500000, 'sedang-bayar@contoh.test', 'Uji', 'pending', ?, ?)`)
  .run(sekarang, sekarang + HARI);

const otomatis = akunSiapHapusOtomatis().map((r) => r.id);

cek('45 hari → masuk daftar otomatis', otomatis.includes('uA'), true);
cek('29 hari → BELUM masuk', otomatis.includes('uB'), false);
cek('tepat 30 hari → masuk', otomatis.includes('uC'), true);
cek('akun aktif → TIDAK masuk', otomatis.includes('uD'), false);
cek('ada pembayaran berjalan → ditunda', otomatis.includes('uG'), false);
cek('disetujui admin → masuk (jalur cepat)', otomatis.includes('uE'), true);

// ══════════════════════════════════════════════════════════════════════════════
// 6. PENGECUALIAN — ADMIN TIDAK BOLEH MENYETUJUI AKUN BERMASALAH
// ══════════════════════════════════════════════════════════════════════════════
console.log('\n  ══ 6. PENGECUALIAN PERSETUJUAN ══');

// Akun dengan langganan aktif tidak boleh disetujui
buatAkun('uF', 'bayar@contoh.test');
nonaktifkanAkun('uF', 'permintaan pengguna');

db.prepare(`INSERT INTO payments (id, idempotency_key, tier, periode, jumlah, email, nama, status, dibuat_pada, kedaluwarsa_pada)
            VALUES ('p-f', 'idem-f', 'pro', 'bulanan', 500000, 'bayar@contoh.test', 'Uji', 'dibayar', ?, ?)`)
  .run(sekarang, sekarang + 30 * HARI);

const tolakBayar = setujuiPenghapusan('uF', { oleh: 'admin@vivastic' });
cek('TOLAK setujui kalau ada langganan aktif', tolakBayar.disetujui, false);
cek('alasan penolakan disebutkan', /langganan/i.test(String(tolakBayar.alasan)), true);

// ══════════════════════════════════════════════════════════════════════════════
// 7. PEMBERSIHAN AKHIR — HANYA YANG SIAP
// ══════════════════════════════════════════════════════════════════════════════
console.log('\n  ══ 7. PEMBERSIHAN AKHIR ══');

const hasil = await bersihkanAkunKedaluwarsa();

cek('ada yang dibersihkan', hasil.berhasil > 0, true);
cek('akun 29 hari TIDAK dibersihkan', !!db.prepare('SELECT id FROM users WHERE id = ?').get('uB'), true);
cek('akun aktif TIDAK dibersihkan', !!db.prepare('SELECT id FROM users WHERE id = ?').get('uD'), true);

// ══════════════════════════════════════════════════════════════════════════════
// 8. JEJAK AUDIT PERSETUJUAN
// ══════════════════════════════════════════════════════════════════════════════
console.log('\n  ══ 8. JEJAK AUDIT ══');

// ── KENAPA INI PENTING ──────────────────────────────────────────────────────
//
// Regulator dan auditor ingin tahu: SIAPA yang menyetujui penghapusan, KAPAN,
// dan ATAS DASAR APA. Tanpa jejak ini, penghapusan akun tidak bisa
// dipertanggungjawabkan.
const audit = db.prepare(`SELECT * FROM access_events WHERE action LIKE 'akun_%' ORDER BY id`).all();

cek('ada catatan audit penghapusan', audit.length > 0, true);
cek('catatan menyebut persetujuan', audit.some((a) => /setujui|siap_hapus/.test(String(a.detail))), true);

// ══════════════════════════════════════════════════════════════════════════════
// 9. MASA PERALIHAN — PERMINTAAN LAMA TIDAK HILANG MENDADAK
// ══════════════════════════════════════════════════════════════════════════════
console.log('\n  ══ 9. MASA PERALIHAN ══');

const HARI_RILIS = Date.UTC(2026, 11, 23);
buatAkun('uH', 'lama-sekali@contoh.test', 'menunggu_hapus', HARI_RILIS - 49 * HARI);
Date.now = () => HARI_RILIS;
cek('sudah 49 hari saat aturan berlaku → belum dihapus', akunSiapHapusOtomatis().some((a) => a.id === 'uH'), false);
cek('masih diberi tujuh hari', sisaHariHapus(HARI_RILIS - 49 * HARI), 7);
cek('permintaan baru tetap 30 hari', sisaHariHapus(HARI_RILIS), 30);
Date.now = () => AWAL_HAPUS_OTOMATIS;
cek('dihapus setelah masa peralihan', akunSiapHapusOtomatis().some((a) => a.id === 'uH'), true);

// ══════════════════════════════════════════════════════════════════════════════
// 10. TIDAK ADA JEJAK YANG TERTINGGAL
// ══════════════════════════════════════════════════════════════════════════════
console.log('\n  ══ 10. JEJAK DI SEMUA TABEL ══');

const JEJAK = { id: 'uJejak', email: 'jejak@contoh.test', token: 'tok-uJejak' };
buatAkun(JEJAK.id, JEJAK.email, 'siap_hapus', HARI_RILIS);
// Isi SETIAP tabel yang punya kolom pengguna, token atau email. Tabel baru yang
// lupa dibersihkan akan membuat tes ini gagal.
const tabel = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((t) => t.name);
const nilai = (k) => {
  if (k.name === 'user_id') return JEJAK.id;
  if (k.name === 'token_id') return JEJAK.token;
  if (/^(email|identity|issued_to)$/.test(k.name)) return JEJAK.email;
  if (k.name === 'metadata') return JSON.stringify({ company: 'Uji', email: 'Jejak@Contoh.test' });
  return null;
};
const terisi = [];
const LEWATI = new Set(['users', 'access_keys']);   // access_keys diterbitkan admin untuk nama perusahaan
for (const t of ['tokens', ...tabel.filter((n) => n !== 'tokens')]) {
  if (LEWATI.has(t)) continue;
  const kolom = db.prepare(`PRAGMA table_info(${t})`).all();
  if (!kolom.some((k) => nilai(k))) continue;
  const isi = kolom.filter((k) => nilai(k) || k.notnull || k.pk).filter((k) => !(k.pk && k.type === 'INTEGER'));
  db.prepare(`INSERT INTO ${t} (${isi.map((k) => k.name)}) VALUES (${isi.map(() => '?')})`)
    .run(...isi.map((k) => (t === 'tokens' && k.name === 'id' ? JEJAK.token : nilai(k) ?? (/INT|REAL/.test(k.type) ? 1 : `x-${t}`))));
  terisi.push(t);
}
cek('banyak tabel ikut diuji', terisi.length >= 18, true);
const bersih = await bersihkanAkunKedaluwarsa();
cek('tanpa kegagalan', JSON.stringify(bersih.rincian.filter((r) => r.status !== 'ok')), '[]');
const sisa = [];
for (const t of tabel) for (const k of db.prepare(`PRAGMA table_info(${t})`).all()) {
  const n = db.prepare(`SELECT COUNT(*) n FROM ${t} WHERE lower(CAST(${k.name} AS TEXT)) LIKE '%jejak%'`).get().n;
  if (n) sisa.push(`${t}.${k.name}`);
}
cek('tidak ada id, token atau email yang tersisa', sisa.join(','), '');

console.log('\n  ══════════════════════════════════════════════════════════════');
console.log(`    LULUS: ${lulus}   GAGAL: ${gagal}`);
console.log('  ══════════════════════════════════════════════════════════════');

rmSync(DIR, { recursive: true, force: true });
process.exit(gagal > 0 ? 1 : 0);
