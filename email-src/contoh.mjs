/** Data contoh untuk memeriksa semua email. Dipakai scripts/shot-email.mjs dan tes. */
import * as T from '../backend/src/email/templates.mjs';

const SEHARI = 86_400_000;
const WAKTU = Date.UTC(2026, 11, 22, 3, 15);
const nama = 'Rina Wijaya';
const asal = { kota: 'Bandung', negara: 'ID', ip: '103.10.20.30', waktu: WAKTU };
const nomorPesanan = 'pay_4f0c1a9be27d5530c8a1f6e2';

export const CONTOH = {
  'reset-sandi': T.templateResetSandi({ nama, tautan: 'https://contoh.id/reset-sandi?token=abc123&dari=email', berlakuMenit: 60 }),
  'kode-hapus-akun': T.templateKodeHapusAkun({ nama, kode: '483920', berlakuMenit: 15, sisaHari: 30, asal }),
  'kode-batal-hapus': T.templateKodeBatalHapus({ nama, kode: '112233', berlakuMenit: 15, sisaHari: 22, asal }),
  'selamat-datang': T.templateSelamatDatang({ nama, email: 'rina@contoh.id' }),
  'masuk-perangkat-baru': T.templateMasukPerangkatBaru({
    nama, email: 'rina@contoh.id', perangkat: 'Chrome di Android', lokasi: 'Bandung, Indonesia', ip: '103.10.20.30', waktu: WAKTU,
  }),
  'struk-pembayaran': T.templateStrukPembayaran({
    nama, email: 'rina@contoh.id', nomorPesanan, paket: 'Master Plan', periode: '12 bulan', jumlah: 'Rp2.250.000', status: 'Lunas', waktu: WAKTU,
  }),
  'akun-dinonaktifkan': T.templateAkunDinonaktifkan({ nama, sisaHari: 30 }),
  'kode-masuk': T.templateKodeMasuk({ nama, kode: '998877', berlakuMenit: 10, asal }),
  'kode-ganti-email': T.templateKodeGantiEmail({ nama, kode: '640217', berlakuMenit: 15, asal, keterangan: 'Masukkan kode di atas untuk menyetujui penggantian email akun ini ke r***a@contoh.id.' }),
  'kabar-akun': T.templateKabarAkun({ nama, judul: 'Sandi akun Anda diganti', keterangan: 'Sandi akun VIVASTIC Anda baru saja diganti. Perangkat lain otomatis keluar.', lokasi: 'Bandung, Indonesia', ip: '103.10.20.30', waktu: WAKTU }),
  'langganan-akan-berakhir': T.templateLanggananAkanBerakhir({
    nama, paket: 'Tracklist Plan', sisaHari: 7, tanggalBerakhir: WAKTU + 7 * SEHARI, jumlah: 'Rp63.200 untuk 1 bulan',
  }),
  'langganan-berakhir': T.templateLanggananBerakhir({ nama, paket: 'Tracklist Plan', tanggalBerakhir: WAKTU }),
  'langganan-diperpanjang': T.templateLanggananDiperpanjang({
    nama, paket: 'Studio Plan', tanggalBerakhir: WAKTU + 365 * SEHARI, nomorPesanan,
  }),
  'pembayaran-gagal': T.templatePembayaranGagal({ nama, paket: 'Tracklist Plan', jumlah: 'Rp63.200', alasan: 'Ditolak oleh bank' }),
  'akses-disetujui': T.templateAksesDisetujui({
    nama, pesan: 'Permintaan akses Anda sudah saya tinjau dan setujui.\n\nKalau ada bagian yang ingin dibahas, balas email ini.', token: 'VP-AB12-CD34-EF56-GH78',
    proyek: 'MINA, Spareparts Inventory System', paket: 'Master Plan', berlakuSampai: WAKTU + 30 * SEHARI, tautan: 'https://contoh.id/s/e7kz4swubfvg/', batasPerangkat: 3,
  }),
  'penawaran-studio': T.templatePenawaranStudio({
    nama, pesan: 'Terima kasih sudah menceritakan kebutuhan tim Anda. Ini penawaran sesuai lingkup yang kita bahas.', nomor: 'VS-2026-0007',
    item: [{ slug: 'spareparts', nama: 'Lisensi Spareparts Inventory System', harga: 12_000_000 }, { nama: 'Pendampingan integrasi', harga: 3_000_000 }],
    total: 15_000_000, berlakuSampai: WAKTU + 30 * SEHARI, tautan: 'https://contoh.id/studio-plan#penawaran=abc.def',
  }),
  'permintaan-ditolak': T.templatePermintaanDitolak({
    nama, pesan: 'Terima kasih sudah menghubungi saya. Untuk saat ini permintaan Anda belum bisa saya penuhi.', perihal: 'Studio Plan',
  }),
  'perubahan-syarat': T.templatePerubahanSyarat({ nama, berlaku: Date.UTC(2027, 0, 24) }),
  'salam-akhir-tahun': T.templateSalamAkhirTahun({ nama }),
  'token-akan-kedaluwarsa': T.templateTokenAkanKedaluwarsa({
    nama, labelToken: 'Tim produk', sisaHari: 14, tanggalKedaluwarsa: WAKTU + 14 * SEHARI,
  }),
};
