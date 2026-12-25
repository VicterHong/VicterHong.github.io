/** Pembuka studi kasus, indeks layanan, nomor proses, panel Studio Plan, status rilis, dan nama di kaki halaman. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { services } from '../../assets/js/data/projects.js';

const baca = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const beranda = baca('home.html');

test('setiap studi kasus dibuka render yang ada dan satu kalimat pendek', () => {
  const kartu = beranda.match(/<article class="[^"]*project-entry[\s\S]*?<\/article>/g);
  const kalimat = kartu.map((k) => {
    const pembuka = k.match(/^<article[^>]*>\s*<header class="case-hero">([\s\S]*?)<\/header>/)[1];
    readFileSync(new URL(`../../${pembuka.match(/src="\/?([^"]+)"/)[1]}`, import.meta.url));
    return pembuka.match(/class="case-line">([^<]+)</)[1];
  });
  assert.equal(new Set(kalimat).size, 4);
  for (const k of kalimat) assert.ok(k.length <= 30, k);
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

test('nama besar di kaki halaman hanya garis luar dan menuju beranda', () => {
  const skrip = baca('assets/js/footer.js');
  assert.match(skrip, /penutup\.href = '\/home'/);
  assert.match(skrip, /querySelector\('\.footer-nama'\)\.before\(signature\)/, 'piringan di beranda tetap ada');
  const gaya = baca('assets/css/main.css').match(/\n\.footer-nama \{[^}]*\}/)[0];
  assert.match(gaya, /color: transparent;[\s\S]*-webkit-text-stroke: 1px/);
});
