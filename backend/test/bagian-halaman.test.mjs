/** Pembuka studi kasus, indeks layanan, nomor proses, panel Studio Plan, dan status rilis. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { services } from '../../assets/js/data/projects.js';

globalThis.matchMedia ??= () => ({ matches: false });
const { editions } = await import('../../assets/js/editions.js');

const baca = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const beranda = baca('home.html');

test('setiap proyek dibuka satu foto dengan nama dan satu fakta, sama dengan katalognya', () => {
  const kartu = beranda.match(/<article class="[^"]*project-entry[\s\S]*?<\/article>/g);
  const kalimat = kartu.map((k, i) => {
    const { title, fakta } = editions[i];
    const pembuka = k.match(/^<article[^>]*>\s*<header class="case-hero">([\s\S]*?)<\/header>/)[1];
    for (const [, berkas] of pembuka.matchAll(/(?:src|srcset)="\/?([^"]+)"/g)) readFileSync(new URL(`../../${berkas}`, import.meta.url));
    assert.match(pembuka, new RegExp(`class="foto-nama">${title}<`));
    assert.match(pembuka, new RegExp(`class="foto-fakta">${fakta}<`));
    assert.ok(fakta.length <= 22, fakta);
    const teks = pembuka.match(/<figure[\s\S]*<\/figure>/)[0].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    assert.equal(teks, `${title} ${fakta}`, 'tidak ada teks lain di atas foto');
    const [, nama, baris] = pembuka.match(/class="case-line"[^>]*><small aria-hidden="true">([^<]+)<\/small>([^<]+)</);
    assert.equal(nama, title, 'nama proyek sudah terbaca sebelum fotonya penuh');
    return baris;
  });
  assert.equal(new Set(kalimat).size, 4);
  for (const k of kalimat) assert.ok(k.length <= 30, k);
});

test('foto proyek tidak digelapkan supaya teksnya terbaca', () => {
  const foto = baca('assets/css/posters.css').match(/^.*(?:foto-|case-(?:stage|hero)).*$/gm).join('\n');
  assert.doesNotMatch(baca('assets/css/foto-proyek.css') + foto, /gradient|brightness|mix-blend/);
});

test('indeks layanan punya ikon sendiri tanpa kotak, dan menuju baris gambarnya', () => {
  const ikon = baca('assets/js/ikon-layanan.js');
  for (const s of services) {
    assert.match(ikon, new RegExp(`\\b${s.icon}: 'M`), s.icon);
    assert.ok(s.singkat.length <= 34, s.singkat);
  }
  assert.match(baca('assets/js/app.js'), /const id = 'layanan-' \+ service\.gambar/);
  const gaya = baca('assets/css/cinematic.css').match(/\.service-index[^{]*\{[^}]*\}/g).join('');
  assert.doesNotMatch(gaya, /background|border|box-shadow/);
});

test('nomor proses sama dengan urutan langkahnya', () => {
  const langkah = beranda.match(/<ol class="work-grid">[\s\S]*?<\/ol>/)[0];
  const nomor = [...langkah.matchAll(/<li [^>]*><span class="work-no" aria-hidden="true">(\d+)<\/span><h3>/g)].map((m) => m[1]);
  assert.deepEqual(nomor, ['01', '02', '03', '04', '05']);
});

test('panel Studio Plan memakai daftar manfaat yang sama, tanpa harga dan nomor kontak', () => {
  const panel = baca('studio-plan.html').match(/<section class="sp-nilai"[\s\S]*?<\/section>/)[0];
  assert.match(panel, /Yang Anda dapat/);
  assert.doesNotMatch(panel, /Rp\s?\d|wa\.me|\d{6,}|✓|✔/);
  assert.match(baca('assets/js/studio-plan.js'), /spNilaiDaftar'\)\.append\(\.\.\.MANFAAT\.slice\(0, 5\)/);
});

test('status rilis di changelog dihitung dari catatannya', () => {
  const rilis = JSON.parse(baca('docs/rilis.json')).toSorted((a, b) => b.tanggal.localeCompare(a.tanggal));
  const perBulan = Object.groupBy(rilis, (r) => r.tanggal.slice(0, 7));
  const jumlah = Object.values(perBulan).map((isi) => isi.reduce((n, r) => n + r.catatan.length, 0));
  const kini = perBulan[rilis[0].tanggal.slice(0, 7)].reduce((n, r) => n + r.catatan.length, 0);
  const persen = Math.min(100, Math.round(kini / (jumlah.reduce((a, b) => a + b) / jumlah.length) * 100));
  const status = baca('changelog.html').match(/<!-- status:start -->([\s\S]*?)<!-- status:end -->/)[1];
  assert.ok(status.includes(`aria-valuenow="${persen}"`) && status.includes(`width:${persen}%`));
  assert.ok(status.includes(`datetime="${rilis[0].tanggal}"`));
});
