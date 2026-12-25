# Rancangan halaman blog, jasa website dan rekrut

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
| judul utama       | sampul 16:9  | | sampul                           |
+----------------------------------+ +-----------+----------------------+
| saringan topik              RSS  | | isi       | naskah, 66 huruf     |
+----------------+-----------------+ | artikel   | per baris            |
| sampul | judul | sampul | judul  | | (menetap) | ajakan               |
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

## Menulis artikel

1. Buat `docs/blog/nama-artikel.md`. Nama berkas menjadi alamatnya.
2. Isi data di atas naskah: `judul`, `ringkasan`, `tanggal`, `topik`, `sampul`,
   `alt`, `warna`. `fokus: atas` dipakai kalau bagian atas sampul tidak boleh terpotong.
3. Topik: Untuk klien, Proyek, Rekayasa, Keamanan. Warna: krem, biru, jingga, hijau.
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
