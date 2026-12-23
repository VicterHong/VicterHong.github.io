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
 * Bagian "Tentang" — memperkenalkan siapa pemilik portofolio SEBELUM
 * menampilkan proyek. Pembaca perlu tahu ini siapa dan bisa apa dulu.
 */
export const about = {
  paragraphs: [
    'Apa yang masih bisa dikerjakan laptop lama di rumah? Di proyek MINA, saya membuatnya bisa menerima perintah lewat Telegram. Mesinnya tetap di rumah, kendalinya ada di ponsel.',
    'Saya membuat portofolio ini agar Anda bisa menilai cara saya bekerja sebelum menghubungi saya. Pilih satu proyek, lihat keputusan yang saya ambil, lalu coba alurnya sendiri.',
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
 */
export const services = [
  {
    title: 'Otomasi alur kerja',
    body: 'Hubungkan pencatatan stok, notifikasi, dan laporan agar tim tidak perlu menyalin data antaraplikasi.',
    icon: 'activity',
  },
  {
    title: 'Bot dan integrasi',
    body: 'Terima pembaruan atau jalankan perintah dari Telegram, Discord, dan WhatsApp dengan izin sesuai peran.',
    icon: 'terminal',
  },
  {
    title: 'Sistem self-hosted',
    body: 'Jalankan aplikasi di perangkat atau server Anda, lengkap dengan panduan pemasangan, pencadangan, dan pemulihan.',
    icon: 'server',
  },
  {
    title: 'Audit aplikasi',
    body: 'Tinjau hak akses, alur data, dan penggunaan sumber daya. Prioritaskan perbaikan berdasarkan dampaknya.',
    icon: 'shield',
  },
  {
    title: 'Web 3D dan animasi',
    body: 'Perlihatkan cara kerja produk lewat model interaktif dan animasi gulir, dengan tampilan ringan untuk ponsel.',
    icon: 'layers',
  },
  {
    title: 'API dan layanan data',
    body: 'Satukan data dari sistem yang berbeda melalui API terdokumentasi, dengan validasi masukan dan pengujian otomatis.',
    icon: 'code',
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
    // Tampil di situs, tetapi kodenya belum dijual dan tokennya belum diterbitkan.
    // Server ikut membaca tanda ini (backend/src/projects.mjs).
    belumRilis: true,
    name: 'WhatsApp Family Assistant',
    subtitle: 'Asisten percakapan untuk keluarga',
    summary: 'Menjawab saat dipanggil, menyimak pesan suara, dan membaca tautan yang dibagikan. Integrasi WhatsApp tidak resmi berisiko membatasi akun.',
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
 * Proyek pendukung — disebut singkat, tanpa halaman detail.
 *
 * Semuanya sudah melewati tahap latihan: Monitoring dan EFMS Fintech dipakai
 * sungguhan. Proyek yang masih berupa latihan ada di `proyekLatihan`.
 */
export const sideProjects = [
  { name: 'Monitoring', description: 'Pemantauan bandwidth yang mengalirkan statistik jaringan ke Firebase.', stack: ['Python'] },
  // Repo privat — tanpa tautan. Kartu dirender sebagai <div>, bukan <a>,
  // supaya tidak ada tautan yang mendarat di 404 (lihat renderSideProjects).
  { name: 'EFMS Fintech', description: 'Sistem manajemen keuangan perusahaan. Kode privat.', stack: ['TypeScript'] },
];

/**
 * Proyek latihan — TIDAK ditampilkan di halaman utama.
 *
 * ── KENAPA DIPISAH DARI sideProjects ────────────────────────────────────────
 * Halaman utama sekarang menampilkan tiga sistem kelas produksi (MINA,
 * Spareparts, WhatsApp Assistant). Mencampur proyek latihan di sebelahnya
 * membuat pengunjung harus memilah sendiri mana yang serius — dan yang
 * pertama terlihat justru yang paling sederhana.
 *
 * ── KENAPA TIDAK DIHAPUS ────────────────────────────────────────────────────
 * Menghapusnya berarti menyembunyikan jejak belajar. Untuk rekruter teknis,
 * riwayat belajar itu bernilai — ia menunjukkan seseorang benar-benar
 * mengerjakan dasarnya, bukan melompat langsung ke framework.
 *
 * Jadi: dipindah, bukan dihapus. Ada di halaman Arsip, dengan catatan jujur
 * bahwa ini latihan — bukan sistem produksi.
 */
export const proyekLatihan = [
  {
    name: 'Daftar Hadir',
    description: 'Aplikasi absensi di peramban, latihan pertama saya menyambungkan antarmuka ke database awan. Dari sini saya belajar bahwa menyimpan data lebih sulit daripada menampilkannya.',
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

/**
 * Angka ringkas untuk bagian pembuka. Dihitung dari data di atas — bukan diketik manual.
 */
export function stats() {
  const all = [...projects, ...sideProjects];
  const testTotal = projects
    .flatMap((p) => p.metrics)
    .filter((m) => m.label.includes('tes'))
    .reduce((sum, m) => sum + Number(m.value.replace(/\./g, '')), 0);
  return {
    projects: all.length,
    featured: projects.filter((p) => p.featured).length,
    tests: testTotal,
    stacks: new Set(all.flatMap((p) => p.stack)).size,
  };
}
