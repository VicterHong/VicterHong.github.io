/** Demo stok berjalan sepenuhnya di peramban dan hitungannya benar. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catat, menipis, ringkas } from '../../assets/js/demo-stok.js';

const src = readFileSync(new URL('../../assets/js/demo-stok.js', import.meta.url), 'utf8');
const contoh = () => [
  { kode: 'A-1', nama: 'Baut', kategori: 'Baut', stok: 10, min: 4, harga: 1000, satuan: 'pcs' },
  { kode: 'A-2', nama: 'Mur', kategori: 'Baut', stok: 4, min: 4, harga: 500, satuan: 'pcs' },
];
const masukan = (ubah) => ({ kode: 'A-1', jenis: 'keluar', jumlah: 3, tanggal: '2026-12-23', ...ubah });

test('demo tidak pernah menyentuh server', () => {
  assert.doesNotMatch(src, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|^import/m);
});

test('barang di batas minimum dihitung menipis, sama seperti API', () => {
  assert.deepEqual(contoh().map(menipis), [false, true]);
  assert.deepEqual(ringkas(contoh()), { jenis: 2, nilai: 12000, menipis: 1 });
});

test('mencatat keluar dan masuk mengubah stok dan riwayat', () => {
  const barang = contoh(), gerak = [];
  assert.equal(catat(barang, gerak, masukan({ catatan: ' Servis ' })), '');
  assert.equal(barang[0].stok, 7);
  assert.deepEqual(gerak[0], { kode: 'A-1', jenis: 'keluar', jumlah: 3, catatan: 'Servis', oleh: 'Anda', tanggal: '2026-12-23' });
  assert.equal(catat(barang, gerak, masukan({ jenis: 'masuk', jumlah: 5 })), '');
  assert.equal(barang[0].stok, 12);
  assert.equal(gerak.length, 2);
});

test('stok tidak bisa minus dan jumlah aneh ditolak tanpa mengubah apa pun', () => {
  const barang = contoh(), gerak = [];
  assert.match(catat(barang, gerak, masukan({ jumlah: 11 })), /tinggal 10 pcs/);
  for (const jumlah of [0, -2, 1.5, NaN, 1_000_001]) assert.match(catat(barang, gerak, masukan({ jumlah })), /angka bulat/);
  assert.match(catat(barang, gerak, masukan({ kode: 'X' })), /angka bulat/);
  assert.deepEqual(barang, contoh());
  assert.equal(gerak.length, 0);
});
