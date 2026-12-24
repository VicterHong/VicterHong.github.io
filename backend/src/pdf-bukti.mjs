/** Bukti pembayaran satu halaman untuk satu pesanan. Hak aksesnya diperiksa di bukti-bayar.mjs. */
import { join } from 'node:path';
import PDFDocument from 'pdfkit';

const huruf = (nama) => join(import.meta.dirname, '../fonts', `${nama}.ttf`);
const TINTA = '#211f1a';
const REDUP = '#6b675e';
const GARIS = '#d5d1c4';
const [LEBAR, TEPI] = [595.28, 54];
const ISI = LEBAR - 2 * TEPI;
const LAMBANG = 'M14 34.7L36.4 34.7L43.9 47.6L20.9 46.1zM25 51.9L46.7 51.9L52.9 61.6L42.8 81.6zM46.7 87.6L56.5 67.7L60.7 74.5L71.3 57.6L78.6 80L63.6 105.3L57.7 105.3zM75.7 50.4L82 39.7L114 22.7L83 73.7z';
const rupiah = (n) => `${n < 0 ? 'Dikurangi ' : ''}Rp${Math.abs(n).toLocaleString('id-ID')}`;
const tanggal = (ms) => new Date(ms).toLocaleDateString('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' });

/**
 * @param {object} d
 * @param {{nama: string, harga: number}[]} d.item
 * @param {string[]} d.pembeli  baris yang tidak kosong saja
 * @returns {Promise<Buffer>}
 */
export function susunBukti(d) {
  const doc = new PDFDocument({
    size: 'A4', margin: TEPI, pdfVersion: '1.7', lang: 'id', displayTitle: true, font: huruf('teks'),
    info: { Title: `Bukti pembayaran ${d.nomor}`, Author: 'VIVASTIC', Producer: 'VIVASTIC', Creator: 'VIVASTIC' },
  });
  for (const h of ['judul', 'teks', 'teks-tebal']) doc.registerFont(h, huruf(h));
  const selesai = new Promise((resolve, reject) => {
    const potongan = [];
    doc.on('data', (p) => potongan.push(p)).on('end', () => resolve(Buffer.concat(potongan))).on('error', reject);
  });
  const teks = (isi, x, y, { h = 'teks', u = 10.5, w = ISI, warna = TINTA, ...lain } = {}) => doc.font(h, u).fillColor(warna).text(isi, x, y, { width: w, lineGap: u * 0.28, ...lain });
  const garis = (y, warna = GARIS) => doc.moveTo(TEPI, y).lineTo(LEBAR - TEPI, y).lineWidth(0.6).strokeColor(warna).stroke();

  doc.roundedRect(TEPI, TEPI, 30, 30, 7).fill('#0e1116');
  doc.save().translate(TEPI + 4.9, TEPI + 4.6).scale(0.158).path(LAMBANG).fill('#f8bb27').restore();
  teks('VIVASTIC', TEPI + 40, TEPI + 8, { h: 'teks-tebal', u: 12, characterSpacing: 0.4 });
  teks('Kael Anderson\nvivastic.id@gmail.com', LEBAR - TEPI - 220, TEPI + 1, { u: 9.5, w: 220, align: 'right', warna: REDUP });

  teks('Bukti pembayaran', TEPI, 128, { h: 'judul', u: 44 });
  teks(d.dikembalikan ? 'Dana untuk pesanan ini sudah dikembalikan.' : `Lunas pada ${tanggal(d.dibayar)}.`, TEPI, doc.y + 4, { u: 12, warna: d.dikembalikan ? '#a43717' : REDUP });

  let y = 232;
  const kolom = (label, isi, x) => {
    teks(label, x, y, { u: 9.5, warna: REDUP, w: 220 });
    teks(isi, x, y + 16, { w: 220 });
    return doc.y;
  };
  y = Math.max(kolom('Dibayar oleh', d.pembeli.join('\n'), TEPI), kolom('Nomor pesanan', d.nomor, TEPI + 260)) + 28;

  const baris = (kiri, kanan, tebal = false) => {
    garis(y, tebal ? TINTA : GARIS);
    const gaya = { h: tebal ? 'teks-tebal' : 'teks', u: tebal ? 13 : 10.5 };
    teks(kanan, LEBAR - TEPI - 150, y + 11, { ...gaya, w: 150, align: 'right' });
    teks(kiri, TEPI, y + 11, { ...gaya, w: ISI - 170 });
    y = doc.y + 11;
  };
  for (const i of d.item) baris(i.nama, rupiah(i.harga));
  baris('Total dibayar', rupiah(d.total), true);
  garis(y);

  const rincian = [
    ['Masa aktif', d.mulai && d.sampai && `${tanggal(d.mulai)} sampai ${tanggal(d.sampai)}`],
    ['Cara bayar', d.cara], ['Dana dikembalikan', d.dikembalikan && 'Ya, sesuai metode pembayaran Anda'],
  ].filter((r) => r[1]);
  y += 24;
  for (const [label, isi] of rincian) {
    teks(label, TEPI, y, { u: 9.5, warna: REDUP, w: 120 });
    teks(isi, TEPI + 130, y, { u: 9.5, w: ISI - 130 });
    y = doc.y + 7;
  }
  teks('Dokumen ini adalah bukti pembayaran, bukan faktur pajak. Paket dibayar di muka dan tidak diperpanjang otomatis.', TEPI, Math.max(y + 22, 742), { u: 9, warna: REDUP, w: 400 });
  doc.end();
  return selesai;
}
