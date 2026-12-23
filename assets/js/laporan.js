/** Laporan satu proyek: /laporan?proyek=<slug>. Isinya dikirim server sesuai hak akun. */
import { initControls } from './controls.js';
import { editions } from './editions.js';
import { pasangDemoStok } from './demo-stok.js';
import { buat, pasangKode } from './kode-proyek.js';

const $ = (selector) => document.querySelector(selector);
const slug = new URLSearchParams(location.search).get('proyek') ?? '';
const judul = $('#laporanJudul');
const status = $('#laporanStatus');
const lanjut = $('#laporanLanjut');

function gagal(pesan, tautan, href) {
  status.textContent = pesan;
  lanjut.textContent = tautan;
  lanjut.href = href;
  lanjut.hidden = false;
}

const bagian = (id, nama, ...isi) => {
  const node = buat('section', { className: 'laporan-bagian' }, buat('h2', { id, textContent: nama }), buat('div', {}, isi));
  node.setAttribute('aria-labelledby', id);
  return node;
};

const angka = (daftar) => buat('dl', { className: 'laporan-angka' }, daftar.map((a) => buat('div', {},
  buat('dt', { textContent: a.label }),
  buat('dd', { textContent: a.nilai }),
  a.ket && buat('dd', { className: 'paper-note', textContent: a.ket }))));

let bukaKode = null;
let siapkanKode = null;

/** Langkah berurutan dengan jenis yang sama dibaca sebagai satu tahap. Rinciannya mengikuti paket. */
function alur(langkah) {
  const tahap = [];
  for (const l of langkah) {
    if (tahap.at(-1)?.jenis !== l.jenis) tahap.push({ jenis: l.jenis, isi: [] });
    tahap.at(-1).isi.push(l);
  }
  const inti = (l) => buat('span', {}, buat('strong', { textContent: l.judul }), buat('span', { textContent: l.ringkas }));
  const rujukan = (k) => {
    const tombol = buat('button', { type: 'button', className: 'ink-link', textContent: `${k.jalur.split('/').pop()} baris ${k.dari} sampai ${k.sampai}` });
    tombol.addEventListener('click', () => bukaKode?.(k.jalur, [k.dari, k.sampai]));
    return tombol;
  };
  return buat('ol', { className: 'laporan-alur' }, tahap.map((t) => buat('li', {},
    buat('h3', { textContent: t.jenis }),
    buat('div', {}, t.isi.map((l) => (l.detail ? buat('details', {},
      buat('summary', {}, inti(l), buat('span', { className: 'laporan-buka', ariaHidden: 'true' })),
      buat('p', { textContent: l.detail }),
      l.kode && buat('div', { className: 'laporan-rujukan' }, l.kode.map(rujukan))) : buat('div', { className: 'laporan-langkah' }, inti(l))))))));
}

const daftarIsi = (daftar, kelas) => buat('dl', { className: kelas }, daftar.map(([nama, isi]) => buat('div', {}, buat('dt', { textContent: nama }), buat('dd', { textContent: isi }))));

/** Yang belum terbuka disebut satu kali, dengan ukuran sebenarnya dan paket yang membukanya. */
function ajakan(judulnya, teks) {
  return bagian('paket', judulnya, buat('p', { className: 'laporan-pengantar', textContent: teks }),
    buat('a', { className: 'ink-link', href: '/pricing#paket', textContent: 'Bandingkan paket' }));
}

function kepala(nama, l) {
  const seni = buat('div', { className: 'laporan-sampul', ariaHidden: 'true' });
  if (editions.some((e) => e.id === slug)) {
    seni.append(buat('img', { src: '/assets/img/pressing.webp', alt: '', width: 960, height: 960 }),
      buat('img', { src: `/assets/img/sleeve-${slug}.webp`, alt: '', width: 800, height: 800 }));
  }
  judul.textContent = l?.judul ?? nama;
  const tanggal = l && new Date(`${l.diukur}T00:00:00Z`).toLocaleDateString('id-ID', { dateStyle: 'long', timeZone: 'UTC' });
  const teks = buat('div', {});
  judul.before(teks);
  teks.append(judul, ...(l ? [
    buat('p', { className: 'laporan-ringkas', textContent: l.ringkas }),
    buat('p', { className: 'paper-note', textContent: `Diperiksa ${tanggal}, versi ${l.versi}.` }),
  ] : []));
  const wadah = buat('header', { className: 'laporan-kepala' });
  teks.before(wadah);
  wadah.append(teks, seni);
}

function tampil(data) {
  const l = data.laporan;
  document.title = `${l?.judul ?? data.nama}, laporan proyek | VIVASTIC`;
  kepala(data.nama, l);
  const isi = $('#laporanIsi');
  const hasil = l?.angka ?? data.metrik.map((m) => ({ nilai: m.value, label: m.label }));
  isi.append(bagian('hasil', 'Hasil uji', hasil.length ? angka(hasil) : buat('p', { textContent: 'Belum ada hasil uji untuk proyek ini.' })));
  if (l) isi.append(bagian('alur', l.alurJudul, alur(l.alur)));
  if (l?.demo) {
    const demo = buat('div', { className: 'stok' });
    isi.append(bagian('demo', 'Coba catat stok',
      buat('p', { className: 'laporan-pengantar', textContent: 'Pilih barang, lalu catat yang masuk atau keluar. Datanya contoh dan kembali seperti semula saat halaman dimuat ulang.' }), demo));
    pasangDemoStok(demo, l.demo);
  }
  if (data.arsitektur) isi.append(bagian('arsitektur', 'Catatan arsitektur', daftarIsi(data.arsitektur.map((a) => [a.heading, a.body]), 'laporan-catatan')));
  if (l?.butuh?.length) isi.append(bagian('butuh', 'Yang perlu disiapkan', daftarIsi(l.butuh.map((b) => [b.nama, b.ket]), 'laporan-catatan')));
  if (l) isi.append(bagian('batas', 'Batasnya saat ini', buat('ul', { className: 'laporan-batas' }, l.batas.map((b) => buat('li', { textContent: b })))));
  const { berkas, hak } = data;
  const ukuran = berkas && `${berkas.jumlah} berkas, ${berkas.baris.toLocaleString('id-ID')} baris`;
  if (berkas?.daftar) {
    const wadah = buat('div', { className: 'kode' });
    isi.append(bagian('kode', hak.kode ? 'Kode sumber' : 'Isi repositori',
      buat('p', { className: 'laporan-pengantar', textContent: `${ukuran}, versi ${berkas.versi}. ${hak.kode ? 'Kodenya untuk dibaca. Izin memakainya ulang ada di Studio Plan.' : 'README bisa dibaca di sini. Isi berkas lainnya terbuka mulai Master Plan.'}` }),
      !hak.kode && buat('a', { className: 'ink-link', href: '/pricing?paket=profesional#paket', textContent: 'Lihat Master Plan' }), wadah));
    wadah.closest('section').classList.add('laporan-lebar');
    siapkanKode = () => { bukaKode = pasangKode(wadah, { slug, nama: data.nama, daftar: berkas.daftar, semua: hak.kode }); };
  } else if (berkas) {
    isi.append(ajakan('Lebih dalam', `Repositorinya berisi ${ukuran}. Rincian tiap langkah, catatan arsitektur, README dan daftar berkasnya terbuka mulai Tracklist Plan. Isi kodenya mulai Master Plan.`));
  } else if (!data.rilis) {
    isi.append(ajakan('Setelah rilis', 'Proyek ini segera hadir. Daftar berkas, catatan arsitektur dan kodenya terbuka setelah rilis, sesuai paket Anda.'));
  }
  isi.append(buat('nav', { className: 'library-help', ariaLabel: 'Bacaan terkait' },
    data.kode && buat('a', { className: 'ink-link', href: `/s/${data.kode}/`, textContent: 'Rincian proyek' }),
    buat('a', { className: 'ink-link', href: '/klien', textContent: 'Proyek saya' }),
    buat('a', { className: 'ink-link', href: '/home#89fk39', textContent: 'Tanyakan ke saya' })));
  if (hak?.berkas) {
    const cetak = buat('button', { type: 'button', className: 'ink-link', textContent: 'Simpan sebagai PDF' });
    cetak.addEventListener('click', () => print());
    $('.laporan-kepala .paper-note')?.after(cetak);
  }
  isi.hidden = false;
  status.textContent = '';
  siapkanKode?.();
}

async function muat() {
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(slug)) return gagal('Pilih proyek yang ingin Anda baca.', 'Buka Proyek saya', '/klien');
  try {
    const res = await fetch(`/api/klien/proyek/${slug}/metrik`, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (res.status === 401) return location.replace(`/sign-in?lanjut=${encodeURIComponent(`/laporan?proyek=${slug}`)}`);
    if (res.status === 403) return gagal('Laporan ini belum terbuka di akun Anda.', 'Buka dari Proyek saya', '/klien');
    if (res.status === 404) return gagal('Proyek ini tidak ditemukan.', 'Lihat Proyek saya', '/klien');
    const data = await res.json();
    if (!res.ok || data.ok !== true) throw Error();
    tampil(data);
  } catch {
    gagal('Laporan belum bisa dimuat. Periksa koneksi Anda.', 'Coba lagi', location.href);
  }
}

initControls();
// Rincian yang tertutup ikut tercetak.
addEventListener('beforeprint', () => { for (const d of document.querySelectorAll('.laporan details:not([open])')) { d.open = true; d.dataset.cetak = ''; } });
addEventListener('afterprint', () => { for (const d of document.querySelectorAll('[data-cetak]')) { d.open = false; delete d.dataset.cetak; } });
window.addEventListener('pageshow', (event) => { if (event.persisted) location.reload(); });
muat();
