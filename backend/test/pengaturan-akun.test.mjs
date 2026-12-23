/** Halaman pengaturan akun: markup dan skripnya harus tetap cocok. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const baca = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const html = baca('keamanan.html');
const js = baca('assets/js/keamanan.js');

test('setiap elemen yang dipakai skrip ada di halaman', () => {
  const ada = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  const dipakai = new Set([...js.matchAll(/'#([A-Za-z][\w-]*)/g)].map((m) => m[1]));
  assert.deepEqual([...dipakai].filter((id) => !ada.has(id)), []);
});

test('Keluar ada di menu akun dan mengakhiri sesi di server', () => {
  assert.match(html, /src="\/assets\/js\/nav-akun\.js"/);
  assert.match(html, /class="nav-signin"/);
  assert.doesNotMatch(html, /sign-in\?keluar=1/);
  assert.match(baca('assets/js/nav-akun.js'), /fetch\('\/api\/token\/logout'/);
});

test('tema dipasang sebelum gaya, supaya tidak sempat salah warna', () => {
  for (const f of ['keamanan.html', 'komunitas.html']) {
    const isi = baca(f);
    assert.ok(isi.indexOf('/assets/js/tema.js') < isi.indexOf('rel="stylesheet"'), f);
    assert.doesNotMatch(isi, /tema\.js"[^>]*(defer|async|module)/, f);
  }
});

test('setiap panel yang diunduh menunjukkan kerangka, isi atau pesan gagal', () => {
  const wadah = [...js.matchAll(/daftarPemuat\('(\w+)', \w+, '#(\w+)'\)/g), ...js.matchAll(/\}, '#(\w+)'\);/g)];
  assert.ok(wadah.length >= 6, `hanya ${wadah.length} pemuat yang punya wadah`);
});

test('setiap paket punya sampul kecil dan nama', () => {
  for (const paket of ['gratis', 'standar', 'profesional', 'enterprise']) {
    assert.ok(existsSync(new URL(`../../assets/img/edition-${paket}-small.webp`, import.meta.url)), paket);
    assert.match(js, new RegExp(`${paket}: '\\w+ Plan'`));
  }
});
