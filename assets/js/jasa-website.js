/* Halaman jasa website. Potongan harga selalu datang dari server: halaman ini
   hanya menampilkannya, dan server menghitungnya lagi saat permintaan masuk. */
import { initControls } from './controls.js';
import { kerjakan, minta, pasangTurnstile, periksaIsian } from './permintaan.js';

initControls();

const $ = (id) => document.getElementById(id);
const mulai = Date.now();
const turnstile = pasangTurnstile($('jwTurnstile'));
let dijanjikan = 0;

// Tautan dari beranda sudah menyebut jenisnya, misalnya ?jenis=Halaman+produk+3D.
const jenisDiminta = new URLSearchParams(location.search).get('jenis');
for (const pilihan of $('jwJenis').options) if (pilihan.value === jenisDiminta) pilihan.selected = true;

function tulisPotongan({ diskon, saya }) {
  const daftar = $('jwPotongan');
  daftar.replaceChildren(...diskon.map((d) => {
    const baris = document.createElement('div');
    const nama = document.createElement('dt');
    const nilai = document.createElement('dd');
    nama.textContent = d.nama;
    nilai.textContent = `${d.persen}%`;
    baris.append(nama, nilai);
    return baris;
  }));
  daftar.hidden = !diskon.length;

  const ket = $('jwPotonganKet');
  if (!diskon.length) ket.textContent = 'Potongan untuk pemilik paket belum dibuka. Permintaan tetap bisa dikirim dengan harga biasa.';
  else ket.textContent = 'Potongan dihitung dari biaya jasa. Domain, server, dan layanan pihak ketiga tidak dipotong.';

  const status = $('jwAkun');
  if (!saya) return;
  dijanjikan = saya.persen;
  $('jwNama').value ||= saya.nama ?? '';
  $('jwEmail').value ||= saya.email ?? '';
  if (saya.persen > 0) status.textContent = `${saya.nama_paket} Anda aktif. Potongan ${saya.persen}% dicatat saat permintaan ini dikirim.`;
  else if (diskon.length) status.textContent = 'Akun Anda belum punya paket yang mendapat potongan, jadi permintaan ini memakai harga biasa.';
  else status.textContent = 'Permintaan ini dikirim dari akun Anda.';
}

minta('/api/layanan/web').then((hasil) => {
  if (hasil.ok) tulisPotongan(hasil.data);
  else $('jwPotonganKet').textContent = 'Besar potongan belum bisa dimuat. Kalau ada, angkanya ditulis di penawaran Anda.';
});

const ATURAN = [
  [$('jwNama'), (v) => v.length >= 3 && !/\d/.test(v) && /\p{L}/u.test(v), 'Tulis nama Anda, minimal tiga huruf tanpa angka.'],
  [$('jwEmail'), (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), 'Periksa alamat emailnya.'],
  [$('jwUsaha'), (v) => !v || (v.length >= 3 && /\p{L}/u.test(v)), 'Tulis nama usaha minimal tiga huruf, atau kosongkan.'],
  [$('jwPesan'), (v) => v.length >= 10, 'Ceritakan kebutuhannya, minimal sepuluh karakter.'],
];

// Pesan salah hilang begitu isiannya diperbaiki, tidak menunggu dikirim ulang.
$('jwForm').addEventListener('input', (event) => {
  $('jwFormPesan').textContent = '';
  event.target.removeAttribute('aria-invalid');
});

$('jwForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const pesan = $('jwFormPesan');
  if (!periksaIsian(ATURAN, pesan)) return;

  kerjakan($('jwKirim'), 'Mengirim…', async () => {
    const { jenis, message, ...isi } = Object.fromEntries(new FormData($('jwForm')));
    const hasil = await minta('/api/contact/sales', {
      ...isi, message: `Jenis: ${jenis}\n\n${message}`, project: 'website',
      elapsed_ms: Date.now() - mulai, 'cf-turnstile-response': turnstile.kode(),
    });
    turnstile.ulang();
    if (!hasil.ok) { pesan.textContent = hasil.pesan; return; }

    $('jwForm').hidden = true;
    $('jwTerkirimKe').textContent = isi.email;
    // Server menghitung ulang. Kalau sesinya sudah habis, potongan yang tadi tampil tidak ikut tercatat.
    if (hasil.data.diskon > 0) $('jwTerkirimPotongan').textContent = `Potongan paket ${hasil.data.diskon}% sudah tercatat untuk permintaan ini.`;
    else if (dijanjikan > 0) $('jwTerkirimPotongan').textContent = 'Permintaan ini tercatat tanpa potongan paket. Kalau paket Anda masih aktif, masuk lagi lalu kirim ulang.';
    $('jwTerkirim').hidden = false;
    $('jwTerkirim').querySelector('h2').focus();
  });
});

// Di HTML tombolnya mati, supaya data tidak hilang kalau skrip ini gagal dimuat.
$('jwKirim').disabled = false;
