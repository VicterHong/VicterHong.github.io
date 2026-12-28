/**
 * Isi layar komputer setelah disketnya masuk: satu perintah diketik, lalu dijawab.
 * Hiasan saja, jadi hurufnya digambar CSS dari `data-teks` dan tidak ikut menjadi
 * nama tautan komputernya. Penjelasannya ada di bawah komputer.
 */
import { canAnimate, reduced } from './editions.js';

export function pasangLayar(layar) {
  const ikon = layar.querySelector('svg');
  const lembar = document.createElement('span');
  lembar.className = 'crt-lembar';
  layar.append(lembar);
  let giliran = 0;
  let jeda;
  let isi;

  const tunggu = (ms) => new Promise((selesai) => { jeda = setTimeout(selesai, ms); });

  function kosongkan() {
    giliran++;
    clearTimeout(jeda);
    isi = undefined;
    lembar.replaceChildren();
    layar.classList.remove('is-lembar');
  }

  /** Semua barisnya sekaligus, untuk gerak yang dikurangi. */
  function tuliskan() {
    giliran++;
    clearTimeout(jeda);
    [...lembar.children].forEach((baris, i) => {
      baris.classList.remove('sedang-diketik');
      baris.dataset.teks = isi[i];
    });
  }
  reduced.addEventListener('change', () => { if (isi && !canAnimate()) tuliskan(); });

  return {
    kosongkan,
    async jalankan({ perintah, jawaban }) {
      kosongkan();
      isi = [perintah, ...jawaban];
      layar.classList.add('is-lembar');
      const baris = isi.map(() => document.createElement('span'));
      lembar.append(...baris);
      if (!canAnimate()) return tuliskan();
      const nomor = giliran;
      // Tulisannya mulai setelah ikonnya sampai di sudut, atau paling lama 900 ms kalau geraknya tertahan.
      await Promise.race([Promise.allSettled(ikon.getAnimations().map((a) => a.finished)), tunggu(900)]);
      if (nomor !== giliran) return;
      clearTimeout(jeda);
      baris[0].classList.add('sedang-diketik');
      for (let n = 1; n <= perintah.length; n++) {
        baris[0].dataset.teks = perintah.slice(0, n);
        await tunggu(perintah[n] === ' ' ? 70 : 34);
        if (nomor !== giliran) return;
      }
      baris[0].classList.remove('sedang-diketik');
      await tunggu(240);
      for (const [i, teks] of jawaban.entries()) {
        if (nomor !== giliran) return;
        baris[i + 1].dataset.teks = teks;
        await tunggu(110);
      }
    },
  };
}
