/**
 * Isi template email dengan nilai penerimanya.
 *
 *   email-src/templates.mjml.mjs   sumber, disunting manusia
 *   scripts/build-email.mjs        mengompilasinya ke html.mjs
 *   berkas ini                     mengisi {{variabel}} saat email dikirim
 *
 * Hasil kompilasi di-commit karena server berjalan tanpa MJML. Semua nilai
 * di-escape di versi HTML dan ditulis apa adanya di versi teks.
 */

import { config } from '../config.mjs';
import { PAKET } from '../pricing.mjs';
import { HTML_EMAIL } from './html.mjs';
import { isiVariabel, placeholderTersisa } from './variabel.mjs';

/** "Halo Budi," atau "Halo," tanpa spasi menggantung. */
function sapaan(nama) {
  const bersih = String(nama ?? '').trim();
  return bersih ? `Halo ${bersih},` : 'Halo,';
}

/** Server berjalan di UTC, jadi zona waktu pembaca disebut eksplisit. */
const tanggal = (ms = Date.now()) =>
  new Date(ms).toLocaleDateString('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' });
const waktuLengkap = (ms = Date.now()) =>
  `${new Date(ms).toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Jakarta' })} WIB`;
const tanggalAtauTeks = (nilai) => (typeof nilai === 'number' ? tanggal(nilai) : String(nilai ?? ''));

/** Kode negara dari Cloudflare. XX dan T1 (Tor) bukan negara. */
function namaNegara(kode) {
  if (!/^[A-Z]{2}$/.test(kode ?? '') || kode === 'XX') return '';
  return new Intl.DisplayNames(['id'], { type: 'region' }).of(kode);
}
/** "Bandung, Indonesia", atau kosong kalau tidak diketahui. */
export const namaTempat = ({ kota, negara } = {}) => [kota, namaNegara(negara)].filter(Boolean).join(', ');
/** Kalimat asal permintaan kode. `asal` berisi { kota, negara, ip, waktu }, semuanya opsional. */
function kalimatAsal({ ip, waktu, ...asal } = {}) {
  const tempat = namaTempat(asal);
  const dari = [tempat && `sekitar ${tempat}`, ip && `alamat IP ${ip}`].filter(Boolean).join(', ');
  return `Kode ini diminta${dari && ` dari ${dari}`} pada ${waktuLengkap(waktu)}.`;
}

const situs = () => config.siteUrl.replace(/\/$/, '');
const halamanHarga = () => `${situs()}/pricing`;
/** Sampul mengikuti nama paket yang dicetak, supaya gambar dan teksnya sama. */
const sampul = (paket) => PAKET.find((x) => x.nama === paket || x.id === paket)?.id ?? 'standar';

/**
 * @returns {{subjek: string, html: string, teks: string}}
 */
function bangun(nama, judul, nilai) {
  const tpl = HTML_EMAIL[nama];
  if (!tpl) throw new Error(`Template "${nama}" tidak ada. Yang tersedia: ${Object.keys(HTML_EMAIL).join(', ')}`);

  const semua = { judul, situs: situs(), ...nilai };
  const hasil = {
    subjek: isiVariabel(tpl.subjek, semua, { teks: true }),
    html: isiVariabel(tpl.html, semua),
    teks: isiVariabel(tpl.teks, semua, { teks: true }),
  };

  // Email yang sudah terkirim tidak bisa ditarik. Lebih baik gagal di sini
  // daripada penerima membaca "{{kode}}".
  // Yang diperiksa templatenya, bukan hasilnya: nama seperti "{{x}}" bukan variabel.
  const sisa = placeholderTersisa(tpl.subjek + tpl.html + tpl.teks).filter((k) => semua[k] === undefined || semua[k] === null);
  if (sisa.length) throw new Error(`Template "${nama}" belum menerima nilai untuk: ${sisa.join(', ')}`);
  return hasil;
}

export function templateResetSandi({ nama, tautan, berlakuMenit = 60 }) {
  return bangun('reset_sandi', 'Ganti sandi Anda', { sapaan: sapaan(nama), tautan, berlaku_menit: berlakuMenit });
}

export function templateKodeHapusAkun({ nama, kode, berlakuMenit = 15, sisaHari = 30, asal }) {
  return bangun('kode_hapus_akun', 'Konfirmasi penghapusan akun', {
    sapaan: sapaan(nama), kode, berlaku_menit: berlakuMenit, sisa_hari: sisaHari, info_asal: kalimatAsal(asal),
  });
}

export function templateKodeBatalHapus({ nama, kode, berlakuMenit = 15, sisaHari, asal }) {
  return bangun('kode_batal_hapus', 'Pulihkan akun Anda', {
    sapaan: sapaan(nama), kode, berlaku_menit: berlakuMenit,
    info_asal: kalimatAsal(asal), info_sisa: sisaHari ? `Sisa waktu pemulihan ${sisaHari} hari.` : '',
  });
}

export function templateSelamatDatang({ nama, email }) {
  return bangun('selamat_datang', 'Selamat datang di VIVASTIC', {
    sapaan: sapaan(nama), email: email ?? '', tanggal: tanggal(),
  });
}

export function templateMasukPerangkatBaru({ nama, email, perangkat, lokasi, ip, waktu }) {
  return bangun('masuk_perangkat_baru', 'Ada yang masuk ke akun Anda', {
    sapaan: sapaan(nama),
    email: email ?? '',
    perangkat: perangkat || 'Tidak dikenal',
    lokasi: lokasi || 'Tidak dikenal',
    ip: ip || 'Tidak dikenal',
    waktu: waktuLengkap(waktu),
  });
}

export function templateStrukPembayaran({ nama, email, nomorPesanan, paket, periode, jumlah, status = 'Lunas', waktu }) {
  return bangun('struk_pembayaran', 'Pembayaran diterima', {
    sapaan: sapaan(nama), email: email ?? '', nomor_pesanan: nomorPesanan,
    paket, periode, jumlah, status, waktu: waktuLengkap(waktu), sampul: sampul(paket),
  });
}

export function templateAkunDinonaktifkan({ nama, sisaHari = 30 }) {
  return bangun('akun_dinonaktifkan', 'Akun Anda dinonaktifkan', { sapaan: sapaan(nama), sisa_hari: sisaHari });
}

export function templateKodeMasuk({ nama, kode, berlakuMenit = 10, asal }) {
  return bangun('kode_masuk', 'Kode masuk Anda', {
    sapaan: sapaan(nama), kode, berlaku_menit: berlakuMenit, info_asal: kalimatAsal(asal),
  });
}

/** `keterangan` menjelaskan alamat mana yang disetujui dengan kode ini. */
export function templateKodeGantiEmail({ nama, kode, berlakuMenit = 15, keterangan, asal }) {
  return bangun('kode_ganti_email', 'Konfirmasi ganti email', {
    sapaan: sapaan(nama), kode, berlaku_menit: berlakuMenit, keterangan, info_asal: kalimatAsal(asal),
  });
}

/** Satu template untuk semua perubahan keamanan akun. */
export function templateKabarAkun({ nama, judul, keterangan, lokasi, ip, waktu }) {
  return bangun('kabar_akun', judul, {
    sapaan: sapaan(nama), keterangan, lokasi: lokasi || 'Tidak dikenal', ip: ip || 'Tidak dikenal', waktu: waktuLengkap(waktu),
  });
}

export function templateLanggananAkanBerakhir({ nama, paket, sisaHari, tanggalBerakhir, jumlah, tautanPerpanjang }) {
  return bangun('langganan_akan_berakhir', 'Akses Anda hampir berakhir', {
    sapaan: sapaan(nama), paket, sisa_hari: sisaHari, tanggal_berakhir: tanggalAtauTeks(tanggalBerakhir),
    jumlah: jumlah ?? '', tautan_perpanjang: tautanPerpanjang ?? halamanHarga(), sampul: sampul(paket),
  });
}

export function templateLanggananBerakhir({ nama, paket, tanggalBerakhir, tautanPerpanjang }) {
  return bangun('langganan_berakhir', 'Akses Anda sudah berakhir', {
    sapaan: sapaan(nama), paket, tanggal_berakhir: tanggalAtauTeks(tanggalBerakhir),
    tautan_perpanjang: tautanPerpanjang ?? halamanHarga(), sampul: sampul(paket),
  });
}

export function templateLanggananDiperpanjang({ nama, paket, tanggalBerakhir, nomorPesanan }) {
  return bangun('langganan_diperpanjang', 'Akses Anda diperpanjang', {
    sapaan: sapaan(nama), paket, tanggal_berakhir: tanggalAtauTeks(tanggalBerakhir),
    nomor_pesanan: nomorPesanan ?? '', sampul: sampul(paket),
  });
}

export function templatePembayaranGagal({ nama, paket, jumlah, alasan, tautanBayar }) {
  return bangun('pembayaran_gagal', 'Pembayaran belum berhasil', {
    sapaan: sapaan(nama), paket, jumlah: jumlah ?? '', alasan: alasan ?? 'Tidak diketahui',
    tautan_bayar: tautanBayar ?? halamanHarga(),
  });
}

export function templateTokenAkanKedaluwarsa({ nama, labelToken, sisaHari, tanggalKedaluwarsa }) {
  return bangun('token_akan_kedaluwarsa', 'Token Anda hampir kedaluwarsa', {
    sapaan: sapaan(nama), label_token: labelToken || 'akses', sisa_hari: sisaHari,
    tanggal_kedaluwarsa: tanggalAtauTeks(tanggalKedaluwarsa),
  });
}

const rupiah = (n) => `Rp${Number(n).toLocaleString('id-ID')}`;

/** Jawaban untuk formulir akses: token beserta tempat memakainya. */
export function templateAksesDisetujui({ nama, pesan, token, proyek, paket, berlakuSampai, tautan, batasPerangkat }) {
  return bangun('akses_disetujui', 'Akses Anda disetujui', {
    sapaan: sapaan(nama), pesan, token, proyek, paket, berlaku_sampai: berlakuSampai ? tanggal(berlakuSampai) : 'dicabut',
    tautan, batas_perangkat: batasPerangkat,
  });
}

export function templatePenawaranStudio({ nama, pesan, nomor, item, total, berlakuSampai, tautan }) {
  return bangun('penawaran_studio', 'Penawaran untuk Anda', {
    sapaan: sapaan(nama), pesan, nomor, lisensi: item.filter((i) => i.slug).map((i) => i.nama.replace(/^Lisensi /, '')).join(', '),
    total: rupiah(total), berlaku_sampai: tanggal(berlakuSampai), tautan, paket: 'Studio Plan', sampul: sampul('enterprise'),
  });
}

export function templatePermintaanDitolak({ nama, pesan, perihal }) {
  return bangun('permintaan_ditolak', 'Terima kasih atas permintaan Anda', { sapaan: sapaan(nama), pesan, perihal });
}

/** Email promosi. Kirim hanya ke akun dengan notif_promosi = 1. */
export function templateSalamAkhirTahun({ nama }) {
  return bangun('salam_akhir_tahun', 'Semoga liburan Anda menyenangkan.', { sapaan: sapaan(nama) });
}

/** Pemberitahuan syarat baru. Syarat menjanjikan minimal 30 hari, jadi tanggalnya dihitung dari hari pengiriman. */
export function templatePerubahanSyarat({ nama, berlaku = Date.now() + 31 * 86_400_000 }) {
  return bangun('perubahan_syarat', 'Syarat dan privasi kami berubah', { sapaan: sapaan(nama), berlaku: tanggal(berlaku) });
}

/** Nama semua template yang dikompilasi. */
export const daftarTemplate = () => Object.keys(HTML_EMAIL);
