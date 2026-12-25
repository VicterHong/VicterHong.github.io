---
judul: Laptop lama yang menyalakan komputer rumah
ringkasan: MINA berawal dari satu keinginan sederhana. Bagian tersulitnya memastikan hanya saya yang bisa memberi perintah.
tanggal: 2026-12-25
topik: Proyek
sampul: /assets/img/projects/mina0.webp
alt: Papan sirkuit gelap dengan chip krem di tengah, gambar proyek MINA
warna: jingga
---
Saya ingin menyalakan komputer rumah saat sedang bepergian. Di rumah ada laptop lama yang sudah tidak sanggup menjalankan aplikasi modern, tetapi masih bisa terhubung ke jaringan sepanjang hari.

Dari situ lahir [MINA](/home#case-mina). Laptop itu menjadi penjaga pintu. Ia menerima perintah dari Telegram, Discord, atau HTTP, lalu meneruskannya ke komputer yang dituju.

## Hemat karena terpaksa

Perangkat lama memaksa saya memilih. Antarmuka adminnya memakai pustaka standar Python, tanpa kerangka kerja tambahan. Saat diam, layanannya memakai sekitar 25 MB memori. Fitur yang berat mati sendiri ketika memori menipis.

Batasan itu ternyata berguna. Semakin sedikit yang dipasang, semakin sedikit yang harus diperbarui dan dijaga.

## Perintah jarak jauh adalah pintu

Layanan yang bisa menyalakan komputer juga bisa disalahgunakan, jadi sebagian besar pekerjaan saya ada di pemeriksaannya:

1. Pengirim diperiksa. Setiap permintaan membawa token dan tanda tangan HMAC-SHA256.
2. Permintaan punya umur. Kalau rekaman permintaan lama dikirim ulang setelah lima menit, layanannya menolak.
3. Perintah dibatasi. Hanya yang sudah didaftarkan yang bisa berjalan, dan tiap aksi punya batas laju sendiri.

Butir ketiga sering dilewatkan. Menerima teks bebas lalu menjalankannya memang lebih fleksibel, tetapi satu kesalahan saja cukup untuk memberi orang lain kendali penuh.

## Yang bergantung pada perangkat Anda

Menyalakan komputer dari jauh memakai Wake-on-LAN. Perangkat dan jaringannya harus mendukung fitur itu, dan biasanya perlu diaktifkan dulu di pengaturan BIOS. Kode sebaik apa pun tidak bisa membangunkan komputer yang kartu jaringannya ikut mati.

## Uji yang paling jujur

Kirim perintah yang sama dari dua akun, milik Anda dan milik orang yang tidak diberi izin. Hanya satu yang boleh berjalan. Setelah itu cabut koneksi perangkatnya, dan lihat apakah Anda bisa membedakan perintah yang gagal dari perintah yang sudah dijalankan.

Uji kedua lebih penting dari kelihatannya. Kalau pesannya tidak jelas, orang akan menekan tombolnya lagi, dan perintah yang sama berjalan dua kali.
