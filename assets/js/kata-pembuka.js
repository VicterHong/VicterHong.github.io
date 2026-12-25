/**
 * Judul pembuka beranda: "Biar sistem yang …" dengan kata kerja yang terus berganti.
 *
 * Katanya diambil dari katalog proyek yang sama dengan komputernya, jadi judul dan layar
 * selalu bercerita tentang proyek yang sama. Nama judul untuk pembaca layar tetap satu
 * kalimat utuh dari `aria-label`, dan pergantiannya tidak diumumkan.
 */
import { canAnimate, editions, reduced, watchEdition } from './editions.js';

const TAMPIL = 2800;
// Proyek dengan satu kata tampil lebih lama supaya disketnya sempat duduk.
const TAMPIL_SENDIRI = 4400;
// Setelah pengunjung memilih disket, pilihannya dibiarkan dulu.
const SETELAH_DIPILIH = 9000;
const GERAK = { duration: 620, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'backwards' };

const daftar = editions.flatMap(({ kerja }, nomor) => kerja.map((kata) => ({ kata, nomor, lama: kerja.length > 1 ? TAMPIL : TAMPIL_SENDIRI })));

function buatBaris(teks) {
  const baris = document.createElement('span');
  baris.className = 'kata-baris';
  teks.split(' ').forEach((kata, i) => {
    const bingkai = document.createElement('span');
    const isi = document.createElement('span');
    isi.textContent = kata;
    bingkai.append(isi);
    baris.append(i ? ' ' : '', bingkai);
  });
  return baris;
}

/**
 * `tampilkan(nomor)` memasukkan disket proyek itu ke komputer. Hasilnya fungsi yang
 * menahan pergantian berikutnya, dipanggil setiap kali pengunjung memilih sendiri.
 */
export function pasangKataPembuka(judul, tombol, tampilkan) {
  const wadah = judul.querySelector('.kata-ganti');
  let posisi = 0;
  let baris = buatBaris(daftar[0].kata);
  let giliran;
  let terlihat = false;
  let dijeda = false;
  wadah.replaceChildren(baris);

  function tulis(berikut) {
    if (berikut === posisi) return;
    posisi = berikut;
    const lama = baris;
    baris = buatBaris(daftar[posisi].kata);
    // Pergantian yang belum selesai langsung disudahi, jadi paling banyak ada dua baris.
    wadah.replaceChildren(lama, baris);
    if (!canAnimate() || !terlihat) { lama.remove(); return; }
    const geser = (sumber, dari, ke) => [...sumber.children].map((bingkai, i) =>
      bingkai.firstChild.animate([{ transform: `translateY(${dari})` }, { transform: `translateY(${ke})` }], { ...GERAK, delay: i * 90, fill: 'both' }).finished);
    Promise.allSettled(geser(lama, '0', '-112%')).then(() => lama.remove());
    geser(baris, '112%', '0');
  }

  const boleh = () => terlihat && !dijeda && !document.hidden && canAnimate();
  function jadwalkan(tunggu = daftar[posisi].lama) {
    clearTimeout(giliran);
    if (!boleh()) return;
    giliran = setTimeout(() => {
      const berikut = (posisi + 1) % daftar.length;
      tulis(berikut);
      tampilkan(daftar[berikut].nomor);
      jadwalkan();
    }, tunggu);
  }

  function namaiTombol() {
    tombol.hidden = !canAnimate();
    tombol.textContent = dijeda ? 'Lanjutkan gerak' : 'Jeda gerak';
  }
  tombol.addEventListener('click', () => { dijeda = !dijeda; namaiTombol(); jadwalkan(); });

  // Disket yang dipilih pengunjung ikut mengganti katanya.
  watchEdition((nomor) => {
    if (daftar[posisi].nomor === nomor) return;
    tulis(daftar.findIndex((kata) => kata.nomor === nomor));
    jadwalkan(SETELAH_DIPILIH);
  });
  new IntersectionObserver(([{ isIntersecting }]) => { terlihat = isIntersecting; jadwalkan(); }, { threshold: 0.4 }).observe(judul);
  document.addEventListener('visibilitychange', () => jadwalkan());
  reduced.addEventListener('change', () => { namaiTombol(); jadwalkan(); });
  namaiTombol();
  return () => jadwalkan(SETELAH_DIPILIH);
}
