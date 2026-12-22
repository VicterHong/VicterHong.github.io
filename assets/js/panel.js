// Tombol melayang dan panel geser. Panel di ponsel naik dari bawah dan bisa
// ditarik turun; di layar lebar ia terbuka dari tombolnya.
export const tenang = matchMedia('(prefers-reduced-motion: reduce)');
const lebar = matchMedia('(min-width: 1000px)');

/** Dekat digulir halus, jauh langsung dipindah supaya tidak menunggu. */
export function tuju(el) {
  const jarak = Math.abs(el.getBoundingClientRect().top);
  el.focus({ preventScroll: true });
  el.scrollIntoView({ behavior: tenang.matches || jarak > innerHeight * 2.5 ? 'instant' : 'smooth' });
}

export async function salin(tombol, teks) {
  const semula = tombol.dataset.semula ??= tombol.textContent;
  try {
    await navigator.clipboard.writeText(teks);
    tombol.textContent = 'Tersalin';
    clearTimeout(tombol.jeda);
    tombol.jeda = setTimeout(() => { tombol.textContent = semula; }, 1800);
  } catch {
    window.prompt('Salin teks ini', teks);
  }
}

export function pasangPanel({ saatBuka = () => {}, setelah = document.querySelector('main > header') } = {}) {
  const fab = document.querySelector('.fab');
  const panel = document.querySelector('.panel');
  const kepala = document.querySelector('.panel-kepala');

  function buka() {
    if (panel.open) return;
    saatBuka(panel);
    panel.showModal();
    fab.setAttribute('aria-expanded', 'true');
    if (!lebar.matches) document.body.style.overflow = 'hidden';
    const kini = panel.querySelector('.panel-isi [aria-current]');
    if (kini) {
      kini.scrollIntoView({ block: 'center', behavior: 'instant' });
      kini.focus({ preventScroll: true });
    }
  }

  /** Selesai setelah panel benar-benar tertutup. */
  function tutup(kembali = true) {
    if (!panel.open || panel.classList.contains('menutup')) return Promise.resolve();
    return new Promise(selesai => {
      const akhir = () => {
        panel.close();
        // Selama panel terbuka, isi halaman tidak bisa menerima fokus. Tujuan
        // yang dipilih pembaca baru bisa difokus setelah panel tertutup.
        const tujuan = kembali ? fab : document.getElementById(location.hash.slice(1));
        (tujuan ?? fab).focus({ preventScroll: true });
        selesai();
      };
      if (tenang.matches) return akhir();
      panel.classList.add('menutup');
      setTimeout(akhir, 250);
    });
  }
  // Browser boleh menutup dialog sendiri, jadi keadaannya dipulihkan di sini.
  panel.addEventListener('close', () => {
    panel.classList.remove('menutup');
    panel.style.translate = '';
    document.body.style.overflow = '';
    fab.setAttribute('aria-expanded', 'false');
  });

  fab.addEventListener('click', buka);
  panel.addEventListener('cancel', event => { event.preventDefault(); tutup(); });
  panel.addEventListener('click', event => {
    if (event.target === panel || event.target.closest('[data-tutup]')) return tutup();
    if (event.target.closest('a[href^="#"]')) return tutup(false);
    const aksi = event.target.closest('[data-aksi]');
    if (aksi?.dataset.aksi === 'salin') salin(aksi, location.href);
    if (aksi?.dataset.aksi === 'cetak') tutup().then(() => window.print());
    if (aksi?.dataset.aksi === 'atas') tutup().then(() => tuju(document.querySelector('main')));
  });

  // Tarik kepala panel ke bawah untuk menutup.
  let mulai = null;
  kepala.addEventListener('pointerdown', event => {
    if (lebar.matches || event.target.closest('button')) return;
    mulai = event.clientY;
    kepala.setPointerCapture(event.pointerId);
  });
  kepala.addEventListener('pointermove', event => {
    if (mulai !== null) panel.style.translate = '0 ' + Math.max(0, event.clientY - mulai) + 'px';
  });
  const lepas = event => {
    if (mulai === null) return;
    const jarak = event.clientY - mulai;
    mulai = null;
    if (jarak > 90 && event.type === 'pointerup') return tutup();
    if (!tenang.matches) panel.animate({ translate: [panel.style.translate || '0 0', '0 0'] }, { duration: 260, easing: 'cubic-bezier(.22,1,.36,1)' });
    panel.style.translate = '';
  };
  kepala.addEventListener('pointerup', lepas);
  kepala.addEventListener('pointercancel', lepas);

  // Tombol muncul setelah pembuka lewat, dan menepi saat footer terlihat.
  let bingkai, terakhir = scrollY;
  function periksa() {
    bingkai = null;
    if (Math.abs(scrollY - terakhir) > 6) {
      fab.classList.toggle('ringkas', scrollY > terakhir && innerWidth < 1000);
      terakhir = scrollY;
    }
    const footer = document.querySelector('.site-footer');
    const lewat = setelah.getBoundingClientRect().bottom < innerHeight * .5;
    const habis = footer && footer.getBoundingClientRect().top < innerHeight - 60;
    fab.classList.toggle('tampil', lewat && !habis);
  }
  const jadwalkan = () => { bingkai ??= requestAnimationFrame(periksa); };
  addEventListener('scroll', jadwalkan, { passive: true });
  addEventListener('resize', jadwalkan);
  document.addEventListener('cf-gate:lulus', jadwalkan);

  // Bilah cookie menempati tepi bawah layar sampai pembaca memilih.
  addEventListener('load', () => {
    const bilah = document.querySelector('.cookie-banner');
    if (!bilah) return;
    const ukur = () => document.documentElement.style.setProperty('--dasar', (bilah.classList.contains('is-visible') ? bilah.offsetHeight : 0) + 'px');
    new MutationObserver(ukur).observe(bilah, { attributes: true, attributeFilter: ['class'] });
    addEventListener('resize', ukur);
    ukur();
  });
  fab.hidden = false;
  periksa();
  return { fab, panel, buka, tutup };
}

/** Tandai kata yang dicari tanpa mengubah isi halaman. */
export function sorot(akar, kata) {
  if (!globalThis.CSS?.highlights) return;
  CSS.highlights.delete('cari');
  if (!kata.length) return;
  const rentang = [];
  const jalan = document.createTreeWalker(akar, NodeFilter.SHOW_TEXT);
  for (let simpul; (simpul = jalan.nextNode()) && rentang.length < 400;) {
    if (!simpul.parentElement.checkVisibility()) continue;
    const isi = simpul.data.toLowerCase();
    for (const k of kata) {
      for (let i = isi.indexOf(k); i > -1; i = isi.indexOf(k, i + k.length)) {
        const r = new Range();
        r.setStart(simpul, i);
        r.setEnd(simpul, i + k.length);
        rentang.push(r);
      }
    }
  }
  CSS.highlights.set('cari', new Highlight(...rentang));
}
