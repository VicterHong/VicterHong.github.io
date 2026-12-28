// Satu lembar kalender dinding. Generator rilis memakai fungsi yang sama untuk
// menulis bulan terbaru ke HTML, jadi kalendernya sudah ada sebelum skrip jalan.
export const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const PASARAN = ['Legi', 'Pahing', 'Pon', 'Wage', 'Kliwon'];
// Hanya libur nasional bertanggal tetap. Libur keagamaan lain berpindah tiap
// tahun dan baru pasti setelah keputusan pemerintah terbit.
const LIBUR = {
  '01-01': 'Tahun Baru Masehi', '05-01': 'Hari Buruh', '06-01': 'Hari Lahir Pancasila',
  '08-17': 'Hari Kemerdekaan', '12-25': 'Hari Raya Natal',
};
// Warna latar tiap gambar bulan, sama dengan scripts/render/months.py.
const WARNA = ['#1d3f9f', '#a9c4f7', '#c8e85c', '#cfd9e4', '#e4eaed', '#f7c9a6', '#f5b13d', '#f1f4f6', '#17392b', '#f4521f', '#b7c3ca', '#4663b4'];
const TERANG = new Set([0, 8, 11]);

const dua = n => String(n).padStart(2, '0');
const tanggal = (tahun, bulan, hari) => new Date(Date.UTC(tahun, bulan, hari));
export const iso = d => d.toISOString().slice(0, 10);
export const kunciBulan = teks => teks.slice(0, 7);
export const geserBulan = (kunci, n) => iso(tanggal(+kunci.slice(0, 4), +kunci.slice(5) - 1 + n, 1)).slice(0, 7);
export const namaBulan = kunci => BULAN[+kunci.slice(5) - 1];

/** Hari pasaran dihitung dari 17 Agustus 1945, Jumat Legi. */
export function pasaran(teks) {
  const n = Math.round((Date.parse(teks) - Date.parse('1945-08-17')) / 864e5);
  return PASARAN[((n % 5) + 5) % 5];
}

export function tanggalPanjang(teks) {
  return +teks.slice(8) + ' ' + namaBulan(teks.slice(0, 7)) + ' ' + teks.slice(0, 4);
}

export function warnaBulan(kunci) {
  const n = +kunci.slice(5) - 1;
  return { latar: WARNA[n], tinta: TERANG.has(n) ? '#f4f7f8' : '#171815' };
}

const esc = teks => teks.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
// Goresan pena, sengaja tidak menutup rapi di ujungnya.
const LINGKARAN = '<svg viewBox="0 0 60 60" aria-hidden="true"><path pathLength="1" d="M41 8C27 1 9 8 6 25 3 43 17 55 32 54 48 53 57 40 54 26 51 12 35 4 20 9"/></svg>';

/**
 * @param {string} kunci  bulan, misalnya 2026-12
 * @param {Map<string, {judul: string, jumlah: number}>} rilis
 */
export function lembar(kunci, rilis) {
  const tahun = +kunci.slice(0, 4), bulan = +kunci.slice(5) - 1;
  const { latar, tinta } = warnaBulan(kunci);
  const awal = tanggal(tahun, bulan, 1).getUTCDay();
  let baris = '';
  // Selalu enam minggu supaya tinggi lembar sama di semua bulan.
  for (let minggu = 0; minggu < 6; minggu++) {
    let sel = '';
    for (let hari = 0; hari < 7; hari++) {
      const d = tanggal(tahun, bulan, 1 - awal + minggu * 7 + hari);
      const teks = iso(d);
      const angka = d.getUTCDate();
      if (kunciBulan(teks) !== kunci) {
        sel += '<td class="luar" aria-hidden="true"><b>' + angka + '</b></td>';
        continue;
      }
      const libur = LIBUR[teks.slice(5)];
      const isi = '<b>' + angka + '</b> <small>' + pasaran(teks) + '</small>';
      const kelas = [hari === 0 || libur ? 'merah' : '', rilis.has(teks) ? 'ada' : ''].filter(Boolean).join(' ');
      const nama = angka + ' ' + pasaran(teks) + ', ' + HARI[hari] + ', ' + BULAN[bulan] + ' ' + tahun + (libur ? ', ' + libur : '');
      const catatan = rilis.get(teks);
      sel += '<td data-tgl="' + teks + '"' + (kelas ? ' class="' + kelas + '"' : '') + (libur ? ' title="' + libur + '"' : '') + '>' +
        (catatan
          ? '<a href="#tgl-' + teks + '" aria-label="' + esc(nama + '. ' + catatan.judul) + '" data-judul="' + esc(catatan.judul) + '">' + isi + LINGKARAN + '</a>'
          : '<span>' + isi + '</span>') + '</td>';
    }
    baris += '<tr>' + sel + '</tr>';
  }
  return '<div class="lembar" data-bulan="' + kunci + '" style="--latar:' + latar + ';--tulis:' + tinta + '">' +
    '<div class="lembar-gambar"><img src="/assets/img/bulan-' + dua(bulan + 1) + '.webp" alt="" width="960" height="680" decoding="async">' +
    '<p><span>' + BULAN[bulan] + '</span> <span>' + tahun + '</span></p></div>' +
    '<table aria-label="' + BULAN[bulan] + ' ' + tahun + '"><thead><tr>' +
    HARI.map((h, i) => '<th scope="col"' + (i ? '' : ' class="merah"') + ' abbr="' + h + '">' + h.slice(0, 3) + '</th>').join('') +
    '</tr></thead><tbody>' + baris + '</tbody></table></div>';
}
