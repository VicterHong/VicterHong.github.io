/**
 * Data harga — satu sumber kebenaran untuk paket langganan.
 *
 * ── KENAPA DI BACKEND ──────────────────────────────────────────────────────
 * Harga yang ditulis di HTML berarti:
 *   • Harus diubah di setiap halaman yang menampilkannya
 *   • Bisa berbeda antar halaman kalau ada yang terlewat
 *   • Angka di frontend dan di sistem pembayaran bisa tidak sinkron
 *
 * Dengan data di sini, frontend hanya menampilkan apa yang dikirim server.
 * Mengubah harga = mengubah satu tempat.
 *
 * ── KENAPA ANGKA MENTAH, BUKAN TEKS ────────────────────────────────────────
 * `harga: 149` — bukan `"Rp 149"`. Angka mentah supaya frontend bisa:
 *   • Memformat sesuai lokal (Rp 149.000 vs Rp 149rb)
 *   • Menghitung total kalau nanti perlu
 *   • Membandingkan, mengurutkan, menampilkan dalam grafik
 *
 * Kalau yang dikirim string "Rp 149", semuanya harus mem-parsing teks.
 *
 * ── KENAPA enterprise TANPA ANGKA ──────────────────────────────────────────
 * Kebutuhannya berbeda-beda — jumlah proyek, lama dukungan, hak komersial.
 * Menaruh satu angka akan salah untuk hampir semua orang. Karena itu
 * `harga: null` dan frontend menampilkan teksnya.
 */

/**
 * Definisi paket.
 *
 * `urutan` menentukan tampilan kiri-ke-kanan. Angka lebih kecil = lebih kiri.
 * `unggulan: true` menandai paket yang disarankan — hanya satu yang boleh.
 */

// ══════════════════════════════════════════════════════════════════════════════
// ANGKA KUOTA DIAMBIL DARI SISTEM LANGGANAN — BUKAN DIKETIK ULANG
//
// ── BUG YANG DIPERBAIKI ──────────────────────────────────────────────────────
// Sebelumnya baris fitur berbunyi `'1 token akses per bulan'` sebagai TEKS
// biasa, sementara komentar di sebelahnya berbunyi "angka ini HARUS cocok
// dengan KUOTA_DASAR di langganan.mjs".
//
// Komentar tidak bisa menegakkan apa pun. Kalau kuota sistem diubah jadi 3,
// halaman harga tetap menjanjikan 1 — dan itu jenis kesalahan yang paling
// merugikan: pelanggan membayar berdasarkan janji yang tidak bisa dipenuhi.
//
// Sekarang angkanya diambil langsung dari KUOTA_DASAR, jadi tidak ada dua
// tempat yang bisa berbeda.
// ══════════════════════════════════════════════════════════════════════════════
import { listProjects } from './projects.mjs';
import { KUOTA_DASAR, BONUS_STAR, PAKET_BONUS_STAR, KUOTA_METRIK_GRATIS, TOTAL_METRIK_GRATIS } from './langganan.mjs';

/**
 * Baris fitur kuota token untuk sebuah paket — dihitung dari KUOTA_DASAR.
 *
 * ── KENAPA FUNGSI, BUKAN TEKS LANGSUNG ──────────────────────────────────────
 * Karena teks langsung adalah masalahnya. Dengan fungsi ini, mengubah kuota
 * di langganan.mjs otomatis mengubah halaman harga.
 */
function fiturKuota(paketId) {
  return {
    teks: `${KUOTA_DASAR[paketId]} token akses per bulan`,
    termasuk: true,
    tebal: true,
  };
}

/**
 * Baris "hasil bonus star" untuk sebuah paket — dihitung dari KUOTA_DASAR.
 *
 * ── KENAPA PAKET GRATIS BERBEDA ─────────────────────────────────────────────
 * Pengguna gratis yang memberi star mendapat PRATINJAU METRIK, bukan token —
 * sistem tidak memberi token ke paket gratis. Menuliskan "1 token" di sini
 * akan menjanjikan yang tidak bisa dipenuhi.
 */
function hasilBonusStar(paketId) {
  const kuota = KUOTA_DASAR[paketId];

  // ── BONUS STAR UNTUK GRATIS: SEBUT HASILNYA, BUKAN TAMBAHANNYA ────────────
  //
  // ── KENAPA BUKAN "Tambah 2 proyek lagi (jadi 5)" ──────────────────────────
  // Versi itu menuliskan MEKANISME: berapa yang ditambah, dan berapa hasilnya.
  // Pembaca harus menghitung sendiri untuk tahu apa yang dia dapat.
  //
  // Di kotak bonus, yang dicari pembaca adalah HASILNYA — sama seperti baris
  // paket berbayar di bawahnya yang berbunyi "Kuota bulan itu jadi 2 token",
  // bukan "tambah 1 token".
  //
  // Jadi barisnya sejajar bentuknya: semuanya menyebut hasil akhir.
  if (kuota === 0) return `Terbuka ${TOTAL_METRIK_GRATIS} proyek`;

  // Frasa harus menyebut satuan ("jadi 2 token") — versi lama "jadi 2 bulan
  // itu" bisa dibaca sebagai durasi, bukan jumlah.
  return `Kuota bulan itu jadi ${kuota + BONUS_STAR} token`;
}
// ══════════════════════════════════════════════════════════════════════════════
// ATURAN PENULISAN FITUR — BACA SEBELUM MENAMBAH PAKET
//
// ── FITUR POSITIF: TIDAK DIULANG ─────────────────────────────────────────────
// Fitur yang sudah ada di paket bawah tidak ditulis lagi di paket atas,
// karena paket atas sudah menyatakan "Mencakup seluruh fitur paket X".
//
// Mengulanginya merusak kepercayaan pada baris itu: kalau fitur paket bawah
// benar-benar tercakup, kenapa satu di antaranya ditulis lagi?
//
// ── FITUR NEGATIF: SELALU DIULANG — DAN ITU DISENGAJA ────────────────────────
// Batasan ("Belum bisa membaca kode sumber") ditulis di SETIAP paket yang
// masih memilikinya. Ini bukan kelalaian, dan jangan "dirapikan".
//
// Alasannya: "Mencakup seluruh fitur paket Gratis" hanya mencakup fitur
// POSITIF — batasan tidak ikut terbawa. Pengunjung yang membaca kartu
// Standar tidak boleh dipaksa menyimpulkan sendiri bahwa kode sumber masih
// terkunci.
//
// Efek sampingnya justru berguna: jumlah batasan berkurang di tiap tingkat
// (Gratis 3 → Standar 2 → Profesional 1 → Enterprise 0), dan pengunjung
// melihat kemajuannya sekilas.
// ══════════════════════════════════════════════════════════════════════════════
export const PAKET = [
  {
    // ── PAKET GRATIS: DITARUH PERTAMA ────────────────────────────────────────
    //
    // ── KENAPA ADA PAKET GRATIS ──────────────────────────────────────────────
    // Sistemnya SUDAH ada: pengguna tanpa langganan otomatis masuk paket
    // gratis (KUOTA_DASAR.gratis = 0), dan bisa membuka satu proyek dengan
    // memberi star. Tapi halaman harga tidak menyebutnya — jadi pengunjung
    // mengira harus membayar untuk mencoba.
    //
    // Referensi: "Three or four plans covers most SaaS products: an entry
    // plan, a plan for your core buyer, a larger team plan and an enterprise
    // path." Tanpa paket gratis, tiga paket berbayar terasa seperti tembok
    // di depan pintu masuk.
    //
    // ── KENAPA DIURUTKAN PERTAMA (KIRI) ──────────────────────────────────────
    // Alasan pertama: HARGA NOL MEMBERI KONTEKS. Melihat "Rp0" di kiri membuat
    // "Rp63.200" di sebelahnya terbaca sebagai pilihan, bukan sebagai syarat.
    //
    // Alasan kedua (dan lebih penting): paket gratis punya fitur paling
    // sedikit. Kalau ditaruh di tengah atau kanan, kolomnya terlihat seperti
    // penurunan setelah paket yang lebih lengkap. Di kiri, ia terbaca sebagai
    // titik awal yang wajar.
    //
    // ── KENAPA TIDAK DITANDAI "REKOMENDASI" ──────────────────────────────────
    // Yang unggulan tetap Profesional. Menandai paket gratis sebagai
    // rekomendasi akan bertentangan dengan tujuannya sendiri — ia pintu
    // masuk, bukan tujuan.
    id: 'gratis',
    // Nama di sini dipakai di halaman harga, struk, email, dan tagihan Midtrans.
    // Pembeli harus melihat satu nama dari awal sampai bukti bayar.
    nama: 'Sleeve Plan',

    // ── DESKRIPSI: "UNTUK SIAPA", BUKAN "APA ISINYA" ──────────────────────────
    //
    // Setiap paket gratis korporasi punya baris ini:
    //   Vercel      "The perfect starting place for your web app or personal project"
    //   Notion      "For individuals to organize personal projects and life"
    //   Cloudflare  "For personal or hobby projects that aren't business-critical"
    //
    // Baris itu melakukan kerja yang tidak bisa dilakukan daftar fitur: ia
    // membuat pengunjung MEMILIH SENDIRI, bukan membandingkan fitur satu per
    // satu. Versi pertama saya ("Untuk melihat cara kerjanya sebelum
    // memutuskan") menjelaskan NIAT, bukan ORANG — dan itu tidak membantu
    // siapa pun memutuskan.
    deskripsi: 'Untuk yang ingin menilai kualitas sebelum berkomitmen.',
    // ── HARGA: NOL, DAN ITU ANGKA SUNGGUHAN ─────────────────────────────────
    // `hargaNormal: 0` — bukan null. Bedanya penting:
    //   null → frontend menampilkan `teksHarga` ("Sesuai kebutuhan")
    //   0    → frontend menampilkan "Rp0" yang bisa dibandingkan dengan paket lain
    //
    // Kalau memakai null + teksHarga "Gratis", kolomnya tidak bisa dibandingkan
    // secara angka — dan justru itulah gunanya paket gratis di daftar harga.
    hargaNormal: 0,
    diskon: null,
    // ── CATATAN: MENJAWAB "NANTI BAYAR?" ─────────────────────────────────────
    // GitHub menulis "$0 USD per month forever" — kata "forever" ada di sana
    // dengan sengaja: kekhawatiran terbesar pada paket gratis bukan "apa
    // isinya", tapi "sampai kapan ini gratis".
    //
    // Tiga hal yang dijawab sekaligus: tidak ada kartu kredit (tidak akan
    // ditagih diam-diam), tidak ada batas waktu (tidak akan berhenti), dan
    // tidak ada kejutan.
    catatan: 'Gratis selamanya, tanpa kartu kredit',
    unggulan: false,
    lencana: null,
    cta: { teks: 'Mulai Sleeve Plan', gaya: 'seragam' },
    urutan: 0,
    fitur: [
      { teks: 'Studi kasus dan dokumentasi publik tanpa batas', termasuk: true },
      // Angka yang benar-benar terbuka hari ini. Bonus star menambah dua, tetapi
      // klaimnya belum dibuka, jadi tidak dijanjikan di kartu.
      { teks: `Hasil uji dan alur sistem ${KUOTA_METRIK_GRATIS.login} proyek`, termasuk: true, tebal: true },
      { teks: 'Demo inventaris yang bisa dicoba', termasuk: true },
      { teks: 'Simpan proyek dan bertanya di Komunitas', termasuk: true },
      { teks: 'Token akses belum termasuk', termasuk: false },
      { teks: 'Kode sumber belum termasuk', termasuk: false },
      { teks: 'Hak pakai ulang kode belum termasuk', termasuk: false },
    ],
  },
  {
    id: 'standar',
    nama: 'Tracklist Plan',
    deskripsi: 'Untuk yang ingin memahami cara kerja sistemnya sebelum memilih.',
    // ── HARGA ────────────────────────────────────────────────────────────
      // `hargaNormal` — harga patokan, selalu ditampilkan dicoret.
      // `diskon`     — potongan per periode, dalam persen.
      //
      // Harga akhir TIDAK ditulis di sini — dihitung dari hargaNormal ×
      // (100 − diskon). Satu tempat, tidak mungkin tidak sinkron.
      //
      // Angka penuh (79000), bukan dalam ribu — supaya frontend bisa
      // memformat sendiri dan tidak ada kesalahan satuan.
      hargaNormal: 79000,
      diskon: { bulanan: 20, tahunan: 25 },
      // Harga perkenalan per bulan, sejak 2026-12-23. Halaman harga mencoret
      // harga di atasnya. Untuk kembali ke harga normal, hapus baris `perkenalan`
      // di paket ini dan di Master Plan.
      perkenalan: { bulanan: 39000, tahunan: 36500 },
    catatan: 'Dibayar di muka, tanpa penagihan otomatis',
    unggulan: false,
    lencana: null,
    // ── GAYA TOMBOL: SERAGAM ─────────────────────────────────────────────
    // Ketiga kartu memakai gaya yang sama. Sebelumnya kartu unggulan
    // memakai tombol kuning solid sementara yang lain outline — terlihat
    // seperti satu kartu "dijual" dan dua lainnya tidak.
    //
    // Yang membedakan kartu unggulan sekarang: lencana, warna tepi, dan
    // glow, bukan warna tombolnya.
    cta: { teks: 'Pilih Tracklist Plan', gaya: 'seragam' },
    urutan: 1,
    fitur: [
      // Fitur paket bawah tidak diulang di sini. Lihat aturan penulisan di atas.
      { teks: 'Hasil uji semua proyek, dengan rincian setiap langkahnya', termasuk: true, tebal: true },
      { teks: 'Catatan arsitektur dan alasan di balik setiap keputusan', termasuk: true, tebal: true },
      { teks: 'README dan daftar berkas, lengkap dengan fungsinya', termasuk: true },
      { teks: 'Daftar kebutuhan sebelum memasang sistemnya', termasuk: true },
      { teks: 'PDF arsitektur dan alur sistem, terkunci dengan sandi', termasuk: true },
      fiturKuota('standar'),
      { teks: 'Dukungan email langsung dari pemilik proyek', termasuk: true },
      { teks: 'Mencakup seluruh fitur Sleeve Plan', termasuk: true },
      { teks: 'Kode sumber belum termasuk', termasuk: false },
      { teks: 'Hak pakai ulang kode belum termasuk', termasuk: false },
    ],
  },
  {
    id: 'profesional',
    nama: 'Master Plan',
    deskripsi: 'Untuk developer yang belajar dari kode produksi nyata.',
    hargaNormal: 250000,
    diskon: { bulanan: 20, tahunan: 25 },
    perkenalan: { bulanan: 99000, tahunan: 92500 },
    catatan: 'Dibayar di muka, tanpa penagihan otomatis',
    unggulan: true,
    lencana: 'Paling sering dipilih',
    cta: { teks: 'Pilih Master Plan', gaya: 'seragam' },
    urutan: 2,
    fitur: [
      { teks: 'Baca seluruh kode sumber langsung di situs', termasuk: true, tebal: true },
      { teks: 'Cari fungsi atau kata di semua berkas', termasuk: true },
      { teks: 'PDF seluruh kode sumber, terkunci dengan sandi', termasuk: true, tebal: true },
      { teks: 'Alur sistem yang terhubung ke baris kodenya', termasuk: true, tebal: true },
      fiturKuota('profesional'),
      { teks: 'Diskusi teknis langsung dengan saya, pemilik proyek', termasuk: true, tebal: true },
      { teks: 'Balasan prioritas, selalu lebih dulu', termasuk: true },
      { teks: 'Mencakup seluruh fitur Tracklist Plan', termasuk: true },
      { teks: 'Hak pakai ulang kode belum termasuk', termasuk: false },
    ],
  },
  {
    id: 'enterprise',
    nama: 'Studio Plan',
    deskripsi: 'Untuk tim yang membangun produk di atas fondasi yang sudah terbukti.',
    // null = tidak ada angka. Frontend menampilkan `teksHarga`.
    hargaNormal: null,
    diskon: null,
    teksHarga: 'Sesuai kebutuhan',
    catatan: 'Satu percakapan singkat, tanpa kewajiban',
    unggulan: false,
    lencana: null,
    cta: { teks: 'Bicara dulu', gaya: 'seragam' },
    urutan: 3,
    fitur: [
      { teks: 'Hak pakai ulang kode di produk Anda sendiri', termasuk: true, tebal: true },
      { teks: 'Akses penuh repositori privat', termasuk: true, tebal: true },
      { teks: 'Boleh dikerjakan karyawan dan kontraktor Anda', termasuk: true },
      { teks: 'Pembaruan kode selama paket aktif', termasuk: true },
      { teks: 'Kode yang sudah terpasang boleh terus dipakai setelah paket berakhir', termasuk: true },
      fiturKuota('enterprise'),
      { teks: 'Jaminan layanan yang disepakati bersama', termasuk: true },
      { teks: 'Pendampingan integrasi sampai berjalan', termasuk: true },
      { teks: 'Demo web 3D dengan nama dan warna merek Anda', termasuk: true },
      { teks: 'Kontak langsung lewat WhatsApp', termasuk: true },
      { teks: 'Mencakup seluruh fitur Master Plan', termasuk: true },
    ],
  },
];

/**
 * Baris tabel perbandingan.
 *
 * ── KENAPA TERPISAH DARI `fitur` ───────────────────────────────────────────
 * `fitur` di atas adalah daftar singkat di kartu — yang paling penting saja.
 * Tabel perbandingan menampilkan lebih banyak baris, termasuk yang tidak
 * muncul di kartu.
 *
 * `bagian` menandai baris pemisah. Baris dengan `bagian` bukan fitur —
 * nilainya tidak dibaca, hanya judul pengelompokannya.
 *
 * `nilai` berisi salah satu:
 *   true          → centang
 *   false         → strip
 *   string        → teks (mis. "8 jam")
 */
// ══════════════════════════════════════════════════════════════════════════════
// TABEL PERBANDINGAN — SATU NILAI PER PAKET, BERURUTAN
//
// ── BUG BESAR YANG DIPERBAIKI ═════════════════════════════════════════════════
// Setiap baris hanya punya TIGA nilai, padahal paketnya sudah EMPAT sejak
// paket Gratis ditambahkan. Akibatnya seluruh tabel bergeser satu kolom:
//
//   yang dibaca pengunjung        seharusnya
//   ─────────────────────────     ─────────────────────
//   Gratis      ← data Standar    Gratis      ← data Gratis
//   Standar     ← data Profesional Standar    ← data Standar
//   Profesional ← data Enterprise  Profesional ← data Profesional
//   Enterprise  ← KOSONG ("—")     Enterprise  ← data Enterprise
//
// Jadi kolom Enterprise tidak tercentang di SEMUA baris, bukan hanya beberapa.
// Yang terlihat seperti "Enterprise kurang centang" sebenarnya tabel yang
// salah baca satu kolom penuh.
//
// ── ATURAN YANG DIPAKAI SEKARANG ═════════════════════════════════════════════
//   1. Setiap baris WAJIB punya 4 nilai, urut: Gratis, Standar, Profesional,
//      Enterprise. Dijaga tes.
//   2. Paket atas tidak pernah mengurangi paket bawah. Kalau Profesional
//      centang, Enterprise juga centang. Dijaga tes.
//   3. Kolom yang lebih rendah TIDAK dicentang untuk fitur yang memang belum
//      termasuk — itu yang membuat tabelnya berguna.
// ══════════════════════════════════════════════════════════════════════════════
export const TABEL = [
  // Urutan nilai: [Gratis, Standar, Profesional, Enterprise].
  //
  // Baris pertama memakai teks, bukan centang, karena jawabannya berbeda di tiap
  // kolom. Setiap baris lain harus cocok dengan pemeriksaan di laporan.mjs dan
  // klien-routes.mjs: yang dicentang di sini benar-benar terbuka di sana.
  { fitur: 'Hasil uji dan alur sistem', nilai: [`${KUOTA_METRIK_GRATIS.login} proyek`, 'Semua proyek', 'Semua proyek', 'Semua proyek'] },
  { fitur: 'Dokumentasi publik tanpa batas', nilai: [true, true, true, true] },
  { fitur: 'Demo inventaris', nilai: [true, true, true, true] },
  { fitur: 'Rincian setiap langkah alur', nilai: [false, true, true, true] },
  { fitur: 'Catatan arsitektur', nilai: [false, true, true, true] },
  { fitur: 'README dan daftar berkas', nilai: [false, true, true, true] },
  { fitur: 'Daftar kebutuhan pemasangan', nilai: [false, true, true, true] },
  { fitur: 'PDF arsitektur dan alur', nilai: [false, true, true, true] },
  { fitur: 'Dukungan email langsung', nilai: [false, true, true, true] },
  { fitur: 'Balasan prioritas', nilai: [false, false, true, true] },

  { bagian: 'Kode sumber' },

  { fitur: 'Baca seluruh kode sumber', nilai: [false, false, true, true] },
  { fitur: 'Cari di semua berkas', nilai: [false, false, true, true] },
  { fitur: 'Alur terhubung ke baris kode', nilai: [false, false, true, true] },
  { fitur: 'PDF seluruh kode sumber', nilai: [false, false, true, true] },
  { fitur: 'Diskusi teknis langsung', nilai: [false, false, true, true] },
  { fitur: 'Akses repositori privat penuh', nilai: [false, false, false, true] },

  { bagian: 'Penggunaan' },

  { fitur: 'Token akses per bulan', nilai: ['gratis', 'standar', 'profesional', 'enterprise'].map((id) => String(KUOTA_DASAR[id])) },
  { fitur: 'Hak pakai ulang kode', nilai: [false, false, false, true] },
  { fitur: 'Dikerjakan tim dan kontraktor Anda', nilai: [false, false, false, true] },
  { fitur: 'Pembaruan kode selama aktif', nilai: [false, false, false, true] },
  { fitur: 'Jaminan layanan disepakati', nilai: [false, false, false, true] },
  { fitur: 'Pendampingan integrasi', nilai: [false, false, false, true] },
  { fitur: 'Demo web 3D bermerek', nilai: [false, false, false, true] },
  { fitur: 'Kontak WhatsApp langsung', nilai: [false, false, false, true] },
];

/**
 * Pertanyaan yang sering muncul.
 *
 * ── KENAPA DI BACKEND JUGA ─────────────────────────────────────────────────
 * Jawabannya sering menyebut harga ("Standar Rp 149rb..."). Kalau harga
 * berubah, jawabannya ikut berubah — dan itu hanya bisa dijamin kalau
 * keduanya ada di tempat yang sama.
 */
export const FAQ = [
  // ══════════════════════════════════════════════════════════════════════════
  // URUTAN FAQ: YANG PALING SERING DITANYAKAN DI ATAS
  //
  // ── KENAPA FAQ GRATIS DI NOMOR SATU ──────────────────────────────────────
  // Referensi menyebut kesalahan yang membuat pengunjung berhenti:
  // "A free plan and a free trial side by side with no guidance on which
  // to pick."
  //
  // Halaman ini punya DUA jalur untuk mencoba tanpa membayar — paket Gratis
  // dan bonus star. Dua jalur tanpa penjelasan membuat pengunjung bertanya
  // "yang mana yang saya pakai?" — dan pertanyaan tanpa jawaban adalah
  // tempat orang berhenti.
  //
  // Ditaruh di atas pertanyaan soal Enterprise karena pengunjung menghadapi
  // pilihan ini SEBELUM dia memikirkan Enterprise.
  // ══════════════════════════════════════════════════════════════════════════
  {
    tanya: 'Apa bedanya Sleeve Plan dan bonus dari memberi star?',
    jawab: 'Sleeve Plan membuka hasil uji dan alur sistem tiga proyek setelah masuk. Bonus dari star GitHub belum dibuka. Paket berbayar membuka laporan lengkap seluruh proyek selama langganan aktif.',
  },
  {
    tanya: 'Apakah Sleeve Plan gratis selamanya?',
    jawab: 'Ya. Tidak ada batas waktu, kartu kredit, atau tagihan yang menyusul. Pindah ke paket berbayar hanya kalau Anda perlu membuka kode sumber atau membuat token akses.',
  },
  {
    tanya: 'Apa bedanya Master Plan dan Studio Plan?',
    jawab: 'Master Plan membuka seluruh kode sumber untuk dibaca, dipelajari, dan didiskusikan. Studio Plan menambahkan hak memakai ulang kode di produk Anda sendiri, jaminan layanan, dan pendampingan langsung.',
  },
  {
    tanya: 'Kenapa Studio Plan tidak mencantumkan harga?',
    jawab: 'Jumlah proyek, lama dukungan, dan banyaknya penyesuaian berbeda di setiap tim. Isi formulir di halaman Studio Plan, lalu penawaran dengan harga per proyek saya kirim ke email Anda. Penawaran berlaku 30 hari.',
  },
  {
    tanya: 'Apakah langganan ditagih otomatis?',
    jawab: 'Tidak. Tracklist Plan dan Master Plan dibayar di muka untuk satu bulan atau 12 bulan. Saya kirim pengingat lewat email sebelum aksesnya berakhir. Kalau tidak diperpanjang, akses berhenti sendiri tanpa penalti. Jangka waktu Studio Plan mengikuti perjanjian.',
  },
  {
    tanya: 'Bagaimana kalau saya ingin naik paket?',
    jawab: 'Paket baru berlaku setelah pembayaran diterima. Sisa masa paket lama tidak hangus: nilainya diubah menjadi tambahan masa untuk paket baru sesuai perbandingan harga keduanya.',
  },
  {
    tanya: 'Apakah ada uji coba gratis?',
    jawab: 'Tidak ada uji coba berbatas waktu, karena Sleeve Plan tidak berakhir. Paket itu membuka hasil uji dan alur sistem tiga proyek setelah Anda masuk. Pembelian pertama paket berbayar dilindungi jaminan pengembalian dana 7 hari, yang berakhir lebih awal kalau PDF seluruh kode sumbernya diunduh.',
  },
  {
    tanya: 'Kode yang saya lihat, apakah boleh saya pakai di proyek saya?',
    jawab: 'Tracklist Plan membuka README dan daftar berkas. Master Plan membuka seluruh kode untuk dibaca dan dipelajari di situs atau lewat PDF terkunci, tetapi tidak untuk dipakai ulang di produk Anda. Studio Plan memberi hak pakai ulang di produk Anda sendiri.',
  },
  {
    tanya: 'Apa itu token akses, dan berapa yang saya dapat?',
    jawab: `Token akses membuka materi proyek dan PDF terkunci beserta sandinya, sesuai hak paket. Token Tracklist membuka PDF arsitektur, dan token Master atau Studio juga membuka PDF seluruh kodenya. Tracklist Plan memberi ${KUOTA_DASAR.standar} token per bulan, Master Plan ${KUOTA_DASAR.profesional}, dan Studio Plan ${KUOTA_DASAR.enterprise}. Buat dan cabut token sendiri di Pengaturan, tab Token akses. Tanpa langganan, ajukan permintaan di halaman proyek. Jika disetujui, token dikirim lewat email.`,
  },
  {
    tanya: 'Bagaimana cara mendapat bonus dari memberi star?',
    jawab: 'Bonus dari star belum dibuka. Bonus yang sudah pernah diterima tetap berlaku.',
  },
];

/** Judul bagian di halaman pricing. */
export const JUDUL = {
  title: 'Paket akses kode',
  sub: 'Pilih paket sesuai hak akses yang dibutuhkan. Jasa pembangunan sistem memiliki penawaran terpisah.',
  judulTabel: 'Bandingkan paket',
  subTabel: 'Semua yang Anda dapatkan di setiap paket, berdampingan.',
  judulFaq: 'Pertanyaan yang sering muncul',
  subFaq: 'Hal-hal yang biasanya ditanyakan sebelum memutuskan.',
  ctaJudul: 'Masih ragu mana yang cocok?',
  ctaSub: 'Ceritakan kebutuhan Anda, saya bantu pilihkan paket yang paling sesuai, atau buat penyesuaian kalau memang perlu.',
};

/**
 * Bangun payload lengkap untuk endpoint `/api/pricing`.
 *
 * ── KENAPA DIURUTKAN DI SINI ───────────────────────────────────────────────
 * Urutan array di JS sebenarnya sudah menentukan urutan tampil, tapi
 * mengurutkan secara eksplisit berarti urutannya tidak bergantung pada
 * urutan penulisan — kalau nanti ada yang menyisipkan paket di tengah
 * daftar, tampilannya tetap benar.
 */
/**
 * Pilihan periode pembayaran.
 *
 * ── KENAPA DI BACKEND ─────────────────────────────────────────────────────
 * Label dan urutannya ditentukan di sini supaya frontend tidak menyimpan
 * daftar kedua yang harus dijaga sinkron. Kalau nanti ada periode lain
 * (mis. 2 tahun), cukup ditambah di sini.
 *
 * `default` menentukan mana yang terpilih saat halaman dibuka. Tahunan
 * dipilih karena itu yang menguntungkan kedua pihak — pembeli dapat lebih
 * murah, pemilik dapat kepastian.
 */
export const PERIODE = {
  opsi: [
    { id: 'bulanan', label: 'Bulanan', catatan: null },
    // Catatan diskon di sini SENGAJA tidak diisi teks.
    //
    // Diskonnya berbeda per paket (Standar dan Profesional sama, tapi bisa
    // berubah nanti), dan label toggle tidak boleh mengklaim angka yang
    // mungkin tidak berlaku untuk semua paket.
    //
    // Frontend mengambil persennya dari paket itu sendiri — lihat
    // `gambarToggle()` di assets/js/pricing.js.
    { id: 'tahunan', label: 'Tahunan', catatan: null, tampilkanDiskon: true },
  ],
  default: 'tahunan',
};

/**
 * Hitung harga akhir dari harga normal dikurangi diskon.
 *
 * ── KENAPA DIHITUNG, BUKAN DITULIS ────────────────────────────────────────
 * Kalau harga akhir ditulis manual di samping persennya, keduanya bisa
 * berbeda — dan tidak ada yang tahu mana yang benar. Menghitung dari satu
 * sumber berarti perubahan harga normal otomatis ikut ke semua periode.
 *
 * `Math.round` karena harga dalam rupiah selalu bilangan bulat — tidak ada
 * harga seperti "Rp 63.200,5".
 */
function hargaSetelahDiskon(hargaNormal, persen) {
  if (hargaNormal == null) return null;
  if (!persen) return hargaNormal;
  return Math.round(hargaNormal * (100 - persen) / 100);
}

/**
 * Harga per bulan yang ditagih untuk satu periode. `sebelum` berisi harga
 * normalnya selama harga perkenalan berlaku, dan null di luar itu.
 *
 * Halaman harga, tagihan dan hitungan naik paket semuanya memakai fungsi ini.
 */
export function hargaPeriode(paket, periode) {
  const normal = hargaSetelahDiskon(paket.hargaNormal, paket.diskon?.[periode] ?? 0);
  const perkenalan = paket.perkenalan?.[periode];
  return perkenalan ? { perBulan: perkenalan, sebelum: normal } : { perBulan: normal, sebelum: null };
}

export function buildPricing() {
  const tunda = listProjects().filter((p) => p.belumRilis).map((p) => p.name).join(' dan ');
  const paket = [...PAKET].sort((a, b) => a.urutan - b.urutan).map((p) => {
    // Sisipkan harga akhir per periode — frontend tidak perlu menghitung.
    // Perhitungan di server berarti satu rumus, satu tempat.
    const bulanan = hargaPeriode(p, 'bulanan');
    const tahunan = hargaPeriode(p, 'tahunan');
    const persen = (perBulan) => (p.hargaNormal == null ? null : p.hargaNormal && Math.round((1 - perBulan / p.hargaNormal) * 100));

    return {
      ...p,
      harga: {
        normal: p.hargaNormal,
        bulanan: bulanan.perBulan,
        tahunan: tahunan.perBulan,
        sebelum: p.perkenalan ? { bulanan: bulanan.sebelum, tahunan: tahunan.sebelum } : null,
        diskonBulananPersen: persen(bulanan.perBulan),
        diskonTahunanPersen: persen(tahunan.perBulan),
      },
    };
  });

  return {
    ok: true,
    judul: JUDUL,
    periode: PERIODE,
    paket,
    // ── CARA KERJA TOKEN AKSES ─────────────────────────────────────────────
    //
    // ── KENAPA BAGIAN INI ADA ──────────────────────────────────────────────
    // Fitur token akses dan bonus star sudah dibangun, tapi halaman harga
    // tidak menyebutnya sama sekali. Akibatnya pengunjung tidak tahu:
    //   · apa yang DIDAPAT dari kuota token
    //   · bahwa memberi star memberi bonus
    //
    // Dua hal itu justru yang membedakan paket ini dari langganan biasa —
    // dan yang membuat pengunjung mau mencoba.
    //
    // ── KENAPA ISINYA DI SINI, BUKAN DI HTML ───────────────────────────────
    // Angka kuotanya (1, 5, 10) HARUS cocok dengan KUOTA_DASAR di
    // langganan.mjs. Kalau ditulis di HTML, ada dua tempat yang bisa berbeda —
    // dan halaman akan menjanjikan yang tidak bisa dipenuhi sistem.
    langkahToken: [
      {
        nomor: '01',
        judul: 'Pilih paket',
        teks: 'Pilih Tracklist Plan atau Master Plan. Studio Plan dimulai dari penawaran tertulis.',
      },
      {
        nomor: '02',
        judul: 'Buat token di Pengaturan',
        teks: 'Buka tab Token akses, beri nama, lalu pilih proyeknya. Salin nilainya saat itu juga, karena hanya tampil sekali.',
      },
      {
        nomor: '03',
        judul: 'Pakai token untuk membuka proyek',
        teks: 'Tempelkan token di halaman proyek yang sesuai dan pilih Buka. PDF terkunci dan sandinya muncul di sana, sesuai paket Anda.',
      },
    ],

    // ── BONUS STAR ─────────────────────────────────────────────────────────
    // Ditampilkan terpisah karena berlaku sampai Master Plan, termasuk yang
    // gratis — dan itulah yang membuat pengunjung mau mencoba lebih dulu.
    bonusStar: {
      judul: 'Beri star, dapat tambahan',
      teks: 'Beri star di repo GitHub portofolio, lalu klaim bonusnya di halaman Proyek Saya. Sekali per akun.',
      // Tiga baris ini menjelaskan HASIL yang berbeda per paket. Tanpa ini,
      // pengguna gratis akan mengira dia juga dapat token — padahal
      // bonusnya untuk dia adalah pratinjau metrik.
      // Hasil per paket DIHITUNG dari KUOTA_DASAR + BONUS_STAR — bukan diketik.
      // Kalau bonusnya diubah jadi 2, baris ini ikut berubah sendiri. Studio
      // Plan tidak ikut karena tokennya tidak bertambah.
      hasil: paket.filter((p) => p.id === 'gratis' || PAKET_BONUS_STAR.has(p.id)).map((p) => ({ paket: p.nama, dapat: hasilBonusStar(p.id) })),
    },
    // Nama kolom tabel diambil dari paket — supaya tidak ada daftar kedua
    // yang harus dijaga sinkron.
    kolom: paket.map((p) => ({ id: p.id, nama: p.nama, unggulan: p.unggulan })),
    tabel: TABEL,
    faq: FAQ.map((f) => (tunda && f.tanya.startsWith('Apa bedanya Master Plan') ? { ...f, jawab: `${f.jawab} ${tunda} segera hadir dan belum termasuk di paket mana pun.` } : f)),
    // Versi skema. Berguna kalau nanti bentuk payload berubah: frontend lama
    // bisa memeriksa ini dan memutuskan apakah ia mengerti bentuk barunya.
    versi: 1,
  };
}
