/**
 * Menyusun PDF satu proyek: arsitektur dan alurnya, atau seluruh kode sumbernya.
 *
 * Nama penerima dan nomor salinan tercetak di setiap halaman, supaya salinan
 * yang tersebar bisa ditelusuri ke tokennya. Berkas ini hanya menata isi yang
 * diterima. Hak aksesnya diperiksa di unduhan.mjs.
 */
import { join } from 'node:path';
import PDFDocument from 'pdfkit';
import { kunciDokumen } from './pdf-kunci.mjs';

const huruf = (nama) => join(import.meta.dirname, '../fonts', `${nama}.ttf`);
const TINTA = '#211f1a';
const REDUP = '#6b675e';
const GARIS = '#d5d1c4';
const [LEBAR, TINGGI] = [595.28, 841.89];
const TEPI = 54;
const ISI = LEBAR - 2 * TEPI;
const BAWAH = TINGGI - 66;
const KODE = { ukuran: 7.6, jarak: 10.4, nomor: 30 };
const KOMENTAR = { py: '#', yaml: '#', yml: '#', sh: '#', ps1: '#', txt: '#', toml: '#', sql: '--', Dockerfile: '#' };
const angka = (n) => n.toLocaleString('id-ID');

/** Memotong satu baris menjadi beberapa, sebisanya di spasi. Tidak ada huruf yang dibuang. */
export function potongBaris(huruf, kolom) {
  const hasil = [];
  let sisa = huruf;
  while (sisa.length > kolom) {
    const spasi = sisa.lastIndexOf(' ', kolom - 1) + 1;
    const n = spasi > kolom / 2 ? spasi : kolom;
    hasil.push(sisa.slice(0, n));
    sisa = sisa.slice(n);
  }
  return [...hasil, sisa];
}

/**
 * @param {object} d
 * @param {'arsitektur'|'kode'} d.jenis
 * @param {string} d.sandi       dibutuhkan untuk membuka berkasnya
 * @param {string} d.penerima    tercetak di setiap halaman, bersama `nomor`
 * @param {Buffer} [d.sampul]    gambar JPEG persegi
 * @returns {Promise<Buffer>}
 */
export function susunPdf(d) {
  const { jenis, nama, penerima, nomor, laporan, arsitektur, kode } = d;
  const judulIsi = jenis === 'kode' ? 'Seluruh kode sumber' : 'Arsitektur dan alur sistem';
  const doc = new PDFDocument({
    size: 'A4', margin: TEPI, autoFirstPage: false, bufferPages: true, pdfVersion: '1.7', lang: 'id', displayTitle: true, font: huruf('teks'),
    info: { Title: `${nama}, ${judulIsi.toLowerCase()}`, Author: 'VIVASTIC', Subject: `Salinan ${nomor} untuk ${penerima}`, Producer: 'VIVASTIC', Creator: 'VIVASTIC' },
  });
  kunciDokumen(doc, d.sandi, { salin: false, cetak: jenis === 'arsitektur' });
  for (const h of ['judul', 'teks', 'teks-tebal', 'kode', 'simbol', 'emoji']) doc.registerFont(h, huruf(h));
  const selesai = new Promise((resolve, reject) => {
    const potongan = [];
    doc.on('data', (p) => potongan.push(p)).on('end', () => resolve(Buffer.concat(potongan))).on('error', reject);
  });

  const teks = (isi, x, y, { h = 'teks', u = 10.5, w = ISI, warna = TINTA, ...lain } = {}) => doc.font(h, u).fillColor(warna).text(isi, x, y, { width: w, lineGap: u * 0.28, ...lain });
  const tinggi = (isi, { h = 'teks', u = 10.5, w = ISI } = {}) => doc.font(h, u).heightOfString(isi, { width: w, lineGap: u * 0.28 });
  const garis = (y, warna = GARIS) => doc.moveTo(TEPI, y).lineTo(LEBAR - TEPI, y).lineWidth(0.6).strokeColor(warna).stroke();
  const halaman = () => doc.bufferedPageRange().count;
  /** Halaman baru kalau blok setinggi `t` tidak muat. Mengembalikan letak y-nya. */
  const muat = (t, y) => { if (y + t <= BAWAH) return y; doc.addPage(); return TEPI; };

  // ── Kode: huruf cadangan untuk tanda yang tidak ada di huruf utamanya ──
  const sel = doc.font('kode', KODE.ukuran).widthOfString('0');
  const KOLOM = Math.floor((ISI - KODE.nomor) / sel);
  const simpanan = new Map();
  const hurufUntuk = (c) => {
    let h = simpanan.get(c);
    if (!h) {
      h = ['kode', 'simbol', 'emoji'].find((n) => doc.font(n)._font.font.hasGlyphForCodePoint(c.codePointAt(0))) ?? 'kode';
      simpanan.set(c, h);
    }
    return h;
  };
  function barisKode(isi, x, y, warna) {
    let kini = '';
    let awal = x;
    const tulis = () => { if (kini.trim()) doc.font('kode', KODE.ukuran).fillColor(warna).text(kini, awal, y, { lineBreak: false }); kini = ''; };
    let posisi = x;
    for (const c of isi) {
      const h = hurufUntuk(c);
      if (h === 'kode') {
        if (!kini) awal = posisi;
        kini += c;
        posisi += sel;
      } else {
        tulis();
        const lebar = h === 'emoji' ? 2 * sel : sel;
        doc.font(h, h === 'emoji' ? KODE.ukuran * 0.94 : KODE.ukuran).fillColor(warna).text(c, posisi, y, { lineBreak: false });
        posisi += lebar;
      }
    }
    tulis();
  }
  function isiBerkas({ jalur, isi }, y, bernomor) {
    const tanda = KOMENTAR[jalur.split(/[./]/).pop()];
    const x = bernomor ? TEPI + KODE.nomor : TEPI;
    for (const [i, mentah] of isi.split('\n').entries()) {
      const baris = mentah.replaceAll('\t', '    ').replaceAll('️', '');
      const warna = tanda && baris.trimStart().startsWith(tanda) ? REDUP : TINTA;
      for (const [k, potong] of potongBaris(baris, KOLOM).entries()) {
        y = muat(KODE.jarak, y);
        if (bernomor && !k) doc.font('kode', 6.4).fillColor('#9a9588').text(String(i + 1), TEPI, y + 0.9, { width: KODE.nomor - 9, align: 'right', lineBreak: false });
        barisKode(potong, x, y, warna);
        y += KODE.jarak;
      }
    }
    return y;
  }

  // ── Sampul ──
  const tanggal = (t) => new Date(t).toLocaleDateString('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' });
  function sampul() {
    doc.addPage();
    doc.rect(0, 0, LEBAR, TINGGI).fill('#f7f5ee');
    teks('VIVASTIC', TEPI, TEPI, { h: 'teks-tebal', u: 11, characterSpacing: 0.6 });
    if (d.sampul) doc.save().rotate(-3, { origin: [LEBAR - 200, 230] }).image(Buffer.from(d.sampul), LEBAR - 318, 112, { width: 236 }).restore();
    teks(nama, TEPI, 392, { h: 'judul', u: 58, lineGap: -6 });
    teks(judulIsi, TEPI, doc.y + 6, { h: 'judul', u: 24, warna: '#a43717' });
    if (laporan?.ringkas) teks(laporan.ringkas, TEPI, doc.y + 10, { u: 12, w: 360 });
    let y = 610;
    const rincian = [
      ['Disiapkan untuk', penerima], ['Nomor salinan', nomor],
      ['Versi kode', kode ? `${kode.versi}, ${tanggal(kode.tanggal)}` : laporan?.versi],
      jenis === 'kode' && ['Isi', `${kode.berkas.length} berkas, ${angka(kode.berkas.reduce((n, b) => n + b.baris, 0))} baris`],
      ['Dibuat', tanggal(d.dibuat)],
    ].filter((r) => r?.[1]);
    for (const [label, isi] of rincian) {
      garis(y);
      teks(label, TEPI, y + 6, { u: 9.5, warna: REDUP, w: 120 });
      teks(isi, TEPI + 130, y + 6, { u: 9.5, w: ISI - 130, height: 13, ellipsis: true });
      y += 23;
    }
    garis(y);
    teks(jenis === 'kode'
      ? 'Salinan ini untuk Anda baca sendiri. Nama dan nomornya tercetak di setiap halaman. Memakai kodenya di produk Anda membutuhkan Lisensi Komersial dari Studio Plan.'
      : 'Salinan ini untuk Anda baca sendiri. Nama dan nomornya tercetak di setiap halaman.', TEPI, y + 10, { u: 9, warna: REDUP, w: 420 });
  }

  // ── Daftar isi: tempatnya disiapkan dulu, nomor halamannya diisi di akhir ──
  const daftar = [];
  const BARIS_ISI = 23;
  const PER_HALAMAN = Math.floor((BAWAH - TEPI - 70) / BARIS_ISI);
  let awalIsi = 0;
  const siapkanIsi = (jumlah) => { awalIsi = halaman(); for (let i = 0; i < Math.ceil(jumlah / PER_HALAMAN); i += 1) doc.addPage(); };
  const catat = (judul, ket, y = 0) => {
    const tujuan = `bagian-${daftar.length}`;
    doc.addNamedDestination(tujuan, 'XYZ', null, y, null);
    doc.outline.addItem(judul);
    daftar.push({ judul, ket, tujuan, halaman: halaman() });
  };
  function isiDaftar(catatan) {
    daftar.forEach((b, i) => {
      doc.switchToPage(awalIsi + Math.floor(i / PER_HALAMAN));
      if (i % PER_HALAMAN === 0) teks('Isi', TEPI, TEPI - 6, { h: 'judul', u: 34 });
      const y = TEPI + 60 + (i % PER_HALAMAN) * BARIS_ISI;
      garis(y);
      teks(b.judul, TEPI, y + 6, { h: jenis === 'kode' ? 'kode' : 'teks', u: jenis === 'kode' ? 8.6 : 10.5, w: b.ket ? 220 : 400, height: 13, ellipsis: true });
      if (b.ket) teks(b.ket, TEPI + 228, y + 5.5, { u: 9, warna: REDUP, w: 216, height: 13, ellipsis: true });
      teks(String(b.halaman), LEBAR - TEPI - 40, y + 6, { u: 9.5, w: 40, align: 'right' });
      doc.goTo(TEPI, y, ISI, BARIS_ISI, b.tujuan);
      if (i === daftar.length - 1 && catatan) teks(catatan, TEPI, y + BARIS_ISI + 8, { u: 9, warna: REDUP, w: 400 });
    });
  }

  // Bagian pendek menyambung di halaman yang sama selama masih ada ruang untuk isinya.
  let y = TINGGI;
  const bagian = (judul, pengantar, halamanBaru = false) => {
    if (halamanBaru || y + 220 > BAWAH) { doc.addPage(); y = TEPI - 6; } else y += 34;
    catat(judul, null, y - 12);
    teks(judul, TEPI, y, { h: 'judul', u: 34 });
    if (pengantar) teks(pengantar, TEPI, doc.y + 6, { warna: REDUP, w: 400 });
    y = doc.y + 18;
  };
  /** Baris dua kolom: nama di kiri, penjelasan di kanan. */
  function duaKolom(kiri, kanan, lebarKiri = 140) {
    const w = ISI - lebarKiri - 16;
    const t = Math.max(tinggi(kiri, { h: 'teks-tebal', w: lebarKiri }), kanan.reduce((n, [isi, o]) => n + tinggi(isi, { ...o, w }) + 3, 0));
    y = muat(t + 22, y);
    garis(y);
    teks(kiri, TEPI, y + 10, { h: 'teks-tebal', w: lebarKiri });
    let yk = y + 10;
    for (const [isi, o] of kanan) { teks(isi, TEPI + lebarKiri + 16, yk, { ...o, w }); yk = doc.y + 3; }
    y += t + 22;
  }

  function susunArsitektur() {
    const l = laporan ?? {};
    const pembuka = kode?.berkas.find((b) => b.jalur === 'README.md');
    siapkanIsi([l.angka?.length, l.alur?.length, arsitektur?.length, l.butuh?.length, l.batas?.length, kode, pembuka].filter(Boolean).length);
    if (l.angka?.length) {
      bagian('Hasil uji', `Diperiksa ${tanggal(l.diukur)}.`);
      const w = (ISI - 32) / 2;
      for (let i = 0; i < l.angka.length; i += 2) {
        const pasang = l.angka.slice(i, i + 2);
        const t = 48 + Math.max(...pasang.map((a) => tinggi(a.label, { h: 'teks-tebal', w }) + tinggi(a.ket ?? '', { u: 9.5, w })));
        y = muat(t + 24, y);
        garis(y);
        pasang.forEach((a, k) => {
          const x = TEPI + k * (w + 32);
          teks(a.nilai, x, y + 14, { h: 'teks-tebal', u: 26, w, characterSpacing: -0.6 });
          teks(a.label, x, y + 48, { h: 'teks-tebal', w });
          if (a.ket) teks(a.ket, x, doc.y + 2, { u: 9.5, warna: REDUP, w });
        });
        y += t + 24;
      }
    }
    if (l.alur?.length) {
      bagian('Alur sistem', l.alurJudul && `${l.alurJudul}, dari awal sampai selesai.`);
      l.alur.forEach((s, i) => {
        const jenisnya = l.alur[i - 1]?.jenis === s.jenis ? '' : s.jenis;
        duaKolom(jenisnya, [[s.judul, { h: 'teks-tebal', u: 12 }], [s.ringkas, {}], s.detail && [s.detail, { warna: REDUP }]].filter(Boolean), 110);
      });
    }
    if (arsitektur?.length) {
      bagian('Catatan arsitektur');
      for (const a of arsitektur) duaKolom(a.heading, [[a.body, {}]]);
    }
    if (l.butuh?.length) {
      bagian('Yang perlu disiapkan');
      for (const b of l.butuh) duaKolom(b.nama, [[b.ket, {}]]);
    }
    if (l.batas?.length) {
      bagian('Batasnya saat ini');
      for (const b of l.batas) { const t = tinggi(b); y = muat(t + 22, y); garis(y); teks(b, TEPI, y + 10); y += t + 22; }
    }
    if (kode) {
      bagian('Isi repositori', `${kode.berkas.length} berkas, versi ${kode.versi}. Isi kodenya ada di PDF terpisah, mulai Master Plan.`);
      for (const b of kode.berkas) {
        y = muat(20, y);
        garis(y);
        teks(b.jalur, TEPI, y + 5.5, { h: 'kode', u: 8, w: 210, height: 12, ellipsis: true });
        teks(l.berkas?.[b.jalur] ?? '', TEPI + 216, y + 4.5, { u: 9, warna: REDUP, w: 204, height: 13, ellipsis: true });
        teks(`${angka(b.baris)} baris`, LEBAR - TEPI - 64, y + 4.5, { u: 9, warna: REDUP, w: 64, align: 'right' });
        y += 20;
      }
    }
    if (pembuka) {
      bagian('README', 'Pengantar proyek seperti tertulis di repositorinya.', true);
      isiBerkas(pembuka, y, false);
    }
    isiDaftar();
  }

  function susunKode() {
    siapkanIsi(kode.berkas.length);
    for (const b of kode.berkas) {
      doc.addPage();
      catat(b.jalur, laporan?.berkas?.[b.jalur]);
      teks(b.jalur, TEPI, TEPI - 8, { h: 'teks-tebal', u: 13, w: 400 });
      teks(`${angka(b.baris)} baris`, LEBAR - TEPI - 80, TEPI - 5, { u: 9, warna: REDUP, w: 80, align: 'right' });
      garis(TEPI + 14, TINTA);
      isiBerkas(b, TEPI + 24, true);
    }
    isiDaftar('Baris yang terlalu panjang dilanjutkan di bawahnya tanpa nomor. Berkas kosong tidak ikut dicetak.');
  }

  sampul();
  if (jenis === 'kode') susunKode(); else susunArsitektur();

  // ── Penanda penerima di setiap halaman setelah sampul ──
  const total = halaman();
  for (let i = 1; i < total; i += 1) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0; // tanpa ini, teks di kaki halaman membuka halaman baru
    doc.save().rotate(-34, { origin: [LEBAR / 2, TINGGI / 2] }).fillOpacity(0.055);
    teks(penerima, 0, TINGGI / 2 - 16, { h: 'teks-tebal', u: Math.min(34, 900 / penerima.length), w: LEBAR, align: 'center', height: 40, ellipsis: true });
    doc.restore();
    teks(`Salinan ${nomor} untuk ${penerima}`, TEPI, TINGGI - 42, { u: 8, warna: REDUP, w: 390, height: 11, ellipsis: true });
    teks(`Halaman ${i + 1} dari ${total}`, LEBAR - TEPI - 90, TINGGI - 42, { u: 8, warna: REDUP, w: 90, align: 'right' });
  }
  doc.end();
  return selesai;
}
