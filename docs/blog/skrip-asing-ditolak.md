---
judul: Skrip asing berhenti di pintu
ringkasan: Browser bisa diberi daftar skrip yang boleh berjalan. Yang tidak ada di daftar ditolak, termasuk kalau suatu hari ada yang berhasil menyisipkannya.
tanggal: 2026-12-25
topik: Keamanan
sampul: /assets/img/projects/whatsapp-bot0.webp
alt: Pelat gelap bergaris hijau dengan pendar tipis di tepinya
warna: hijau
---
Situs yang disusupi tidak selalu terlihat rusak. Kadang hanya ada satu baris skrip tambahan yang diam-diam menyalin isi formulir. Pengunjung tidak melihat apa-apa, dan pemilik situsnya juga tidak.

## Memberi browser daftar tamu

Browser modern mengenal Content Security Policy. Server mengirim aturan bersama halamannya, dan browser menolak apa pun yang tidak sesuai.

Di situs ini aturannya ketat. Skrip hanya boleh datang dari situs ini sendiri, ditambah Cloudflare yang memeriksa apakah pengunjungnya manusia. Tidak ada pelacak iklan, dan tidak ada pustaka yang diambil dari server orang lain.

## Sidik jari untuk skrip di dalam halaman

Beberapa skrip kecil memang ditulis langsung di dalam halaman. Cara mudahnya adalah mengizinkan semua skrip seperti itu, tetapi izin itu juga berlaku untuk skrip milik penyusup.

Yang saya lakukan adalah mendaftarkan sidik jarinya. Setiap kali situs dibangun, sidik jari SHA-256 dari tiap skrip dihitung dan ditulis ke aturannya. Kalau satu huruf saja berubah, sidik jarinya berbeda dan browser menolak menjalankannya.

Prosesnya otomatis. Daftar yang harus diperbarui dengan tangan akan terlupakan pada minggu kedua.

## Pintu lain yang ikut ditutup

- Halaman ini tidak bisa dibingkai situs lain, jadi tombolnya tidak bisa ditumpangi.
- Formulir hanya boleh mengirim ke situs ini.
- Koneksi selalu memakai HTTPS.
- Kamera, mikrofon, dan lokasi dimatikan karena tidak pernah dibutuhkan.

## Batasnya

Aturan ini tidak memperbaiki kode yang ceroboh. Ia lapisan kedua, untuk saat lapisan pertama gagal. Masukan pengunjung tetap harus diperiksa di server, dan hak akses tetap harus diuji.

Untuk melihat aturan di situs mana pun, buka alat pengembang di browser, pilih tab Network, klik permintaan paling atas, lalu cari `content-security-policy`. Kalau tidak ada, tanyakan alasannya kepada pembuatnya.
