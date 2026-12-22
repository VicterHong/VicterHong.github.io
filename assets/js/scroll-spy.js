/**
 * Scroll Spy — tandai tautan navigasi yang sedang aktif.
 *
 * ── MASALAH (audit desain P1-6) ─────────────────────────────────────────────
 *
 * CSS sudah punya aturan `.site-nav a[aria-current="page"]` untuk halaman
 * aktif (dipakai docs.html), tapi TIDAK ada yang menandai SECTION aktif
 * saat pengunjung menggulir halaman utama. Akibatnya pengunjung tidak tahu
 * sedang berada di bagian mana — mereka harus menebak dari isi.
 *
 * ── KENAPA IntersectionObserver, BUKAN SCROLL LISTENER ──────────────────────
 *
 * Cara lama (listener scroll + hitung posisi) berarti satu callback per
 * frame untuk setiap section. Proyek ini sudah punya satu scroll-manager
 * untuk alasan itu — menambah listener baru melanggar arsitektur yang
 * sudah dibangun.
 *
 * IntersectionObserver tidak memanggil apa pun saat menggulir; browser
 * memberi tahu HANYA saat sebuah section melewati batas viewport. Jauh
 * lebih hemat, dan tidak menambah beban di jalur scroll.
 *
 * ── PREFERS-REDUCED-MOTION ──────────────────────────────────────────────────
 *
 * Modul ini TIDAK menggerakkan apa pun — ia hanya menandai tautan aktif
 * dengan atribut. Transisi warnanya ditangani CSS, dan CSS sudah mematikan
 * transisi saat reduced-motion aktif. Jadi modul ini tetap berguna dan
 * tidak perlu dimatikan.
 *
 * ── CARA MENENTUKAN "AKTIF" ─────────────────────────────────────────────────
 *
 * Section dianggap aktif kalau ia menempati bagian atas viewport. Ambang
 * `rootMargin: '-30% 0px -55% 0px'` membuat "garis aktif" berada di 30%
 * dari atas layar:
 *
 *   - Batas atas -30% : section yang baru muncul di 30% teratas dianggap aktif
 *   - Batas bawah -55%: section yang sudah lewat 45% bawah tidak lagi aktif
 *
 * Rentang 15% di tengah itu mencegah kedip saat dua section berbagi layar —
 * tanpa rentang, penanda akan berganti-ganti di titik perbatasan.
 *
 * Kalau TIDAK ada section di rentang itu (mis. di antara dua section),
 * penanda terakhir DIPERTAHANKAN. Melepas penanda di sela-sela membuat
 * navigasi terasa berkedip dan tidak menolong siapa pun.
 */

/** Ambil semua tautan nav yang menunjuk ke anchor halaman ini. */
function navLinks(scope) {
  const nav = scope.querySelector('.site-nav');
  if (!nav) return [];
  return [...nav.querySelectorAll('a[href^="#"]')];
}

/** Ambil section yang jadi target tautan nav. */
function targetSections(links, root) {
  const ids = new Set();
  for (const a of links) {
    const id = a.getAttribute('href')?.slice(1);
    if (id) ids.add(id);
  }
  const out = [];
  for (const id of ids) {
    const el = root.querySelector(`#${CSS.escape(id)}`);
    if (el) out.push(el);
  }
  return out;
}

/**
 * Aktifkan scroll spy.
 *
 * @param {Document|Element} doc  dokumen atau elemen induk
 * @returns {() => void} fungsi untuk menghentikan
 */
export function initScrollSpy(doc = document) {
  const links = navLinks(doc);
  if (!links.length) return () => {};

  const sections = targetSections(links, doc);
  if (!sections.length) return () => {};

  // Peta section → tautan, supaya penandaan O(1).
  const byId = new Map();
  for (const a of links) {
    const id = a.getAttribute('href')?.slice(1);
    if (id) byId.set(id, a);
  }

  let lastActive = null;

  const setActive = (id) => {
    if (id === lastActive) return;
    lastActive = id;
    for (const [linkId, a] of byId) {
      if (linkId === id) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    }
  };

  // Simpan section yang sedang terlihat; kalau lebih dari satu,
  // pilih yang mengandung GARIS AKTIF (30% dari atas viewport).
  const visible = new Set();

  const observer = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) visible.add(e.target);
      else visible.delete(e.target);
    }

    if (visible.size === 0) return; // pertahankan penanda terakhir

    // ── KASUS KHUSUS: HALAMAN MENTOK DI BAWAH ───────────────────────────────
    //
    // Section terakhir sering lebih pendek dari viewport. Saat pengunjung
    // menggulir sampai dasar, section itu tidak akan pernah mencapai garis
    // aktif — tidak ada ruang scroll lagi. Akibatnya section terakhir
    // TIDAK PERNAH ditandai, padahal pengunjung jelas sedang melihatnya.
    //
    // Terbukti saat uji: "Kontak" gagal ditandai karena top-nya 254px
    // sementara garis aktif di 227px.
    //
    // Solusi: kalau sudah mentok di bawah, tandai section terakhir yang
    // terlihat. Itu yang secara UX benar — pengunjung ada di dasar halaman.
    const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 4;
    if (atBottom) {
      let last = null;
      let lastTop = -Infinity;
      for (const el of visible) {
        const t = el.getBoundingClientRect().top;
        if (t > lastTop) { lastTop = t; last = el; }
      }
      if (last?.id) setActive(last.id);
      return;
    }

    // ── KENAPA "MENGANDUNG GARIS AKTIF", BUKAN "PALING ATAS" ────────────────
    //
    // Versi pertama memilih section dengan `top` terkecil (paling atas).
    // Itu SALAH dan ketahuan saat uji: ketika menggulir ke section terakhir,
    // section SEBELUMNYA masih terlihat sebagian di atas layar (bottom-nya
    // masih melewati zona aktif), jadi ia ikut "terlihat" — dan karena
    // top-nya lebih kecil, ia yang dipilih. Section yang benar-benar sedang
    // dilihat tidak pernah ditandai.
    //
    // Yang benar: section yang MENGANDUNG garis aktif. Garis itu ada di 30%
    // dari atas viewport (sesuai rootMargin). Section yang memuat garis itu
    // adalah yang sedang dibaca.
    const line = window.innerHeight * 0.30;
    let best = null;
    let bestDistance = Infinity;

    for (const el of visible) {
      const r = el.getBoundingClientRect();
      // Section ini mengandung garis aktif?
      if (r.top <= line && r.bottom > line) {
        best = el;
        break;
      }
      // Kalau tidak ada yang mengandung, pilih yang paling dekat.
      const d = Math.min(Math.abs(r.top - line), Math.abs(r.bottom - line));
      if (d < bestDistance) { bestDistance = d; best = el; }
    }

    if (best?.id) setActive(best.id);
  }, {
    rootMargin: '-30% 0px -55% 0px',
    threshold: 0,
  });

  for (const section of [...sections, ...doc.querySelectorAll('#aura, #studio')]) observer.observe(section);

  // Kalau halaman dibuka dengan hash (mis. /home#utqvwf), tandai langsung
  // tanpa menunggu scroll — pengunjung sudah "di" section itu.
  const hash = location.hash.slice(1);
  if (hash && byId.has(hash)) setActive(hash);

  return () => observer.disconnect();
}
