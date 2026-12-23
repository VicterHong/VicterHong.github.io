/**
 * Pengisian {{variabel}} pada template email.
 *
 * Nilainya datang dari pengguna (nama, email) dan dari sistem (kode, tautan).
 * Di HTML semuanya di-escape, termasuk alamat di dalam atribut: peramban dan
 * klien email membaca &amp; di dalam href sebagai &, sedangkan kutip yang tidak
 * di-escape bisa menutup atributnya. Baris baru menjadi <br>. Versi teks
 * memakai nilai apa adanya.
 */

const ESCAPE = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(nilai) {
  return String(nilai ?? '').replace(/[&<>"']/g, (c) => ESCAPE[c]);
}

/**
 * Ganti semua kemunculan setiap variabel. Variabel tanpa nilai dibiarkan supaya
 * placeholderTersisa() menangkapnya. Satu putaran saja: nilai yang kebetulan
 * berisi "{{...}}" tidak ikut diisi.
 *
 * @param {object} [opsi]
 * @param {boolean} [opsi.teks] - true untuk versi teks dan subjek
 */
export function isiVariabel(sumber, nilai = {}, { teks = false } = {}) {
  return sumber.replace(/\{\{([a-z_]+)\}\}/g, (cocok, nama) => {
    const isi = nilai[nama];
    if (isi === undefined || isi === null) return cocok;
    return teks ? String(isi) : escapeHtml(isi).replace(/\r?\n/g, '<br>');
  });
}

/** Nama variabel yang belum terisi. */
export function placeholderTersisa(sumber) {
  return [...new Set([...sumber.matchAll(/\{\{([a-z_]+)\}\}/g)].map((m) => m[1]))];
}
