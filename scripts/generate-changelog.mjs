#!/usr/bin/env node
// Public notes describe shipped changes. An internal commit or a shallow clone
// must never add a release, erase the archive, or expose infrastructure logs.
import { readFileSync, writeFileSync } from 'node:fs';
import { HARI, kunciBulan, lembar, namaBulan, pasaran, tanggalPanjang } from '../assets/js/kalender.js';

const root = new URL('../', import.meta.url);
const read = name => readFileSync(new URL(name, root), 'utf8');
const write = (name, text) => writeFileSync(new URL(name, root), text);
const esc = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const JENIS = new Map([['baru', 'Baru'], ['perbaikan', 'Perbaikan'], ['performa', 'Performa'], ['keamanan', 'Keamanan']]);
const TOPIK = ['Proyek', 'Akun', 'Pembayaran', 'Panduan'];
const TUJUAN = /^\/[a-z][a-z0-9/-]*(?:\.xml)?(?:#[\w-]+)?$/;

const dates = new Set();
const sumber = JSON.parse(read('docs/rilis.json'));
const rilis = sumber.map(({ tanggal, judul, ringkasan, catatan }) => {
  if (!/^\d{4}-\d\d-\d\d$/.test(tanggal) || new Date(tanggal).toISOString().slice(0, 10) !== tanggal ||
      dates.has(tanggal) || !judul || !ringkasan || !catatan?.length) {
    throw Error('Periksa tanggal dan isi rilis: ' + tanggal);
  }
  dates.add(tanggal);
  for (const { jenis, topik, teks, aksi, href } of catatan) {
    if (!JENIS.has(jenis) || !TOPIK.includes(topik) || !teks?.trim()) throw Error('Jenis atau topik tidak dikenal: ' + tanggal + ' ' + teks);
    if (Boolean(aksi) !== Boolean(href) || (href && !TUJUAN.test(href))) throw Error('Tujuan tidak valid: ' + tanggal + ' ' + href);
  }
  const kategori = [...JENIS].map(([kunci, label]) => ({
    kunci, label, item: catatan.filter(c => c.jenis === kunci).map(({ topik, teks, aksi, href }) => ({ topik, teks, ...(href && { aksi, href }) })),
  })).filter(group => group.item.length);
  return { tanggal, judul, ringkasan, jumlah: catatan.length, kategori };
}).sort((a, b) => b.tanggal.localeCompare(a.tanggal));
if (!rilis.length) throw Error('Catatan rilis kosong');

const json = {
  hariPertama: rilis.at(-1).tanggal, hariTerakhir: rilis[0].tanggal,
  totalDicatat: rilis.reduce((n, r) => n + r.jumlah, 0), rilis,
};
const markdown = ['# Catatan rilis VIVASTIC', '',
  'Perubahan yang sudah dapat digunakan. Untuk detail teknis, lihat riwayat Git.', '',
  '[Panduan](https://portfolio-victer.pages.dev/docs) | [RSS](https://portfolio-victer.pages.dev/feed.xml)', ''];
const articles = rilis.map(({ tanggal, judul, ringkasan, jumlah, kategori }) => {
  markdown.push(`## ${tanggalPanjang(tanggal)}: ${judul}`, '', ringkasan, '');
  const groups = kategori.map(({ kunci, label, item }) => {
    const lines = item.map(({ topik, teks, aksi, href }) => {
      markdown.push(`- **${label}, ${topik}.** ${teks}${href ? ` [${aksi}](https://portfolio-victer.pages.dev${href})` : ''}`);
      return `<li data-topik="${topik.toLowerCase()}">${esc(teks)}${href ? ` <a href="${href}">${esc(aksi)}</a>` : ''}</li>`;
    });
    return `<div class="entry-group" data-jenis="${kunci}"><h3>${label}</h3><ul>${lines.join('\n')}</ul></div>`;
  });
  markdown.push('');
  const hari = HARI[new Date(tanggal).getUTCDay()] + ' ' + pasaran(tanggal);
  return `<article class="entry" id="tgl-${tanggal}" data-jumlah="${jumlah}" tabindex="-1" aria-labelledby="judul-${tanggal}">
    <p class="entry-date"><a href="#tgl-${tanggal}">${hari}, <time datetime="${tanggal}">${tanggalPanjang(tanggal)}</time></a> <span></span></p>
    <h2 id="judul-${tanggal}">${esc(judul)}</h2>
    <p class="entry-intro">${esc(ringkasan)}</p>
    ${groups.join('\n')}
  </article>`;
});

// Daftar tanggal, dikelompokkan per bulan.
const perBulan = Map.groupBy(rilis, r => kunciBulan(r.tanggal));
const daftar = [...perBulan].map(([kunci, isi]) => `<div><p>${namaBulan(kunci)} ${kunci.slice(0, 4)}</p><ul>${isi.map(r =>
  `<li><a href="#tgl-${r.tanggal}"><b>${+r.tanggal.slice(8)}</b> <span>${esc(r.judul)}</span></a></li>`).join('')}</ul></div>`).join('\n');
const terbaru = kunciBulan(rilis[0].tanggal);

// Status di atas daftar: rilis terakhir, lalu ramainya bulan itu dibanding rata-rata semua bulan.
// Bulannya mengikuti rilis terakhir, bukan jam mesin, supaya hasil build selalu sama.
const catatanPerBulan = [...perBulan.values()].map(isi => isi.reduce((n, r) => n + r.jumlah, 0));
const bulanIni = perBulan.get(terbaru).reduce((n, r) => n + r.jumlah, 0);
const rataRata = json.totalDicatat / catatanPerBulan.length;
const persen = Math.min(100, Math.max(0, Math.round(bulanIni / rataRata * 100)));
const jenisTerbaru = JENIS.get(sumber.find(r => r.tanggal === rilis[0].tanggal).catatan[0].jenis);
const uraian = `${bulanIni} catatan di ${namaBulan(terbaru)}, rata-rata ${Math.round(rataRata)} per bulan`;
const status = `<p><strong>${jenisTerbaru}</strong> <a href="#tgl-${rilis[0].tanggal}"><time datetime="${rilis[0].tanggal}">${tanggalPanjang(rilis[0].tanggal)}</time></a> <span>${uraian}</span></p>
    <div class="status-garis" role="meter" aria-label="Catatan bulan ini dibanding rata-rata" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${persen}" aria-valuetext="${uraian}"><i style="width:${persen}%"></i></div>`;

const bagian = {
  status,
  rilis: articles.join('\n  '),
  kalender: lembar(terbaru, new Map(rilis.map(r => [r.tanggal, r]))),
  tanggal: daftar,
};
const page = read('changelog.html');
let html = page;
for (const [nama, isi] of Object.entries(bagian)) {
  const marker = new RegExp(`<!-- ${nama}:start -->[\\s\\S]*?<!-- ${nama}:end -->`);
  if (!marker.test(html)) throw Error('Blok ' + nama + ' tidak ditemukan di changelog.html');
  html = html.replace(marker, () => `<!-- ${nama}:start -->\n  ${isi}\n  <!-- ${nama}:end -->`);
}
if (html !== page) write('changelog.html', html);
write('changelog.json', JSON.stringify(json, null, 2) + '\n');
write('CHANGELOG.md', markdown.join('\n'));
console.log(`Catatan rilis: ${rilis.length} tanggal, ${json.totalDicatat} catatan`);
