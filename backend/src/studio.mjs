/**
 * Studio Plan: harga per repositori, penawaran, dan ruang pelanggannya.
 *
 * Alurnya: permintaan masuk, admin mengirim penawaran bernomor yang berlaku 30
 * hari, klien membayar, lalu paketnya aktif. Repo ini publik, jadi nomor
 * WhatsApp dan harga disimpan di database dan diatur dari panel admin.
 */
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { config } from './config.mjs';
import { getDb, now, transaction } from './db.mjs';
import { paketPengguna } from './akses-proyek.mjs';
import { listProjects, proyekRilis, simpanStatusRilis } from './projects.mjs';
import { usernameSah } from './star-github.mjs';
import { emailValid } from './users.mjs';

const HARI = 86_400_000;
export const HARI_BERLAKU = 30;
export const TOTAL_MIN = 10_000;
export const TOTAL_MAKS = 1_000_000_000;

const teks = (nilai, maks) => String(nilai ?? '').replace(/\s+/g, ' ').trim().slice(0, maks);
const situs = () => config.siteUrl.replace(/\/$/, '');
const bulat = (n) => Number.isSafeInteger(n) && n >= 0;
const tolak = (pesan) => ({ ok: false, error: 'isian_tidak_valid', pesan });

// ── Pengaturan ───────────────────────────────────────────────────────────────

/** `whatsapp` berupa angka dengan kode negara. `harga` per slug, rupiah per tahun. */
export function pengaturanStudio() {
  const baris = getDb().prepare("SELECT nilai FROM pengaturan WHERE kunci = 'studio'").get();
  return { whatsapp: '', harga: {}, ...(baris && JSON.parse(baris.nilai)) };
}

/** 0812… dan +62 812… menjadi 62812…, bentuk yang dipakai wa.me. */
export function nomorWhatsapp(nilai) {
  const angka = String(nilai ?? '').replace(/\D/g, '').replace(/^0/, '62').replace(/^8/, '628');
  return /^[1-9]\d{8,14}$/.test(angka) ? angka : '';
}

export function simpanPengaturanStudio({ whatsapp, harga } = {}) {
  const nomor = nomorWhatsapp(whatsapp);
  if (String(whatsapp ?? '').trim() && !nomor) return tolak('Nomor WhatsApp tidak dikenali. Tulis seperti 0812 3456 7890.');
  const daftar = {};
  for (const { slug } of proyekRilis()) {
    const n = harga?.[slug];
    if (n == null || n === '') continue;
    if (!bulat(n) || n > TOTAL_MAKS) return tolak('Harga harus berupa angka rupiah.');
    daftar[slug] = n;
  }
  getDb().prepare(`
    INSERT INTO pengaturan (kunci, nilai, diubah_at) VALUES ('studio', ?, ?)
    ON CONFLICT (kunci) DO UPDATE SET nilai = excluded.nilai, diubah_at = excluded.diubah_at
  `).run(JSON.stringify({ whatsapp: nomor, harga: daftar }), now());
  return { ok: true };
}

// ── Penawaran ────────────────────────────────────────────────────────────────

/** Kuncinya dihitung dari id, jadi salinan database saja tidak membuka tautan klien. */
const tandaTangan = (id) => createHmac('sha256', config.secret).update(`penawaran:${id}`).digest('base64url').slice(0, 32);
export const kunciPenawaran = (id) => `${id}.${tandaTangan(id)}`;
export const tautanPenawaran = (id) => `${situs()}/studio-plan#penawaran=${kunciPenawaran(id)}`;

const keadaan = (b) => (b.status === 'terkirim' && b.berlaku_sampai < now() ? 'kedaluwarsa' : b.status);
const urai = (b) => b && { ...b, status: keadaan(b), item: JSON.parse(b.item) };

/** Yang boleh dibaca pemegang tautan. */
export const tampilanPenawaran = (p) => ({
  nomor: p.nomor, nama: p.nama, perusahaan: p.perusahaan, item: p.item.map(({ nama, harga }) => ({ nama, harga })), total: p.total,
  catatan: p.catatan, status: p.status, berlaku_sampai: p.berlaku_sampai, dibuat_at: p.dibuat_at,
});

/** Periksa isian penawaran dan hitung totalnya, tanpa menyimpan apa pun. */
export function susunPenawaran({ email, nama, perusahaan, lisensi, pendampingan = 0, potongan = 0, catatan, hari = HARI_BERLAKU } = {}) {
  const ke = teks(email, 300).toLowerCase();
  if (!emailValid(ke)) return tolak('Alamat email klien belum benar.');
  if (!Number.isInteger(hari) || hari < 1 || hari > 90) return tolak('Masa berlaku penawaran 1 sampai 90 hari.');
  if (!bulat(pendampingan) || !bulat(potongan)) return tolak('Harga harus berupa angka rupiah.');
  const proyek = new Map(proyekRilis().map((p) => [p.slug, p.name]));
  const item = [];
  for (const { slug, harga } of Array.isArray(lisensi) ? lisensi : []) {
    const tertunda = listProjects().find((p) => p.slug === slug && p.belumRilis);
    if (tertunda) return tolak(`${tertunda.name} belum rilis. Rilis dulu di bagian Status proyek.`);
    if (!proyek.has(slug) || item.some((i) => i.slug === slug)) return tolak('Ada proyek yang tidak dikenal.');
    if (!bulat(harga) || harga === 0) return tolak(`Isi harga lisensi ${proyek.get(slug)}.`);
    item.push({ slug, nama: `Lisensi ${proyek.get(slug)}`, harga });
  }
  if (!item.length) return tolak('Pilih minimal satu proyek.');
  if (pendampingan) item.push({ nama: 'Pendampingan integrasi', harga: pendampingan });
  if (potongan) item.push({ nama: 'Potongan', harga: -potongan });
  const total = item.reduce((n, i) => n + i.harga, 0);
  if (total < TOTAL_MIN || total > TOTAL_MAKS) return tolak('Total penawaran di luar batas pembayaran.');
  return {
    ok: true, email: ke, nama: teks(nama, 120), perusahaan: teks(perusahaan, 160), item, total,
    catatan: String(catatan ?? '').trim().slice(0, 2000), berlaku_sampai: now() + hari * HARI,
  };
}

export function buatPenawaran(isian) {
  const p = susunPenawaran(isian);
  if (!p.ok) return p;
  const id = randomUUID();
  transaction(() => {
    const tahun = new Date(now() + 7 * 3_600_000).getUTCFullYear();
    const akhir = getDb().prepare('SELECT MAX(nomor) n FROM penawaran WHERE nomor LIKE ?').get(`VS-${tahun}-%`).n;
    const nomor = `VS-${tahun}-${String(Number(akhir?.slice(8) ?? 0) + 1).padStart(4, '0')}`;
    getDb().prepare(`
      INSERT INTO penawaran (id, nomor, lead_id, email, nama, perusahaan, item, total, catatan, berlaku_sampai, dibuat_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, nomor, Number(isian.lead_id) || null, p.email, p.nama, p.perusahaan, JSON.stringify(p.item), p.total, p.catatan, p.berlaku_sampai, now());
  });
  return { ok: true, penawaran: penawaran(id) };
}

export const penawaran = (id) => urai(getDb().prepare('SELECT * FROM penawaran WHERE id = ?').get(String(id ?? '')));
export const daftarPenawaran = () => getDb().prepare('SELECT * FROM penawaran ORDER BY dibuat_at DESC LIMIT 1000').all().map(urai);

/** Buka lewat tautan dari email. Null kalau kuncinya tidak cocok. */
export function bukaPenawaran(kunci) {
  const [id = '', tanda = ''] = String(kunci ?? '').split('.');
  const benar = Buffer.from(tandaTangan(id));
  const diberi = Buffer.from(tanda);
  return diberi.length === benar.length && timingSafeEqual(diberi, benar) ? penawaran(id) : null;
}

/** Penawaran terakhir yang disetujui akun ini. `lunas`: yang memberi lisensinya sekarang. */
export const penawaranPengguna = (userId, { lunas = false } = {}) => urai(getDb()
  .prepare(`SELECT * FROM penawaran WHERE user_id = ? ${lunas ? "AND status = 'dibayar' ORDER BY dibayar_at" : 'ORDER BY dibuat_at'} DESC LIMIT 1`).get(userId));

/** Sama dengan versi di assets/lisensi-komersial.txt dan lisensi.html. */
export const VERSI_LISENSI = '1.0';
export const setujuiPenawaran = (id, userId) => getDb()
  .prepare("UPDATE penawaran SET user_id = ?, disetujui_at = ?, versi_lisensi = ? WHERE id = ? AND status = 'terkirim'").run(userId, now(), VERSI_LISENSI, id).changes > 0;
export const batalkanPenawaran = (id) => getDb()
  .prepare("UPDATE penawaran SET status = 'dibatalkan' WHERE id = ? AND status = 'terkirim'").run(String(id ?? '')).changes > 0;

/** Dipanggil saat uangnya sudah diterima, atau dikembalikan. */
export function catatHasilBayar(id, status, userId = null) {
  getDb().prepare('UPDATE penawaran SET status = ?, user_id = COALESCE(?, user_id), dibayar_at = COALESCE(dibayar_at, ?), versi_lisensi = COALESCE(versi_lisensi, ?) WHERE id = ?')
    .run(status, userId, now(), VERSI_LISENSI, id);
}

/** Rilis atau tunda satu proyek. Situs membacanya lewat /api/proyek/status. */
export function aturRilis({ slug, rilis } = {}) {
  const proyek = listProjects().find((p) => p.slug === slug);
  if (!proyek || typeof rilis !== 'boolean') return tolak('Proyek itu tidak dikenal.');
  const terbuka = rilis ? 0 : daftarPenawaran().filter((p) => p.status === 'terkirim' && p.item.some((i) => i.slug === slug)).length;
  if (terbuka) return tolak(`Masih ada ${terbuka} penawaran terbuka untuk ${proyek.name}. Tarik dulu, lalu coba lagi.`);
  simpanStatusRilis(slug, rilis);
  return { ok: true };
}

// ── Ruang pelanggan ──────────────────────────────────────────────────────────

export const studioAktif = (userId) => paketPengguna(userId) === 'enterprise';

function ruang(userId) {
  getDb().prepare('INSERT OR IGNORE INTO studio_ruang (user_id, demo_kode, dibuat_at) VALUES (?, ?, ?)')
    .run(userId, randomBytes(12).toString('base64url'), now());
  return getDb().prepare('SELECT * FROM studio_ruang WHERE user_id = ?').get(userId);
}

/** Semua yang terbuka bersama Studio Plan. Null untuk paket lain. */
export function ruangStudio({ id, nama }) {
  if (!studioAktif(id)) return null;
  const r = ruang(id);
  const p = penawaranPengguna(id, { lunas: true });
  const { whatsapp } = pengaturanStudio();
  const { selesai_at: sampai } = getDb().prepare("SELECT selesai_at FROM langganan WHERE user_id = ? AND status = 'aktif' ORDER BY mulai_at DESC LIMIT 1").get(id);
  const salam = `Halo Kael, saya ${teks(nama, 80) || 'pelanggan Studio Plan'}${p?.perusahaan ? ` dari ${p.perusahaan}` : ''}. ${p ? `Lisensi saya ${p.nomor}.` : 'Saya memakai Studio Plan.'}`;
  return {
    sampai,
    nomor: p?.nomor ?? null,
    lisensi: (p?.item ?? []).filter((i) => i.slug).map((i) => i.nama.replace(/^Lisensi /, '')),
    whatsapp: whatsapp ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(salam)}` : null,
    demo: { merek: r.merek, warna: r.warna, tautan: `${situs()}/home?demo=${r.demo_kode}#aura`, khusus: r.demo_url || null },
    github: r.github,
    diundang: Boolean(r.diundang_at),
  };
}

export function simpanRuang(userId, { merek, warna, github } = {}) {
  const lama = ruang(userId);
  const baru = {
    merek: merek === undefined ? lama.merek : teks(merek, 12),
    warna: warna === undefined ? lama.warna : String(warna).toLowerCase(),
    github: github === undefined ? lama.github : teks(github, 40).replace(/^@/, ''),
  };
  if (baru.warna && !/^#[0-9a-f]{6}$/.test(baru.warna)) return tolak('Warnanya belum bisa dipakai.');
  if (baru.github && !usernameSah(baru.github)) return tolak('Nama pengguna GitHub hanya berisi huruf, angka, dan tanda hubung.');
  getDb().prepare('UPDATE studio_ruang SET merek = ?, warna = ?, github = ?, diundang_at = ? WHERE user_id = ?')
    .run(baru.merek, baru.warna, baru.github, baru.github === lama.github ? lama.diundang_at : null, userId);
  return { ok: true };
}

/** Demo yang dibagikan ke tim klien. Berhenti bersama paketnya. */
export function demoStudio(kode) {
  const r = getDb().prepare('SELECT user_id, merek, warna FROM studio_ruang WHERE demo_kode = ?').get(String(kode ?? ''));
  return r && studioAktif(r.user_id) ? { merek: r.merek, warna: r.warna } : null;
}

export function pelangganStudio() {
  return getDb().prepare(`
    SELECT u.id, u.nama, u.email, u.perusahaan, l.selesai_at sampai, r.github, r.diundang_at, r.demo_url,
      (SELECT nomor FROM penawaran p WHERE p.user_id = u.id AND p.status = 'dibayar' ORDER BY p.dibayar_at DESC LIMIT 1) nomor
    FROM langganan l JOIN users u ON u.id = l.user_id LEFT JOIN studio_ruang r ON r.user_id = u.id
    WHERE l.paket = 'enterprise' AND l.status = 'aktif' AND (l.selesai_at IS NULL OR l.selesai_at > ?)
    ORDER BY l.mulai_at DESC
  `).all(now());
}

export function aturPelanggan(userId, { diundang, demo_url: alamat }) {
  if (!studioAktif(userId)) return tolak('Pelanggan ini tidak memakai Studio Plan.');
  const r = ruang(userId);
  if (alamat && !(URL.canParse(alamat) && new URL(alamat).protocol === 'https:')) return tolak('Alamat demo harus diawali https://.');
  getDb().prepare('UPDATE studio_ruang SET diundang_at = ?, demo_url = ? WHERE user_id = ?')
    .run(diundang === undefined ? r.diundang_at : diundang ? now() : null, alamat === undefined ? r.demo_url : String(alamat).slice(0, 500), userId);
  return { ok: true };
}
