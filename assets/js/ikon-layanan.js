// Ikon garis untuk indeks layanan, digambar pada kisi 48 x 48.
const GARIS = {
  // Dua catatan yang tersambung ke satu laporan.
  activity: 'M8 9h11v11H8zM8 28h11v11H8zM19 14.5h6a5 5 0 0 1 5 5v9a5 5 0 0 1-5 5h-6M30 24h4M34 15h6v18h-6z',
  // Balon pesan dengan baris perintah.
  terminal: 'M7 10h34v23H23l-8 7v-7H7zM14 18l4 3.5-4 3.5M23 25h9',
  // Benda yang lapisannya terangkat.
  layers: 'M24 6l16 8-16 8-16-8zM8 23l16 8 16-8M8 32l16 8 16-8',
  // Rak dengan dua mesin.
  server: 'M8 9h32v12H8zM8 27h32v12H8zM14 15h.01M14 33h.01M24 15h10M24 33h10',
  // Dua sumber bertemu di satu titik.
  code: 'M7 12h8c6 0 6 12 12 12M7 36h8c6 0 6-12 12-12M27 24a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0',
  // Daftar periksa di bawah lensa.
  shield: 'M9 8h22M9 17h12M9 26h8M30 19a9 9 0 1 0 .01 0M36.5 34.5L42 40',
};

export function ikonLayanan(nama) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', GARIS[nama]);
  svg.append(path);
  return svg;
}
