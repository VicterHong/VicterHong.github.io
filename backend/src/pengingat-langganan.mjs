/**
 * Pengingat sebelum langganan berakhir.
 *
 * Akses dibayar di muka dan tidak ada penagihan otomatis, jadi tanpa email ini
 * pembeli baru tahu aksesnya habis saat proyeknya terkunci. Satu pengingat per
 * langganan. Penandanya ditulis setelah email diterima penyedia, supaya
 * kegagalan sesaat dicoba lagi pada putaran berikutnya.
 */
import { config } from './config.mjs';
import { getDb, now } from './db.mjs';
import { emailSiap, kirimLanggananAkanBerakhir } from './email.mjs';
import { PAKET, buildPricing } from './pricing.mjs';

const SEHARI = 86_400_000;
export const HARI_PENGINGAT = 7;

export async function kirimPengingatLangganan({ sekarang = now(), kirim = kirimLanggananAkanBerakhir, siap = emailSiap } = {}) {
  if (!siap()) return 0;
  const baris = getDb().prepare(`
    SELECT l.id, l.paket, l.periode, l.selesai_at, u.email, u.nama
    FROM langganan l JOIN users u ON u.id = l.user_id
    WHERE l.status = 'aktif' AND l.payment_id IS NOT NULL AND l.diingatkan_at IS NULL
      AND l.selesai_at > ? AND l.selesai_at <= ?
      AND u.status IN ('aktif', 'dibatasi')
    ORDER BY l.selesai_at LIMIT 25
  `).all(sekarang, sekarang + HARI_PENGINGAT * SEHARI);
  if (!baris.length) return 0;

  const harga = new Map(buildPricing().paket.map((p) => [p.id, p.harga]));
  let terkirim = 0;
  for (const l of baris) {
    const perBulan = harga.get(l.paket)?.[l.periode];
    const studio = l.paket === 'enterprise';
    const total = perBulan ? perBulan * (l.periode === 'tahunan' ? 12 : 1) : null;
    const hasil = await kirim({
      ke: l.email,
      nama: l.nama,
      paket: PAKET.find((p) => p.id === l.paket)?.nama ?? l.paket,
      sisaHari: Math.max(1, Math.ceil((l.selesai_at - sekarang) / SEHARI)),
      tanggalBerakhir: l.selesai_at,
      jumlah: total ? `Rp${total.toLocaleString('id-ID')} untuk ${l.periode === 'tahunan' ? '12 bulan' : '1 bulan'}` : studio ? 'Penawaran baru dikirim lewat email' : 'Lihat halaman harga',
      tautanPerpanjang: `${config.siteUrl.replace(/\/$/, '')}${studio ? '/studio-plan' : `/pricing?paket=${l.paket}&periode=${l.periode}`}`,
    });
    if (!hasil?.ok) continue;
    getDb().prepare('UPDATE langganan SET diingatkan_at = ? WHERE id = ?').run(now(), l.id);
    terkirim += 1;
  }
  return terkirim;
}
