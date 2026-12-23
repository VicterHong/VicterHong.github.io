/**
 * Tema terang dan gelap untuk menu akun, pengaturan dan komunitas. Dimuat di
 * <head> tanpa defer supaya halaman tidak sempat tampil dengan warna yang salah.
 *
 * Pilihannya disimpan per perangkat. `data-tema` di <html> selalu berisi hasil
 * akhirnya (terang atau gelap), termasuk saat mengikuti setelan perangkat.
 */
(() => {
  'use strict';
  if (window.vivasticTema) return;

  const KUNCI = 'vivastic.tema';
  const PILIHAN = ['terang', 'gelap', 'perangkat'];
  const perangkatGelap = window.matchMedia('(prefers-color-scheme: dark)');
  let pilihan = 'gelap';

  const baca = () => {
    try {
      const nilai = localStorage.getItem(KUNCI);
      return PILIHAN.includes(nilai) ? nilai : 'gelap';
    } catch {
      return pilihan;
    }
  };

  function terapkan() {
    pilihan = baca();
    const tema = pilihan === 'perangkat' ? (perangkatGelap.matches ? 'gelap' : 'terang') : pilihan;
    document.documentElement.dataset.tema = tema;
    document.querySelector('meta[name="theme-color"][data-tema-ikut]')
      ?.setAttribute('content', tema === 'terang' ? '#f6f6f6' : '#121212');
    for (const el of document.querySelectorAll('input[data-tema-pilihan]')) el.checked = el.value === pilihan;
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
  document.addEventListener('change', (e) => {
    if (e.target.matches?.('input[data-tema-pilihan]')) window.vivasticTema.atur(e.target.value);
  });
})();
