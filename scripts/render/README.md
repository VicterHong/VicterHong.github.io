# Aset beranda VIVASTIC

Meja kerja KA-01 memakai hasil render Blender dan peta kedalaman. Monogram
dan headphone AURA X1 dirender di browser. Ombak titanium serta perangkat
pada poster proyek adalah WebP transparan yang dirender sebelum rilis.

## Meja kerja KA-01

Untuk mengganti bentuk atau material komputer, ubah `workstation.py`. Dari
akar repo, gunakan Blender 4.0.2, Python 3, Pillow, dan NumPy:

```sh
render_dir=$(mktemp -d)
blender -b --python-exit-code 1 -P scripts/render/workstation.py -- "$render_dir/desk.png" 1600 36
python3 scripts/render/workstation_web.py "$render_dir/desk.png" assets/img
```

Blender menulis gambar dan `depth0001.png` di direktori yang sama. Skrip
Python merapikan bayangan lalu mengekspor `workstation.webp` (1600 × 1440)
dan `workstation-depth.png` (480 × 432). Simpan kedua hasil bersama.
Gunakan direktori keluaran sementara untuk uji cepat pada 720 piksel dan
6 sampel. Build situs biasa tidak menjalankan Blender.

Posisi layar SVG di `assets/css/desk.css` berasal dari empat baris
`Screen (%)` keluaran Blender. Jika kamera atau ukuran tabung berubah,
sesuaikan juga proyeksi di `assets/js/desk-depth.js`. Kedalaman relatif
diambil dari (jarak kamera − 11) / 8. Browser baru meminta modul dan
peta kedalaman setelah mouse atau pena bergerak di area pembuka.

Tautan layar dan judul harus mengarah ke karya yang sama. Jika mengubah
urutan, perbarui ikon SVG di `home.html`, pemilih `data-project` di CSS,
serta daftar di `assets/js/desk.js`. Periksa juga tautan langsung ke
`#case-mina`, `#case-spareparts`, `#case-whatsapp-bot` dan `#aura`.

## Demo AURA X1

Dari akar repositori, jalankan `npm ci`, lalu `npm run build:studio` untuk
menyegarkan aset lokal atau `npm run build` untuk distribusi lengkap.
`scripts/build-studio.mjs` memanggil Vite dan menyalin Plus Jakarta Sans,
IBM Plex Sans serta lisensinya. Jangan menyunting `studio/assets/`: direktori
ini dibuat ulang dan tidak masuk Git. Hanya hasil build yang disalin ke
`dist/studio/assets/`, bukan sumber JSX.

- `home.html` dan `assets/css/film.css`: poster, navigasi, tata letak,
  tipografi, animasi per kata, fokus dan respons tombol.
- `studio/app/start.js`: deteksi kemampuan, impor dinamis dan pengalihan ke
  poster. Persentase menunjukkan tahapan inisialisasi (mulai, modul tersedia,
  kanvas siap, frame pertama), bukan perkiraan byte yang sudah terunduh.
- `studio/app/headphones.js` dan `materials.js`: geometri bagian headphone,
  titik label, bahan, tekstur dan pantulan studio. Tidak perlu GLB.
- `studio/app/Scene.jsx`: kamera, pegas, paralaks, sorot tepi, bayangan,
  partikel dan proyeksi titik 3D ke garis SVG.
- `studio/app/timeline.js` dan `Experience.jsx`: batas bab, pose, naskah,
  navigasi, varian dan integrasi Lenis dengan GSAP ScrollTrigger.

Hanya `/home#aura` yang memuat adegan interaktif setinggi 600vh.
Progres dihitung dari posisi atas bagian hingga bawahnya sejajar dasar
viewport. Pengunjung bisa menggulir mundur, memilih bab 01–06 atau langsung
ke `#studio`. Keluar dari demo melepas adegan dan memulihkan halaman biasa.

| Progres | Yang diperiksa |
|---|---|
| 0–15% | Headphone melayang masuk, judul muncul per kata dan ajakan gulir aktif. |
| 15–35% | Putaran penuh dan teks berganti sisi di tengah putaran. |
| 35–55% | Kamera mendekati cangkang dan latar berubah lebih hangat. |
| 55–75% | Komponen terurai; empat label mengikuti posisi model. |
| 75–90% | Komponen menyatu, lalu Titanium, Grafit dan Sampanye dapat dipilih. |
| 90–100% | Harga simulasi, tombol brief proyek dan tombol ulang. |

Jika preferensi pengurangan gerak atau hemat data aktif, WebGL2 tidak
tersedia, atau konteks hilang, pengunjung mendapat poster dan bagian biasa
tanpa jalur gulir panjang. **Mode statis** mematikan demo saja. Kanvas
memakai rasio piksel maksimal 1,5, menurunkannya hingga 0,75 jika render
terus melambat, dan berhenti menggambar saat tab tersembunyi
atau demo keluar dari area pandang. Pemeriksaan `node scripts/preflight.mjs`
memisahkan anggaran modul 3D dinamis (1.344 KiB, 384 KiB gzip) dari aset
kritis (2.048 KiB). Jangan menambahkan pramuat modul 3D ke HTML.

### Memperbarui poster

Untuk komposisi saat ini, buka `/home#aura` tanpa banner pada viewport
1920 × 1440, rasio piksel 1. Tunggu hingga `.film.is-ready` dan animasi
masuk selesai, posisi gulir 0 dan penunjuk di luar model. Ambil tangkapan
PNG transparan dengan latar dihilangkan. Sementara itu terapkan CSS berikut
di alat pengembang, bukan pada stylesheet produksi:

```css
html, body.portfolio, main, .film, .film-screen { background: transparent !important; }
*::before, *::after, body > :not(main), main > :not(.film),
.film-screen > :not(.film-engine), .film-engine > :not(.film-canvas) { display: none !important; }
```

Potong dan kompres gambar dengan Pillow. Jika pose atau kamera berubah,
periksa ulang koordinat agar ikat kepala dan bayangan tidak terpotong.

```sh
python3 -c "from PIL import Image; Image.open('aura-transparent.png').crop((312,131,1608,1427)).resize((1080,1080),Image.Resampling.LANCZOS).save('assets/img/aura-x1.webp',quality=94,method=6)"
```

## Render aset galeri dan studi kasus

Lingkungan yang dipakai: Linux, Blender 4.0.2 dengan Cycles dan AgX, Rust
edisi 2021 (`rustc` di PATH), FFmpeg dengan libwebp, Python 3 dengan Pillow
dan NumPy. Pasang DejaVu Sans Mono dan DejaVu Sans Bold di direktori font
TrueType sistem sebagaimana ditentukan `hardware.py`. Jalankan dari akar
repositori:

```sh
bash scripts/render/studio.sh
bash scripts/render/tide.sh
bash scripts/render/projects.sh
npm run build
```

Jalankan hanya perintah render yang asetnya berubah. Bandingkan hasil sebelum
rilis: pengelolaan warna, normal permukaan dan kompresi bisa berbeda antarversi.

- `tide.py` membentuk 201 bilah titanium yang kedua ujungnya keluar dari
  bingkai. `tide_web.py` menyimpannya sebagai `assets/img/tide.webp`
  (2600 × 884, transparan) untuk galeri otomatis, Kontak dan Pengaturan akun.
- `year_end.py` menumpuk piringan menjadi pohon untuk email akhir tahun. Jalankan
  lewat `year_end.sh` supaya sampul proyeknya ikut yang terbaru. Hasilnya
  `assets/img/email-akhir-tahun.jpg` (1200 × 1200).
- `months.py` menggambar dua belas lembar kalender untuk catatan rilis. Warna latarnya
  harus sama dengan `WARNA` di `assets/js/kalender.js`.
- `tiles.py` menggambar pita ubin bergerak untuk email keamanan
  (`assets/img/email-ubin-{kode,masuk,hapus,pulih}.gif`, 720 × 180). Animasinya diputar sekali.
  Jaga setiap berkas di bawah 600 KB, dan pastikan frame pertamanya layak dilihat sendiri.
- `ikon-akun.svg` adalah gambar sumber ikon menu akun: kolom kiri lapisan belakang, kolom kanan
  lapisan depan. Setelah mengubahnya, ekspor ulang `assets/img/ikon-akun.webp` (144 × 792) dari
  folder `backend`:
  `node -e "require('sharp')('../scripts/render/ikon-akun.svg',{density:216}).webp({lossless:true}).toFile('../assets/img/ikon-akun.webp')"`
- `tonearm.py` merender lengan piringan untuk panduan. Porosnya ada di 79% lebar gambar,
  sama dengan `transform-origin` di `assets/css/docs.css`. `tonearm_web.py` menambahkan bayangan
  dan menyimpannya sebagai `assets/img/lengan.webp` (1200 × 360).
- `studio.py` menghasilkan alas 69 bilah logam di `assets/img/studio.webp`
  (1440 × 1440) untuk gambar pembuka halaman masuk dan materi lama.
- `projects.sh` menjalankan `hardware.py` dan menghasilkan tiga lapisan transparan
  1536 × 1536 per studi kasus di `assets/img/projects/`. Urutannya 0, 1, 2. Blender di
  server ini tidak punya penghilang noise, jadi `saring.py` membersihkannya dengan bantuan
  peta albedo, normal, dan kedalaman supaya tulisan dan tepinya tetap tajam.
- `assets/js/glass.js` menggambar monogram dengan WebGL2. Untuk menghasilkan
  poster dari sumber di browser lokal dengan dukungan WebGL, jalankan kode
  berikut di konsol halaman sumber. Simpan hasil sebagai `assets/img/monogram.webp`.

```js
const { createGlass } = await import('/assets/js/glass.js');
const canvas = document.createElement('canvas');
canvas.width = canvas.height = 960;
const draw = await createGlass(canvas);
draw({ image: null, yaw: 0.32, pitch: 0.176, shine: 0.51 });
const download = document.createElement('a');
download.download = 'monogram.webp';
download.href = canvas.toDataURL('image/webp', 0.94);
download.click();
```

Gambar berbagi tiap halaman dibuat oleh `node scripts/gambar-berbagi.mjs` ke
`assets/img/berbagi/`. Jalankan lagi saat judul, sampul artikel atau hurufnya
berubah, atau saat menulis artikel baru.

Gambar berbagi beranda `assets/img/beranda-berbagi.jpg` menampilkan judul dan
komputer pada ukuran 1200 × 630. Perbarui saat judul beranda atau render berubah.

Disket di beranda digambar dengan CSS, bukan render. Bidang `.mesin-celah` di
`assets/css/desk.css` dan `BIDANG` di `assets/js/disket.js` dihitung dari kamera
`workstation.py`. Kalau kameranya berubah, hitung ulang keduanya.
Font Bricolage Grotesque (judul), Instrument Sans (isi) dan Instrument Serif
(logo Vivastic di sampul dan kaki halaman) beserta lisensi OFL berada di
`assets/fonts/`. Tidak perlu memuat font dari CDN.

## Memeriksa perilaku

1. Di `/home#aura`, uji enam bab pada lebar 390 piksel dan desktop, termasuk
   geser vertikal, Tab, Enter, Spasi, pilihan warna, Ulangi dan Mode statis.
   Buka brief dari bab terakhir, periksa topik **Web 3D dan animasi**, lalu
   kembali dengan tombol browser. Di `#studio`, uji klik, sentuhan, geser,
   panah keyboard dan Enter. Buka studi kasus lalu kembali dengan tombol browser.
2. Di Tentang, sampul mengorbit monogram tanpa disentuh. Sampul di sisi jauh
   harus melintas di belakang ombak, dan sampul di sisi dekat boleh keluar dari
   tepi layar tanpa membuat gulir horizontal. Arahkan penunjuk ke satu sampul:
   putaran berhenti dan ketukan membuka studi kasusnya. Tekan Tab: sampul yang
   difokus maju ke depan. Gulir ke bawah dan ke atas: putaran ikut menguat.
3. Uji tanpa WebGL: poster dan tautan harus tetap bisa dipakai. Dengan
   reduced motion atau Save-Data saat masuk, pastikan `Experience-*.js` tidak
   diunduh dan empat sampul tersusun diam berdampingan dengan tautan aktif. Ulangi dengan preferensi diubah saat membaca galeri:
   posisi baca harus tetap sama.
4. Cek lebar 320, 390, 768 dan 1440 piksel setelah membuka detail dan menu
   `Lainnya`. Teks, media dan tombol tidak boleh membuat gulir horizontal.
5. Pastikan `Minta penawaran` membuka formulir, tiap layanan memilih topik
   yang tepat dan perubahan masukan membatalkan draf sebelumnya. Jangan
   mengirim pesan saat menjalankan uji otomatis.
