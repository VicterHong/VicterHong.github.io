/** Rute panel admin yang tidak dimiliki modul lain: sesi, keamanan dan ringkasan. */
import { config } from './config.mjs';
import { getDb, now } from './db.mjs';
import { readJson, safe, sendJson } from './http-util.mjs';
import {
  isAdmin, sudahYakin, sesiAdmin, daftarPasskey, keadaanMasuk, mulaiMasuk, selesaiMasuk, masukKode,
  mulaiPasang, selesaiPasang, mulaiDaftar, selesaiDaftar, hapusPasskey, mulaiYakin, selesaiYakin, keluarAdmin, catatAdmin,
  IDENTITAS_ADMIN, UMUR_SESI, BATAS_DIAM,
} from './admin-sesi.mjs';
import { buatUlangKodePemulihan, statusTotp } from './totp-service.mjs';
import { updateLeadStatus } from './audit.mjs';
import { namaPerangkat } from './auth-routes.mjs';
import { PDF_KODE_AT } from './langganan-aktivasi.mjs';
import { listProjects } from './projects.mjs';
import { slaHarian, slaReport } from './sla.mjs';
import { pelangganStudio } from './studio.mjs';

const HARI = 86_400_000;
const WIB = 7 * 3_600_000;

/** Isi lubang tanggal dengan nol, supaya hari tanpa kunjungan tetap terlihat. */
function perHari(baris, hari) {
  const peta = new Map(baris.map((b) => [b.hari, b.n]));
  const akhir = Math.floor((now() + WIB) / HARI);
  return Array.from({ length: hari }, (_, i) => {
    const h = akhir - hari + 1 + i;
    return { tanggal: new Date(h * HARI).toISOString().slice(0, 10), nilai: peta.get(h) ?? 0 };
  });
}

const satu = (sql, ...isi) => Number(getDb().prepare(sql).get(...isi)?.n ?? 0);

function antrean() {
  return {
    akun: satu("SELECT COUNT(*) n FROM users WHERE status = 'menunggu_hapus'"),
    komunitas: satu("SELECT COUNT(*) n FROM komunitas WHERE status = 'menunggu'"),
    permintaan: satu("SELECT COUNT(*) n FROM sales_leads WHERE status IN ('new', 'review')"),
    studio: pelangganStudio().filter((u) => u.github && !u.diundang_at).length,
  };
}

const baca = (req) => readJson(req).catch(() => ({}));

/** Lewat isAdmin sebelum handlernya sempat berjalan. `yakin` juga meminta passkey lagi. */
export const jaga = (method, pattern, handler, { yakin = false } = {}) => ({
  method,
  pattern,
  handler: safe(async (req, res, params, url) => {
    if (!isAdmin(req)) return sendJson(res, 401, { ok: false, error: 'admin_key_salah' });
    if (yakin && !sudahYakin(req, res)) return undefined;
    return handler(req, res, url);
  }),
});

export function ruteAdmin() {
  const pintu = (method, pattern, handler) => ({
    method, pattern, handler: safe(async (req, res) => handler(req, res, method === 'POST' ? await baca(req) : {})),
  });

  return [
    // Pintu masuk. Hanya ini yang bisa dipanggil sebelum masuk penuh.
    pintu('GET', '/api/admin/masuk', keadaanMasuk),
    pintu('POST', '/api/admin/masuk/mulai', mulaiMasuk),
    pintu('POST', '/api/admin/masuk/passkey', selesaiMasuk),
    pintu('POST', '/api/admin/masuk/kode', masukKode),
    pintu('POST', '/api/admin/masuk/pasang-mulai', mulaiPasang),
    pintu('POST', '/api/admin/masuk/pasang', selesaiPasang),
    pintu('POST', '/api/admin/daftar/mulai', mulaiDaftar),
    pintu('POST', '/api/admin/daftar/selesai', selesaiDaftar),
    pintu('POST', '/api/admin/keluar', keluarAdmin),

    jaga('POST', '/api/admin/yakin/mulai', mulaiYakin),
    jaga('POST', '/api/admin/yakin', async (req, res) => selesaiYakin(req, res, await baca(req))),
    jaga('POST', '/api/admin/yakin/cek', (req, res) => sudahYakin(req, res) && sendJson(res, 200, { ok: true })),

    jaga('GET', '/api/admin/panel', (_req, res) => sendJson(res, 200, {
      ok: true,
      batas_diam: BATAS_DIAM,
      situs: config.siteUrl,
      proyek: listProjects().map(({ slug, name, kode, belumRilis }) => ({ slug, nama: name, halaman: Boolean(kode), belumRilis: Boolean(belumRilis) })),
      antrean: antrean(),
    })),

    jaga('GET', '/api/admin/ringkasan', (_req, res, url) => {
      const hari = Math.min(Math.max(Number(url?.searchParams.get('hari')) || 30, 7), 90);
      const sejak = now() - hari * HARI;
      const db = getDb();
      return sendJson(res, 200, {
        ok: true,
        hari,
        antrean: antrean(),
        kunjungan: perHari(db.prepare(`
          SELECT CAST((created_at + ?) / ? AS INTEGER) hari, COUNT(*) n FROM analytics_events
          WHERE event_type = 'page_view' AND created_at > ? GROUP BY 1
        `).all(WIB, HARI, sejak - HARI), hari),
        galat: perHari(slaHarian(hari), hari),
        layanan: slaReport({ windowMs: HARI }),
        pengguna: { total: satu("SELECT COUNT(*) n FROM users WHERE status = 'aktif'"), baru: satu('SELECT COUNT(*) n FROM users WHERE dibuat_at > ?', sejak) },
        token: satu("SELECT COUNT(*) n FROM tokens WHERE status = 'active' AND (expires_at IS NULL OR expires_at > ?)", now()),
        langganan: satu("SELECT COUNT(*) n FROM langganan WHERE status = 'aktif' AND (selesai_at IS NULL OR selesai_at > ?)", now()),
        pendapatan: satu("SELECT COALESCE(SUM(jumlah), 0) n FROM payments WHERE status = 'dibayar' AND dibayar_pada > ?", sejak),
      });
    }),

    jaga('GET', '/api/admin/pengguna', (_req, res) => sendJson(res, 200, {
      ok: true,
      pengguna: getDb().prepare(`
        SELECT u.id, u.nama, u.email, u.perusahaan, u.status, u.dibuat_at, u.masuk_terakhir,
          (SELECT paket FROM langganan l WHERE l.user_id = u.id AND l.status = 'aktif'
            AND (l.selesai_at IS NULL OR l.selesai_at > ?) ORDER BY l.mulai_at DESC LIMIT 1) paket,
          EXISTS (SELECT 1 FROM totp_secrets t WHERE t.identity = u.email AND t.terverifikasi = 1) dua_langkah
        FROM users u ORDER BY u.dibuat_at DESC LIMIT 1000
      `).all(now()),
    })),

    jaga('GET', '/api/admin/pembayaran', (_req, res) => sendJson(res, 200, {
      ok: true,
      pembayaran: getDb().prepare(`
        SELECT id, email, nama, tier, periode, jumlah, status, alasan_gagal, dibuat_pada, dibayar_pada, ${PDF_KODE_AT} pdf_kode_at
        FROM payments ORDER BY dibuat_pada DESC LIMIT 1000
      `).all(),
    })),

    jaga('POST', '/api/admin/lead/status', async (req, res) => {
      const { id, status } = await baca(req);
      const hasil = updateLeadStatus(Number(id), String(status ?? ''));
      return sendJson(res, hasil.ok && hasil.changes ? 200 : 400, { ok: Boolean(hasil.ok && hasil.changes) });
    }),

    jaga('GET', '/api/admin/keamanan', (req, res) => {
      const db = getDb();
      const ini = sesiAdmin(req)?.id_hash;
      return sendJson(res, 200, {
        ok: true,
        authenticator: statusTotp(IDENTITAS_ADMIN),
        passkey: daftarPasskey().map((p) => ({ id: p.id, nama: p.nama, dibuat: p.dibuat_at, dipakai: p.dipakai_at })),
        sesi: db.prepare('SELECT * FROM admin_sesi WHERE lengkap = 1 AND dibuat_at > ? AND terakhir_at > ? ORDER BY terakhir_at DESC')
          .all(now() - UMUR_SESI, now() - BATAS_DIAM)
          .map((s) => ({ sekarang: s.id_hash === ini, dibuat: s.dibuat_at, terakhir: s.terakhir_at, peramban: namaPerangkat(s.user_agent) })),
        riwayat: db.prepare(`
          SELECT action, outcome, detail, at FROM access_events
          WHERE action LIKE 'admin_%' ORDER BY at DESC, id DESC LIMIT 100
        `).all(),
      });
    }),

    jaga('POST', '/api/admin/keamanan/cabut-lain', (req, res) => {
      getDb().prepare('DELETE FROM admin_sesi WHERE id_hash <> ?').run(sesiAdmin(req)?.id_hash ?? '');
      return sendJson(res, 200, { ok: true });
    }),

    jaga('POST', '/api/admin/keamanan/passkey-hapus', async (req, res) => {
      const isi = await baca(req);
      return sudahYakin(req, res) && hapusPasskey(req, res, isi);
    }),

    jaga('POST', '/api/admin/keamanan/kode-pemulihan', (req, res) => {
      if (!sudahYakin(req, res)) return undefined;
      const hasil = buatUlangKodePemulihan(IDENTITAS_ADMIN, config);
      catatAdmin(req, 'admin_2fa', 'ok', 'kode pemulihan baru');
      return sendJson(res, 200, { ok: true, kode_pemulihan: hasil.kode_pemulihan ?? hasil });
    }),

    jaga('POST', '/api/admin/sesi/cabut', async (req, res) => {
      const { id } = await baca(req);
      const { changes } = getDb().prepare('DELETE FROM sessions WHERE id = ?').run(String(id ?? ''));
      return sendJson(res, changes ? 200 : 404, { ok: Boolean(changes) });
    }),
  ];
}
