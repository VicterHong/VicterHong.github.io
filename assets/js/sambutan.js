/**
 * Dialog "Langganan berhasil" setelah paket aktif.
 *
 * Muncul di halaman pesanan begitu pembayarannya diterima, atau di Proyek saya
 * dan Studio Plan kalau halaman itu dibuka lebih dulu. Server mencatat kapan
 * ditutup, jadi tampil sekali di semua perangkat.
 *
 * Gambarnya deretan piringan seperti di sampul paket. Piringan terakhir diteken
 * dengan spidol untuk pembelinya, dan guntingan sampul bertebaran di sekitarnya.
 * Hanya Studio Plan yang bergerak: dialognya brosur terlipat, dan guntingannya
 * terhambur dari lipatan itu waktu dibuka. Paket lain sengaja diam.
 */
import { canAnimate } from './editions.js';
import { pasangGuntingan, hamburkan } from './guntingan.js';

const AKSI = {
  standar: [['Lihat proyek', '/klien'], ['Buat token', '/keamanan#panelToken']],
  profesional: [['Baca kodenya', '/klien'], ['Buat token', '/keamanan#panelToken']],
  enterprise: [['Masuk ke Studio', '/studio-plan']],
};
/**
 * Titik yang dilalui piringan: x, y, lebar, tinggi, putaran. Yang terakhir
 * piringan utamanya. `bidang` adalah ukuran gambarnya.
 */
const JEJAK = {
  standar: { bidang: [400, 276], titik: [[-330, 170, 40, 30, 30], [-190, 118, 46, 34, 10], [-80, 158, 44, 28, -26], [8, 122, 52, 34, 14], [70, 158, 62, 42, 36], [128, 206, 68, 60, 8], [196, 170, 84, 98, -10], [252, 158, 108, 108, 0]] },
  profesional: { bidang: [400, 276], titik: [[-330, 120, 40, 50, 0], [-200, 190, 44, 56, 30], [-80, 250, 44, 54, 40], [18, 218, 54, 58, 40], [72, 188, 62, 62, 24], [130, 164, 76, 76, 0], [190, 152, 92, 96, -10], [252, 158, 108, 108, 0]] },
  enterprise: { bidang: [400, 276], titik: [[-330, 190, 50, 52, 10], [-200, 140, 54, 54, 0], [-80, 142, 58, 58, -16], [14, 172, 70, 64, -8], [74, 196, 76, 72, 12], [134, 194, 86, 78, 18], [198, 172, 98, 94, 6], [252, 158, 108, 108, 0]] },
  tegak: { bidang: [400, 480], titik: [[440, 12, 60, 46, 34], [340, 40, 78, 58, 20], [240, 90, 96, 78, -6], [158, 164, 106, 100, -28], [150, 256, 130, 122, -16], [204, 306, 158, 158, 0]] },
  sampul: { bidang: [400, 250], titik: [[-10, 74, 62, 46, -30], [58, 84, 74, 60, -16], [112, 136, 84, 82, 4], [190, 168, 98, 98, 14], [296, 134, 122, 122, 0]] },
};
const LABEL = 0.31;
const SILANG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const tanggal = (ms) => new Date(ms).toLocaleDateString('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' });

export async function salin(teks) {
  try { await navigator.clipboard.writeText(teks); return true; } catch { return false; }
}

function buat(tag, sifat = {}, ...anak) {
  const n = Object.assign(document.createElement(tag), sifat);
  n.append(...anak);
  return n;
}
function lukis(tag, sifat, ...anak) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(sifat)) n.setAttribute(k, typeof v === 'number' ? v.toFixed(2) : v);
  n.append(...anak);
  return n;
}

/** Titik di antara simpul, dengan lengkung halus yang melewati semuanya (Catmull-Rom). */
function lengkung(titik, t) {
  const letak = t * (titik.length - 1);
  const i = Math.min(Math.floor(letak), titik.length - 2);
  const u = letak - i;
  const [a, b, c, d] = [titik[i - 1] ?? titik[i], titik[i], titik[i + 1], titik[i + 2] ?? titik[i + 1]];
  return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u ** 2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3));
}

/** `pesan` diteken dengan spidol di piringan utama: dua baris di alurnya, nama di labelnya. */
function piringan(nama, { pesan, kelas = '' } = {}) {
  const { bidang, titik } = JEJAK[nama];
  const [x, y, r] = titik.at(-1);
  const banyak = (titik.length - 1) * 5;
  const jejak = Array.from({ length: banyak }, (_, i) => {
    const [cx, cy, rx, ry, putar] = lengkung(titik, i / banyak);
    const e = lukis('ellipse', { cx, cy, rx, ry });
    e.style.rotate = `${putar.toFixed(1)}deg`;
    return e;
  });
  // Kilau di alurnya tidak utuh satu lingkaran, jadi putarannya terlihat.
  const alur = [[0.95, '0'], [0.9, '1.9 .7 .8 2.88'], [0.83, '.5 3.1 1.3 1.38'], [0.74, '2.6 3.68'], [0.64, '1.1 1.6 .4 3.18'], [0.53, '.9 2.2 1.5 1.68'], [0.42, '0']]
    .map(([k, garis]) => lukis('circle', { cx: x, cy: y, r: r * k, class: 'piringan-alur', 'stroke-dasharray': garis === '0' ? 'none' : garis.split(' ').map((g) => (g * r * k).toFixed(1)).join(' ') }));
  const utama = lukis('g', { class: 'piringan-utama' }, lukis('circle', { cx: x, cy: y, r }), ...alur);
  const label = lukis('g', { class: 'piringan-label' }, lukis('circle', { cx: x, cy: y, r: r * LABEL }), ...(pesan ? [] : [lukis('circle', { cx: x, cy: y, r: r * 0.035, class: 'piringan-lubang' })]));
  const teken = (teks, dx, dy, ukuran, kelasnya = '') => lukis('text', { x: x + dx * r, y: y + dy * r, 'font-size': ukuran * r, class: `coretan ${kelasnya}` }, teks);
  const tulisan = pesan ? [lukis('g', { transform: `rotate(-9 ${x} ${y})` },
    // Nama yang panjang dikecilkan supaya tetap di atas piringannya.
    teken(pesan[0], 0, -0.44, Math.min(0.38, 3.7 / panjang(pesan[0]))), teken(pesan[1], 0.02, 0.64, Math.min(0.36, 3.85 / panjang(pesan[1]))), teken(pesan[2], 0, 0.11, 0.33, 'is-teken'))] : [];
  return lukis('svg', { viewBox: `0 0 ${bidang.join(' ')}`, preserveAspectRatio: nama === 'tegak' || nama === 'sampul' ? 'xMidYMid slice' : 'xMaxYMid meet', class: `piringan ${kelas}`, 'aria-hidden': 'true' }, ...jejak, utama, label, ...tulisan);
}

/** Panjang tulisan dalam hitungan huruf latin. Aksara lain, misalnya Jepang, dua kali lebih lebar. */
const panjang = (teks) => Array.from(teks).reduce((n, h) => n + (h > '\u024f' ? 2 : 1), 0);

/** Nama panggilan: kata pertama, kecuali singkatan seperti "M." yang butuh kata berikutnya. */
function panggilan(nama) {
  const kata = String(nama ?? '').replace(/\s+/g, ' ').trim().split(' ');
  const singkat = kata[0].length < 3 || kata[0].endsWith('.');
  return Array.from(singkat && kata[1] ? `${kata[0]} ${kata[1]}` : kata[0]).slice(0, 18).join('');
}

function dialog({ id, paket, nama, sampai, manfaat, studio, bayar, perpanjangan, pembeli }) {
  const d = buat('dialog', { className: 'sambutan' });
  d.dataset.edition = paket;
  d.setAttribute('aria-labelledby', 'sambutanJudul');
  d.setAttribute('aria-describedby', 'sambutanKet');

  const [[utama, tujuan], kedua] = AKSI[paket];
  // Kalau tujuannya halaman ini juga, tombolnya cukup menutup dialog.
  const disini = location.pathname.replace(/\.html$/, '') === tujuan;
  const tombol = disini
    ? buat('button', { type: 'button', className: 'sambutan-utama', textContent: utama })
    : buat('a', { href: tujuan, className: 'sambutan-utama', textContent: utama });
  if (disini) tombol.addEventListener('click', () => d.close());
  const lain = studio?.whatsapp ? ['Chat di WhatsApp', studio.whatsapp] : kedua;

  const tutup = buat('button', { type: 'button', className: 'sambutan-tutup', innerHTML: SILANG });
  tutup.setAttribute('aria-label', 'Tutup');
  tutup.addEventListener('click', () => d.close());

  const pesan = [`Untuk ${panggilan(pembeli) || 'Anda'},`, perpanjangan ? 'terima kasih lagi!' : 'terima kasih!', 'Kael'];
  const gambar = paket === 'enterprise' ? [paket, 'tegak'] : [paket];
  const rincian = [
    sampai && ['Berlaku sampai', tanggal(sampai)],
    bayar && ['Dibayar', `Rp${bayar.jumlah.toLocaleString('id-ID')}`, buat('a', { href: `/api/auth/pembelian/${bayar.id}/bukti`, download: '', textContent: 'Unduh bukti' })],
  ].filter(Boolean);

  const seni = buat('div', { className: 'sambutan-seni', role: 'img', ariaLabel: `Piringan bertanda tangan: ${pesan.join(' ')}` }, buat('div', { className: 'sambutan-muka' },
    ...gambar.map((g) => piringan(g, { pesan, kelas: g === 'tegak' ? 'is-tegak' : '' })),
    buat('span', { className: 'sambutan-merek', textContent: 'VIVASTIC' })));
  const kartu = buat('div', { className: 'sambutan-kartu' }, buat('div', { className: 'sambutan-lembar' }, seni,
    buat('div', { className: 'sambutan-atas' },
      buat('h2', { id: 'sambutanJudul', tabIndex: -1, textContent: perpanjangan ? 'Paket diperpanjang' : 'Langganan berhasil' }),
      buat('p', { id: 'sambutanKet', textContent: perpanjangan ? `${nama} berlanjut tanpa jeda.` : `${nama} Anda sudah aktif.` })),
    buat('div', { className: 'sambutan-bawah' }, buat('div', { className: 'sambutan-muka' },
      buat('dl', {}, ...rincian.map(([label, ...isi]) => buat('div', {}, buat('dt', { textContent: label }), ...isi.map((n) => buat('dd', {}, n))))),
      buat('ul', {}, ...manfaat.map((t) => buat('li', { textContent: t }))),
      buat('div', { className: 'sambutan-aksi' }, tombol,
        ...(lain ? [buat('a', { href: lain[1], textContent: lain[0], ...(lain[1].startsWith('https:') && { target: '_blank', rel: 'noopener noreferrer' }) })] : [])))),
  ), tutup);
  d.append(kartu);
  pasangGuntingan(d, kartu, paket);

  let tercatat = false;
  const catat = () => {
    if (tercatat) return;
    tercatat = true;
    fetch('/api/klien/sambutan', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }).catch(() => {});
  };
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); if (e.target.closest?.('a:not([download])')) catat(); });
  d.addEventListener('close', () => { catat(); d.remove(); });
  return d;
}

/** Sakelar "Kurangi animasi" di pengaturan (tema.js). */
const tenang = () => { try { return localStorage.getItem('vivastic.gerak') === 'tenang'; } catch { return false; } };

const PEGAS = 'linear(0, .009, .035 2.1%, .141, .281 6.7%, .723 12.9%, .938 16.7%, 1.017, 1.052, 1.061 24%, 1.052 27.4%, 1.012 36.2%, .996 44%, 1)';
const ENGSEL = 'cubic-bezier(.62,.02,.18,1)';
const BUKA = 640;
const LAMA = 1100;

/**
 * Brosurnya muncul terlipat dengan sampul di depan, lalu satu lembarnya membuka:
 * ke bawah di ponsel, ke kiri seperti buku di layar lebar. Sampul itu punggung
 * lembar yang bergerak, dan dibuang setelah terbuka.
 */
function bukaBrosur(d) {
  const $ = (s) => d.querySelector(s);
  const buku = matchMedia('(min-width: 861px)').matches;
  const lembar = $(buku ? '.sambutan-seni' : '.sambutan-bawah');
  const semua = [];
  const gerak = (el, dari, durasi, tunda = 0, easing = PEGAS) => {
    const a = el.animate(Array.isArray(dari) ? dari : [dari, {}], { duration: durasi, delay: tunda, easing: CSS.supports('transition-timing-function', easing) ? easing : 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
    semua.push(a);
    return a;
  };

  const sampul = buat('div', { className: 'brosur-sampul', ariaHidden: 'true' },
    buat('p', {}, buat('b', { textContent: 'VIVASTIC' }), buat('b', { textContent: 'SESSIONS' })),
    buat('strong', { textContent: 'Studio' }), piringan('sampul'));
  // Diukur sebelum ada yang berputar.
  const atas = $('.sambutan-bawah').offsetTop;
  const bawah = $('.sambutan-bawah').offsetHeight;
  const kotak = $('.sambutan-lembar').getBoundingClientRect();
  if (!buku) sampul.style.height = `${Math.max(atas, bawah)}px`;
  lembar.append(sampul);
  d.classList.add(buku ? 'is-buku' : 'is-lipat', 'is-membuka');

  const putar = buku ? 'rotateY(180deg)' : 'rotateX(180deg)';
  const geser = buku ? '-25% 0' : `0 ${Math.round(Math.max(atas, bawah) / 2 + (bawah - atas) / 2)}px`;
  gerak($('.sambutan-lembar'), [{ transform: 'translateY(90px) rotate(-5deg) scale(.88)', opacity: 0 }, { transform: 'none', opacity: 1 }], 900);
  gerak($('.sambutan-lembar'), [{ translate: geser }, { translate: '0 0' }], LAMA, BUKA, ENGSEL);
  const engsel = gerak(lembar, [{ transform: putar }, { transform: buku ? 'rotateY(0deg)' : 'rotateX(0deg)' }], LAMA, BUKA, ENGSEL);
  gerak($('.sambutan-tutup'), { opacity: 0 }, 300, BUKA + LAMA, 'ease-out');

  // Piringannya dibagikan satu per satu, yang utama berputar sampai berhenti, lalu diteken.
  const seni = [...d.querySelectorAll('.sambutan-seni .piringan')].find((s) => s.getClientRects().length);
  const mulai = BUKA + (buku ? 460 : 340);
  [...seni.querySelectorAll('ellipse')].forEach((e, i, { length }) => gerak(e, { opacity: 0, translate: '-46px 18px', scale: 0.5 }, 620, mulai + (i / length) * 560));
  const putaran = seni.querySelector('.piringan-utama');
  gerak(putaran, [{ rotate: '-560deg' }, { rotate: '0deg' }], 2300, mulai + 260, 'cubic-bezier(.12,.72,.2,1)');
  gerak(putaran, { opacity: 0, scale: 0.4 }, 900, mulai + 260);
  gerak(seni.querySelector('.piringan-label'), { opacity: 0, scale: 0 }, 900, mulai + 560);
  let tulis = mulai + 1750;
  for (const baris of seni.querySelectorAll('.coretan')) {
    const lama = baris.textContent.length * 52;
    gerak(baris, [{ clipPath: 'inset(-20% 104% -30% -4%)' }, { clipPath: 'inset(-20% -4% -30% -4%)' }], lama, tulis, 'linear');
    tulis += lama + 180;
  }

  // Guntingannya terselip di lipatan, jadi terhambur tepat waktu lipatannya terbuka.
  semua.push(...hamburkan(d, [kotak.left + kotak.width / 2, kotak.top + (buku ? kotak.height * 0.6 : atas)], BUKA + 260));

  const isi = [...$('.sambutan-atas').children, ...d.querySelectorAll('dl > div, .sambutan-bawah li, .sambutan-aksi > *')];
  isi.forEach((n, i) => gerak(n, { opacity: 0, translate: '0 16px' }, 760, BUKA + 640 + i * 60));

  const rapikan = () => { sampul.remove(); d.classList.remove('is-buku', 'is-lipat', 'is-membuka'); };
  engsel.finished.then(rapikan, rapikan);
  // Sekali ketuk melompati animasinya. Tombolnya tetap bekerja di ketukan yang sama.
  // Ketukan di luar kartu selama membuka hanya melompati, supaya dialognya tidak tertutup tanpa sengaja.
  d.addEventListener('pointerdown', () => {
    if (engsel.playState !== 'finished') d.addEventListener('click', (e) => { if (e.target === d) e.stopImmediatePropagation(); }, { once: true, capture: true });
    semua.forEach((a) => a.finish());
  }, { once: true });
}

let sudah = false;
export async function sambut() {
  if (sudah) return;
  sudah = true;
  const res = await fetch('/api/klien/sambutan', { cache: 'no-store', credentials: 'same-origin' }).catch(() => null);
  const { sambutan } = await res?.json().catch(() => ({})) ?? {};
  if (!sambutan || !Object.hasOwn(AKSI, sambutan.paket) || document.querySelector('dialog[open]')) return;
  const d = dialog(sambutan);
  // Tulisan tangannya harus siap sebelum mulai ditulis, tapi tidak ditunggu lama.
  await Promise.race([document.fonts.load('30px "Covered By Your Grace"').catch(() => {}), new Promise((r) => { setTimeout(r, 1500); })]);
  if (document.querySelector('dialog[open]')) return;
  document.querySelector('.session-page').append(d);
  d.showModal();
  d.querySelector('h2').focus({ preventScroll: true });
  if (sambutan.paket === 'enterprise' && canAnimate() && !tenang()) bukaBrosur(d);
}
