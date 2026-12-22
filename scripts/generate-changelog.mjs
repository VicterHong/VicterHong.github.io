#!/usr/bin/env node
// Public notes describe shipped changes. An internal commit or a shallow clone
// must never add a release, erase the archive, or expose infrastructure logs.
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = name => readFileSync(new URL(name, root), 'utf8');
const write = (name, text) => {
  const file = new URL(name, root);
  writeFileSync(file, text);
};
const format = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' });
const esc = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const topics = new Map([['Proyek', 'proyek'], ['Akun', 'akun'], ['Pembayaran', 'pembayaran'], ['Panduan', 'panduan']]);
const dates = new Set();
const rilis = JSON.parse(read('docs/rilis.json')).map(({ tanggal, judul, judulTopik = {}, ringkasan, catatan }) => {
  if (!/^\d{4}-\d\d-\d\d$/.test(tanggal) || new Date(tanggal).toISOString().slice(0, 10) !== tanggal ||
      dates.has(tanggal) || !judul || !ringkasan || !catatan?.length) {
    throw Error('Periksa tanggal dan isi rilis: ' + tanggal);
  }
  dates.add(tanggal);
  const groups = new Map();
  for (const [label, teks, aksi, href] of catatan) {
    if (!topics.has(label) || !teks || !aksi || !/^\/[a-z][a-z0-9/-]*(?:\.xml)?(?:#[\w-]+)?$/.test(href)) {
      throw Error('Catatan atau tujuan tidak valid: ' + tanggal + ' ' + href);
    }
    if (!groups.has(label)) groups.set(label, { kunci: topics.get(label), label, item: [] });
    groups.get(label).item.push({ teks, aksi, href });
  }
  for (const [topic, title] of Object.entries(judulTopik)) {
    if (!groups.has(topic) || typeof title !== 'string' || !title.trim()) {
      throw Error('Periksa judul topik: ' + tanggal + ' ' + topic);
    }
    groups.get(topic).judul = title.trim();
  }
  return { tanggal, judul, ringkasan, jumlah: catatan.length, kategori: [...groups.values()] };
}).sort((a, b) => b.tanggal.localeCompare(a.tanggal));
if (!rilis.length) throw Error('Catatan rilis kosong');

const json = {
  hariPertama: rilis.at(-1).tanggal, hariTerakhir: rilis[0].tanggal,
  totalDicatat: rilis.reduce((n, r) => n + r.jumlah, 0), rilis,
};
const markdown = ['# Catatan rilis VIVASTIC', '',
  'Perubahan yang sudah dapat digunakan. Untuk detail teknis, lihat riwayat Git.', '',
  '[Panduan](https://portfolio-victer.pages.dev/docs) | [RSS](https://portfolio-victer.pages.dev/feed.xml)', ''];
const articles = rilis.map(({ tanggal, judul, ringkasan, kategori }, index) => {
  const date = format.format(new Date(tanggal));
  markdown.push(`## ${date}: ${judul}`, '', ringkasan, '');
  const notes = kategori.map(({ kunci, item, label, judul: topicTitle }) => {
    const lines = item.map(({ teks, aksi, href }) => {
      markdown.push(`- **${label}.** ${teks} [${aksi}](https://portfolio-victer.pages.dev${href})`);
      return `<p>${esc(teks)} <a href="${href}">${esc(aksi)}</a></p>`;
    });
    const title = topicTitle ? ` data-title="${esc(topicTitle)}"` : '';
    return `<div class="entry-note" data-topic="${kunci}"${title}><h3>${label}</h3><div>${lines.join('\n')}</div></div>`;
  });
  markdown.push('');
  return `<article class="entry" id="tgl-${tanggal}" tabindex="-1" aria-labelledby="judul-${tanggal}">
    <a class="entry-date" href="#tgl-${tanggal}"><time datetime="${tanggal}">${date}</time></a>
    <div class="entry-body">
      <h2 id="judul-${tanggal}">${esc(judul)}</h2>
      <p class="entry-intro">${esc(ringkasan)}</p>
      <details${index === 0 ? ' open' : ''}>
        <summary><span>Baca catatan</span><span>Tutup catatan</span></summary>
        <div class="entry-notes">${notes.join('\n')}</div>
      </details>
    </div>
  </article>`;
});
const page = read('changelog.html');
const marker = /<!-- rilis:start -->[\s\S]*?<!-- rilis:end -->/;
if (!marker.test(page)) throw Error('Blok catatan rilis tidak ditemukan');
const html = page.replace(marker, () => `<!-- rilis:start -->\n  ${articles.join('\n  ')}\n  <!-- rilis:end -->`);
if (html !== page) write('changelog.html', html);
write('changelog.json', JSON.stringify(json, null, 2) + '\n');
write('CHANGELOG.md', markdown.join('\n'));
console.log(`Catatan rilis: ${rilis.length} tanggal, ${json.totalDicatat} catatan`);
