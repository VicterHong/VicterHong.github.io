/**
 * Tes: token masuk akun tidak boleh tampil sebagai token akses.
 *
 * Setiap akun punya token internal untuk sesinya. Dulu halaman profil
 * menampilkan metadata token itu, dan pengguna mengira itu token miliknya untuk
 * API. Sejak Desember 2026 pengaturan akun punya tab Token akses atas permintaan
 * pemilik. Isinya hanya token buatan pengguna, dari /api/klien/token.
 *
 * Penyaringan di server diuji di `akun-lengkap.test.mjs`.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const baca = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

const keamananHtml = baca('../../keamanan.html');
const keamananJs = baca('../../assets/js/keamanan.js');
const klienHtml = baca('../../klien.html');
const klienJs = baca('../../assets/js/klien.js');

test('pengaturan mengambil daftar token dari endpoint yang menyaring token masuk', () => {
  assert.match(keamananHtml, /id="panelToken"/);
  assert.match(keamananJs, /ambil\('\/api\/klien\/token'\)/);
  assert.doesNotMatch(keamananJs, /\/api\/auth\/token-saya/);
});

test('endpoint token-saya tetap terdaftar di backend (untuk admin & integrasi)', () => {
  const authRoutes = baca('../src/auth-routes.mjs');
  assert.match(
    authRoutes,
    /pattern: '\/api\/auth\/token-saya'/,
    'endpoint tetap harus ada — yang dihapus hanya permukaan UI-nya',
  );
});

// ══ HALAMAN /klien (Proyek Saya) ═════════════════════════════════════════════

test('halaman /klien tidak punya tab atau panel Token akses', () => {
  assert.doesNotMatch(klienHtml, /id="tabToken"/, 'tab Token akses harus dihapus');
  assert.doesNotMatch(klienHtml, /id="panelToken"/, 'panel Token akses harus dihapus');
});

test('halaman /klien tidak memuat wadah token', () => {
  for (const id of ['klienTokenDaftar', 'klienTokenKosong', 'klienTokenSisa', 'klienBuatToken', 'klienTokenBaru']) {
    assert.doesNotMatch(klienHtml, new RegExp(`id="${id}"`), `wadah #${id} tidak boleh ada`);
  }
});

test('skrip /klien tidak memanggil endpoint token', () => {
  const tanpaKomentar = klienJs
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

  assert.doesNotMatch(tanpaKomentar, /\/api\/klien\/token/, 'tidak boleh memanggil API token');
  assert.doesNotMatch(tanpaKomentar, /muatToken|pasangBuatToken|renderToken/, 'fungsi token harus dihapus');
});

test('halaman /klien tetap menampilkan daftar proyek', () => {
  // Kontrol negatif: penghapusan token tidak boleh ikut menghapus proyek.
  assert.match(klienHtml, /id="panelProyek"/);
  assert.match(klienHtml, /id="klienDaftar"/);
  assert.match(klienJs, /\/api\/klien\/proyek/);
});

test('tidak ada referensi ARIA yang menggantung setelah tab dihapus', () => {
  // aria-labelledby/aria-controls yang menunjuk id tak ada membingungkan
  // pembaca layar: ia mengumumkan label yang tidak pernah ditemukan.
  for (const [nama, isi] of [['keamanan.html', keamananHtml], ['klien.html', klienHtml]]) {
    for (const m of isi.matchAll(/aria-(?:labelledby|controls)="([^"]+)"/g)) {
      for (const id of m[1].split(/\s+/).filter(Boolean)) {
        assert.match(isi, new RegExp(`id="${id}"`), `${nama}: aria menunjuk #${id} yang tidak ada`);
      }
    }
  }
});
