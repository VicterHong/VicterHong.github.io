---
judul: Selisih stok selalu punya cerita
ringkasan: Di sistem gudang, angka sisa stok hanya kesimpulan. Yang perlu disimpan adalah semua kejadian yang membentuknya.
tanggal: 2026-12-25
topik: Proyek
sampul: /assets/img/panggung/spareparts.webp
alt: Tiga rak suku cadang bersusun dengan beberapa kotak menyala biru, gambar proyek Spareparts Inventory
---
Bayangkan catatan gudang menyebut empat filter oli, tetapi di rak hanya ada tiga. Mengubah angkanya menjadi tiga hanya butuh beberapa detik. Masalahnya, besok tidak ada yang tahu ke mana satu filter itu pergi.

Pertanyaan itulah yang menjadi awal [Spareparts Inventory](/home#case-spareparts), sistem stok suku cadang alat berat yang saya buat.

## Angka sisa adalah kesimpulan

Cara paling mudah menyimpan stok adalah satu tabel berisi nama barang dan jumlahnya. Setiap ada perubahan, angkanya ditimpa. Rapi, tetapi riwayatnya hilang setiap kali tombol simpan ditekan.

Saya memilih mencatat mutasinya. Barang masuk satu baris, barang keluar satu baris, masing-masing dengan alasan dan nomor rujukan. Saat dua catatan berbeda, petugas menelusuri barisnya sampai menemukan kejadian yang mengubah angka itu.

## Pertanyaannya datang dari lapangan

Orang yang paling butuh jawaban jarang duduk di depan komputer. Dia berdiri di samping alat yang mati dan ingin tahu apakah suku cadangnya ada.

Karena itu pencariannya lewat Telegram. Tim mengirim perintah `/cekstok` diikuti nama barang, lalu menerima jumlah terakhir. Tidak ada aplikasi baru yang harus dipasang, dan tidak perlu menelepon gudang.

Setiap pagi ada rekap yang memberi tahu barang yang mulai menipis. Pekerjaan terjadwal itu dijalankan n8n, sedangkan pencatatannya ditangani FastAPI dan PostgreSQL.

## Bagian yang tidak bisa diselesaikan kode

Sistem hanya tahu apa yang dicatat. Ada dua hal yang tetap harus dikerjakan manusia:

- Saldo awal perlu dicocokkan dengan stok fisik. Kalau hitungan pertamanya keliru, semua angka setelahnya ikut keliru.
- Data dari sistem lama perlu ditinjau sebelum dipindahkan. Nama barang yang sama sering ditulis dengan tiga cara.

Saya menuliskan batas ini di studi kasusnya, karena lebih baik diketahui sebelum mulai daripada setelah serah terima.

## Cara mengujinya sendiri

Kalau Anda sedang menilai sistem stok, buatan siapa pun, coba ini. Terima satu jenis barang, keluarkan sebagian, lalu minta sistemnya menunjukkan kedua transaksi itu. Setelah itu cocokkan sisanya dengan rak.

Kalau yang muncul hanya angka akhir tanpa ceritanya, Anda akan kembali menebak saat selisih pertama muncul.
