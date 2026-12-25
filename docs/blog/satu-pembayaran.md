---
judul: Satu pembelian, satu tagihan
ringkasan: Koneksi putus tepat setelah tombol bayar ditekan. Begini cara situs ini memastikan percobaan ulang tidak menjadi tagihan kedua.
tanggal: 2026-12-25
topik: Rekayasa
sampul: /assets/img/edition-profesional.webp
alt: Sampul bergambar lingkaran bergaris dari seri paket VIVASTIC
warna: biru
fokus: atas
---
Anda menekan tombol bayar, lalu sinyalnya hilang. Halamannya diam. Apakah pesanannya sudah masuk? Hampir semua orang akan menekan tombolnya lagi, dan sistem pembayaran harus siap untuk itu.

## Setiap percobaan membawa kunci

Halaman pembayaran di situs ini membuat satu kunci acak untuk satu pembelian. Kunci itu ikut dikirim setiap kali tombolnya ditekan. Server menyimpannya dengan aturan bahwa kunci yang sama tidak boleh tercatat dua kali.

Kalau permintaan kedua datang dengan kunci yang sama, server tidak membuat transaksi baru. Ia mengembalikan halaman pembayaran yang tadi. Kalau pesanannya sudah lunas, ia mengatakan sudah lunas.

Aturan itu dijaga di database, jadi dua permintaan yang datang bersamaan pun tidak bisa lolos berdua.

## Kabar dari penyedia tidak langsung dipercaya

Setelah Anda membayar, Midtrans mengirim kabar ke server. Alamat penerima kabar itu bisa diakses dari internet, jadi siapa saja bisa mencoba mengirim kabar palsu.

Pemeriksaannya dua tahap:

1. Tanda tangannya dihitung ulang dari nomor pesanan, kode status, jumlah, dan kunci rahasia. Yang tidak cocok ditolak.
2. Server bertanya balik ke Midtrans tentang pesanan itu, lalu mencocokkan nomor dan jumlahnya. Paket baru aktif berdasarkan jawaban ini.

Tahap kedua ada karena tanda tangan tadi tidak mencakup status transaksinya. Tanpa bertanya balik, ada bagian pesan yang diterima begitu saja.

## Kalau kabarnya tidak pernah sampai

Jaringan juga bisa putus di sisi server. Karena itu pesanan yang masih menunggu dicocokkan dengan Midtrans secara berkala. Pesanan yang tidak dibayar dalam 24 jam ditandai kedaluwarsa, supaya tidak menggantung selamanya.

## Yang bisa Anda tanyakan ke pembuat situs Anda

Tidak perlu memahami kodenya. Cukup tiga pertanyaan:

- Apa yang terjadi kalau tombol bayar ditekan dua kali?
- Bagaimana sistem tahu bahwa kabar pembayaran itu asli?
- Apa yang terjadi kalau kabar pembayarannya tidak pernah datang?

Kalau jawabannya "belum pernah kejadian", minta diuji sebelum situsnya menerima uang.
