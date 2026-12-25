---
judul: Halaman 3D yang tahu kapan harus berhenti
ringkasan: Demo AURA X1 baru memuat 3D saat dibuka, berhenti menggambar saat tidak terlihat, dan punya gambar pengganti kalau perangkatnya tidak sanggup.
tanggal: 2026-12-25
topik: Rekayasa
sampul: /assets/img/aura-x1.webp
alt: Headphone konsep AURA X1 berwarna perak dan abu hangat
warna: krem
---
Model 3D yang bisa diputar membuat produk lebih mudah dipahami. Model yang sama bisa membuat ponsel panas dan halamannya tersendat. Perbedaannya ada pada keputusan kecil tentang kapan 3D boleh berjalan.

Ini aturan yang saya pakai di [demo headphone AURA X1](/home#aura).

## Jangan dimuat sebelum diminta

Beranda tidak mengunduh mesin 3D saat dibuka. Kodenya baru diminta setelah Anda membuka demonya, dan setelah bagian itu masuk ke layar. Pengunjung yang hanya ingin membaca studi kasus tidak ikut menanggung bebannya.

Ukurannya juga dibatasi. Seluruh paket 3D tidak boleh melewati 384 KB setelah dikompresi, dan pemeriksaan sebelum rilis gagal kalau batas itu terlampaui.

## Hormati pengaturan perangkat

Sebelum memuat apa pun, halamannya memeriksa empat hal:

- apakah pengunjung meminta gerak minimum di perangkatnya
- apakah mode hemat data sedang aktif
- apakah browser mendukung WebGL 2
- apakah percobaan sebelumnya pernah gagal

Kalau salah satunya bermasalah, yang tampil adalah gambar diam. Isi halamannya tetap sama dan tetap bisa dibaca.

## Berhenti saat tidak dilihat

Kanvas 3D yang sudah lewat dari layar tetap bisa menghabiskan baterai kalau dibiarkan. Demo AURA berhenti menggambar begitu bagiannya keluar dari layar atau tab-nya disembunyikan.

## Turunkan yang tidak terlalu terlihat

Saat enam bingkai berturut-turut terlambat, resolusi kanvas 3D diturunkan seperempat, sampai batas terendah tertentu. Teks dan tombol tidak ikut turun karena berada di luar kanvas.

Kebanyakan orang tidak menyadari gambar yang sedikit lebih lembut. Semua orang menyadari guliran yang tersendat.

## Siapkan jalan keluar

Kalau modelnya tidak siap dalam 24 detik, halaman berhenti menunggu dan kembali ke gambar diam. Ada juga tombol untuk mematikan 3D kapan saja.

> Demo 3D yang baik tetap menjual produknya ketika 3D-nya tidak berjalan.

Kalau Anda punya produk yang lebih mudah dijelaskan dengan dibongkar, [ceritakan produknya](/jasa-website). Saya periksa dulu apakah 3D memang membantu, karena kadang foto yang bagus sudah cukup.
