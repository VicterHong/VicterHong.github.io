import { uploadedProjects } from './projects.generated.js';

/**
 * Data portofolio — SATU sumber kebenaran.
 *
 * Semua isi di sini diambil dari repo GitHub yang benar-benar ada (README, metadata,
 * jumlah tes). Tidak ada proyek karangan, tidak ada angka yang dibulatkan ke atas:
 * portofolio yang menyebut "231 tests" harus bisa dibuktikan dengan membuka reponya.
 *
 * Kalau sebuah angka berubah di repo, ubah di sini — dan hanya di sini.
 */

export const profile = {
  name: 'VIVASTIC',
  founder: 'Kael Anderson',
  role: 'Founder Vivastic',
  email: 'vivastic.id@gmail.com',
  tagline: 'Otomasi bisnis dan website 3D untuk pemilik usaha dan tim operasional.',
  bio: [
    'Saya membangun sistem inventaris dan bot yang bisa Anda kelola di perangkat sendiri.',
    'Di sini Anda bisa menilai keputusan teknis, mencoba demo produk, dan melihat batas setiap proyek.',
  ],
  location: 'Indonesia',
};

/**
 * Bagian "Tentang", sesudah proyek dan cara kerja. Pengunjung baru belum mengenal
 * namanya, jadi hasil kerjanya ditunjukkan lebih dulu.
 */
export const about = {
  paragraphs: [
    'Saya Kael Anderson, dan VIVASTIC saya jalankan sendiri. Pesan Anda sampai langsung ke saya, dan saya juga yang membuat sistem atau situsnya.',
    'Sebelum mulai, saya sebutkan risiko dan pilihan lainnya. Keputusan teknisnya saya catat, supaya orang lain bisa meneruskan pekerjaannya kalau suatu hari diperlukan.',
  ],
  skills: [
    { group: 'Bahasa', items: ['Python', 'JavaScript', 'TypeScript', 'SQL'] },
    { group: 'Backend', items: ['FastAPI', 'Node.js', 'PostgreSQL', 'SQLite'] },
    { group: 'Creative 3D', items: ['Three.js', 'GSAP', 'Lenis Scroll', 'Strix Pentest'] },
    { group: 'Infrastruktur', items: ['Docker', 'systemd', 'Linux', 'Cloudflare'] },
    { group: 'Integrasi', items: ['Telegram', 'Discord', 'WhatsApp', 'n8n'] },
  ],
};

/**
 * Bagian "Layanan" — apa yang bisa dikerjakan untuk calon klien.
 * Ditulis sebagai hasil yang bisa dibayangkan, bukan daftar teknologi.
 * `gambar` adalah nomor petaknya di contact-sheet.webp.
 */
export const services = [
  {
    title: 'Otomasi alur kerja',
    singkat: 'Data cukup dicatat sekali.',
    body: 'Saya menghubungkan pencatatan stok, notifikasi, dan laporan, jadi tim Anda tidak perlu menyalin data dari satu aplikasi ke aplikasi lain.',
    icon: 'activity',
    gambar: 0,
  },
  {
    title: 'Bot dan integrasi',
    singkat: 'Perintah lewat aplikasi pesan.',
    body: 'Saya membuat bot Telegram, Discord, atau WhatsApp yang mengirim kabar dan menjalankan perintah. Setiap orang hanya bisa memakai perintah yang diizinkan untuknya.',
    icon: 'terminal',
    gambar: 1,
  },
  {
    title: 'Web 3D dan animasi',
    singkat: 'Produk terlihat cara kerjanya.',
    body: 'Saya membuat halaman yang menampilkan produk Anda dalam 3D. Pengunjung bisa melihat bagian dalamnya, dan halamannya tetap ringan di ponsel.',
    icon: 'layers',
    gambar: 4,
    tautan: '/jasa-website?jenis=Halaman+produk+3D',
  },
  {
    title: 'Sistem di perangkat Anda',
    singkat: 'Berjalan di server sendiri.',
    body: 'Saya memasang aplikasinya di komputer atau server milik Anda, lengkap dengan panduan pemasangan, pencadangan, dan pemulihan.',
    icon: 'server',
    gambar: 2,
  },
  {
    title: 'API dan layanan data',
    singkat: 'Data terpisah jadi satu.',
    body: 'Saya menghubungkan sistem yang datanya masih terpisah. Data yang masuk diperiksa, dan sambungannya didokumentasikan serta diuji otomatis.',
    icon: 'code',
    gambar: 5,
  },
  {
    title: 'Audit aplikasi',
    singkat: 'Tahu apa yang diperbaiki dulu.',
    body: 'Saya memeriksa siapa yang bisa mengakses apa, ke mana data mengalir, dan bagian mana yang boros. Anda menerima daftar perbaikan, diurutkan dari dampak terbesar.',
    icon: 'shield',
    gambar: 3,
  },
];

/**
 * Proyek unggulan. `metrics` hanya berisi angka yang bisa diverifikasi dari repo.
 *
 * `gated: true` menandai proyek yang punya halaman detail dengan bagian terkunci.
 * Konten terkunci TIDAK ada di berkas ini — ia hidup di server token dan hanya
 * dikirim setelah token diverifikasi.
 */
export const projects = [
  {
    slug: 'mina',
    // Kode akses di URL publik. Kode utama 12 karakter; alias lama tetap
    // bekerja supaya tautan yang sudah dibagikan tidak mati saat rotasi.
    // URL: /s/e7kz4swubfvg/ (atau alias mana pun di daftar `access_codes`)
    access_codes: ['e7kz4swubfvg', 'xthef8ur'],
    featured: true,
    gated: true,
    name: 'MINA',
    subtitle: 'Remote Control for Your Home Machine',
    summary: 'Kendalikan komputer rumah dari Telegram, Discord, atau HTTP. Periksa status, buka aplikasi, atau nyalakan komputer bila jaringan dan perangkat mendukung Wake-on-LAN.',
    problem: 'Perangkat lama sering dianggap sampah karena tidak sanggup menjalankan alat modern. Padahal dengan desain yang hemat, ia masih bisa jadi server pribadi yang berguna.',
    highlights: [], // populated only from an entitled API response
    metrics: [],
    stack: ['Python', 'HMAC-SHA256', 'Telegram', 'Discord'],
    accent: 'amina',
    // Variasi artefak (PRD desain): tiap proyek dapat komposisi berbeda
    // supaya terlihat sebagai karya tersendiri, bukan panel seragam.
    variant: 'terminal',
  },
  {
    slug: 'spareparts',
    // Kode utama 12 karakter + alias lama yang tetap bekerja.
    // URL: /s/zsvjp554dkt4/ (atau alias mana pun di daftar `access_codes`)
    access_codes: ['zsvjp554dkt4', 'w8r69sbx'],
    gated: true,
    name: 'Spareparts Inventory System',
    subtitle: 'Inventory dan logistik untuk suku cadang alat berat',
    summary: 'Tim mencatat barang masuk dan keluar, menelusuri selisih stok, dan menerima pembaruan lewat Telegram.',
    problem: 'Pencatatan suku cadang secara manual mudah hilang dan sulit ditelusuri saat dibutuhkan.',
    highlights: [],
    metrics: [],
    stack: ['FastAPI', 'PostgreSQL', 'Docker', 'n8n', 'Telegram'],
    accent: 'parts',
    variant: 'inventory',
    // Proyek ini TIDAK punya metrics[] — artefak menampilkan label kategori,
    // bukan angka rekaan. Sesuai aturan PRD: "jangan isi artefak dengan
    // angka, log, atau percakapan rekaan."
    artLabel: 'Inventory dan logistik',
  },
  {
    slug: 'whatsapp-bot',
    // Nilai awal saja. Status sebenarnya diatur di panel admin, halaman Studio Plan.
    belumRilis: true,
    name: 'WhatsApp Family Assistant',
    subtitle: 'Asisten percakapan untuk keluarga',
    summary: 'Menjawab saat dipanggil, menyimak pesan suara, dan membaca tautan yang dibagikan. Sambungan WhatsApp-nya tidak resmi, jadi nomornya bisa dibatasi oleh WhatsApp.',
    problem: 'Bot grup biasanya berisik dan rawan diblokir. Yang ini dirancang untuk diam sampai dipanggil, dan tahan lama.',
    highlights: [],
    metrics: [],
    stack: ['Node.js', 'Baileys', 'faster-whisper', 'systemd'],
    accent: 'wa',
    variant: 'flow',
    artLabel: 'Bot keluarga',
  },
];

// Proyek dari folder server adalah daftar publik terpisah. Jangan mengubah tiga
// entri yang ditulis tangan, dan jangan menduplikasi slug proyek yang ada.
for (const p of uploadedProjects) {
  if (!projects.some((existing) => existing.slug === p.slug)) projects.push(p);
}

/**
 * Proyek di luar empat proyek utama. Keduanya hanya tampil di /arsip supaya
 * beranda berisi karya yang ditawarkan. Repo keduanya privat, jadi tanpa tautan.
 */
export const sideProjects = [
  { name: 'Monitoring', description: 'Pemantauan bandwidth yang mengalirkan statistik jaringan ke Firebase.', stack: ['Python'] },
  { name: 'EFMS Fintech', description: 'Sistem manajemen keuangan perusahaan. Kode privat.', stack: ['TypeScript'] },
];

/** Latihan dari masa belajar. Tampil di /arsip, terpisah dari proyek pendukung. */
export const proyekLatihan = [
  {
    name: 'Daftar Hadir',
    description: 'Aplikasi absensi di browser, latihan pertama saya menyambungkan antarmuka ke database awan. Dari sini saya belajar bahwa menyimpan data lebih sulit daripada menampilkannya.',
    stack: ['HTML', 'Firebase'],
  },
  {
    name: 'jsloop',
    description: 'Perulangan, kondisi, dan cara menulis kode yang bisa dibaca orang lain. Penjelasannya memakai bahasa Indonesia karena waktu itu bahan belajarnya masih sedikit.',
    stack: ['JavaScript'],
  },
  {
    name: 'strktrdata',
    description: 'Tumpukan, antrean, dan pencarian. Lanjutan dari latihan di jsloop.',
    stack: ['JavaScript'],
  },
];
