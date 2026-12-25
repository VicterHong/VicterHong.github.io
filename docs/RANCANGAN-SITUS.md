# Rancangan beranda, blog, jasa website dan rekrut

Berlaku sejak 25 Desember 2026. Dokumen ini menjelaskan susunan halaman,
sumber isinya, dan aturan yang diuji otomatis.

## Peta halaman

| Alamat | Sumber | Diubah lewat |
|---|---|---|
| `/blog/`, `/blog/<slug>` | `docs/blog/<slug>.md` | naskah, lalu `npm run build` |
| `/blog/feed.xml` | sama | otomatis |
| `/jasa-website` | `jasa-website.html`, `assets/js/jasa-website.js` | berkasnya |
| `/hire` | `hire.html` | berkasnya, keahlian harus sama dengan `about.skills` |
| Potongan paket | database, kunci `layanan-web` | panel admin, halaman Studio Plan |

## Susunan

```
/blog/                               /blog/<slug>
+----------------------------------+ +----------------------------------+
| Blog              | pengantar    | | Judul, ringkasan                 |
+----------------------------------+ | penulis, tanggal, waktu baca     |
| sampul 8:5        | judul utama  | | sampul                           |
+----------------------------------+ +-----------+----------------------+
| saringan topik              RSS  | | isi       | naskah, 66 huruf     |
+----------------+-----------------+ | artikel   | per baris            |
| dua kartu besar, lalu tiga kartu | | (menetap) | ajakan               |
+----------------+-----------------+ +-----------+----------------------+
                                     | baca juga, tiga tulisan          |
                                     +----------------------------------+

/jasa-website                        /hire
+-----------------+----------------+ +----------------------------------+
| judul, langkah  | formulir       | | nama, tombol      | data singkat |
+-----------------+----------------+ +-----------+----------------------+
| dua cara | langsung | dengan paket| | karya     | empat proyek         |
+----------------------------------+ | alat      | daftar               |
| tiga contoh                      | | cara kerja| tiga kolom           |
+-----------------+----------------+ | ajakan    | email                |
| sebelum memesan | tanya jawab    | +-----------+----------------------+
+-----------------+----------------+
```

Di bawah 760 piksel semua kolom menjadi satu. Daftar isi artikel terlipat.

## Pembuka proyek di beranda

```
masuk layar                          digulir (panggung menetap)           selesai
+----------------------------------+ +----------------------------------+ +----------------------------------+
| warna sampul proyek              | |        .---------------------.   | | foto memenuhi layar              |
|                     .-------.    | | Selisi/                       \  | |                                  |
| Selisih stok       /  foto   \   | | jejak|         foto            | | |                                  |
| ada jejaknya       \        /    | |       \                       /  | |                                  |
|                     '------'     | |        '---------------------'   | | [Nama proyek]           [1 fakta]|
+----------------------------------+ +----------------------------------+ +----------------------------------+
lalu: janji untuk klien di kiri, tiga manfaat dan ajakan di kanan
```

- Geraknya CSS murni (`animation-timeline`). Peramban yang belum mendukung, dan pengunjung
  yang membatasi gerak, langsung melihat foto utuh dengan kalimat di atasnya.
- Di layar tegak fotonya membesar sambil lewat dan gulirannya tidak ditahan.
- Di atas foto hanya ada nama dan satu fakta dari `fakta` di `assets/js/editions.js`.
- Fotonya dirender dari model situs sendiri: `scripts/render/panggung.py`, lalu
  `panggung_web.py`. Komponennya `assets/css/foto-proyek.css`, dipakai juga di jasa
  website dan rekrut.

## Menulis artikel

1. Buat `docs/blog/nama-artikel.md`. Nama berkas menjadi alamatnya.
2. Isi data di atas naskah: `judul`, `ringkasan`, `tanggal`, `topik`, `sampul`, `alt`.
   Sampulnya foto mendatar 8:5, sebaiknya dari `assets/img/panggung`.
3. Topik: Untuk klien, Proyek, Rekayasa, Keamanan.
4. Jalankan `npm run build`, lalu commit naskah beserta folder `blog/`.

Yang didukung: `##`, paragraf, daftar, kutipan, `kode`, **tebal**, dan tautan.
Build berhenti kalau ada data yang kosong atau penulisan yang belum didukung.

## Potongan untuk pemilik paket

- Bawaannya 0 untuk semua paket. Halaman menulis bahwa potongan belum dibuka.
- Paket dibaca dari sesi masuk di server. Isian dari peramban diabaikan.
- Paket dan persen disimpan bersama permintaan, jadi perubahan setelahnya tidak
  mengubah permintaan lama.
- Persennya hanya bisa diubah admin yang sudah mengonfirmasi dengan passkey.
- Harga dan persen tidak ditulis di repo.

## Yang diuji

`backend/test/blog.test.mjs`, `layanan-web.test.mjs` dan `bagian-halaman.test.mjs`.
