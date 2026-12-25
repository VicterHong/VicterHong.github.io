import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const baca = (berkas) => readFileSync(join(root, berkas), 'utf8');
const katalog = baca('assets/js/editions.js');
const daftar = [...katalog.matchAll(/kerja: \[([^\]]+)\]/g)].map(([, isi]) => [...isi.matchAll(/'([^']+)'/g)].map(([, kata]) => kata));

test('setiap proyek menyebut pekerjaannya untuk judul beranda', () => {
  assert.equal(daftar.length, katalog.match(/\{ id: '/g).length);
  const semua = daftar.flat();
  assert.equal(new Set(semua).size, semua.length, 'katanya tidak boleh berulang');
  for (const kata of semua) {
    assert.ok(kata.length <= 20, `${kata} tidak muat satu baris di ponsel`);
    assert.match(kata, /^me[a-z]+ [a-z ]+$/, `${kata} harus diawali kata kerja`);
  }
});

test('judul beranda utuh tanpa skrip dan punya satu nama untuk pembaca layar', () => {
  const [, nama, tetap, ganti] = baca('home.html').match(/<h1 class="desk-judul" id="hero-title" aria-label="([^"]+)">([^<]+)<span class="kata-ganti">([^<]+)<\/span><\/h1>/);
  assert.equal(tetap.trim(), 'Biar sistem yang');
  assert.ok(nama.startsWith(tetap));
  assert.equal(ganti, daftar[0][0], 'kata di HTML harus sama dengan kata pertama di katalog');
});

test('kata yang bergerak bisa dijeda dan berhenti saat gerak dikurangi', () => {
  assert.match(baca('home.html'), /<button class="computer-jeda" type="button" hidden>Jeda gerak<\/button>/);
  const js = baca('assets/js/kata-pembuka.js');
  assert.match(js, /const boleh = \(\) => terlihat && !dijeda && !document\.hidden && canAnimate\(\);/);
  assert.match(js, /reduced\.addEventListener\('change'/);
});
