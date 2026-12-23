/** Panel admin: pintu masuk, daftar halaman dan perpindahannya. */
import { $, el, ambil, kirimPintu, mintaPasskey, buatPasskey, saatSesiHabis, kabari, isian, kosong, angka } from './admin-inti.js';
import * as dasar from './admin-halaman.js';
import { studio } from './admin-studio.js';

const halaman = { ...dasar, studio };

const DAFTAR = [
  [null, [['ringkasan', 'Ringkasan', 'Keadaan situs hari ini.']]],
  ['Pelanggan', [
    ['pengguna', 'Pengguna', 'Akun yang terdaftar dan paketnya.'],
    ['pembayaran', 'Pembayaran', 'Pesanan paket lewat Midtrans.'],
    ['permintaan', 'Permintaan', 'Pesan dari formulir di situs.'],
    ['studio', 'Studio Plan', 'Penawaran, pelanggan, harga dan status proyek.'],
    ['akun', 'Penghapusan', 'Akun yang minta dihapus dan masa pemulihannya.'],
  ]],
  ['Akses', [
    ['token', 'Token', 'Kunci untuk membuka materi privat.'],
    ['sesi', 'Sesi', 'Perangkat yang sedang masuk.'],
  ]],
  ['Konten', [
    ['komunitas', 'Komunitas', 'Kiriman ditinjau sebelum tampil.'],
    ['galeri', 'Galeri', 'Gambar proyek di beranda.'],
    ['koleksi', 'Koleksi', 'Konten terstruktur dan versinya.'],
    ['tinjauan', 'Tinjauan', 'Cabang konten dan komentarnya.'],
  ]],
  ['Pemantauan', [
    ['kunjungan', 'Kunjungan', 'Dari melihat halaman sampai mengirim permintaan.'],
    ['layanan', 'Layanan', 'Ketersediaan dan waktu jawab server.'],
    ['performa', 'Performa', 'Kecepatan di perangkat pengunjung.'],
    ['eksperimen', 'Eksperimen', 'Uji dua tampilan dan hasilnya.'],
    ['log', 'Log kejadian', 'Catatan akses dan tindakan.'],
  ]],
  ['Sistem', [
    ['rilis', 'Rilis', 'Pemeriksaan dan riwayatnya.'],
    ['webhook', 'Webhook', 'Kiriman dari layanan lain dan penerusannya.'],
    ['keamanan', 'Keamanan', 'Passkey, authenticator dan sesi panel.'],
  ]],
];
const SEMUA = new Map(DAFTAR.flatMap(([, isi]) => isi).map((h) => [h[0], h]));
let panel = null;
let giliran = 0;

// ── Pintu masuk ──────────────────────────────────────────────────────────────

/** Satu langkah di pintu masuk: penjelasan, isian, dan satu tombol. */
function langkah(teks, isi, tulisan, sibuk, jalankan) {
  const pesan = el('p', { class: 'pesan', role: 'alert' });
  const t = el('button', { class: 'tombol utama', type: 'submit' }, tulisan);
  const form = el('form', {
    novalidate: true,
    onsubmit: async (e) => {
      e.preventDefault();
      t.disabled = true;
      t.textContent = sibuk;
      pesan.textContent = '';
      try { await jalankan(); } catch (err) {
        pesan.textContent = err.message;
        if (err.kode === 'ulangi') masuk();
      } finally { t.disabled = false; t.textContent = tulisan; }
    },
  }, el('p', {}, teks), isi, pesan, t);
  $('gerbangIsi').replaceChildren(form);
  (form.querySelector('input') ?? t).focus();
}

const kotakKode = () => el('input', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '11', spellcheck: 'false' });

const LANGKAH = {
  undangan() {
    const kode = new URLSearchParams(location.hash.slice(1)).get('undangan');
    if (!kode) {
      $('gerbangIsi').replaceChildren(el('p', {}, 'Panel ini hanya terbuka dengan passkey. Daftarkan yang pertama dari terminal server, di folder backend:'),
        el('code', { class: 'nilai-rahasia' }, 'npm run admin -- panel --aksi undang'), el('p', {}, 'Perintah itu menampilkan tautan yang berlaku 15 menit.'));
      return;
    }
    const nama = el('input', { maxlength: '60', autocomplete: 'off' });
    langkah('Daftarkan perangkat ini sebagai kunci panel. Anda akan diminta sidik jari, wajah atau PIN.', isian('Nama perangkat', nama, 'Misalnya Laptop kerja.'), 'Buat passkey', 'Menunggu perangkat…', async () => {
      const kredensial = await buatPasskey(await kirimPintu('/api/admin/daftar/mulai', { undangan: kode }));
      const { langkah: ke } = await kirimPintu('/api/admin/daftar/selesai', { undangan: kode, nama: nama.value.trim(), ...kredensial });
      history.replaceState(null, '', location.pathname);
      LANGKAH[ke]();
    });
  },
  passkey() {
    langkah('Masuk dengan passkey, lalu kode dari aplikasi authenticator.', null, 'Masuk dengan passkey', 'Menunggu perangkat…', async () => {
      const kredensial = await mintaPasskey(await kirimPintu('/api/admin/masuk/mulai'));
      LANGKAH[(await kirimPintu('/api/admin/masuk/passkey', kredensial)).langkah]();
    });
  },
  kode() {
    const kode = kotakKode();
    langkah('Passkey diterima. Satu langkah lagi.', isian('Kode authenticator', kode, 'Enam digit, atau salah satu kode pemulihan.'), 'Masuk', 'Memeriksa…', async () => {
      await kirimPintu('/api/admin/masuk/kode', { kode: kode.value.trim() });
      await buka();
    });
  },
  async pasang() {
    const { qr, secret } = await kirimPintu('/api/admin/masuk/pasang-mulai');
    const kode = kotakKode();
    langkah('Pindai dengan Google Authenticator, 1Password atau aplikasi sejenis. Panel baru terbuka setelah ini terpasang.',
      [qr && el('img', { class: 'qr', src: qr, alt: 'Kode QR untuk aplikasi authenticator', width: '196', height: '196' }),
        el('details', {}, el('summary', {}, 'Tidak bisa memindai?'), el('code', { class: 'nilai-rahasia' }, secret)),
        isian('Kode dari aplikasi', kode, 'Enam digit.')], 'Pasang dan masuk', 'Memeriksa…', async () => {
        const { kode_pemulihan: pemulihan } = await kirimPintu('/api/admin/masuk/pasang', { kode: kode.value.trim() });
        await buka();
        halaman.tampilkanPemulihan(pemulihan);
      });
  },
  selesai: () => buka(),
};

async function masuk() {
  panel = null;
  $('panel').hidden = true;
  $('isi').replaceChildren();
  $('gerbang').hidden = false;
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  try {
    const { langkah: ke } = await kirimPintuAwal();
    // Undangan yang masih ada di alamat didahulukan, misalnya untuk perangkat kedua.
    await LANGKAH[location.hash.startsWith('#undangan=') && ke !== 'selesai' ? 'undangan' : ke]();
  } catch (err) {
    $('gerbangIsi').replaceChildren(el('p', { class: 'pesan' }, err.message), el('button', { class: 'tombol', type: 'button', onclick: masuk }, 'Coba lagi'));
  }
}
const kirimPintuAwal = () => ambil('/api/admin/masuk');

// ── Panel ────────────────────────────────────────────────────────────────────

function gambarNavigasi() {
  const jumlah = { akun: panel.antrean.akun, komunitas: panel.antrean.komunitas, permintaan: panel.antrean.permintaan, studio: panel.antrean.studio };
  $('navigasi').replaceChildren(el('span', { class: 'nav-sorot', 'aria-hidden': 'true' }), ...DAFTAR.map(([judul, isi]) => el('div', {},
    judul && el('h2', { class: 'nav-judul' }, judul),
    el('ul', {}, isi.map(([id, teks]) => el('li', {}, el('a', { class: 'nav-tautan', href: `#${id}`, 'data-halaman': id },
      el('span', { class: 'ikon', 'data-ikon': id, 'aria-hidden': 'true' }), teks,
      jumlah[id] ? el('span', { class: 'nav-jumlah' }, angka(jumlah[id]), el('span', { class: 'sr' }, ' menunggu')) : null)))))));
  tandai();
}

/** Satu sorotan yang meluncur ke halaman yang dibuka. */
function tandai() {
  const nav = $('navigasi');
  const sorot = nav.querySelector('.nav-sorot');
  for (const a of nav.querySelectorAll('.nav-tautan')) {
    const kini = a.dataset.halaman === halamanKini();
    if (kini) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    if (!kini) continue;
    sorot.style.translate = `0 ${a.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop}px`;
    sorot.classList.add('is-siap');
    requestAnimationFrame(() => sorot.classList.add('is-gerak'));
  }
}

const halamanKini = () => (SEMUA.has(location.hash.slice(1)) ? location.hash.slice(1) : 'ringkasan');

function kerangka() {
  return el('div', { class: 'kartu', 'aria-hidden': 'true' }, Array.from({ length: 6 }, () => el('div', { class: 'tulang-baris' }, Array.from({ length: 4 }, () => el('span', { class: 'tulang' })))));
}

/** Pindah halaman menampilkan kerangka. Muat ulang mempertahankan isi lama. */
async function tampilkan({ ulang = false } = {}) {
  const ini = ++giliran;
  const id = halamanKini();
  const [, judul, ket] = SEMUA.get(id);
  const isi = $('isi');
  $('judul').textContent = judul;
  $('keterangan').textContent = ket;
  document.title = `${judul} | Panel admin`;
  isi.classList.toggle('is-lama', ulang);
  isi.classList.toggle('lembar', !ulang);
  isi.setAttribute('aria-busy', 'true');
  if (!ulang) isi.replaceChildren(kerangka());
  try {
    const hasil = [await halaman[id]({ proyek: panel.proyek, situs: panel.situs, segarkan })].flat(Infinity).filter(Boolean);
    if (ini !== giliran) return;
    hasil.forEach((n, i) => n.style?.setProperty('--i', String(Math.min(i, 6))));
    isi.replaceChildren(...hasil);
  } catch (err) {
    if (ini !== giliran || err.status === 401) return;
    isi.replaceChildren(el('section', { class: 'kartu' }, kosong('Halaman ini belum bisa dimuat', err.message, el('button', { class: 'tombol', type: 'button', onclick: () => tampilkan() }, 'Coba lagi'))));
  } finally {
    if (ini === giliran) { isi.removeAttribute('aria-busy'); isi.classList.remove('is-lama'); }
  }
}

async function segarkan() {
  panel = await ambil('/api/admin/panel');
  gambarNavigasi();
  await tampilkan({ ulang: true });
}

async function buka() {
  panel = await ambil('/api/admin/panel');
  $('gerbang').hidden = true;
  $('gerbangIsi').replaceChildren();
  $('panel').hidden = false;
  gambarNavigasi();
  await tampilkan();
}

saatSesiHabis(() => { if (panel) { masuk(); kabari('Sesi berakhir. Masuk lagi untuk melanjutkan.'); } });
window.addEventListener('hashchange', () => {
  if (!panel) { if (location.hash.startsWith('#undangan=')) masuk(); return; }
  tandai();
  if ($('sisi').matches(':popover-open')) $('sisi').hidePopover();
  tampilkan();
  scrollTo(0, 0);
  $('judul').focus({ preventScroll: true });
});
$('muatUlang').addEventListener('click', async ({ currentTarget: t }) => {
  t.disabled = true;
  await segarkan().then(() => kabari('Data diperbarui.'), (e) => e.status !== 401 && kabari(e.message));
  t.disabled = false;
});
$('keluar').addEventListener('click', async () => { if ($('kabar').matches(':popover-open')) $('kabar').hidePopover(); await kirimPintu('/api/admin/keluar').catch(() => {}); masuk(); });
matchMedia('(min-width: 961px)').addEventListener('change', () => { if (panel) tandai(); });
$('sisi').addEventListener('toggle', (e) => { if (e.newState === 'open') tandai(); });

// Tanpa kegiatan, isi layar dikosongkan bersamaan dengan sesinya di server.
let diam;
const mulaiHitung = () => { clearTimeout(diam); diam = setTimeout(() => { if (panel) masuk(); }, (panel?.batas_diam ?? 1_800_000) + 5000); };
for (const k of ['pointerdown', 'keydown']) document.addEventListener(k, mulaiHitung, { passive: true });
mulaiHitung();
masuk();
