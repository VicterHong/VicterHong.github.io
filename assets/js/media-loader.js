/**
 * Media loader — gambar galeri dari backend, dengan holding state & live update.
 *
 * ── PERUBAHAN BESAR DARI VERSI SEBELUMNYA ───────────────────────────────────
 *
 * 1. GAMBAR BAWAAN DIHAPUS
 *    Versi lama punya map BAWAAN berisi 8 JPG lokal sebagai cadangan. Itu
 *    dihapus atas permintaan pemilik: kartu yang belum punya gambar harus
 *    tampil sebagai HOLDING STATE yang disengaja — bukan gambar contoh yang
 *    tidak berhubungan dengan proyeknya.
 *
 *    Alasannya kuat: gambar contoh di kartu proyek itu menyesatkan. Pengunjung
 *    melihat gambar yang tidak mewakili apa pun, dan pemilik tidak punya
 *    dorongan untuk mengunggah gambar sungguhan. Holding state yang rapi
 *    justru jujur: "gambar menyusul".
 *
 * 2. LIVE UPDATE
 *    Admin bisa mengunggah gambar kapan saja. Halaman yang sedang terbuka
 *    TIDAK perlu di-reload — modul ini memeriksa manifest secara berkala dan
 *    memasang gambar baru ke kartu yang cocok.
 *
 *    Pemeriksaan hanya jalan saat tab terlihat, dan berhenti setelah beberapa
 *    menit tanpa perubahan. Alasannya: galeri statis tidak perlu polling
 *    selamanya — itu memboroskan baterai tanpa manfaat.
 *
 * 3. HOLDING STATE
 *    Kartu tanpa gambar menampilkan: gradien aksen halus + monogram proyek +
 *    indikator "menunggu gambar". Bukan kotak hitam, bukan ikon rusak.
 */

/**
 * Ambil manifest dari backend.
 *
 * Timeout 4 detik: lebih baik lanjut dengan holding state daripada membuat
 * pengunjung menunggu galeri kosong. Galeri adalah bagian visual utama.
 *
 * Tidak pernah melempar. Kegagalan apa pun → null.
 */
export async function ambilManifest({ timeoutMs = 4000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const base = String(globalThis.window?.__API_BASE__ ?? '').replace(/\/$/, '');
    const response = await fetch(base + '/api/media/manifest', { signal: ctrl.signal, cache: 'no-store' });
    if (!response.ok) return null;
    const data = await response.json();
    if (!data?.ok || !data.aktif || !Array.isArray(data.images) || !data.images.length) return null;
    return data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Susun peta gambar untuk sekumpulan proyek.
 *
 * @param {Array<{name: string}>} proyek
 * @param {object|null} manifest  hasil ambilManifest(), boleh null
 * @returns {Map<string, {url: string, lqip: string|null}>}
 */
export function susunGambar(proyek, manifest) {
  const peta = new Map();
  if (!manifest || !manifest.images?.length) return peta;

  const normal = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const perSlug = new Map();
  for (const img of manifest.images) {
    perSlug.set(normal(img.slug), img);
    // Daftarkan juga versi label-nya — admin mungkin menamai gambar dengan
    // label yang lebih deskriptif daripada slug proyeknya.
    if (img.label) perSlug.set(normal(img.label), img);
  }

  for (const project of proyek) {
    const match = perSlug.get(normal(project.slug)) ?? perSlug.get(normal(project.name));
    if (match?.url) peta.set(project.name, match);
  }

  return peta;
}

/**
 * Pasang gambar ke elemen <img> dengan skeleton dan LQIP.
 *
 * Urutan yang terjadi saat gambar dimuat:
 *   1. Skeleton shimmer tampil (kelas .is-memuat)
 *   2. LQIP dipasang sebagai background — warna & bentuk kasar langsung terlihat
 *   3. Gambar asli diunduh; saat selesai, skeleton dilepas dan LQIP memudar
 *
 * Kalau gambar GAGAL dimuat, kelas .is-gagal dipasang — CSS menampilkan
 * holding state, bukan ikon gambar rusak.
 */
export function pasangGambar(img, { url, lqip }) {
  const media = img.closest('.spotlight-card-media');
  if (!media) return;

  // Kalau URL-nya sama dengan yang sedang tampil, tidak ada yang perlu
  // dilakukan. Ini penting untuk live update: pemeriksaan berkala tidak boleh
  // memicu kedipan pada kartu yang gambarnya tidak berubah.
  if (media.dataset.url === url && media.classList.contains('is-siap')) return;
  media.dataset.url = url;

  if (lqip) {
    // background-size: cover — LQIP 28px diperbesar mengisi seluruh kartu.
    // Karena sudah diburamkan saat dibuat, diperbesar tidak terlihat pecah.
    media.style.backgroundImage = `url("${lqip}")`;
    media.style.backgroundSize = 'cover';
    media.style.backgroundPosition = 'center';
    media.classList.add('punya-lqip');
  } else {
    media.style.backgroundImage = '';
    media.classList.remove('punya-lqip');
  }

  // Lepas status lama — gambar baru dimulai dari nol.
  media.classList.remove('is-siap', 'is-gagal');
  media.classList.add('is-memuat');

  img.addEventListener('load', () => {
    media.classList.remove('is-memuat');
    media.classList.add('is-siap');
  }, { once: true });

  img.addEventListener('error', () => {
    media.classList.remove('is-memuat');
    media.classList.add('is-gagal');
  }, { once: true });

  img.src = url;
}

/**
 * Siapkan kartu untuk HOLDING STATE — belum ada gambar sama sekali.
 *
 * Dipanggil untuk kartu yang tidak dapat entri dari susunGambar(). Menyiapkan
 * monogram dan menandai kartu supaya CSS menampilkan holding yang rapi.
 *
 * Kartu TIDAK dihapus atau disembunyikan: ia tetap bagian dari deretan, tetap
 * bisa digeser, tetap punya judul. Yang belum ada hanya gambarnya.
 */
export function pasangHolding(media, { monogram }) {
  if (!media) return;
  media.classList.add('is-holding');
  media.dataset.monogram = monogram ?? '·';
  // Hapus <img> kalau ada — holding state murni CSS, tidak butuh elemen gambar
  // yang menunggu src yang tidak akan datang.
  const img = media.querySelector('img');
  if (img) img.remove();
}

/**
 * Pemeriksa perubahan manifest — untuk LIVE UPDATE.
 *
 * ── CARA KERJA ──────────────────────────────────────────────────────────────
 * Memeriksa manifest secara berkala (default 20 detik). Kalau `updatedAt`
 * berubah, panggil callback supaya galeri memasang gambar baru.
 *
 * ── KENAPA BERKALA, BUKAN WEBSOCKET ─────────────────────────────────────────
 * WebSocket berarti koneksi terbuka terus-menerus + server harus mengelola
 * daftar klien. Untuk kasus ini (admin mengunggah gambar beberapa kali sehari),
 * itu infrastruktur berlebihan.
 *
 * Pemeriksaan 20 detik dengan respons ~1 KB jauh lebih murah: ~3 KB/menit
 * hanya saat tab terlihat, dan nol saat tab disembunyikan.
 *
 * ── KAPAN BERHENTI ──────────────────────────────────────────────────────────
 *   1. Tab disembunyikan → dijeda (tidak memboroskan baterai)
 *   2. Setelah `maksPemeriksaan` kali tanpa perubahan → berhenti total
 *   3. Pemanggil memanggil fungsi berhenti yang dikembalikan
 *
 * Pemeriksaan hanya mengunduh HEAD-like JSON kecil, bukan gambar. Gambar baru
 * hanya diunduh kalau memang ada.
 *
 * @returns {() => void} fungsi untuk menghentikan pemeriksaan
 */
export function pantauPerubahan(onBerubah, {
  intervalMs = 20000,
  maksPemeriksaan = 15,   // 15 × 20s = 5 menit tanpa perubahan → berhenti
} = {}) {
  let terakhir = null;      // updatedAt terakhir yang diketahui
  let jalan = 0;
  let timer = null;
  let berhenti = false;

  async function periksa() {
    if (berhenti) return;
    // Tab disembunyikan → lewati pemeriksaan ini, jadwalkan berikutnya.
    // Tidak dihentikan total: pengunjung mungkin kembali ke tab ini.
    if (document.visibilityState === 'hidden') return jadwalkan();

    try {
      const man = await ambilManifest({ timeoutMs: 6000 });
      const cap = man?.updatedAt ?? null;

      if (terakhir === null) {
        // Pemeriksaan pertama hanya mencatat keadaan — tidak memicu perubahan,
        // karena gambar yang ada sekarang sudah dipasang saat render awal.
        terakhir = cap;
      } else if (cap && cap !== terakhir) {
        terakhir = cap;
        jalan = 0;                     // ada perubahan → reset penghitung
        try { onBerubah(man); } catch { /* callback gagal tidak boleh menghentikan pemantauan */ }
      } else {
        jalan++;
        if (jalan >= maksPemeriksaan) {
          berhenti = true;
          return;
        }
      }
    } catch { /* jaringan gagal — coba lagi di jadwal berikutnya */ }

    jadwalkan();
  }

  function jadwalkan() {
    if (berhenti) return;
    clearTimeout(timer);
    timer = setTimeout(periksa, intervalMs);
  }

  // Mulai setelah jeda pertama, bukan langsung — render awal baru saja
  // memanggil manifest, tidak perlu memanggilnya dua kali.
  jadwalkan();

  return () => { berhenti = true; clearTimeout(timer); };
}
