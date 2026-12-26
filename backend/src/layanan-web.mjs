/**
 * Jasa pembuatan website: diskon untuk pemilik paket aktif.
 *
 * Persennya diatur dari panel admin dan disimpan di database, tidak di repo.
 * Paket dibaca dari sesi masuk. Isian paket atau diskon dari peramban diabaikan.
 */
import { paketPengguna } from './akses-proyek.mjs';
import { jaga } from './admin-rute.mjs';
import { catatAdmin } from './admin-sesi.mjs';
import { getDb, now } from './db.mjs';
import { readJson, safe, sendJson } from './http-util.mjs';
import { penggunaDariRequest } from './klien-routes.mjs';
import { PAKET } from './pricing.mjs';

/** Slug permintaan jasa website di `sales_leads`. */
export const PERMINTAAN_WEB = 'website';
/** Formulir di beranda juga untuk perorangan, jadi nama usahanya tidak ditanyakan. */
export const TANPA_USAHA = [PERMINTAAN_WEB, 'beranda'];
export const DISKON_MAKS = 50;
const PAKET_BERDISKON = ['standar', 'profesional', 'enterprise'];
const KOSONG = Object.fromEntries(PAKET_BERDISKON.map((id) => [id, 0]));
const namaPaket = (id) => PAKET.find((p) => p.id === id)?.nama ?? '';

export function pengaturanLayanan() {
  const baris = getDb().prepare("SELECT nilai FROM pengaturan WHERE kunci = 'layanan-web'").get();
  return { diskon: { ...KOSONG, ...(baris && JSON.parse(baris.nilai).diskon) } };
}

export function simpanPengaturanLayanan({ diskon } = {}) {
  const daftar = {};
  for (const id of PAKET_BERDISKON) {
    const { [id]: n = 0 } = diskon ?? {};
    if (!Number.isInteger(n) || n < 0 || n > DISKON_MAKS) {
      return { ok: false, error: 'isian_tidak_valid', pesan: `Diskon ${namaPaket(id)} harus angka bulat 0 sampai ${DISKON_MAKS}.` };
    }
    daftar[id] = n;
  }
  getDb().prepare(`
    INSERT INTO pengaturan (kunci, nilai, diubah_at) VALUES ('layanan-web', ?, ?)
    ON CONFLICT (kunci) DO UPDATE SET nilai = excluded.nilai, diubah_at = excluded.diubah_at
  `).run(JSON.stringify({ diskon: daftar }), now());
  return { ok: true };
}

/** Paket yang aktif saat ini dan diskonnya. Tanpa akun atau tanpa paket berbayar, diskonnya 0. */
export function diskonLayanan(userId) {
  const paket = paketPengguna(userId);
  return { paket, persen: pengaturanLayanan().diskon[paket] ?? 0 };
}

export function ruteLayananWeb() {
  return [
    {
      method: 'GET', pattern: '/api/layanan/web',
      handler: safe(async (req, res) => {
        const pengguna = penggunaDariRequest(req);
        const { paket, persen } = diskonLayanan(pengguna?.id);
        const { diskon } = pengaturanLayanan();
        return sendJson(res, 200, {
          ok: true,
          diskon: PAKET_BERDISKON.filter((id) => diskon[id] > 0).map((id) => ({ paket: id, nama: namaPaket(id), persen: diskon[id] })),
          saya: pengguna && { nama: pengguna.nama, email: pengguna.email, paket, nama_paket: namaPaket(paket), persen },
        });
      }),
    },
    jaga('POST', '/api/admin/layanan-web', async (req, res) => {
      const hasil = simpanPengaturanLayanan(await readJson(req));
      if (hasil.ok) catatAdmin(req, 'diskon_website', 'ok', JSON.stringify(pengaturanLayanan().diskon));
      return sendJson(res, hasil.ok ? 200 : 400, hasil);
    }, { yakin: true }),
  ];
}
