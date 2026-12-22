import { balik } from './balik.js';
import { geserBulan, kunciBulan, lembar, namaBulan, tanggalPanjang } from './kalender.js';
import { pasangPanel, sorot, tenang, tuju } from './panel.js';

const jurnal = document.querySelector('.journal');
const alat = document.querySelector('.journal-tools');
const entri = [...document.querySelectorAll('.entry')];
const jenis = [...alat.querySelectorAll('[data-jenis]')];
const topik = alat.querySelector('select');
const cari = alat.querySelector('input');
const jumlah = document.querySelector('.journal-jumlah');
const kosong = document.querySelector('.journal-kosong');
const kalender = document.querySelector('#kalender');
const wadah = kalender.querySelector('.kalender-lembar');
const keterangan = kalender.querySelector('.kalender-judul');
const geser = [...kalender.querySelectorAll('[data-geser]')];

const rilis = new Map(entri.map(el => [el.id.slice(4), { judul: el.querySelector('h2').textContent, jumlah: +el.dataset.jumlah }]));
const terbaru = kunciBulan(entri[0].id.slice(4));
const batas = [entri.at(-1).id.slice(4, 8) + '-01', terbaru.slice(0, 4) + '-12'];
let bulan = terbaru, aktif = null, sibuk = false, menunggu = null, pilihan = '';

// ── Jarak waktu ──
const relatif = new Intl.RelativeTimeFormat('id', { numeric: 'auto' });
for (const el of entri) {
  const hari = Math.round((Date.parse(el.id.slice(4)) - Date.parse(new Date().toLocaleDateString('en-CA'))) / 864e5);
  const [n, satuan] = hari > -7 ? [hari, 'day'] : hari > -30 ? [Math.round(hari / 7), 'week'] : [Math.round(hari / 30), 'month'];
  el.querySelector('.entry-date span').textContent = relatif.format(n, satuan);
}

// ── Kalender ──
function lembarBaru(kunci) {
  const wadahSementara = document.createElement('template');
  wadahSementara.innerHTML = lembar(kunci, rilis);
  return wadahSementara.content.firstElementChild;
}

/** Lingkaran pena digambar berurutan, seperti menandai kalender sendiri. */
function tandai(el, pelan = true) {
  const jalur = [...el.querySelectorAll('.ada path')];
  for (const [i, p] of jalur.entries()) {
    if (tenang.matches || !pelan) continue;
    p.animate({ strokeDashoffset: [1, 0] }, { duration: 430, delay: 60 + i * (jalur.length > 8 ? 42 : 110), easing: 'cubic-bezier(.5,.1,.3,1)', fill: 'backwards' });
  }
  terangi(el);
}

function terangi(el = wadah) {
  for (const a of el.querySelectorAll('.ada a')) {
    const kini = a.hash === '#' + aktif?.id;
    if (kini) a.setAttribute('aria-current', 'date');
    else a.removeAttribute('aria-current');
    a.classList.toggle('tersaring', document.getElementById(a.hash.slice(1)).hidden);
  }
}

function segarkanKaki() {
  for (const tombol of geser) {
    const tujuan = geserBulan(bulan, +tombol.dataset.geser);
    tombol.textContent = namaBulan(tujuan);
    tombol.disabled = tujuan < batas[0] || tujuan > batas[1];
    // Siapkan gambar bulan sebelah saat penunjuk mendekat.
    tombol.onpointerenter = () => { if (!tombol.disabled) new Image().src = '/assets/img/bulan-' + tujuan.slice(5) + '.webp'; };
  }
}

async function bukaBulan(kunci) {
  if (kunci < batas[0] || kunci > batas[1]) return;
  if (sibuk) { menunggu = kunci; return; }
  if (kunci === bulan) return;
  sibuk = true;
  const maju = kunci > bulan;
  bulan = kunci;
  segarkanKaki();
  const baru = lembarBaru(kunci);
  // Gambar siap dulu, supaya kertas yang terbuka tidak menampilkan lembar kosong.
  await Promise.race([baru.querySelector('img').decode().catch(() => {}), new Promise(r => setTimeout(r, 500))]);
  if (tenang.matches || document.hidden || !wadah.checkVisibility()) wadah.replaceChildren(baru);
  else {
    // Bangunkan coretan setelah lembar mendarat.
    baru.classList.add('polos');
    await balik(wadah, baru, maju);
    baru.classList.remove('polos');
  }
  tandai(baru);
  sibuk = false;
  if (menunggu) { const lanjut = menunggu; menunggu = null; bukaBulan(lanjut); }
}

function jelaskan(teks) {
  keterangan.textContent = teks || (aktif ? rilis.get(aktif.id.slice(4)).judul : '');
}

for (const tombol of geser) tombol.addEventListener('click', () => bukaBulan(geserBulan(bulan, +tombol.dataset.geser)));
for (const jenisAcara of ['pointerover', 'focusin']) {
  wadah.addEventListener(jenisAcara, event => {
    const a = event.target.closest('a');
    const sel = event.target.closest('td[title]');
    jelaskan(a ? a.dataset.judul : sel?.title);
  });
}
wadah.addEventListener('pointerleave', () => jelaskan());
wadah.addEventListener('focusout', () => jelaskan());

// Geser mendatar di layar sentuh untuk membalik bulan.
let sentuh = null;
kalender.addEventListener('pointerdown', event => { if (event.pointerType === 'touch') sentuh = [event.clientX, event.clientY]; });
kalender.addEventListener('pointerup', event => {
  if (!sentuh) return;
  const dx = event.clientX - sentuh[0], dy = event.clientY - sentuh[1];
  sentuh = null;
  if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.6) bukaBulan(geserBulan(bulan, dx < 0 ? 1 : -1));
});
kalender.addEventListener('pointercancel', () => { sentuh = null; });

// ── Saring dan cari ──
function saring() {
  const kata = cari.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  let catatan = 0, tanggal = 0;
  for (const el of entri) {
    const judul = (el.querySelector('h2').textContent + ' ' + el.querySelector('.entry-intro').textContent + ' ' + el.querySelector('time').textContent).toLowerCase();
    let ada = 0;
    for (const grup of el.querySelectorAll('.entry-group')) {
      let isi = 0;
      for (const li of grup.querySelectorAll('li')) {
        const teks = li.textContent.toLowerCase();
        const cocok = (!pilihan || grup.dataset.jenis === pilihan) && (!topik.value || li.dataset.topik === topik.value) &&
          kata.every(k => teks.includes(k) || judul.includes(k));
        li.hidden = !cocok;
        isi += cocok;
      }
      grup.hidden = !isi;
      ada += isi;
    }
    el.hidden = !ada;
    catatan += ada;
    tanggal += ada > 0;
  }
  for (const b of jenis) b.setAttribute('aria-pressed', String(b.dataset.jenis === pilihan));
  jurnal.classList.toggle('disaring', Boolean(pilihan || topik.value || kata.length));
  kosong.hidden = catatan > 0;
  jumlah.textContent = catatan ? catatan + ' catatan di ' + tanggal + ' tanggal' : '';
  for (const a of panel.querySelectorAll('.panel-tanggal a')) a.parentElement.hidden = document.getElementById(a.hash.slice(1)).hidden;
  for (const grup of panel.querySelectorAll('.panel-tanggal > div')) grup.hidden = !grup.querySelector('li:not([hidden])');
  sorot(document.querySelector('#clDaftar'), kata);
  terangi();
  ikuti();
}

/** Pergantian penyaring dilarutkan. Mengetik tidak, supaya hurufnya tidak tertunda. */
function gantiSaring(ubah) {
  const jalankan = () => { ubah(); saring(); };
  const atas = document.querySelector('#arsip-rilis').getBoundingClientRect().top;
  if (atas < 0) document.querySelector('#arsip-rilis').scrollIntoView({ behavior: 'instant' });
  if (tenang.matches || !document.startViewTransition) return jalankan();
  document.startViewTransition(jalankan);
}

for (const tombol of jenis) tombol.addEventListener('click', () => {
  if (pilihan !== tombol.dataset.jenis) gantiSaring(() => { pilihan = tombol.dataset.jenis; });
});
topik.addEventListener('change', () => gantiSaring(() => {}));
cari.addEventListener('input', saring);
cari.addEventListener('keydown', event => {
  if (event.key === 'Escape' && cari.value) { event.preventDefault(); cari.value = ''; saring(); }
});
kosong.querySelector('button').addEventListener('click', () => {
  gantiSaring(() => { pilihan = ''; topik.value = ''; cari.value = ''; });
  cari.focus();
});

// ── Tombol melayang dan panel ──
const sempit = matchMedia('(max-width: 999px)');
const { fab, panel } = pasangPanel({
  setelah: document.querySelector(sempit.matches ? '.dinding' : '.journal-head'),
  saatBuka(p) {
    // Di layar sempit kalendernya pindah ke dalam panel, bukan digandakan.
    if (!sempit.matches) return;
    p.querySelector('.panel-isi').prepend(kalender);
  },
});
const dinding = document.querySelector('.dinding');
const kembalikan = () => { if (kalender.parentElement !== dinding) dinding.append(kalender); };
panel.addEventListener('close', kembalikan);
sempit.addEventListener('change', kembalikan);

const daun = fab.querySelector('.fab-daun');
const label = fab.querySelector('.fab-label');
let tersobek = '';
function sobek(id) {
  if (id === tersobek) return;
  tersobek = id;
  const lama = daun.lastElementChild;
  const baru = document.createElement('span');
  const i = document.createElement('i'), b = document.createElement('b');
  i.textContent = namaBulan(id.slice(0, 7)).slice(0, 3);
  b.textContent = +id.slice(8);
  baru.append(i, b);
  daun.prepend(baru);
  while (daun.children.length > 2) daun.children[1].remove();
  if (!lama?.isConnected || tenang.matches) { lama?.remove(); return; }
  lama.animate({ transform: ['rotateX(0)', 'rotateX(46deg) rotate(-3deg)', 'translateY(-12px) rotateX(96deg) rotate(-9deg)'], opacity: [1, 1, 0] },
    { duration: 380, easing: 'cubic-bezier(.5,0,.75,.6)' }).finished.then(() => lama.remove(), () => {});
}

// ── Ikuti bacaan ──
let bingkai, diam;
function ikuti() {
  bingkai = null;
  const tampak = entri.filter(el => !el.hidden);
  const garis = innerHeight * .36;
  const kini = tampak.filter(el => el.getBoundingClientRect().top <= garis).at(-1) ?? tampak[0];
  if (!kini || kini === aktif) return;
  aktif = kini;
  const id = kini.id.slice(4);
  sobek(id);
  fab.setAttribute('aria-label', 'Buka kalender dan semua tanggal. Sedang dibaca: ' + tanggalPanjang(id));
  for (const a of panel.querySelectorAll('.panel-tanggal a')) {
    if (a.hash === '#' + kini.id) a.setAttribute('aria-current', 'location');
    else a.removeAttribute('aria-current');
  }
  terangi();
  jelaskan();
  // Bulan dibalik setelah gulir reda, supaya tidak berganti berkali-kali.
  clearTimeout(diam);
  diam = setTimeout(() => bukaBulan(kunciBulan(id)), 170);
}
const jadwalkan = () => { bingkai ??= requestAnimationFrame(ikuti); };
addEventListener('scroll', jadwalkan, { passive: true });
addEventListener('resize', jadwalkan);

function lompat() {
  const el = document.getElementById(location.hash.slice(1));
  if (!el?.matches('.entry')) return;
  if (el.hidden) { pilihan = ''; topik.value = ''; cari.value = ''; saring(); }
  tuju(el);
}
addEventListener('hashchange', lompat);
document.addEventListener('click', event => {
  const a = event.target.closest('a[href^="#tgl-"]');
  if (a && !event.metaKey && !event.ctrlKey && !event.shiftKey && a.hash === location.hash) { event.preventDefault(); lompat(); }
});

geser[0].parentElement.hidden = false;
segarkanKaki();
saring();
label.textContent = 'Semua tanggal';
const mulai = () => { tandai(wadah); lompat(); };
if (document.body.classList.contains('cf-gated')) document.addEventListener('cf-gate:lulus', mulai, { once: true });
else mulai();
