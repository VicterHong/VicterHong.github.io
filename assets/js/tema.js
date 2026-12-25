/**
 * Tema terang dan gelap untuk seluruh situs. Dimuat di <head> tanpa defer supaya
 * halaman tidak sempat tampil dengan warna yang salah.
 *
 * Pengunjung baru mengikuti setelan perangkatnya. Pilihannya disimpan per perangkat,
 * lewat tombol di kepala halaman atau pengaturan akun. `data-tema` di <html> selalu
 * berisi hasil akhirnya, terang atau gelap. Warnanya ada di atelier.css.
 */
(() => {
  'use strict';
  if (window.vivasticTema) return;

  const KUNCI = 'vivastic.tema';
  const KUNCI_GERAK = 'vivastic.gerak';
  const PILIHAN = ['terang', 'gelap', 'perangkat'];
  const perangkatGelap = window.matchMedia('(prefers-color-scheme: dark)');
  let pilihan = 'perangkat';

  const baca = () => {
    try {
      const nilai = localStorage.getItem(KUNCI);
      return PILIHAN.includes(nilai) ? nilai : 'perangkat';
    } catch {
      return pilihan;
    }
  };

  function terapkan() {
    pilihan = baca();
    const tema = pilihan === 'perangkat' ? (perangkatGelap.matches ? 'gelap' : 'terang') : pilihan;
    const berganti = document.documentElement.dataset.tema && document.documentElement.dataset.tema !== tema;
    document.documentElement.dataset.tema = tema;
    document.querySelector('meta[name="theme-color"][data-tema-ikut]')
      ?.setAttribute('content', tema === 'terang' ? '#eceff1' : '#101315');
    for (const el of document.querySelectorAll('[data-tema-ganti]')) el.setAttribute('aria-label', `Ganti ke tema ${tema === 'gelap' ? 'terang' : 'gelap'}`);
    for (const el of document.querySelectorAll('input[data-tema-pilihan]')) el.checked = el.value === pilihan;
    try { if (localStorage.getItem(KUNCI_GERAK) === 'tenang') document.documentElement.dataset.gerak = 'tenang'; } catch { /* tanpa penyimpanan */ }
    document.getElementById('kamGerak')?.setAttribute('aria-checked', String(document.documentElement.dataset.gerak === 'tenang'));
    // Widget pihak ketiga tidak ikut CSS, jadi pemakainya menggambar ulang.
    if (berganti) document.dispatchEvent(new Event('temaberganti'));
  }

  let sebaran;
  /** Warna baru menyebar dari tombolnya. Tanpa dukungan atau saat gerak dibatasi, langsung berganti. */
  function ganti(tombol) {
    const tujuan = document.documentElement.dataset.tema === 'gelap' ? 'terang' : 'gelap';
    const pasang = () => window.vivasticTema.atur(tujuan);
    const tenang = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.gerak === 'tenang';
    if (!document.startViewTransition || tenang) return pasang();
    const kotak = tombol.getBoundingClientRect();
    const x = kotak.left + kotak.width / 2;
    const y = kotak.top + kotak.height / 2;
    const jauh = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const ini = sebaran = document.startViewTransition(pasang);
    ini.finished.finally(() => { if (sebaran === ini) sebaran = undefined; });
    ini.ready.then(() => document.documentElement.animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${jauh}px at ${x}px ${y}px)`] },
      { duration: 420, easing: 'cubic-bezier(.22, 1, .36, 1)', pseudoElement: '::view-transition-new(root)' },
    )).catch(() => { /* perpindahannya dilewati, temanya tetap terpasang */ });
  }

  window.vivasticTema = {
    segarkan: terapkan,
    atur(nilai) {
      if (!PILIHAN.includes(nilai)) return;
      pilihan = nilai;
      try { localStorage.setItem(KUNCI, nilai); } catch { /* berlaku sampai halaman ditutup */ }
      terapkan();
    },
  };

  terapkan();
  perangkatGelap.addEventListener('change', terapkan);
  window.addEventListener('storage', (e) => { if (e.key === KUNCI) terapkan(); });
  document.addEventListener('DOMContentLoaded', terapkan);
  // Selama warnanya menyebar, klik jatuh ke <html>. Sentuhan berikutnya menyudahi
  // sebarannya, lalu kliknya diteruskan ke yang ada di titik itu, kecuali kalau diseret.
  let tekan;
  document.addEventListener('pointerdown', (e) => {
    tekan = sebaran && { x: e.clientX, y: e.clientY };
    sebaran?.skipTransition();
  });
  document.addEventListener('click', (e) => {
    if (tekan && e.target === document.documentElement) {
      const diseret = Math.hypot(e.clientX - tekan.x, e.clientY - tekan.y) > 8;
      tekan = undefined;
      const tujuan = diseret ? null : document.elementFromPoint(e.clientX, e.clientY);
      tujuan?.closest('input, select, textarea')?.focus();
      tujuan?.dispatchEvent(new MouseEvent('click', e));
      return;
    }
    const tombol = e.target.closest?.('[data-tema-ganti]');
    if (tombol) return void ganti(tombol);
    if (e.target.id !== 'kamGerak') return;
    const tenang = document.documentElement.dataset.gerak !== 'tenang';
    if (tenang) document.documentElement.dataset.gerak = 'tenang';
    else delete document.documentElement.dataset.gerak;
    e.target.setAttribute('aria-checked', String(tenang));
    try { localStorage.setItem(KUNCI_GERAK, tenang ? 'tenang' : 'biasa'); } catch { /* berlaku sampai halaman ditutup */ }
  });
  document.addEventListener('change', (e) => {
    if (e.target.matches?.('input[data-tema-pilihan]')) window.vivasticTema.atur(e.target.value);
  });
})();
