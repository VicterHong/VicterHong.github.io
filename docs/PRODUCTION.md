# Rilis dan pemulihan Vivastic

Diperbarui 22 Desember 2026. Situs utama berada di
[portfolio-victer.pages.dev](https://portfolio-victer.pages.dev).
Proyek Cloudflare Pages: `portfolio-victer`, cabang produksi `main`.
Rilis situs tidak memperbarui proses Node atau database di VPS.

| Bagian | Lokasi | Apa yang dinilai |
| --- | --- | --- |
| Gerbang dan beranda | `/`, `/home`, `/home#aura` | Verifikasi, menu, sampul, galeri dan fallback tanpa WebGL |
| Akun | `/sign-in`, `/sign-up`, `/lupa-sandi`, `/keamanan` | Pengalihan, pemulihan, sesi dan izin |
| Proyek | `/s/<kode>/`, `/klien` | Batas materi publik, token, paket dan kuota |
| Pembayaran | `/pricing`, `/pesanan` | Status pesanan Midtrans. Permintaan invoice internasional membuat draf email |
| Publikasi | `/docs`, `/changelog`, `/changelog.json`, `/feed.xml` | Pencarian, tautan langsung, tanggal dan isi yang sama |
| API dan data | `/api/ready` lewat situs, layanan `portfolio-token` | Worker, alamat tunnel, sesi dan ketersediaan SQLite |

## Menyiapkan rilis

Mulai dari salinan sumber yang ditinjau dengan Node.js yang menyediakan
`node:sqlite`. Periksa status Git dan perubahan lokal. Gunakan `npm ci` saat
menyiapkan lingkungan baru atau setelah perubahan lockfile. Dari akar repo:

```sh
npm run build
node scripts/preflight.mjs
npm run verifikasi
node --test backend/test/*.test.mjs
git diff --check
```

Build membuat ulang `dist/`, termasuk studio, pratinjau akses, catatan rilis,
indeks penemuan, CSS, JavaScript dan header. Sumber editorial ada di
[rilis.json](rilis.json); ikuti [alur penyuntingan](../README.md#memperbarui-panduan-dan-catatan-rilis).
Periksa hasil generator. Jangan terbitkan akar repo, kredensial, database,
direktori desain, atau dokumentasi operator. Bila sumber berubah setelah
pemeriksaan, buat ulang artefak dan ulangi pemeriksaan yang terdampak.

Uji dengan skenario [gerak dan sentuhan](../design/qa-mobile.md). Periksa
perilaku tanpa sesi, akses lewat tautan langsung, fokus keyboard, cetak,
gerak terbatas, dan tautan RSS. Pakai akun uji serta sandbox untuk perubahan
login dan pembayaran. Server statis saja tidak memverifikasi Pages Functions,
pengalihan penyedia, konfigurasi Turnstile atau callback pembayaran.

## Urutan rilis

Rilis dibuat dari checkout yang sudah memuat `main` terbaru dan tidak punya
perubahan yang belum di-commit. Kalau ketiga bagian berubah, urutannya:

1. **Worker**, `npm run deploy:worker`. Memasang `workers/site.ts` dan kunci edge
   yang diturunkan dari `SERVICE_SECRET`. Jalankan lagi setelah rahasia itu
   dirotasi.
2. **Backend**, tarik `main` di `/home/ubuntu/portfolio-victer`, buat cadangan
   dengan `node backend/scripts/backup.mjs`, lalu `sudo systemctl restart
   portfolio-token`. Migrasi kolom berjalan saat proses mulai.
3. **Situs**, `npm run deploy:aman`.

`deploy:aman` membaca kredensial dari `~/.portfolio-token/service.env` dan berhenti
sebelum mengunggah kalau ada perubahan yang belum di-commit, versi live tidak ada
di riwayat checkout ini, build atau preflight gagal, atau ada rilis lain di tengah
proses. Setelah mengunggah, setiap berkas yang disajikan dibandingkan dengan
`dist/`. Untuk memeriksa ulang tanpa menerbitkan:

```sh
node scripts/deploy-aman.mjs --periksa
```

Jangan menjalankan `wrangler pages deploy` langsung, apalagi pada akar repo. Itu
menerbitkan sumber, dokumen operator dan skrip server ke alamat publik.

Uji jalur bersih seperti `/docs`, bukan hanya `/docs.html`. Periksa tipe konten,
header CSP, cache, dan tujuan link di `/feed.xml`. Respons 200 untuk halaman
pengganti belum membuktikan berkas benar. Catat ID yang dicetak skrip, karena ID
sebelumnya dipakai untuk kembali.

## Layanan dan pemantauan

- `GET /api/health` memastikan proses hidup. `GET /api/ready` menguji
  dependensi, termasuk database dan disk. Periksa keduanya dari host dan
  melalui alamat publik aktif. Lihat [rujukan API](API-REFERENCE.md).
- Bila situs terbuka tetapi login atau materi privat gagal, jalankan
  [pemeriksaan alamat backend](OPERASIONAL.md#alamat-backend-berubah). Jawaban
  `layanan_terputus` berarti Worker belum menemukan tunnel yang hidup. Cek
  `systemctl status portfolio-token portfolio-tunnel` dan log layanan di host.
  Lindungi detail akun dalam laporan insiden.
- Bila gerbang gagal, periksa nama host, site key publik, konfigurasi server
  dan keterjangkauan verifikasi. Jangan mencetak kunci rahasia ke terminal
  atau menonaktifkan pemeriksaan untuk memulihkan akses.
- Pesanan yang menunggu dicocokkan dengan Midtrans setiap 10 menit. Kalau
  statusnya tetap tidak sesuai, periksa log `[pesanan]` dan dashboard Midtrans. Ikuti [prosedur Midtrans](PEMBAYARAN-MIDTRANS.md).
- Periksa hasil aktual monitor `backend/scripts/uptime.mjs` serta cadangan
  `backend/scripts/backup.mjs` di host. Konfigurasi jadwal saja tidak
  membuktikan pekerjaan terakhir berhasil.

## Pemulihan

**Situs.** Jika perubahan baru memutus alur utama atau menyajikan materi
yang salah, pilih deployment produksi sebelumnya yang telah lolos uji di
Cloudflare Pages dan lakukan rollback. Konfirmasi ID aktif, bandingkan
artefak, lalu periksa kembali jalur terdampak, API dan gate. Alamat backend
tidak ikut dalam rilis situs, jadi versi lama tetap menemukan backend.

**Backend.** Catat versi layanan dan status sebelum perubahan. Periksa
kompatibilitas skema dan buat cadangan terverifikasi. Pulihkan versi layanan
terakhir yang kompatibel melalui prosedur host, mulai ulang hanya layanan
yang terdampak, lalu periksa health, readiness dan alur akun uji. Rilis
Pages tidak mengubah backend.

**Database.** Rollback aplikasi bukan alasan untuk menimpa database. Jika
data rusak, hentikan penulisan, simpan kondisi saat ini beserta WAL, lalu
uji integritas cadangan pada salinan terpisah. Hitung perubahan sejak
cadangan, termasuk pembayaran dan pencabutan akses. Setelah pemulihan
disetujui, ikuti [prosedur pemulihan](OPERASIONAL.md#memulihkan-dari-backup)
dan rekonsiliasi transaksi sebelum membuka kembali layanan.
