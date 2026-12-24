/** Unduhan bukti pembayaran, hanya untuk pemilik pesanannya. */
import { getDb } from './db.mjs';
import { safe, sendJson } from './http-util.mjs';
import { penggunaDariRequest } from './klien-routes.mjs';
import { PAKET } from './pricing.mjs';
import { checkRateLimit } from './rate-limit.mjs';
import { penawaran } from './studio.mjs';
import { bergiliran, jalankan } from './unduhan.mjs';
import { penggunaById } from './users.mjs';

const PERIODE = { bulanan: '1 bulan', tahunan: '12 bulan' };

/** Isi bukti pembayaran, atau null kalau pesanannya bukan milik akun ini atau belum dibayar. */
export function dataBukti(pengguna, id) {
  const p = getDb().prepare(`
    SELECT p.id, p.tier, p.periode, p.jumlah, p.nama, p.email, p.status, p.dibayar_pada, p.midtrans_order_id, p.penawaran_id, l.mulai_at, l.selesai_at
    FROM payments p LEFT JOIN langganan l ON l.payment_id = p.id
    WHERE p.id = ? AND lower(p.email) = ? AND p.dibayar_pada IS NOT NULL AND p.status IN ('dibayar', 'dikembalikan')
  `).get(id, pengguna.email.toLowerCase());
  if (!p) return null;
  const tawaran = p.penawaran_id && penawaran(p.penawaran_id);
  const nama = PAKET.find((x) => x.id === p.tier)?.nama ?? p.tier;
  const { perusahaan } = penggunaById(pengguna.id);
  return {
    jenis: 'bukti', nomor: p.id, dibayar: p.dibayar_pada, total: p.jumlah, dikembalikan: p.status === 'dikembalikan',
    item: tawaran ? tawaran.item.map((i) => ({ nama: i.nama, harga: i.harga })) : [{ nama: `${nama}, ${PERIODE[p.periode] ?? p.periode}`, harga: p.jumlah }],
    pembeli: [p.nama || pengguna.nama, tawaran?.perusahaan || perusahaan, p.email].filter(Boolean),
    mulai: p.mulai_at, sampai: p.selesai_at, cara: p.midtrans_order_id ? 'Midtrans' : 'Transfer',
  };
}

export const ruteBukti = {
  method: 'GET', pattern: '/api/auth/pembelian/:id/bukti',
  handler: safe(async (req, res, { id }) => {
    const pengguna = penggunaDariRequest(req);
    if (!pengguna) return sendJson(res, 401, { ok: false, error: 'belum_masuk' });
    const data = dataBukti(pengguna, id);
    if (!data) return sendJson(res, 404, { ok: false, error: 'bukti_tidak_ada', message: 'Bukti pembayaran ini tidak ada di akun Anda.' });
    if (!checkRateLimit(`bukti-bayar:${pengguna.id}`, { limit: 20, windowMs: 3_600_000 }).allowed) {
      return sendJson(res, 429, { ok: false, error: 'terlalu_sering', message: 'Terlalu sering diunduh. Coba lagi nanti.' });
    }
    const isi = await bergiliran(() => jalankan(data));
    if (!isi) return sendJson(res, 503, { ok: false, error: 'antrean_penuh', message: 'Banyak PDF sedang disiapkan. Coba lagi sebentar lagi.' });
    res.writeHead(200, {
      'content-type': 'application/pdf', 'content-length': isi.length, 'cache-control': 'private, no-store',
      'content-disposition': `attachment; filename="vivastic-bukti-${id.slice(4, 12)}.pdf"`, 'x-content-type-options': 'nosniff',
    });
    return res.end(isi);
  }),
};
