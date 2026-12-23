# Dunia titik cahaya

Skrip di folder ini menyiapkan berkas di `assets/cahaya/` dan `assets/img/kucing-bulu.webp`.
Halaman hanya memuatnya setelah pengunjung mendekati atau mengklik komputer di beranda.

## Asal model

| Bentuk | Asal | Lisensi |
|---|---|---|
| Kucing MINA | [Orange Tabby Cat, mint.gg](https://mint.gg/free-3d-models/orange-tabby-cat) | CC0 1.0 |
| AURA X1 | `studio/app/headphones.js` di repo ini | milik proyek |
| Rak, hamparan suara, monogram | dihitung di `assets/js/cahaya-gl.js` | milik proyek |

Panjang bulu, mata, kumis, kalung, dan bandul V dibuat di repo ini. Model mentah tidak ikut disimpan.

Kucingnya tidak pernah tampil sebagai benda padat. `cahaya-kucing.js` melukis badannya ke gambar
tersembunyi, lalu setiap titik cahaya mengambil warna dan urutan depan-belakang dari gambar itu.

## Membuat ulang

```bash
blender -b -P scripts/titik/bongkar.py -- orange-tabby-cat.glb /tmp/mesh.npz 0.6
python3 scripts/titik/kucing.py /tmp/mesh.npz assets/cahaya/kucing.dat assets/img/kucing-bulu.webp
node scripts/titik/aura.mjs /tmp/aura.f32 /tmp
python3 scripts/titik/aura.py /tmp/aura.f32 assets/cahaya/aura.dat
```
