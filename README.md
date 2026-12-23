# VIVASTIC

Portofolio Kael Anderson, pendiri Vivastic. Proyek website, integrasi, dan
otomasi dikerjakan jarak jauh untuk klien di Indonesia dan luar negeri. Dukungan dan pengaduan:
**vivastic.id@gmail.com**. Estimasi respons awal maksimal 1×24 jam pada hari kerja.

## Peta situs

| Rute | Fungsi |
|---|---|
| `/` → `/home` | Pemeriksaan awal, lalu portofolio dan permintaan penawaran |
| `/home#studio`, `/home#s6ahns` | Meja kerja Kael dengan galeri KA-01 dan profil Vivastic |
| `/home#aura` | Demo interaktif headphone AURA X1 |
| `/home#utqvwf`, `/s/<kode>/` | Poster proyek, studi kasus dan detail bertoken |
| `/home#cckxsk`, `/home#5nfyzw` | Layanan dan proses pengerjaan |
| `/home#89fk39`, `/home#briefForm` | Kontak dan penyusunan draf email di perangkat |
| `/pricing`, `/akses/` | Paket akses kode dan harga akses 3D. Harga jasa disepakati melalui brief. |
| `/studio-plan` | Minta penawaran, buka penawaran dari email, atau ruang pelanggan Studio Plan |
| `/pricing#international` | Draf permintaan invoice internasional via email |
| `/sign-in`, `/sign-up` | Email, Google, Microsoft, GitHub, LinkedIn dan SSO sesuai konfigurasi |
| `/lupa-sandi`, `/reset-sandi` | Permintaan dan penggunaan tautan pemulihan |
| `/klien`, `/pesanan` | Koleksi proyek, metrik dan status pesanan |
| `/keamanan` | Profil, passkey, pembelian, sesi, aktivitas dan notifikasi |
| `/docs`, `/changelog`, `/arsip` | Panduan, riwayat perubahan dan proyek latihan |
| `/privasi#brief`, `/syarat#jasa`, `/syarat#kontak` | Privasi, ketentuan jasa dan pengaduan |
| `/lisensi` | Lisensi Komersial untuk kode Studio Plan. Naskahnya di `assets/lisensi-komersial.txt` |

VIVASTIC menawarkan jasa otomasi, integrasi dan pengembangan website.
Di layar komputer KA-01, pilih karya dengan tombol, geser horizontal, atau
panah keyboard. Buka layar atau nama karya untuk membaca studi kasus MINA,
Spareparts Inventory, WhatsApp Family Assistant, atau mencoba demo AURA X1.
Status rilis proyek diatur di panel admin, halaman Studio Plan, dan langsung
berlaku tanpa menerbitkan ulang situs. Halaman membacanya dari
`/api/proyek/status` lewat `assets/js/rilis.js`. `belumRilis` di
`assets/js/data/projects.js` dan `assets/js/editions.js` hanya nilai awalnya.

**AURA X1 adalah contoh website produk, bukan barang dagangan.** Harga di akhir
demo adalah simulasi, bukan tarif jasa atau paket akses. Tombol **Buat website
serupa** membuka brief bertopik **Web 3D dan animasi**, bukan checkout.
**Kembali ke portofolio** menuju meja kerja dan mempertahankan pilihan galeri.

Setiap proyek di beranda tampil sebagai poster dengan warna sampulnya
(`assets/css/posters.css`). Isinya satu janji, tiga manfaat dan satu ajakan.
Tulis manfaat yang benar-benar bisa dilakukan proyek itu; teknologi cukup
disebut di dalam studi kasus.

Panduan, catatan rilis, dokumen legal, arsip, studi kasus berkode dan Akses 3D
berbagi `assets/css/publication.css`. Ubah di sana agar halaman tetap satu
keluarga. Pengaturan akun (`keamanan.html`) berdiri sendiri dengan latar gelap:
seluruh warna dan jaraknya ada di `assets/css/account.css`.

Beranda memakai modul ES, CSS dan WebGL opsional. Demo React di `studio/app/`
dan aplikasi akses di `akses/app/` dibundel terpisah. Lihat [panduan aset 3D
dan gerak](scripts/render/README.md) untuk mengubah model, gerakan dan poster.

## Menyiapkan dan memeriksa situs

Gunakan Node.js dengan dukungan `node:sqlite`, npm dan dependensi sesuai lockfile.
Dari akar repositori, dengan Bash:

```sh
npm ci
npm run build
node scripts/preflight.mjs
npm run verifikasi
node --test backend/test/{studio,identitas-layanan,dist-tidak-bocor,navigasi-profesional,kontak-profesional,consent,halaman-privat}.test.mjs
```

Build membuat ulang `dist/`, termasuk demo, font lokal, aplikasi akses, CSS
dan JS terkompresi serta header CSP berdasarkan HTML akhir. Untuk pratinjau
lokal dari sumber, jalankan `npm run build:studio` setelah instalasi dan tiap
perubahan di `studio/app/`. Perintah itu tidak memperbarui `dist/`.
Jangan menyajikan akar repositori
sebagai situs publik. Gunakan lingkungan Pages lokal untuk menguji rute tanpa
ekstensi, header dan Functions. Server statis saja tidak menyediakan login,
sesi, data paket, verifikasi token atau pembayaran.

## Mengubah isi

- Identitas dan data proyek: `assets/js/data/projects.js`. Cocokkan juga
  `home.html` (termasuk JSON-LD), footer, halaman legal dan template email.
  Jika template berubah, jalankan `npm run email:build`.
- Beranda: `home.html`, bukan gerbang `index.html`. Tiga studi kasus utama
  memiliki naskah tersendiri. `assets/js/app.js` mengisi layanan dan proyek
  tambahan. Bedakan target dari hasil terukur. Jangan tulis data privat.
- Penawaran: `assets/js/kontak.js` menyusun tautan `mailto:` setelah pengunjung
  mengisi kebutuhan. Pemilihan layanan mengatur topik. Draf bukan bukti pengiriman.
  Tidak ada tombol atau nomor WhatsApp bisnis.
- Akses kode: nama, harga dan isi paket ada di `backend/src/pricing.mjs`, dan dipakai
  juga oleh struk, email dan tagihan Midtrans. Konten terkunci hanya
  boleh dikirim server sesuai hak akun atau token. Kode URL bukan autentikasi.
- Proyek berkode: daftarkan `slug` dan `access_codes`, buat
  `s/<kode>/index.html`, lalu uji ringkasan publik dan akses terkunci terpisah.
- Pembayaran: pesanan rupiah mengikuti [alur Midtrans](docs/PEMBAYARAN-MIDTRANS.md).
  Stripe Link dan Bitcoin hanya pilihan pada draf invoice internasional.
  Draf tidak menagih klien, memproses dana, atau mengaktifkan paket.

## Memperbarui panduan dan catatan rilis

Tulis jawaban di `docs.html` dan pertahankan ID judul agar tautan yang telah
dibagikan tetap terbuka. Untuk perubahan perilaku, periksa [rujukan API](docs/API-REFERENCE.md)
dan [prosedur akun](docs/OPERASIONAL.md) sebelum menjelaskan apa yang bisa dilakukan klien.

Tambahkan satu entri per tanggal di [docs/rilis.json](docs/rilis.json). Isi
`tanggal` (YYYY-MM-DD), `judul`, `ringkasan` dan `catatan`. Setiap catatan
berisi `jenis` (`baru`, `perbaikan`, `performa` atau `keamanan`), `topik` (Proyek,
Akun, Pembayaran atau Panduan) dan `teks`. Pasangan `aksi` dan `href` boleh kosong.
Gunakan alamat internal, misalnya `/docs#invoice`. Catat perubahan yang tersedia
untuk klien; riwayat Git tetap untuk tim teknis.

Kalender disusun dari tanggal yang sama. `assets/js/kalender.js` dipakai generator
dan browser, jadi lembar bulan terbaru sudah ada di HTML. Hari pasaran dihitung dari
17 Agustus 1945 (Jumat Legi). Hanya libur nasional bertanggal tetap yang ditandai,
karena libur keagamaan lain berpindah tiap tahun. Gambar bulan berasal dari
`scripts/render/months.py`, dan lengan piringan di panduan dari `scripts/render/tonearm.py`.

`npm run discovery` menyusun ulang `CHANGELOG.md`, `changelog.json`, bagian
di antara penanda `kalender`, `rilis` dan `tanggal` di `changelog.html`,
serta `feed.xml` (30 tanggal terbaru), sitemap, robots dan llms. Jangan
mengedit keluaran tersebut secara terpisah. `npm run build` menjalankan
generator sebelum menyalin berkas publik. Periksa tautan dari RSS sampai
ke halaman tujuan dengan `node --test backend/test/rilis.test.mjs`.

## Merotasi kode proyek

Kode proyek bisa diganti kapan saja (mis. tautan lama tersebar terlalu luas,
atau pihak ketiga yang memegang tautan sudah tidak bekerja sama). Karena setiap
proyek menyimpan **daftar** kode (`access_codes`), tautan lama tetap bekerja
sampai sengaja dihapus.

```js
// assets/js/data/projects.js
access_codes: ['kode-baru-12karakter', 'kode-lama-1', 'kode-lama-2'],
//              ^ dipakai di tautan baru   ^ tetap bekerja untuk tautan lama
```

Langkah lengkap:

1. Buat kode baru, letakkan di **awal** array `access_codes`
2. Rename folder `s/<kode-lama>/` → `s/<kode-baru>/`
3. Buat folder redirect `s/<kode-lama>/index.html` (lihat contoh yang sudah
   ada — satu baris `location.replace`)
4. Tautan di beranda otomatis memakai `access_codes[0]`

Setelah tautan lama benar-benar tidak dipakai, hapus kodenya dari
`access_codes` dan hapus folder redirect-nya — tautan lama lalu berhenti
bekerja.

## Anchor section

Peta tujuan navigasi pada `/home`:

```
zs6xae → atas (top)        utqvwf → proyek (work)
aura   → demo produk       studio → meja kerja dan galeri
s6ahns → tentang (about)   5nfyzw → cara kerja (approach)
cckxsk → layanan (services) 89fk39 → kontak (contact)
```

Jika mengubah anchor, perbarui `home.html`, seluruh header publik, footer,
tautan dari aplikasi akses, dan pengujian lintas halaman.

## Sebelum rilis

1. Periksa kepemilikan kanal pengaduan, petugas, prosedur tindak lanjut dan
   batas waktu penyelesaian tiap jenis pengaduan. Cantumkan tenggat yang
   telah disetujui dalam ketentuan layanan sebelum menerima pesanan. Estimasi
   respons awal bukan janji waktu penyelesaian. Verifikasi penerapan [PP 80/2019, Pasal 27](https://peraturan.go.id/id/pp-no-80-tahun-2019)
   sebelum menerima transaksi: bila berlaku, siapkan alamat dan nomor kontak
   pengaduan resmi. Jangan memakai alamat rumah, nomor pribadi atau data contoh.
   Email saja tidak membuktikan pemenuhan seluruh kewajiban.
2. Cocokkan aliran data, penyedia yang aktif, retensi dan prosedur pemenuhan
   hak dengan [UU 27/2022](https://peraturan.go.id/id/uu-no-27-tahun-2022).
   Tinjau pembatalan, pengembalian dana, lisensi dan hak konsumen dengan
   [UU 8/1999](https://peraturan.go.id/files/uu8-1999.pdf). Minta validasi hukum
   sesuai model usaha. Daftar ini bukan sertifikasi kepatuhan.
3. Pastikan `/api/ready` lewat situs menjawab, serta izin origin dan CSP sesuai
   dengan lingkungan tujuan.
   Jalankan `npm run build` dan periksa hasil generator serta isi `dist/`.
   Ikuti [panduan rilis dan pemulihan](docs/PRODUCTION.md).
4. Ulangi tes setelah build. Uji pada staging: akses anonim, login, pemulihan,
   perubahan profil, persetujuan dan pencabutan analitik, hak akses per akun,
   draf email, checkout sandbox dan status pascapembayaran. Pastikan aset akses
   opsional tersedia atau memiliki poster. Jangan memakai data pelanggan asli.
5. Terbitkan dengan `npm run deploy:aman`. Periksa kembali halaman publik,
   respons API dan header keamanan di domain tujuan. Lihat juga
   [panduan operasional](docs/OPERASIONAL.md).
