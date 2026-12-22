import { getDb, transaction } from './db.mjs';

export const STATUS_AKTIF = 'aktif';

export const STATUS_PEMBATASAN = ['dibatasi', 'ditangguhkan', 'diblokir'];

export const STATUS_HAPUS = 'menunggu_hapus';

const KETERANGAN = {
  dibatasi: {
    kode: 'akun_dibatasi',
    judul: 'Akun dibatasi',
    bisaMasuk: true,
    sementara: true,
    banding: true,
    ringkas: 'Sebagian kemampuan akun ditahan sampai hal berikut diselesaikan.',
  },
  ditangguhkan: {
    kode: 'akun_ditangguhkan',
    judul: 'Akun ditangguhkan',
    bisaMasuk: false,
    sementara: true,
    banding: true,
    ringkas: 'Akses masuk dihentikan sementara.',
  },
  diblokir: {
    kode: 'akun_diblokir',
    judul: 'Akun diblokir',
    bisaMasuk: false,
    sementara: false,
    banding: false,
    ringkas: 'Akses ke layanan ini dihentikan permanen.',
  },
};

export function statusPembatasan(status) {
  return STATUS_PEMBATASAN.includes(String(status ?? ''));
}

export function bolehMasuk(pengguna, waktu = now()) {
  const akun = segarkanStatusAkun(pengguna, waktu);
  if (!akun) return false;
  if (akun.status === STATUS_AKTIF) return true;
  return statusPembatasan(akun.status) && keteranganStatus(akun.status).bisaMasuk;
}

export function keteranganStatus(status) {
  return Object.hasOwn(KETERANGAN, status) ? KETERANGAN[status] : KETERANGAN.ditangguhkan;
}

const now = () => Date.now();

export function pembatasanKedaluwarsa(pengguna, waktu = now()) {
  const sampai = Number(pengguna?.batas_sampai || 0);
  return ['dibatasi', 'ditangguhkan'].includes(pengguna?.status) && sampai > 0 && sampai <= waktu;
}

export function segarkanStatusAkun(pengguna, waktu = now()) {
  if (!pengguna) return pengguna;
  if (!statusPembatasan(pengguna.status)) return pengguna;
  if (!pembatasanKedaluwarsa(pengguna, waktu)) return pengguna;

  // Pembacaan lama tidak boleh mencabut keputusan baru atau perpanjangan.
  const db = getDb();
  db.prepare(`
    UPDATE users
    SET status = 'aktif', batas_sejak = NULL, batas_sampai = NULL, batas_alasan = '', batas_rujukan = ''
    WHERE id = ? AND status = ? AND batas_sampai = ?
  `).run(pengguna.id, pengguna.status, pengguna.batas_sampai);
  return db.prepare('SELECT * FROM users WHERE id = ?').get(pengguna.id) ?? null;
}

export function ringkasanPembatasan(pengguna, waktu = now()) {
  if (!statusPembatasan(pengguna?.status)) return null;

  const info = keteranganStatus(pengguna.status);
  const sampai = info.sementara ? Number(pengguna.batas_sampai || 0) : 0;
  const sisaMs = sampai > 0 ? sampai - waktu : 0;
  const JAM = 60 * 60 * 1000;

  return {
    status: pengguna.status,
    kode: info.kode,
    judul: info.judul,
    ringkas: info.ringkas,
    bisa_masuk: info.bisaMasuk,
    sementara: info.sementara && sampai > 0,
    bisa_banding: info.banding,
    alasan: String(pengguna.batas_alasan || '').slice(0, 500),
    rujukan: String(pengguna.batas_rujukan || '').slice(0, 64),
    berakhir_pada: sampai > 0 ? sampai : null,
    sisa_jam: sampai > 0 && sisaMs > 0 ? Math.ceil(sisaMs / JAM) : 0,
  };
}

export function kodeRujukan(prefix = 'VS') {
  const waktu = now().toString(36).toUpperCase();
  const acak = Math.floor(Math.random() * 36 ** 4).toString(36).toUpperCase().padStart(4, '0');
  return `${prefix}-${waktu}-${acak}`;
}

export function terapkanPembatasan({ userId, status, alasan = '', sampai = null, rujukan = '' }) {
  if (!statusPembatasan(status)) {
    throw new Error(`status pembatasan tidak dikenal: ${status}`);
  }

  const kode = String(rujukan || kodeRujukan()).slice(0, 64);
  const batas = status === 'diblokir' || sampai == null ? null : Number(sampai);
  const sejak = now();
  if ((status === 'ditangguhkan' || batas !== null) && (!Number.isSafeInteger(batas) || batas <= sejak || batas > 8.64e15)) {
    throw new Error('Tanggal berakhir harus berada di masa mendatang.');
  }

  // Simpan keputusan dan putus sesi dalam satu transaksi.
  return transaction(() => {
    const db = getDb();
    const akun = db.prepare(`
      UPDATE users
      SET status = ?, batas_sampai = ?, batas_alasan = ?, batas_rujukan = ?, batas_sejak = ?
      WHERE id = ? AND status != 'menunggu_hapus'
      RETURNING token_id
    `).get(status, batas, String(alasan).slice(0, 500), kode, sejak, String(userId));
    const sesiDiputus = akun?.token_id && !keteranganStatus(status).bisaMasuk
      ? db.prepare('DELETE FROM sessions WHERE token_id = ?').run(akun.token_id).changes : 0;
    return { diubah: Boolean(akun), rujukan: kode, berakhir_pada: batas, sesi_diputus: sesiDiputus };
  });
}

export function cabutPembatasan(userId) {
  const hasil = getDb().prepare(`
    UPDATE users
    SET status = 'aktif', batas_sampai = NULL, batas_alasan = '', batas_rujukan = '', batas_sejak = NULL
    WHERE id = ? AND status IN (${STATUS_PEMBATASAN.map(() => '?').join(', ')})
  `).run(String(userId), ...STATUS_PEMBATASAN);

  return { diubah: hasil.changes > 0 };
}

// Hanya untuk pemilik yang sudah membuktikan identitasnya.
export function responsPembatasan(pengguna) {
  const r = ringkasanPembatasan(pengguna);
  if (!r || r.bisa_masuk) return null;
  return {
    ok: false,
    error: r.kode,
    message: r.ringkas,
    pembatasan: r,
  };
}
