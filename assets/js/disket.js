/**
 * Disket proyek: diambil dari baki di bawah komputer, lalu masuk ke celahnya.
 *
 * Bidang celah memakai kamera ortografis yang sama dengan workstation.py:
 * kolom pertama arah kanan, kolom kedua arah keluar dari mesin. Angkanya sama
 * dengan `.mesin-celah` di desk.css, dan letak celahnya dalam bagian gambar.
 */
import { canAnimate, reduced } from './editions.js';

const BIDANG = [0.892, 0.1347, -0.4521, 0.2657];
const CELAH = [0.43597, 0.69945];
// Sampai bagian ini dari gerak masuknya, disket masih di udara dan belum menyentuh celah.
const DI_UDARA = 0.7;
const MASUK = 1040;

/** Matriks CSS di dalam bidang celah yang membuat disket terlihat tegak di titik (x, y) layar. */
export function tegak(x, y, skala, putar = 0) {
  const [a, b, c, d] = BIDANG;
  const det = a * d - b * c;
  const [cos, sin] = [Math.cos(putar) * skala, Math.sin(putar) * skala];
  const kolom = (px, py) => [(d * px - c * py) / det, (a * py - b * px) / det];
  return [...kolom(cos, sin), ...kolom(-sin, cos), ...kolom(x, y)];
}
const matriks = (m) => `matrix(${m.map((n) => n.toFixed(4)).join(',')})`;

function buat(proyek) {
  const disket = document.createElement('span');
  disket.className = 'disket';
  disket.style.setProperty('--badan', proyek.disket);
  for (const bagian of ['sisi', 'badan', 'penutup', 'label']) {
    const n = document.createElement('span');
    n.className = 'disket-' + bagian;
    if (bagian === 'label') n.dataset.teks = proyek.tulisan;
    disket.append(n);
  }
  return disket;
}

export function pasangDisket(komputer, daftar, pilih) {
  const seni = komputer.querySelector('.computer-art');
  const celah = seni.querySelector('.mesin-celah');
  const baki = komputer.querySelector('.computer-keys');

  const isi = daftar.map((proyek, i) => {
    const kunci = document.createElement('button');
    kunci.type = 'button';
    kunci.dataset.edition = proyek.id;
    kunci.setAttribute('aria-pressed', 'false');
    kunci.setAttribute('aria-label', `${proyek.tulisan}: jalankan ${proyek.title}`);
    const diBaki = buat(proyek);
    kunci.append(diBaki);
    kunci.addEventListener('click', () => pilih(i));
    baki.append(kunci);
    const diMesin = buat(proyek);
    celah.append(diMesin);
    return { kunci, diBaki, diMesin, letak: 'baki' };
  });
  baki.hidden = false;

  /** Letak disket di baki, dihitung dari tata letak supaya tidak terpengaruh gerak gulir. */
  function poseBaki({ diBaki, diMesin }) {
    let [x, y] = [-seni.offsetLeft - CELAH[0] * seni.offsetWidth, -seni.offsetTop - CELAH[1] * seni.offsetHeight];
    for (let n = diBaki; n && n !== komputer; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    return tegak(x, y, diBaki.offsetWidth / diMesin.offsetWidth);
  }

  const taruh = (d, letak) => {
    d.letak = letak;
    d.kunci.setAttribute('aria-pressed', String(letak === 'masuk' || letak === 'dalam'));
    d.kunci.toggleAttribute('data-kosong', letak !== 'baki');
    d.diMesin.classList.toggle('tampak', letak !== 'baki');
    d.diMesin.classList.toggle('di-dalam', letak === 'masuk' || letak === 'dalam');
  };

  /** Bagian gerak masuk yang sudah dilalui: di bawah nol berarti masih menunggu di baki. */
  const kemajuan = ({ gerak }) => ((gerak?.currentTime ?? 0) - (gerak?.effect.getTiming().delay ?? 0)) / MASUK;
  const menghalangi = (d) => d.letak === 'dalam' || d.letak === 'keluar' || (d.letak === 'masuk' && kemajuan(d) >= DI_UDARA);

  function jalan(d, letak, akhir, bingkai, durasi, tunda = 0) {
    d.gerak?.cancel();
    taruh(d, letak);
    if (!canAnimate() || !d.diMesin.offsetWidth) { taruh(d, akhir); return Promise.resolve(); }
    const waktu = { duration: durasi, delay: tunda, fill: 'backwards' };
    const gerak = d.gerak = d.diMesin.animate(bingkai, waktu);
    // Tebalnya hanya terlihat waktu disketnya rebah menghadap celah.
    d.diMesin.firstElementChild.getAnimations().forEach((g) => g.cancel());
    d.diMesin.firstElementChild.animate(letak === 'masuk'
      ? [{ opacity: 0 }, { opacity: 0, offset: 0.45 }, { opacity: 1, offset: 0.68 }, { opacity: 1 }]
      : [{ opacity: bingkai.length > 2 ? 1 : 0 }, { opacity: 0, offset: 0.4 }, { opacity: 0 }], waktu);
    return gerak.finished.then(() => { if (d.gerak === gerak) taruh(d, akhir); }, () => {});
  }

  const sekarang = (d) => (d.letak === 'baki' ? matriks(poseBaki(d)) : getComputedStyle(d.diMesin).transform);
  const melayang = () => matriks(tegak(-0.13 * seni.offsetWidth, 0.045 * seni.offsetWidth, 1.06, -0.2));
  const dalam = (d, y) => `matrix(1,0,0,1,0,${(y * d.diMesin.offsetHeight).toFixed(2)})`;

  function keluarkan(d) {
    if (d.letak === 'baki' || d.letak === 'keluar') return;
    if (d.letak === 'masuk' && kemajuan(d) <= 0) { d.gerak.cancel(); taruh(d, 'baki'); return; }
    const [dari, pulang] = [sekarang(d), matriks(poseBaki(d))];
    // Yang masih di udara langsung pulang, tidak lewat celah dulu.
    if (!menghalangi(d)) { jalan(d, 'keluar', 'baki', [{ transform: dari, easing: 'cubic-bezier(.3,.1,.2,1)' }, { transform: pulang }], 420); return; }
    jalan(d, 'keluar', 'baki', [
      { transform: dari, easing: 'cubic-bezier(.1,.8,.3,1)' },
      { transform: dalam(d, -0.2), offset: 0.26, easing: 'cubic-bezier(.4,0,.5,1)' },
      { transform: melayang(), offset: 0.56, easing: 'cubic-bezier(.4,0,.2,1)' },
      { transform: pulang },
    ], 640);
  }

  const masuk = (d, tunda) => jalan(d, 'masuk', 'dalam', [
    { transform: sekarang(d), easing: 'cubic-bezier(.3,.7,.3,1)' },
    { transform: melayang(), offset: 0.42, easing: 'cubic-bezier(.5,0,.3,1)' },
    { transform: dalam(d, 0.05), offset: DI_UDARA, easing: 'cubic-bezier(.6,0,.9,.6)' },
    { transform: dalam(d, -0.9), offset: 0.92, easing: 'ease-out' },
    { transform: dalam(d, -0.84) },
  ], MASUK, tunda);

  reduced.addEventListener('change', () => { if (!canAnimate()) isi.forEach(({ diMesin }) => diMesin.getAnimations({ subtree: true }).forEach((g) => g.finish())); });

  return {
    kunci: isi.map((n) => n.kunci),
    /** Selesai begitu disketnya duduk di dalam mesin. */
    masukkan(i, seketika = false) {
      if (seketika) {
        isi.forEach((d, n) => { d.gerak?.cancel(); taruh(d, n === i ? 'dalam' : 'baki'); });
        return Promise.resolve();
      }
      const lain = isi.filter((_, n) => n !== i);
      // Yang lama keluar dulu, supaya keduanya tidak bertabrakan di depan celah.
      const tunda = lain.some(menghalangi) ? 300 : 0;
      lain.forEach(keluarkan);
      return masuk(isi[i], tunda);
    },
  };
}
