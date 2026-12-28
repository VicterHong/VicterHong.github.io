/* Saringan topik di /blog/ dan tombol salin tautan di setiap artikel.
   Tanpa JavaScript keduanya tersembunyi dan semua artikel tetap terbaca. */
const saring = document.getElementById('blogSaring');
const salin = document.getElementById('salinTautan');

if (saring) {
  const pilihan = [...saring.querySelectorAll('a')];
  const artikel = [...document.querySelectorAll('.blog-utama, .blog-item')];
  const daftar = document.querySelector('.blog-daftar');
  const jumlah = document.getElementById('blogJumlah');

  /** Di ponsel barisnya digeser ke samping, jadi pilihan yang aktif dibawa ke tengah. */
  const perlihatkan = () => {
    const a = saring.querySelector('[aria-current]');
    saring.scrollLeft = a.offsetLeft - saring.offsetLeft - (saring.clientWidth - a.offsetWidth) / 2;
  };

  const terapkan = (umumkan) => {
    const diminta = new URLSearchParams(location.search).get('topik') || '';
    const topik = pilihan.some(a => a.dataset.saring === diminta) ? diminta : '';
    for (const a of pilihan) {
      if (a.dataset.saring === topik) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
    daftar.classList.toggle('blog-semua', !topik);
    let tampil = 0;
    for (const el of artikel) {
      el.hidden = Boolean(topik) && el.dataset.topik !== topik;
      if (!el.hidden) tampil++;
    }
    if (umumkan) jumlah.textContent = `${tampil} artikel ditampilkan`;
    perlihatkan();
  };

  saring.addEventListener('click', event => {
    const a = event.target.closest('a');
    if (!a || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    history.pushState(null, '', a.href);
    terapkan(true);
  });
  addEventListener('popstate', () => terapkan(true));
  terapkan(false);
  saring.hidden = false;
  perlihatkan();
}

if (salin && navigator.clipboard) {
  const label = salin.textContent;
  let kembali;
  salin.setAttribute('aria-live', 'polite');
  salin.addEventListener('click', async () => {
    const alamat = document.querySelector('link[rel="canonical"]').href;
    try {
      await navigator.clipboard.writeText(alamat);
      salin.textContent = 'Tautan tersalin';
    } catch {
      salin.textContent = 'Gagal menyalin';
    }
    clearTimeout(kembali);
    kembali = setTimeout(() => { salin.textContent = label; }, 2400);
  });
  salin.hidden = false;
}
