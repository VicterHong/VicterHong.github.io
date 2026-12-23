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

test('Keluar mengakhiri sesi di server, bukan hanya pindah halaman', () => {
  assert.match(html, /<button[^>]*id="kamKeluar"/);
  assert.doesNotMatch(html, /sign-in\?keluar=1/);
  assert.match(js, /#kamKeluar'\)\?\.addEventListener\('click', keluar\)/);
  assert.match(js, /fetch\('\/api\/token\/logout'/);
});

test('setiap paket punya sampul kecil dan nama', () => {
  for (const paket of ['gratis', 'standar', 'profesional', 'enterprise']) {
    assert.ok(existsSync(new URL(`../../assets/img/edition-${paket}-small.webp`, import.meta.url)), paket);
    assert.match(js, new RegExp(`${paket}: '\\w+ Plan'`));
  }
});
