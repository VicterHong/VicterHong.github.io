/**
 * Menu akun merujuk nama di berkas lain: panel pengaturan, nama paket, ikon dan
 * berkas gayanya. Tes ini menangkap rujukan yang putus.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const baca = (berkas) => readFileSync(ROOT + berkas, 'utf8');
const menu = baca('assets/js/nav-akun.js');
const gaya = baca('assets/css/menu-akun.css');

test('setiap baris menu menuju halaman dan panel yang ada', () => {
  const tujuan = [...menu.matchAll(/href: '(\/[\w-]+)(?:#([\w-]+))?'/g)];
  assert.equal(tujuan.length, 7);
  for (const [, halaman, panel] of tujuan) {
    assert.ok(existsSync(`${ROOT}${halaman.slice(1)}.html`), `${halaman} tidak ada`);
    if (panel) assert.match(baca(`${halaman.slice(1)}.html`), new RegExp(`id="${panel}"`), panel);
  }
});

test('setiap ikon punya barisnya sendiri di gambar', () => {
  const dipakai = [...menu.matchAll(/ikon: '(\w+)'/g)].map((m) => m[1]).concat('keluar');
  const baris = dipakai.map((nama) => gaya.match(new RegExp(`data-ikon="${nama}"\\] \\{ --urut: (\\d)`))?.[1]);
  assert.deepEqual(baris, ['0', '1', '2', '3', '4', '5', '6', '7']);
  assert.ok(existsSync(`${ROOT}assets/img/ikon-akun.webp`));
});

test('nama paket sama dengan di halaman pengaturan', () => {
  const daftar = (teks) => teks.match(/const NAMA_PAKET = \{([^}]+)\}/)[1].replace(/\s+/g, ' ').trim();
  assert.equal(daftar(menu), daftar(baca('assets/js/keamanan.js')));
});

test('gaya menu hanya dimuat setelah masuk', () => {
  assert.match(menu, /'\/assets\/css\/menu-akun\.css'/);
  const halaman = readdirSync(ROOT).filter((f) => f.endsWith('.html') && baca(f).includes('js/nav-akun.js'));
  assert.ok(halaman.length >= 10);
  // Warna menu diambil dari atelier.css, jadi halamannya wajib memuat berkas itu.
  for (const f of halaman) {
    assert.match(baca(f), /css\/atelier\.css/, f);
    assert.doesNotMatch(baca(f), /menu-akun\.css/, f);
  }
});
