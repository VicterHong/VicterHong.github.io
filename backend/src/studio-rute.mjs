/** Rute Studio Plan: penawaran, ruang pelanggan, sambutan paket, dan jawaban formulir dari panel. */
import { randomUUID } from 'node:crypto';
import { jaga } from './admin-rute.mjs';
import { catatAdmin } from './admin-sesi.mjs';
import { langgananPengguna } from './langganan-aktivasi.mjs';
import { recordEvent, updateLeadStatus } from './audit.mjs';
import { dibayarManual, kembalikanManual, lunasiManual, mulaiPembayaran } from './checkout.mjs';
import { getDb, now } from './db.mjs';
import { emailSiap, JAWABAN, kirimJawaban } from './email.mjs';
import { clientIp, readJson, safe, sendJson } from './http-util.mjs';
import { penggunaDariRequest } from './klien-routes.mjs';
import { pengaturanLayanan } from './layanan-web.mjs';
import { notifyStudio } from './notify.mjs';
import { PAKET } from './pricing.mjs';
import { listProjects } from './projects.mjs';
import { checkRateLimit } from './rate-limit.mjs';
import {
  aturPelanggan, aturRilis, batalkanPenawaran, buatPenawaran, bukaPenawaran, daftarPenawaran, demoStudio, kunciPenawaran, pelangganStudio,
  penawaran, penawaranPengguna, pengaturanStudio, ruangStudio, setujuiPenawaran, simpanPengaturanStudio, simpanRuang,
  susunPenawaran, tampilanPenawaran, tautanPenawaran,
} from './studio.mjs';

const TIDAK_ADA = { ok: false, error: 'penawaran_tidak_ditemukan', pesan: 'Tautan penawaran ini tidak dikenali. Buka lagi dari email terakhir yang Anda terima.' };
const TERTUTUP = {
  dibayar: 'Penawaran ini sudah dibayar.', dibatalkan: 'Penawaran ini sudah ditarik.', kedaluwarsa: 'Masa berlaku penawaran ini sudah lewat.',
  dikembalikan: 'Dana untuk penawaran ini sudah dikembalikan.',
};
const kirimHasil = (res, hasil) => sendJson(res, hasil.ok ? 200 : 400, hasil);

/** Pembayaran yang mengaktifkan langganan ini, dan apakah ia menyambung paket yang sama. */
const pembayaranSambutan = (id) => {
  const l = getDb().prepare(`
    SELECT p.id, p.jumlah, EXISTS (
      SELECT 1 FROM langganan s WHERE s.user_id = l.user_id AND s.paket = l.paket AND s.id <> l.id AND s.status = 'diperpanjang' AND s.selesai_at >= l.mulai_at
    ) AS lanjutan
    FROM langganan l LEFT JOIN payments p ON p.id = l.payment_id WHERE l.id = ?
  `).get(id);
  return { bayar: l.id && { id: l.id, jumlah: l.jumlah }, perpanjangan: Boolean(l.lanjutan) };
};

/** Yang diisi admin di panel, menjadi isi salah satu email jawaban. */
const isiPenawaran = (p, pesan) => ({
  ke: p.email, nama: p.nama, pesan, nomor: p.nomor, item: p.item, total: p.total, berlakuSampai: p.berlaku_sampai, tautan: tautanPenawaran(p.id),
});
const pesanDari = (nilai) => String(nilai ?? '').trim().slice(0, 4000);

/** Pesanan Midtrans yang halaman bayarnya masih terbuka untuk penawaran ini. */
const bayarTerbuka = (id) => getDb().prepare(`
  SELECT email, idempotency_key FROM payments
  WHERE penawaran_id = ? AND status = 'pending' AND COALESCE(kedaluwarsa_pada, dibuat_pada + 86400000) > ? ORDER BY dibuat_pada DESC LIMIT 1
`).get(id, now());

/** `gerbangBayar(req)` memeriksa sesi dan verifikasi dua langkah, sama dengan checkout biasa. */
export function ruteStudio({ gerbangBayar }) {
  const wajibMasuk = (fn) => safe(async (req, res, params) => {
    const pengguna = penggunaDariRequest(req);
    return pengguna ? fn(req, res, pengguna, params) : sendJson(res, 401, { ok: false, error: 'belum_masuk' });
  });

  return [
    // Dibaca beranda, Studio Plan, panduan dan halaman harga (assets/js/rilis.js).
    {
      method: 'GET', pattern: '/api/proyek/status',
      handler: safe(async (_req, res) => sendJson(res, 200, { ok: true, segera: listProjects().filter((p) => p.belumRilis).map((p) => p.slug) })),
    },

    // ── Penawaran, dibuka lewat tautan dari email ────────────────────────────
    {
      method: 'POST', pattern: '/api/penawaran',
      handler: safe(async (req, res) => {
        const p = bukaPenawaran((await readJson(req)).kunci);
        return p ? sendJson(res, 200, { ok: true, penawaran: tampilanPenawaran(p) }) : sendJson(res, 404, TIDAK_ADA);
      }),
    },
    {
      method: 'POST', pattern: '/api/penawaran/bayar',
      handler: safe(async (req, res) => {
        const { kunci, setuju } = await readJson(req);
        const p = bukaPenawaran(kunci);
        if (!p) return sendJson(res, 404, TIDAK_ADA);
        const gerbang = gerbangBayar(req);
        if (!gerbang.ok) return sendJson(res, gerbang.status, gerbang.body);
        if (p.status !== 'terkirim') return sendJson(res, 409, { ok: false, error: 'penawaran_tertutup', pesan: TERTUTUP[p.status] });
        if (setuju !== true) return sendJson(res, 400, { ok: false, error: 'perlu_persetujuan', pesan: 'Setujui isi penawaran dulu.' });

        const { id, nama } = gerbang.pengguna;
        const email = gerbang.pengguna.email.trim().toLowerCase();
        const terbuka = bayarTerbuka(p.id);
        if (terbuka && terbuka.email !== email) {
          return sendJson(res, 409, { ok: false, error: 'dibayar_akun_lain', pesan: 'Akun lain sedang membayar penawaran ini. Lanjutkan dari akun itu, atau coba lagi besok.' });
        }
        setujuiPenawaran(p.id, id);
        recordEvent({ action: 'penawaran_disetujui', outcome: 'ok', userId: id, ip: clientIp(req), detail: p.nomor });
        try {
          const hasil = await mulaiPembayaran({ email, nama, penawaran: p, idempotencyKey: terbuka?.idempotency_key ?? `penawaran-${randomUUID()}` });
          return sendJson(res, 200, { ok: true, pembayaran_id: hasil.pembayaranId, url: hasil.url, jumlah: hasil.jumlah });
        } catch (err) {
          if ((err.statusCode ?? 500) >= 500) console.error('[penawaran] pembayaran gagal dimulai:', err.stack ?? err);
          return sendJson(res, err.statusCode ?? 500, { ok: false, error: err.kode ?? 'checkout_gagal', pesan: [err.message, err.saran].filter(Boolean).join(' ') });
        }
      }),
    },

    // ── Ruang pelanggan ──────────────────────────────────────────────────────
    {
      method: 'GET', pattern: '/api/klien/studio',
      handler: wajibMasuk((_req, res, pengguna) => {
        const p = penawaranPengguna(pengguna.id);
        return sendJson(res, 200, {
          ok: true, nama: pengguna.nama, email: pengguna.email, ruang: ruangStudio(pengguna),
          penawaran: p && { ...tampilanPenawaran(p), kunci: kunciPenawaran(p.id) },
        });
      }),
    },
    {
      method: 'POST', pattern: '/api/klien/studio',
      handler: wajibMasuk(async (req, res, pengguna) => {
        const lama = ruangStudio(pengguna);
        if (!lama) return sendJson(res, 403, { ok: false, error: 'bukan_studio', pesan: 'Bagian ini terbuka selama Studio Plan aktif.' });
        if (!checkRateLimit(`studio:${pengguna.id}`, { limit: 30, windowMs: 3_600_000 }).allowed) {
          return sendJson(res, 429, { ok: false, error: 'terlalu_sering', pesan: 'Terlalu sering. Coba lagi nanti.' });
        }
        const hasil = simpanRuang(pengguna.id, await readJson(req));
        if (!hasil.ok) return kirimHasil(res, hasil);
        const ruang = ruangStudio(pengguna);
        if (ruang.github && ruang.github !== lama.github) notifyStudio({ email: pengguna.email, github: ruang.github, lisensi: ruang.lisensi });
        return sendJson(res, 200, { ok: true, ruang });
      }),
    },
    {
      method: 'GET', pattern: '/api/studio/demo/:kode',
      handler: safe((_req, res, { kode }) => {
        const demo = demoStudio(kode);
        return demo ? sendJson(res, 200, { ok: true, ...demo }) : sendJson(res, 404, { ok: false, error: 'demo_tidak_ada' });
      }),
    },

    // ── Sambutan setelah paket aktif, satu kali per langganan ────────────────
    {
      method: 'GET', pattern: '/api/klien/sambutan',
      handler: wajibMasuk((_req, res, pengguna) => {
        const l = langgananPengguna(pengguna.id);
        const paket = l && !l.disambut_at && PAKET.find((x) => x.id === l.paket);
        if (!paket) return sendJson(res, 200, { ok: true, sambutan: null });
        return sendJson(res, 200, {
          ok: true,
          sambutan: {
            id: l.id, paket: paket.id, nama: paket.nama, sampai: l.selesai_at, pembeli: pengguna.nama, ...pembayaranSambutan(l.id),
            manfaat: paket.fitur.filter((f) => f.termasuk && f.tebal).slice(0, 3).map((f) => f.teks),
            studio: ruangStudio(pengguna),
          },
        });
      }),
    },
    {
      method: 'POST', pattern: '/api/klien/sambutan',
      handler: wajibMasuk(async (req, res, pengguna) => {
        const { id } = await readJson(req);
        getDb().prepare('UPDATE langganan SET disambut_at = ? WHERE id = ? AND user_id = ? AND disambut_at IS NULL').run(now(), String(id ?? ''), pengguna.id);
        return sendJson(res, 200, { ok: true });
      }),
    },

    // ── Panel admin ──────────────────────────────────────────────────────────
    jaga('GET', '/api/admin/studio', (_req, res) => sendJson(res, 200, {
      ok: true, pengaturan: pengaturanStudio(), layanan: pengaturanLayanan(), email_siap: emailSiap(), pelanggan: pelangganStudio(),
      penawaran: daftarPenawaran().map((p) => ({ ...p, tautan: tautanPenawaran(p.id), bayar_terbuka: Boolean(p.status === 'terkirim' && bayarTerbuka(p.id)), manual: dibayarManual(p.id) })),
    })),
    jaga('POST', '/api/admin/studio/pengaturan', async (req, res) => kirimHasil(res, simpanPengaturanStudio(await readJson(req))), { yakin: true }),

    jaga('POST', '/api/admin/studio/rilis', async (req, res) => {
      const { slug, rilis } = await readJson(req);
      const hasil = aturRilis({ slug, rilis });
      if (hasil.ok) catatAdmin(req, 'proyek_rilis', 'ok', `${slug} ${rilis ? 'dirilis' : 'ditunda'}`);
      return kirimHasil(res, hasil);
    }, { yakin: true }),

    // Email yang akan diterima klien, sebelum ada yang disimpan atau dikirim.
    jaga('POST', '/api/admin/jawab/pratinjau', async (req, res) => {
      const { jenis, ...isi } = await readJson(req);
      if (!Object.hasOwn(JAWABAN, jenis)) return sendJson(res, 400, { ok: false, error: 'jenis_tidak_dikenal' });
      let data = { ...isi, pesan: pesanDari(isi.pesan) };
      if (jenis === 'penawaran') {
        const p = susunPenawaran(isi);
        if (!p.ok) return kirimHasil(res, p);
        data = isiPenawaran({ ...p, id: 'contoh', nomor: 'VS-0000-0000' }, data.pesan);
      }
      if (jenis === 'akses') data = { ...data, token: 'VP-XXXX-XXXX-XXXX-XXXX', berlakuSampai: now() + Number(isi.hari) * 86_400_000, tautan: 'halaman proyek', batasPerangkat: 3 };
      const { subjek, teks } = JAWABAN[jenis](data);
      return sendJson(res, 200, { ok: true, subjek, teks });
    }),
    jaga('POST', '/api/admin/jawab/penawaran', async (req, res) => {
      const isi = await readJson(req);
      const hasil = buatPenawaran(isi);
      if (!hasil.ok) return kirimHasil(res, hasil);
      const { ok: terkirim, error: galat } = await kirimJawaban('penawaran', isiPenawaran(hasil.penawaran, pesanDari(isi.pesan)));
      if (isi.lead_id) updateLeadStatus(Number(isi.lead_id), 'approved');
      return sendJson(res, 200, { ok: true, nomor: hasil.penawaran.nomor, tautan: tautanPenawaran(hasil.penawaran.id), terkirim, galat });
    }, { yakin: true }),
    jaga('POST', '/api/admin/jawab/tolak', async (req, res) => {
      const { lead_id: id, pesan, perihal } = await readJson(req);
      const lead = getDb().prepare('SELECT name, email FROM sales_leads WHERE id = ?').get(Number(id));
      if (!lead) return sendJson(res, 404, { ok: false, error: 'permintaan_tidak_ada', pesan: 'Permintaan itu sudah tidak ada.' });
      const { ok, error: galat } = await kirimJawaban('tolak', { ke: lead.email, nama: lead.name, pesan: pesanDari(pesan), perihal: String(perihal ?? 'akses').slice(0, 80) });
      if (!ok) return sendJson(res, 502, { ok: false, error: 'email_gagal', pesan: `Email belum terkirim, jadi statusnya tidak diubah. ${galat}` });
      updateLeadStatus(Number(id), 'declined');
      return sendJson(res, 200, { ok: true });
    }),

    jaga('POST', '/api/admin/studio/penawaran', async (req, res) => {
      const { id, aksi, email, pesan } = await readJson(req);
      const p = penawaran(id);
      if (!p) return sendJson(res, 404, { ok: false, error: 'penawaran_tidak_ditemukan', pesan: 'Penawaran itu tidak ada.' });
      if (aksi === 'kembalikan') return kirimHasil(res, kembalikanManual(p.id));
      if (p.status !== 'terkirim' && !(aksi === 'lunas' && p.status === 'kedaluwarsa')) return sendJson(res, 409, { ok: false, error: 'penawaran_tertutup', pesan: TERTUTUP[p.status] });
      if (aksi === 'batal') return sendJson(res, 200, { ok: batalkanPenawaran(p.id) });
      if (aksi === 'lunas') return kirimHasil(res, lunasiManual(p, String(email ?? p.email)));
      if (aksi !== 'kirim-ulang') return sendJson(res, 400, { ok: false, error: 'aksi_tidak_dikenal' });
      const { ok, error: galat } = await kirimJawaban('penawaran', isiPenawaran(p, pesanDari(pesan)));
      return ok ? sendJson(res, 200, { ok }) : sendJson(res, 502, { ok, error: 'email_gagal', pesan: `Email belum terkirim. ${galat}` });
    }, { yakin: true }),
    jaga('POST', '/api/admin/studio/pelanggan', async (req, res) => {
      const { id, ...isi } = await readJson(req);
      return kirimHasil(res, aturPelanggan(String(id ?? ''), isi));
    }),
  ];
}
