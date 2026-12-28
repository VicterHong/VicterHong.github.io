/* ══ Halaman Keamanan Akun — logika ═══════════════════════════════════════════
 *
 * Tiga tugas:
 *   1. Tampilkan cara masuk yang tersambung ke akun
 *   2. Tambah passkey baru (WebAuthn)
 *   3. Hapus cara masuk, dengan konfirmasi
 *
 * ── KENAPA KONVERSI BASE64URL DITULIS DI SINI JUGA ───────────────────────────
 * auth.js punya fungsinya sendiri, tapi keduanya di dalam IIFE terpisah —
 * tidak bisa saling memanggil tanpa mengekspos ke window. Menaruh util di
 * window untuk dipakai dua halaman berbeda menciptakan ketergantungan
 * tersembunyi: mengubah auth.js bisa mematahkan halaman ini tanpa peringatan.
 *
 * Duplikasi 12 baris lebih aman daripada kopel tersembunyi.
 *
 * ── ATURAN PENGHAPUSAN ───────────────────────────────────────────────────────
 * Server MENOLAK menghapus cara masuk terakhir kalau akun tidak punya sandi.
 * Tanpa penjagaan itu, pengguna bisa mengunci dirinya sendiri di luar akun.
 * Halaman ini juga menonaktifkan tombolnya lebih dulu supaya pengguna tidak
 * perlu mencoba untuk tahu — tapi keputusan akhir tetap di server, karena
 * penjagaan yang hanya ada di klien bukan penjagaan.
 */

(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);

  // ── Nama tampilan per provider ─────────────────────────────────────────────
  //
  // Server mengirim nama teknis ('google', 'passkey'). Yang dilihat pengguna
  // harus nama yang mereka kenal. Peta ini juga tempat menambahkan provider
  // baru tanpa mengubah logika di bawah.
  const LABEL = {
    google:    { nama: 'Google',    ket: 'Masuk dengan akun Google Anda' },
    microsoft: { nama: 'Microsoft', ket: 'Masuk dengan akun Microsoft Anda' },
    apple:     { nama: 'Apple',     ket: 'Masuk dengan Apple ID' },
    github:    { nama: 'GitHub',    ket: 'Masuk dengan akun GitHub' },
    passkey:   { nama: 'Passkey',   ket: 'Sidik jari, wajah, atau PIN perangkat' },
    linkedin:  { nama: 'LinkedIn',  ket: 'Masuk dengan akun LinkedIn' },
    sso:       { nama: 'SSO perusahaan', ket: 'Lewat identitas organisasi Anda' },
    sandi:     { nama: 'Sandi',     ket: 'Email dan sandi' },
  };

  // ── Ikon per jenis ─────────────────────────────────────────────────────────
  //
  // ── SUMBER: PHOSPHOR, BUKAN GAMBAR SENDIRI ─────────────────────────────────
  // Jalur SVG di bawah diambil apa adanya dari @phosphor-icons/core@2.1.1
  // (lisensi MIT). Sebelumnya ketiga ikon ini digambar manual — hasilnya
  // stroke-width dan proporsi yang berbeda dari ikon lain di halaman yang
  // sama, sehingga terbaca seperti berasal dari dua desainer berbeda.
  //
  // ── KENAPA INLINE, BUKAN MEMUAT BERKAS ═════════════════════════════════════
  // Berkas ini dimuat sebagai <script> biasa, bukan ES module — jadi ia tidak
  // bisa `import`. Menyalin jalurnya ke sini adalah satu-satunya cara memakai
  // Phosphor tanpa mengubah cara halaman memuat skripnya.
  //
  // Alternatifnya (memuat phosphor.js terpisah) berarti satu permintaan
  // jaringan tambahan hanya untuk tiga ikon. Tidak sebanding.
  const IKON = {
    kunci: '<svg viewBox="0 0 256 256" fill="currentColor" width="18" height="18" aria-hidden="true" focusable="false"><path d="M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Zm40-104a40,40,0,1,0-65.94,30.44L88.68,172.77A8,8,0,0,0,96,184h64a8,8,0,0,0,7.32-11.23l-13.38-30.33A40.14,40.14,0,0,0,168,112ZM136.68,143l11,25.05H108.27l11-25.05A8,8,0,0,0,116,132.79a24,24,0,1,1,24,0A8,8,0,0,0,136.68,143Z"/></svg>',
    kunciSandi: '<svg viewBox="0 0 256 256" fill="currentColor" width="18" height="18" aria-hidden="true" focusable="false"><path d="M48,56V200a8,8,0,0,1-16,0V56a8,8,0,0,1,16,0Zm92,54.5L120,117V96a8,8,0,0,0-16,0v21L84,110.5a8,8,0,0,0-5,15.22l20,6.49-12.34,17a8,8,0,1,0,12.94,9.4l12.34-17,12.34,17a8,8,0,1,0,12.94-9.4l-12.34-17,20-6.49A8,8,0,0,0,140,110.5ZM246,115.64A8,8,0,0,0,236,110.5L216,117V96a8,8,0,0,0-16,0v21l-20-6.49a8,8,0,0,0-4.95,15.22l20,6.49-12.34,17a8,8,0,1,0,12.94,9.4l12.34-17,12.34,17a8,8,0,1,0,12.94-9.4l-12.34-17,20-6.49A8,8,0,0,0,246,115.64Z"/></svg>',
    perisai: '<svg viewBox="0 0 256 256" fill="currentColor" width="18" height="18" aria-hidden="true" focusable="false"><path d="M208,40H48A16,16,0,0,0,32,56v56c0,52.72,25.52,84.67,46.93,102.19,23.06,18.86,46,25.26,47,25.53a8,8,0,0,0,4.2,0c1-.27,23.91-6.67,47-25.53C198.48,196.67,224,164.72,224,112V56A16,16,0,0,0,208,40Zm0,72c0,37.07-13.66,67.16-40.6,89.42A129.3,129.3,0,0,1,128,223.62a128.25,128.25,0,0,1-38.92-21.81C61.82,179.51,48,149.3,48,112l0-56,160,0ZM82.34,141.66a8,8,0,0,1,11.32-11.32L112,148.69l50.34-50.35a8,8,0,0,1,11.32,11.32l-56,56a8,8,0,0,1-11.32,0Z"/></svg>',
    orang: '<svg viewBox="0 0 256 256" fill="currentColor" width="18" height="18" aria-hidden="true" focusable="false"><path d="M230.92,212c-15.23-26.33-38.7-45.21-66.09-54.16a72,72,0,1,0-73.66,0C63.78,166.78,40.31,185.66,25.08,212a8,8,0,1,0,13.85,8c18.84-32.56,52.14-52,89.07-52s70.23,19.44,89.07,52a8,8,0,1,0,13.85-8ZM72,96a56,56,0,1,1,56,56A56.06,56.06,0,0,1,72,96Z"/></svg>',
  };

  // Lambang penyedia sama dengan yang ada di halaman masuk.
  const LOGO = {
    google: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" fill="#34A853"/><path d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" fill="#EA4335"/></svg>',
    microsoft: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M2 2h9.5v9.5H2z" fill="#F25022"/><path d="M12.5 2H22v9.5h-9.5z" fill="#7FBA00"/><path d="M2 12.5h9.5V22H2z" fill="#00A4EF"/><path d="M12.5 12.5H22V22h-9.5z" fill="#FFB900"/></svg>',
    apple: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M17.05 12.54c-.03-2.6 2.12-3.85 2.22-3.91-1.21-1.77-3.09-2.01-3.76-2.04-1.6-.16-3.12.94-3.93.94-.81 0-2.06-.92-3.39-.9-1.74.03-3.35 1.01-4.25 2.57-1.81 3.14-.46 7.79 1.3 10.34.86 1.25 1.89 2.65 3.24 2.6 1.3-.05 1.79-.84 3.36-.84s2.01.84 3.39.81c1.4-.02 2.28-1.27 3.13-2.53.99-1.45 1.4-2.86 1.42-2.93-.03-.01-2.72-1.04-2.75-4.13zM14.5 4.9c.72-.87 1.2-2.08 1.07-3.28-1.03.04-2.28.69-3.02 1.55-.66.77-1.24 2-1.09 3.18 1.15.09 2.32-.58 3.04-1.45z" fill="currentColor"/></svg>',
    github: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 2C6.48 2 2 6.58 2 12.25c0 4.53 2.87 8.37 6.84 9.73.5.1.68-.22.68-.49v-1.7c-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.89 1.57 2.34 1.12 2.91.85.09-.66.35-1.12.63-1.37-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05a9.4 9.4 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9v2.82c0 .27.18.6.69.49A10.03 10.03 0 0 0 22 12.25C22 6.58 17.52 2 12 2z" fill="currentColor"/></svg>',
    linkedin: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zm1.78 13.02H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.72V1.72C24 .77 23.2 0 22.22 0z" fill="#0A66C2"/></svg>',
  };

  function ikonUntuk(identitas) {
    if (LOGO[identitas.provider]) return LOGO[identitas.provider];
    if (identitas.jenis === 'sandi') return IKON.kunciSandi;
    if (identitas.jenis === 'passkey') return IKON.kunci;
    if (identitas.provider === 'sso') return IKON.orang;
    return IKON.perisai;
  }

  // ── Konversi base64url ↔ byte ──────────────────────────────────────────────
  //
  // WebAuthn tidak menerima string base64 — ia butuh ArrayBuffer. Ini
  // kesalahan paling sering dan pesan galatnya (TypeError) tidak menjelaskan
  // apa pun.

  function b64keByte(nilai) {
    const s = String(nilai).replace(/-/g, '+').replace(/_/g, '/');
    const padding = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
    const biner = atob(s + padding);
    const byte = new Uint8Array(biner.length);
    for (let i = 0; i < biner.length; i += 1) byte[i] = biner.charCodeAt(i);
    return byte;
  }

  function byteKeB64(buf) {
    let biner = '';
    const byte = new Uint8Array(buf);
    for (let i = 0; i < byte.length; i += 1) biner += String.fromCharCode(byte[i]);
    return btoa(biner).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  // ── Gerak ──────────────────────────────────────────────────────────────────
  // Pegas dengan sedikit lewat batas. Peramban lama tanpa linear() memakai kurva
  // biasa. Yang digerakkan hanya translate, scale dan opacity.

  const PEGAS = CSS.supports('transition-timing-function', 'linear(0, 1)')
    ? 'linear(0, .009, .035 2.1%, .141, .281 6.7%, .723 12.9%, .938 16.7%, 1.017, 1.052, 1.061 24%, 1.052 27.4%, 1.012 36.2%, .996 44%, 1)'
    : 'cubic-bezier(.22, 1, .36, 1)';
  const gerakSistem = matchMedia('(prefers-reduced-motion: reduce)');
  const diam = () => gerakSistem.matches || document.documentElement.dataset.gerak === 'tenang';
  const gerak = (el, dari, { durasi = 620, tunda = 0, ...lain } = {}) => (diam() ? null
    : el.animate([dari, {}], { duration: durasi, delay: tunda, easing: PEGAS, fill: 'backwards', ...lain }));

  /** Munculkan elemen berurutan. Yang jauh di bawah layar tidak ikut menunggu. */
  function masuk(elemen, { x = 0, y = 14 } = {}) {
    [...elemen].forEach((el, i) => gerak(el, { opacity: 0, translate: `${x}px ${y}px` }, { tunda: Math.min(i, 9) * 45 }));
  }

  /** Lepas satu baris: ia memudar, lalu baris di bawahnya naik ke tempatnya. */
  async function lepasBaris(el) {
    const sesudah = [];
    for (let s = el.nextElementSibling; s; s = s.nextElementSibling) sesudah.push(s);
    const tinggi = el.offsetHeight;
    if (!diam()) await el.animate([{}, { opacity: 0, translate: '24px 0' }], { duration: 180, easing: 'ease-in', fill: 'forwards' }).finished;
    el.remove();
    for (const s of sesudah) gerak(s, { translate: `0 ${tinggi}px` });
  }

  // ── Pesan status ───────────────────────────────────────────────────────────

  let timerPesan = null;

  /** Pesan khusus form profil — elemennya terpisah dari #kamPesan supaya
   *  pesan form tidak bertabrakan dengan pesan halaman (mis. saat menghapus
   *  cara masuk). Dua alur berbeda, dua tempat berbeda. */
  function pesanProfil(teks, jenis = '') {
    const el = $('#kamPesanProfil');
    if (!el) return;
    el.textContent = teks;
    el.classList.toggle('is-galat', jenis === 'galat');
    el.classList.toggle('is-sukses', jenis === 'sukses');
  }

  function pesan(teks, jenis = '') {
    const el = $('#kamPesan');
    if (!el) return;

    el.textContent = teks;
    el.classList.toggle('is-galat', jenis === 'galat');
    el.classList.toggle('is-sukses', jenis === 'sukses');

    // Pesan sukses hilang sendiri: pengguna tidak perlu membersihkannya, dan
    // pesan yang menetap lama-lama terlihat seperti bagian dari halaman.
    // Pesan galat TIDAK hilang sendiri — pengguna harus sempat membacanya.
    if (timerPesan) clearTimeout(timerPesan);
    if (jenis === 'sukses') {
      timerPesan = setTimeout(() => {
        el.textContent = '';
        el.classList.remove('is-sukses');
      }, 5000);
    }
  }

  // ── Muat data ──────────────────────────────────────────────────────────────

  let identitasCache = [];
  let punyaSandi = false;
  /** Bukti yang diminta server sebelum emailnya diganti: pemilik, 2fa, sandi, email atau bantuan. */
  let buktiAkun = '';

  /** URL foto profil yang tersimpan di server ('' = belum ada unggahan). */
  let avatarTersimpan = '';

  /** Data profil terakhir — dipakai mode edit untuk mengisi form dan
   *  mengembalikannya kalau pengguna menekan Batal. */
  let profilCache = { email: '', nama: '', perusahaan: '' };

  // ── FOTO PROFIL ────────────────────────────────────────────────────────────
  //
  // ── URUTAN SUMBER AVATAR (satu arah, tidak saling menggantikan) ────────────
  //   1. Foto yang DIUNGGAH pengguna   — paling mewakili pilihannya sendiri
  //   2. Foto dari penyedia OAuth      — lebih baik daripada inisial
  //   3. Inisial otomatis dari nama    — selalu tersedia, nol penyimpanan
  //
  // ── KENAPA UNGGAHAN DIMULAI OLEH TOMBOL "SIMPAN", BUKAN SAAT MEMILIH ──────
  // Memilih berkas lalu langsung mengunggah berarti pengguna tidak punya
  // kesempatan membatalkan setelah melihat pratinjaunya. Dengan tombol
  // Simpan, ada satu langkah sadar di antaranya — dan langkah itu juga
  // tempat pesan galat muncul, bukan di tempat yang berpindah-pindah.
  //
  // ── KENAPA PRATINJAU PAKAI URL.createObjectURL ────────────────────────────
  // Ia menampilkan gambar LOKAL seketika, tanpa menunggu jaringan. Inilah
  // "aturan tiga detik": pengguna memutuskan berdasarkan apa yang ia lihat,
  // dan menunggu unggahan selesai hanya untuk melihat fotonya sendiri adalah
  // waktu yang terbuang.
  //
  // Object URL WAJIB dilepas (revokeObjectURL) saat tidak dipakai lagi —
  // kalau tidak, blob-nya tertahan di memori selama halaman terbuka.
  let berkasFotoTerpilih = null;
  let urlPratinjau = null;

  /** Batas di klien. Server tetap memeriksa ulang — ini hanya agar cepat. */
  const FOTO_MAKS_BYTE = 4 * 1024 * 1024;
  const FOTO_MAKS_SISI_MIN = 200;

  function bersihkanPratinjau() {
    if (urlPratinjau) {
      URL.revokeObjectURL(urlPratinjau);
      urlPratinjau = null;
    }
  }

  function pesanFoto(teks, jenis = '') {
    const el = $('#kamPesanFoto');
    if (!el) return;
    el.textContent = teks;
    el.classList.toggle('is-galat', jenis === 'galat');
    el.classList.toggle('is-sukses', jenis === 'sukses');
  }

  /** Tampilkan foto di kartu profil dan tombol menu. Tanpa foto, inisial dipakai. */
  function pasangGambarAvatar(sumber) {
    for (const kotak of document.querySelectorAll('.kam-avatar')) {
      kotak.querySelector('img')?.remove();
      if (!sumber) continue;
      const img = document.createElement('img');
      img.alt = '';
      img.decoding = 'async';
      img.src = sumber;
      img.addEventListener('error', () => img.remove());
      kotak.appendChild(img);
    }
  }

  function terapkanFotoServer(urlFoto, nama, email) {
    const sumber = (nama || '').trim() || (email || '').split('@')[0] || '?';
    const kata = sumber.split(/[\s._-]+/).filter(Boolean);
    const huruf = kata.length >= 2
      ? Array.from(kata[0])[0] + Array.from(kata[1])[0]
      : Array.from(sumber).slice(0, 2).join('');
    $('#kamAvatarInisial').textContent = huruf.toUpperCase();
    pasangGambarAvatar(urlPratinjau || urlFoto);
  }

  /** Menu akun di kepala halaman membaca ulang nama dan fotonya. */
  const kabariMenu = () => document.dispatchEvent(new Event('vivastic:profil'));

  // ── Paket yang sedang dipakai ──────────────────────────────────────────────

  let paketAktif = null;
  let uangKembaliSampai = null;

  const tanggalPanjang = (ms) => new Date(ms).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

  function isiPaket(paket, batasUang) {
    paketAktif = paket || null;
    uangKembaliSampai = batasUang || null;
    const jenis = SAMPUL_PAKET.has(paket?.paket) ? paket.paket : 'gratis';
    $('.kam-paket').dataset.paket = jenis;
    $('#kamPaketSampul').src = `/assets/img/edition-${jenis}-small.webp`;
    $('#kamPaketNama').textContent = NAMA_PAKET[jenis];
    if (!paketAktif) return;
    const { sisaHari } = paketAktif;
    $('#kamPaketMasa').textContent = sisaHari == null
      ? 'Aktif tanpa batas waktu.'
      : `Berlaku sampai ${tanggalPanjang(paketAktif.selesai_at)}, ${sisaHari} hari lagi.`;
    $('#kamPaketAksi').textContent = sisaHari != null && sisaHari <= 14 ? 'Perpanjang' : 'Lihat paket lain';
  }

  /**
   * Baca dimensi gambar di klien untuk menolak yang terlalu kecil SEBELUM
   * dikirim. Server tetap memeriksa ulang — ini hanya menghemat perjalanan.
   */
  function ukuranGambar(file) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const hasil = { lebar: img.naturalWidth, tinggi: img.naturalHeight };
        URL.revokeObjectURL(url);
        resolve(hasil);
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }

  async function pilihFoto(file) {
    if (!file) return;

    // Validasi cepat di klien. Pesan yang sama persis dengan server, supaya
    // pengguna tidak melihat dua versi berbeda untuk masalah yang sama.
    if (file.size > FOTO_MAKS_BYTE) {
      pesanFoto(`Foto terlalu besar. Maksimum ${Math.round(FOTO_MAKS_BYTE / 1024 / 1024)} MB.`, 'galat');
      return;
    }
    if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) {
      pesanFoto('Format tidak didukung. Pakai JPG, PNG, WebP, atau AVIF.', 'galat');
      return;
    }

    const ukuran = await ukuranGambar(file);
    if (!ukuran) {
      pesanFoto('Gambar tidak dapat dibaca. Pilih foto lain.', 'galat');
      return;
    }
    if (Math.min(ukuran.lebar, ukuran.tinggi) < FOTO_MAKS_SISI_MIN) {
      pesanFoto(
        `Foto terlalu kecil. Sisi terpendek minimal ${FOTO_MAKS_SISI_MIN}px `
        + `(foto Anda ${Math.min(ukuran.lebar, ukuran.tinggi)}px).`,
        'galat',
      );
      return;
    }

    // Simpan berkasnya, tampilkan pratinjau lokal, dan ubah tombolnya jadi
    // "Simpan foto" — pengguna melihat persis apa yang akan tersimpan.
    berkasFotoTerpilih = file;
    bersihkanPratinjau();
    urlPratinjau = URL.createObjectURL(file);
    pasangGambarAvatar(urlPratinjau);

    tampilkanAksiFoto();
    $('#kamSimpanFoto').focus();
    pesanFoto('Pratinjau foto. Simpan untuk menerapkan perubahan.');
  }

  function tampilkanAksiFoto() {
    const pratinjau = Boolean(berkasFotoTerpilih);
    $('#kamLabelFoto').hidden = pratinjau;
    $('#kamHapusFoto').hidden = pratinjau || !avatarTersimpan;
    $('#kamSimpanFoto').hidden = !pratinjau;
    $('#kamBatalFoto').hidden = !pratinjau;
  }

  function tutupPratinjau() {
    bersihkanPratinjau();
    berkasFotoTerpilih = null;
    terapkanFotoServer(avatarTersimpan, profilCache.nama, profilCache.email);
    tampilkanAksiFoto();
    pesanFoto('');
    if (document.activeElement === document.body || $('.kam-foto-aksi').contains(document.activeElement)) {
      $('#kamInputFoto').focus();
    }
  }

  async function simpanFoto() {
    const tombol = $('#kamSimpanFoto');
    const batal = $('#kamBatalFoto');
    if (!berkasFotoTerpilih || tombol.disabled) return;
    tombol.disabled = true;
    batal.disabled = true;
    tombol.textContent = 'Mengunggah…';
    pesanFoto('Mengunggah dan memproses foto…');

    try {
      const res = await fetch('/api/auth/avatar', {
        method: 'POST',
        headers: { 'content-type': berkasFotoTerpilih.type },
        credentials: 'same-origin',
        body: berkasFotoTerpilih,
      });
      const d = await res.json().catch(() => ({}));

      if (!res.ok || !d.ok) {
        pesanFoto(d.message || 'Foto tidak bisa diunggah. Coba lagi.', 'galat');
        return;
      }

      // Server sudah memproses: dipotong persegi, dikonversi WebP, EXIF
      // dibuang. Yang ditampilkan sekarang adalah HASIL SUNGGUHAN — bukan
      // pratinjau lokal. Kalau keduanya berbeda, pengguna melihat yang benar.
      if (d.url) avatarTersimpan = d.url;
      tutupPratinjau();

      pesanFoto(d.message || 'Foto profil diperbarui.', 'sukses');
      kabariMenu();
    } catch {
      pesanFoto('Tidak bisa menghubungi server.', 'galat');
    } finally {
      tombol.disabled = false;
      batal.disabled = false;
      tombol.textContent = 'Simpan foto';
    }
  }

  async function hapusFoto() {
    const tombol = $('#kamHapusFoto');
    if (tombol) tombol.disabled = true;
    pesanFoto('Menghapus…', '');
    try {
      const res = await fetch('/api/auth/avatar', { method: 'DELETE', credentials: 'same-origin' });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) {
        pesanFoto(d.message || 'Tidak bisa menghapus foto.', 'galat');
        return;
      }
      avatarTersimpan = '';
      tutupPratinjau();
      pesanFoto(d.message || 'Foto profil dihapus.', 'sukses');
      kabariMenu();
    } catch {
      pesanFoto('Tidak bisa menghubungi server.', 'galat');
    } finally {
      if (tombol) tombol.disabled = false;
    }
  }

  /** Isi kartu identitas (avatar + nama + email) di panel Profil. */
  function isiIdentitas(nama, email) {
    const n = (nama || '').trim();
    const e = (email || '').trim();

    const elNama = $('#kamIdentitasNama');
    const elEmail = $('#kamIdentitasEmail');
    if (elNama) elNama.textContent = n || 'Pengguna';
    if (elEmail) elEmail.textContent = e;

    // Foto unggahan menang atas avatar inisial. `avatarTersimpan` diisi dari
    // respons /api/auth/profil — jadi urutan sumbernya ditentukan server,
    // bukan ditebak klien.
    terapkanFotoServer(avatarTersimpan, n, e);

    tampilkanAksiFoto();
  }

  function isiPerusahaan(perusahaan) {
    const nama = (perusahaan || '').trim();
    $('#kamPerusahaan').textContent = nama;
    $('#kamBarisPerusahaan').hidden = !nama;
  }

  // ══ RIWAYAT PEMBELIAN ═══════════════════════════════════════════════════════
  //
  function rupiah(n) {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
    }).format(Number(n) || 0);
  }

  /** Label status yang bisa dibaca manusia. */
  // Nama yang dilihat pembeli di halaman harga, bukan nama tier di database.
  const NAMA_PAKET = {
    gratis: 'Sleeve Plan', standar: 'Tracklist Plan', profesional: 'Master Plan', enterprise: 'Studio Plan',
  };

  const SAMPUL_PAKET = new Set(Object.keys(NAMA_PAKET));

  const STATUS_BAYAR = {
    pending:  { teks: 'Menunggu pembayaran', kelas: 'is-menunggu' },
    // Nilainya mengikuti STATUS di backend/src/checkout.mjs.
    dibayar:  { teks: 'Dibayar',             kelas: 'is-sukses' },
    gagal:    { teks: 'Gagal',               kelas: 'is-gagal' },
    kedaluwarsa: { teks: 'Kedaluwarsa',      kelas: 'is-gagal' },
    dikembalikan: { teks: 'Dana dikembalikan', kelas: 'is-gagal' },
  };

  async function muatPembelian() {
    const daftar = $('#kamPembelian');
    const kosong = $('#kamBayarKosong');
    if (!daftar) return;

    const data = await ambil('/api/auth/pembelian');
    const beli = Array.isArray(data.pembelian) ? data.pembelian : [];

    daftar.innerHTML = '';

    if (!beli.length) {
      if (kosong) kosong.hidden = false;
      return;
    }

    if (kosong) kosong.hidden = true;

    for (const b of beli) {
      const li = document.createElement('li');
      li.className = 'kam-item';

      const st = STATUS_BAYAR[b.status] || { teks: '', kelas: '' };

      const sampul = document.createElement('span');
      sampul.className = 'kam-ikon';
      const gambar = document.createElement('img');
      gambar.src = `/assets/img/edition-${SAMPUL_PAKET.has(b.tier) ? b.tier : 'gratis'}-small.webp`;
      gambar.alt = '';
      gambar.width = 56;
      gambar.height = 56;
      sampul.append(gambar);

      const isi = document.createElement('div');
      isi.className = 'kam-item-isi';
      const judul = document.createElement('p');
      judul.className = 'kam-item-judul';
      judul.textContent = NAMA_PAKET[b.tier] || 'Paket';
      const lencana = document.createElement('span');
      lencana.className = 'kam-lencana ' + st.kelas;
      lencana.textContent = st.teks;
      judul.append(' ', lencana);
      const ket = document.createElement('p');
      ket.className = 'kam-item-ket';
      ket.textContent = [rupiah(b.jumlah), b.periode].filter(Boolean).join(', ');
      const kapan = document.createElement('p');
      kapan.className = 'kam-item-ket';
      kapan.textContent = waktuRingkas(b.dibayar_pada || b.dibuat_pada, { jam: false });
      isi.append(judul, ket, kapan);
      li.append(sampul, isi);

      if (b.dibayar_pada && ['dibayar', 'dikembalikan'].includes(b.status)) {
        const bukti = buat('button', 'kam-tombol-kecil', 'Bukti');
        bukti.type = 'button';
        bukti.setAttribute('aria-label', `Unduh bukti pembayaran ${NAMA_PAKET[b.tier] || ''} ${kapan.textContent}`);
        bukti.addEventListener('click', () => unduhBukti(b.id, bukti));
        li.append(bukti);
      }
      if (b.id) {
        const rincian = document.createElement('a');
        rincian.className = 'kam-tombol-kecil';
        rincian.href = '/pesanan?order_id=' + encodeURIComponent(b.id);
        rincian.textContent = b.status === 'pending' ? 'Lanjutkan' : 'Rincian';
        rincian.setAttribute('aria-label', `${rincian.textContent} pesanan ${NAMA_PAKET[b.tier] || ''} ${kapan.textContent}`);
        li.append(rincian);
      }
      daftar.appendChild(li);
    }
  }

  /** Diunduh lewat fetch, supaya kegagalannya bisa dijelaskan di halaman ini. */
  async function unduhBukti(id, tombol) {
    tombol.disabled = true;
    tombol.textContent = 'Menyiapkan…';
    try {
      const res = await fetch(`/api/auth/pembelian/${encodeURIComponent(id)}/bukti`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message);
      simpanBerkas(await res.blob(), `vivastic-bukti-${id.slice(4, 12)}.pdf`);
      toast('Bukti pembayaran diunduh.', 'sukses');
    } catch (err) {
      toast(err.message && !/fetch/i.test(err.message) ? err.message : 'Bukti belum bisa diunduh. Coba lagi.', 'galat');
    } finally {
      tombol.disabled = false;
      tombol.textContent = 'Bukti';
    }
  }

  function simpanBerkas(isi, nama) {
    const tautan = buat('a');
    tautan.href = URL.createObjectURL(isi);
    tautan.download = nama;
    tautan.click();
    setTimeout(() => URL.revokeObjectURL(tautan.href), 10_000);
  }

  /** Paket yang berjalan: masa, jatah token dan jaminan uang kembali di satu tempat. */
  async function muatRincianPaket() {
    const { paket, kuota } = await ambil('/api/klien/ringkasan');
    const berbayar = paketAktif?.paket;
    const hari = paketAktif?.sisaHari;
    const baris = [
      ['Paket', NAMA_PAKET[paket] ?? 'Sleeve Plan'],
      ['Berlaku sampai', !berbayar ? 'Tanpa batas waktu' : paketAktif.selesai_at ? `${tanggalPanjang(paketAktif.selesai_at)}, ${hari} hari lagi` : 'Tanpa batas waktu'],
      ['Token akses bulan ini', kuota.total ? `${kuota.sisa} dari ${kuota.total} tersisa` : 'Belum termasuk'],
      berbayar && ['Jaminan uang kembali', uangKembaliSampai ? `Sampai ${tanggalPanjang(uangKembaliSampai)}` : 'Sudah berakhir'],
    ].filter(Boolean);
    const daftar = buat('dl', 'kam-daftar');
    for (const [label, nilai] of baris) {
      const b = buat('div', 'kam-baris');
      b.append(buat('dt', '', label), buat('dd', '', nilai));
      daftar.append(b);
    }
    const aksi = buat('div', 'kam-kartu-aksi');
    const tautan = (teks, href, utama) => {
      const a = buat('a', `kam-tombol-kecil${utama ? ' is-utama' : ''}`, teks);
      a.href = href;
      aksi.append(a);
    };
    if (berbayar === 'enterprise') tautan('Buka Studio', '/studio-plan', true);
    else tautan(!berbayar ? 'Lihat paket' : hari != null && hari <= 14 ? 'Perpanjang' : 'Bandingkan paket', '/pricing', !berbayar || hari <= 14);
    if (uangKembaliSampai) tautan('Ajukan pengembalian', '/syarat#pengembalian');
    $('#kamRincianPaket').replaceChildren(daftar, aksi);
  }

  // ══ PEMUATAN MALAS ══════════════════════════════════════════════════════════
  // Satu peta fungsi pemuat per panel — bukan satu variabel per tab, yang
  // berarti tujuh baris harus dijaga sinkron dan mudah terlupa.
  //
  // Dimuat saat tab DIBUKA: profil dipakai setiap kunjungan, tab lain hanya
  // sesekali. Memuat semuanya bersamaan memperlambat halaman yang paling
  // sering dibuka.
  const pemuat = {};

  // Satu panel boleh punya beberapa pemuat, misalnya cara masuk dan status 2FA.
  function daftarPemuat(panelId, fn, wadah = '') {
    let sudah = false;
    // `paksa` memuat ulang setelah aksi yang mengubah data di server.
    const muat = async (paksa = false) => {
      if (sudah && !paksa) return;
      sudah = true;
      const tempat = wadah && $(wadah);
      if (tempat && !tempat.children.length) pasangKerangka(tempat);
      try {
        await fn();
        tempat?.removeAttribute?.('aria-busy');
      } catch {
        sudah = false;   // gagal, boleh coba lagi
        if (tempat?.getAttribute('aria-busy')) pasangGagal(tempat, muat);
      }
    };

    if (!pemuat[panelId]) pemuat[panelId] = [];
    pemuat[panelId].push(muat);
  }

  /** Ambil JSON dan lempar galat kalau gagal, supaya pemuatnya tahu. */
  async function ambil(url) {
    const res = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
    const data = await res.json();
    if (!res.ok || data.ok === false) throw new Error(`${url} ${res.status}`);
    return data;
  }

  async function kirim(url, isi) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(isi),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok && data.ok !== false, data };
  }

  function buat(tag, kelas, teks) {
    const el = document.createElement(tag);
    if (kelas) el.className = kelas;
    if (teks != null) el.textContent = teks;
    return el;
  }

  /** Tiga baris tulang dengan bentuk yang sama seperti baris aslinya. */
  function pasangKerangka(tempat) {
    const senarai = tempat.matches('ul') ? tempat : buat('ul', 'kam-senarai kam-kartu');
    for (let i = 0; i < 3; i++) {
      const li = buat('li', 'kam-item kam-kerangka');
      li.setAttribute('aria-hidden', 'true');
      const isi = buat('div', 'kam-item-isi');
      isi.append(buat('span', 'kam-garis-tulang'), buat('span', 'kam-garis-tulang'));
      li.append(buat('span', 'kam-ikon'), isi);
      senarai.append(li);
    }
    if (senarai !== tempat) tempat.append(senarai);
    tempat.setAttribute('aria-busy', 'true');
  }

  function pasangGagal(tempat, muat) {
    const baris = buat(tempat.matches('ul') ? 'li' : 'div', 'kam-kosong');
    baris.setAttribute('role', 'alert');
    const ulang = buat('button', 'kam-tombol-kecil', 'Coba lagi');
    ulang.type = 'button';
    ulang.addEventListener('click', () => {
      tempat.replaceChildren();
      muat();
    });
    baris.append(buat('p', 'kam-kosong-judul', 'Belum bisa dimuat'), buat('p', 'kam-kosong-teks', 'Periksa koneksi Anda, lalu coba lagi.'), ulang);
    tempat.replaceChildren(baris);
    tempat.removeAttribute('aria-busy');
  }

  /** Format tanggal + jam ringkas. */
  /**
   * Format waktu ringkas. `{ jam: false }` untuk tanggal saja.
   *
   * ── KENAPA SATU FUNGSI, BUKAN DUA ──────────────────────────────────────────
   * Sebelumnya ada `waktuRingkas()` dan `waktuRingkas()` — dua fungsi yang
   * berbeda HANYA pada apakah jam ditampilkan. Duplikasi seperti ini berbahaya
   * bukan karena ukurannya, tapi karena perbaikannya harus dilakukan dua kali:
   * ubah format bulan di satu tempat, yang lain tertinggal.
   */
  function waktuRingkas(ms, { jam = true } = {}) {
    if (!ms) return jam ? 'Tidak tercatat' : '';
    const opsi = { day: 'numeric', month: 'short', year: 'numeric' };
    if (jam) { opsi.hour = '2-digit'; opsi.minute = '2-digit'; }
    return new Date(ms).toLocaleString('id-ID', opsi);
  }

  // ── SESI AKTIF ─────────────────────────────────────────────────────────────
  //
  // ── POLA YANG DIIKUTI (GitHub / Google / Stripe "Active sessions") ─────────
  // Empat hal yang membuat daftar sesi terbaca cepat:
  //   1. IKON perangkat — mata menemukan "yang mana ponsel" sebelum membaca
  //   2. META DUA BARIS — lokasi/waktu di baris terpisah dari nama perangkat,
  //      bukan digabung jadi satu kalimat panjang yang harus diurai
  //   3. WAKTU RELATIF — "2 menit lalu" jauh lebih berguna daripada tanggal
  //      absolut saat pertanyaannya "apakah ini baru?"
  //   4. PERANGKAT INI ditandai NETRAL (abu), bukan kuning — kuning di palet
  //      ini berarti "perhatikan", padahal perangkat ini justru yang paling
  //      tidak perlu diperhatikan.
  const IKON_PERANGKAT = {
    ponsel: '<svg viewBox="0 0 256 256" fill="currentColor" width="18" height="18" aria-hidden="true" focusable="false"><path d="M176,16H80A24,24,0,0,0,56,40V216a24,24,0,0,0,24,24h96a24,24,0,0,0,24-24V40A24,24,0,0,0,176,16ZM72,64H184V192H72Zm8-32h96a8,8,0,0,1,8,8v8H72V40A8,8,0,0,1,80,32Zm96,192H80a8,8,0,0,1-8-8v-8H184v8A8,8,0,0,1,176,224Z"/></svg>',
    tablet: '<svg viewBox="0 0 256 256" fill="currentColor" width="18" height="18" aria-hidden="true" focusable="false"><path d="M192,24H64A24,24,0,0,0,40,48V208a24,24,0,0,0,24,24H192a24,24,0,0,0,24-24V48A24,24,0,0,0,192,24ZM56,72H200V184H56Zm8-32H192a8,8,0,0,1,8,8v8H56V48A8,8,0,0,1,64,40ZM192,216H64a8,8,0,0,1-8-8v-8H200v8A8,8,0,0,1,192,216Z"/></svg>',
    desktop: '<svg viewBox="0 0 256 256" fill="currentColor" width="18" height="18" aria-hidden="true" focusable="false"><path d="M208,40H48A24,24,0,0,0,24,64V176a24,24,0,0,0,24,24h72v16H96a8,8,0,0,0,0,16h64a8,8,0,0,0,0-16H136V200h72a24,24,0,0,0,24-24V64A24,24,0,0,0,208,40ZM48,56H208a8,8,0,0,1,8,8v80H40V64A8,8,0,0,1,48,56ZM208,184H48a8,8,0,0,1-8-8V160H216v16A8,8,0,0,1,208,184Z"/></svg>',
  };

  /**
   * Pilih ikon perangkat.
   *
   * ── KENAPA MENERIMA `jenis` DULU, BUKAN MENEBAK DARI TEKS ──────────────────
   * Server sekarang mengirim `jenis` ('ponsel' | 'tablet' | 'komputer') yang
   * dihitung dari User-Agent. Itu lebih akurat daripada menebak dari teks
   * perangkat: "Chrome di Android" bisa berarti ponsel ATAU tablet, dan
   * menebaknya dari kata "Android" akan salah untuk tablet.
   *
   * Tebakan dari teks tetap ada sebagai cadangan untuk sesi lama yang dibuat
   * sebelum `jenis` dikirim server.
   */
  function ikonPerangkat(jenisAtauNama) {
    const s = String(jenisAtauNama || '').toLowerCase();
    // Jalur utama: nilai pasti dari server.
    if (s === 'ponsel') return IKON_PERANGKAT.ponsel;
    if (s === 'tablet') return IKON_PERANGKAT.tablet;
    if (s === 'komputer') return IKON_PERANGKAT.desktop;
    // Cadangan: tebak dari teks nama perangkat (sesi lama).
    if (s.includes('ipad') || s.includes('tablet')) return IKON_PERANGKAT.tablet;
    if (s.includes('ios') || s.includes('android')) return IKON_PERANGKAT.ponsel;
    return IKON_PERANGKAT.desktop;
  }

  /**
   * Waktu relatif — "baru saja", "5 menit lalu", "3 hari lalu".
   *
   * ── KENAPA INI LEBIH BAIK DARIPADA TANGGAL ────────────────────────────────
   * Pertanyaan yang membawa pengguna ke daftar ini bukan "kapan tepatnya?"
   * melainkan "apakah ini baru?". "2 menit lalu" menjawabnya seketika;
   * "10 Okt 2026, 03.42" memaksa pengguna menghitung sendiri selisihnya.
   *
   * Tanggal lengkap tetap disimpan di `title` — kalau pengguna memang butuh
   * presisi, ia ada di sana tanpa membebani tampilan.
   */
  function waktuRelatif(ms) {
    if (!ms) return '';
    const detik = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (detik < 60) return 'baru saja';
    const menit = Math.round(detik / 60);
    if (menit < 60) return `${menit} menit lalu`;
    const jam = Math.round(menit / 60);
    if (jam < 24) return `${jam} jam lalu`;
    const hari = Math.round(jam / 24);
    if (hari < 30) return `${hari} hari lalu`;
    const bulan = Math.round(hari / 30);
    if (bulan < 12) return `${bulan} bulan lalu`;
    return `${Math.round(bulan / 12)} tahun lalu`;
  }

  /**
   * Susun lokasi dari data Cloudflare.
   *
   * ── KENAPA "Perkiraan" DISEBUT DI UI ───────────────────────────────────────
   * Lokasi ini berasal dari IP, yang menunjuk titik keluar ISP — bukan
   * perangkat. Pengguna di Jakarta dengan ISP yang egress-nya di Surabaya akan
   * melihat "Surabaya".
   *
   * Menyebutnya "Lokasi" akan membuat selisih itu terbaca sebagai penyusupan.
   * Menyebutnya "Perkiraan lokasi" membuat pengguna tahu bahwa selisih wajar.
   */
  function teksLokasi(x) {
    const bagian = [...new Set([x.kota, x.wilayah])].filter(Boolean); // Jakarta, Jakarta
    if (bagian.length) return bagian.join(', ');
    // Negara saja masih berguna kalau kota tidak tersedia.
    if (x.negara) return x.negara;
    return '';
  }

  daftarPemuat('panelSesi', async () => {
    const d = await ambil('/api/auth/sesi');
    if (!Array.isArray(d.sesi)) return;
    // Perangkat yang sedang dipakai selalu paling atas.
    const sesi = d.sesi.sort((a, b) => b.sekarang - a.sekarang);
    isiAmanSesi(d);
    isiSlot(sesi, d.batas);
    pasangLama(d.lama_jam);

    const daftar = $('#kamSesi');
    const kosong = $('#kamSesiKosong');
    const tombolSemua = $('#kamCabutSemua');
    if (!daftar) return;

    daftar.innerHTML = '';
    if (!sesi.length) {
      if (kosong) kosong.hidden = false;
      if (tombolSemua) tombolSemua.hidden = true;
      return;
    }
    if (kosong) kosong.hidden = true;

    /** Hitung sesi lain yang masih bisa dicabut (untuk tombol massal). */
    const lain = sesi.filter((x) => !x.sekarang && x.pengenal).length;
    if (tombolSemua) {
      tombolSemua.hidden = false;
      tombolSemua.textContent = labelCabutSemua(lain);
      tombolSemua.disabled = false;
    }

    for (const x of sesi) {
      const li = document.createElement('li');
      // Kelas tambahan menandai perangkat ini — dipakai CSS untuk latar samar
      // dan garis kiri, sehingga barisnya terbaca sebagai "kamu di sini"
      // tanpa perlu membaca lencananya.
      li.className = 'kam-item kam-item-sesi' + (x.sekarang ? ' is-sekarang' : '');

      // ── IKON PERANGKAT ──────────────────────────────────────────────────────
      const ikon = document.createElement('span');
      ikon.className = 'kam-ikon';
      ikon.setAttribute('aria-hidden', 'true');
      // `x.jenis` dari server: 'ponsel' | 'tablet' | 'komputer'. Memakai ini
      // (bukan menebak dari teks perangkat) berarti tablet tidak salah dapat
      // ikon ponsel.
      ikon.innerHTML = ikonPerangkat(x.jenis || x.perangkat);

      const isi = document.createElement('div');
      isi.className = 'kam-item-isi';

      const judul = document.createElement('p');
      judul.className = 'kam-item-judul';
      judul.textContent = x.perangkat || 'Perangkat tidak dikenal';

      isi.append(judul);

      const tempat = [teksLokasi(x), String(x.org || '').trim()].filter(Boolean).join(', ');
      const kapan = x.sekarang
        ? 'Sedang dipakai'
        : x.terakhir_aktif ? `Terakhir aktif ${waktuRelatif(x.terakhir_aktif)}` : 'Belum pernah dipakai';
      for (const teks of [tempat, `${kapan}, masuk sejak ${waktuRingkas(x.dibuat_pada, { jam: false })}`]) {
        if (!teks) continue;
        const ket = document.createElement('p');
        ket.className = 'kam-item-ket';
        ket.textContent = teks;
        isi.append(ket);
      }

      li.append(ikon, isi);

      if (x.sekarang) {
        const l = document.createElement('span');
        l.className = 'kam-lencana is-netral';
        l.textContent = 'Perangkat ini';
        judul.append(' ', l);
        const keluar = buat('button', 'kam-tombol-kecil', 'Keluar');
        keluar.type = 'button';
        keluar.setAttribute('aria-label', 'Keluar dari perangkat ini');
        keluar.addEventListener('click', () => keluarDariSini(keluar));
        li.append(keluar);
      } else if (x.pengenal) {
        // ── TOMBOL CABUT ────────────────────────────────────────────────────
        // Instruksi "cabut yang tidak Anda kenali" tidak ada artinya tanpa
        // tombolnya. Sesi sekarang TIDAK diberi tombol: mencabutnya berarti
        // pengguna langsung terlempar keluar — untuk itu sudah ada tombol
        // Keluar, dan jalurnya berbeda.
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kam-tombol-kecil';
        btn.textContent = 'Cabut';
        btn.setAttribute('aria-label', `Cabut sesi ${x.perangkat || 'ini'}`);
        btn.addEventListener('click', () => konfirmasiCabutSesi(x, li));
        li.appendChild(btn);
      }
      daftar.appendChild(li);
    }
    masuk(daftar.children);
  }, '#kamSesi');

  async function keluarDariSini(tombol) {
    tombol.disabled = true;
    const { ok } = await kirim('/api/token/logout', {}).catch(() => ({}));
    if (ok) { location.replace('/sign-in'); return; }
    tombol.disabled = false;
    toast('Belum bisa keluar. Periksa koneksi Anda, lalu coba lagi.', 'galat');
  }

  /** Satu kotak per jatah perangkat. Yang terisi memuat ikon perangkatnya. */
  function isiSlot(sesi, batas) {
    const jatah = Math.max(batas, sesi.length);
    $('#kamSlotAngka').textContent = `${sesi.length} dari ${jatah} perangkat dipakai`;
    // Akun dengan jatah sangat besar cukup membaca angkanya.
    $('#kamSlot').replaceChildren(...Array.from({ length: Math.min(jatah, 6) }, (_, i) => {
      const kotak = buat('span', sesi[i] ? 'is-terisi' : '');
      if (sesi[i]) {
        kotak.innerHTML = ikonPerangkat(sesi[i].jenis || sesi[i].perangkat);
        gerak(kotak.firstElementChild, { opacity: 0, scale: 0.4 }, { tunda: 120 + i * 90 });
      }
      return kotak;
    }));
  }

  let lamaJam = 0;
  function pasangLama(jam) {
    lamaJam = jam;
    for (const p of document.querySelectorAll('#kamLama input')) p.checked = Number(p.value) === jam;
  }

  /** Simpan pilihan seketika, kembalikan kalau server menolak. */
  function initLamaSesi() {
    const wadah = $('#kamLama');
    wadah.addEventListener('change', async (e) => {
      const jam = Number(e.target.value);
      const lebihPendek = jam < lamaJam;
      wadah.disabled = true;
      const { ok } = await kirim('/api/auth/sesi/lama', { jam }).catch(() => ({}));
      wadah.disabled = false;
      pasangLama(ok ? jam : lamaJam);
      wadah.querySelector(':checked')?.focus();
      if (!ok) {
        toast('Belum tersimpan. Coba lagi.', 'galat');
        return;
      }
      toast(lebihPendek ? 'Tersimpan. Berlaku sekarang di semua perangkat.' : 'Tersimpan. Berlaku mulai masuk berikutnya.', 'sukses');
      if (lebihPendek) await muatUlangSesi();
    });
  }

  /**
   * Konfirmasi sebelum mencabut sesi.
   *
   * ── KENAPA PAKAI KONFIRMASI, PADAHAL SEBELUMNYA TIDAK ─────────────────────
   * Tombol "Cabut" berdiri tepat di samping teks yang bisa disalahbaca, dan
   * tindakannya tidak bisa dibatalkan — perangkat lain langsung terlempar
   * keluar. GitHub dan Google sama-sama memakai konfirmasi di sini. Yang
   * dihindari bukan klik yang salah, tapi klik yang BENAR pada perangkat
   * yang salah.
   */
  function konfirmasiCabutSesi(x, li) {
    const nama = x.perangkat || 'perangkat ini';
    const tempat = [x.negara, x.ip].filter(Boolean).join(', ');
    bukaDialog(
      `Sesi di ${nama}${tempat ? ` (${tempat})` : ''} akan dicabut. `
      + 'Perangkat itu harus masuk ulang. Tindakan ini tidak bisa dibatalkan.',
      async () => {
        const tombol = $('#kamDialogHapus');
        tombol.disabled = true;
        tombol.textContent = 'Mencabut…';
        try {
          const r = await fetch('/api/auth/sesi/cabut', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ pengenal: x.pengenal }),
          });
          const d = await r.json().catch(() => ({}));
          if (r.ok) {
            pesanPanel('#kamPesanSesi', d.message || 'Sesi dicabut.', 'sukses');
            tutupDialog();
            await lepasBaris(li);
            // Jumlah, jatah dan tombol massal dihitung ulang dari server.
            await muatUlangSesi();
          } else {
            pesanPanel('#kamPesanSesi', d.message || 'Gagal mencabut sesi.', 'galat');
          }
        } catch {
          pesanPanel('#kamPesanSesi', 'Tidak bisa menghubungi server.', 'galat');
        } finally {
          tombol.disabled = false;
          tombol.textContent = 'Hapus';   // kembali ke label bawaan dialog
          tutupDialog();
        }
      },
      { judul: 'Cabut sesi ini?', labelTombol: 'Cabut sesi' },
    );
  }

  /**
   * Tanpa sesi lain, tombolnya tetap berguna: sesi penyusup bisa sudah habis
   * sebelum emailnya dibaca, sedangkan perambannya masih dikenal.
   */
  const labelCabutSemua = (lain) => (lain ? `Cabut ${lain} perangkat lain` : 'Lupakan browser lain');

  /** Muat ulang daftar sesi dari server (dipakai setelah aksi massal). */
  async function muatUlangSesi() {
    if (pemuat.panelSesi) {
      for (const muat of pemuat.panelSesi) await muat(true);
    }
  }

  /** Kejadian yang menyebut nama penyedianya. */
  const LEWAT = {
    auth_oauth_masuk: 'Masuk lewat ',
    auth_oauth_daftar: 'Akun dibuat lewat ',
    auth_oauth_sambung: 'Cara masuk ditambah: ',
    auth_identitas_hapus: 'Cara masuk dihapus: ',
  };
  const HASIL_BIASA = new Set(['ok', 'sukses', 'akun_baru', 'dikirim']);
  const HASIL = {
    gagal: 'Gagal, sandi atau kode salah',
    kode_2fa_gagal: 'Gagal, kode autentikator salah',
    kode_salah: 'Gagal, kode salah',
    email_gagal: 'Emailnya gagal terkirim',
    akun_menunggu_hapus: 'Ditolak, akun menunggu dihapus',
    menunggu_hapus: 'Ditolak, akun menunggu dihapus',
  };

  // ── AKTIVITAS ──────────────────────────────────────────────────────────────
  const aktivitas = { jenis: '', lanjut: null, urut: 0, hari: '', senarai: null };

  async function muatAktivitas(tambah = false) {
    const wadah = $('#kamAktivitas');
    const lagi = $('#kamAktivitasLagi');
    const urut = ++aktivitas.urut;
    const cari = new URLSearchParams({ jenis: aktivitas.jenis });
    if (tambah) cari.set('sebelum', aktivitas.lanjut);
    lagi.disabled = true;
    try {
      const d = await ambil(`/api/auth/aktivitas?${cari}`);
      // Saringan sudah diganti lagi sebelum jawaban ini datang.
      if (urut !== aktivitas.urut) return;
      aktivitas.lanjut = d.lanjut;
      if (!tambah) {
        wadah.replaceChildren();
        aktivitas.hari = '';
      }
      masuk(gambarAktivitas(d.aktivitas));
      $('#kamAktivitasKosong').hidden = wadah.children.length > 0;
      lagi.hidden = !d.lanjut;
    } finally {
      if (urut === aktivitas.urut) lagi.disabled = false;
    }
  }
  daftarPemuat('panelAktivitas', muatAktivitas, '#kamAktivitas');

  function initAktivitas() {
    $('#kamSaring').addEventListener('change', (e) => {
      aktivitas.jenis = e.target.value;
      muatAktivitas().catch(() => toast('Aktivitas belum bisa dimuat. Coba lagi.', 'galat'));
    });
    $('#kamAktivitasLagi').addEventListener('click', () => {
      muatAktivitas(true).catch(() => toast('Aktivitas belum bisa dimuat. Coba lagi.', 'galat'));
    });
  }

  /** Tambahkan catatan ke daftar, dikelompokkan per hari. Mengembalikan baris barunya. */
  function gambarAktivitas(akt) {
    const daftar = $('#kamAktivitas');
    const baru = [];
    // ── Nama aksi teknis → kalimat yang bisa dibaca ──────────────────────────
    //
    // ── KENAPA DAFTAR INI HARUS LENGKAP ─────────────────────────────────────────
    // Baris pemakaian di bawah: `AKSI[a.aksi] || a.aksi`. Kalau sebuah aksi
    // tidak ada di kamus ini, KODE MENTAHNYA yang tampil ke pengguna —
    // "akun_hapus_gagal" alih-alih "Penghapusan akun gagal". Itu yang terlihat
    // di produksi.
    //
    // Dua lapis pertahanan:
    //   1. Backend hanya mengirim aksi pengguna (daftar putih AKSI_PENGGUNA) —
    //      event admin/sistem tidak pernah sampai ke sini.
    //   2. Kamus ini mencakup SEMUA aksi yang mungkin dikirim backend, plus
    //      cadangan generik di baris pemakaian untuk aksi baru yang belum
    //      diterjemahkan (tidak pernah menampilkan kode mentah).
    const AKSI = {
      // Masuk
      auth_masuk: 'Masuk ke akun',
      auth_masuk_2fa: 'Masuk dengan verifikasi dua langkah',
      auth_oauth_masuk: 'Masuk lewat penyedia',
      auth_sso_masuk: 'Masuk lewat SSO',
      auth_passkey_masuk: 'Masuk dengan passkey',
      // Pendaftaran
      auth_daftar: 'Akun dibuat',
      auth_oauth_daftar: 'Akun dibuat lewat penyedia',
      auth_passkey_daftar: 'Passkey didaftarkan',
      auth_oauth_sambung: 'Penyedia masuk disambungkan',
      // Sandi
      auth_lupa_sandi: 'Permintaan atur ulang sandi',
      auth_reset_sandi: 'Sandi diatur ulang',
      auth_sandi_ganti: 'Sandi diganti',
      auth_email_minta: 'Permintaan ganti email',
      auth_email_ganti: 'Email akun diganti',
      // Sesi
      auth_sesi_cabut: 'Sesi dicabut',
      auth_sesi_cabut_semua: 'Semua sesi dicabut',
      auth_sesi_lama: 'Lama tetap masuk diubah',
      // 2FA
      totp_verify: 'Verifikasi dua langkah',
      totp_nonaktif: 'Verifikasi dua langkah dinonaktifkan',
      totp_kode_pemulihan_baru: 'Kode pemulihan baru dibuat',
      // Profil
      profil_diperbarui: 'Profil diperbarui',
      avatar_unggah: 'Foto profil diunggah',
      avatar_hapus: 'Foto profil dihapus',
      auth_identitas_hapus: 'Cara masuk dihapus',
      auth_identitas_nama: 'Nama passkey diubah',
      // Media
      media_unggah: 'Berkas diunggah',
      media_hapus: 'Berkas dihapus',
      // Token
      token_validate: 'Token divalidasi',
      token_revoke: 'Token dicabut',
    };

    /**
     * Terjemahkan aksi teknis ke kalimat yang bisa dibaca.
     *
     * Cadangan: kalau aksi belum ada di kamus, JANGAN tampilkan kode mentahnya.
     * "auth_sesi_cabut_baru" → "Aktivitas keamanan", bukan string snake_case
     * yang tidak berarti apa pun bagi pengguna.
     *
     * Kode mentah tetap berguna untuk debug — jadi ia dikirim ke console
     * (developer bisa lihat), bukan ke layar.
     */
    function namaAksi(aksi) {
      if (AKSI[aksi]) return AKSI[aksi];
      if (!aksi) return 'Aktivitas';
      // Aksi tak dikenal — catat untuk developer, tampilkan teks aman.
      console.warn('[aktivitas] aksi belum diterjemahkan:', aksi);
      return 'Aktivitas keamanan';
    }

    const hariIni = new Date().toDateString();
    const kemarin = new Date(Date.now() - 86_400_000).toDateString();
    for (const a of akt) {
      const waktu = new Date(a.pada);
      const hari = waktu.toDateString();
      if (hari !== aktivitas.hari) {
        aktivitas.hari = hari;
        const kelompok = document.createElement('section');
        kelompok.className = 'kam-hari';
        const judulHari = document.createElement('h3');
        judulHari.textContent = hari === hariIni ? 'Hari ini' : hari === kemarin ? 'Kemarin' : tanggalPanjang(a.pada);
        const kartu = document.createElement('div');
        kartu.className = 'kam-kartu';
        aktivitas.senarai = document.createElement('ul');
        aktivitas.senarai.className = 'kam-senarai';
        kartu.append(aktivitas.senarai);
        kelompok.append(judulHari, kartu);
        daftar.append(kelompok);
      }

      const li = document.createElement('li');
      li.className = 'kam-item';
      const isi = document.createElement('div');
      isi.className = 'kam-item-isi';
      const judul = document.createElement('p');
      judul.className = 'kam-item-judul';
      const penyedia = LABEL[String(a.detail || '').split(':').at(-1)]?.nama;
      judul.textContent = penyedia && LEWAT[a.aksi] ? LEWAT[a.aksi] + penyedia : namaAksi(a.aksi);
      const ket = document.createElement('p');
      ket.className = 'kam-item-ket';
      // Hanya hasil yang tidak biasa yang disebut.
      const biasa = !a.hasil || HASIL_BIASA.has(a.hasil);
      if (!biasa) ket.classList.add('is-galat');
      ket.textContent = [biasa ? '' : HASIL[a.hasil] || 'Tidak berhasil', a.ip ? `IP ${a.ip}` : ''].filter(Boolean).join(', ');
      isi.append(judul);
      if (ket.textContent) isi.append(ket);
      const jam = document.createElement('time');
      jam.dateTime = waktu.toISOString();
      jam.textContent = 'pukul ' + waktu.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      li.append(isi, jam);
      aktivitas.senarai.append(li);
      baru.push(li);
    }
    return baru;
  }

  // ── PREFERENSI NOTIFIKASI ──────────────────────────────────────────────────
  //
  // ── KOREKSI PENTING ────────────────────────────────────────────────────────
  //
  // Versi pertama blok ini menampilkan DAFTAR PERISTIWA dari tabel
  // `access_events` — log keamanan. Itu SALAH MEMBACA referensi: yang dimaksud
  // "Notifications" di HorizonX adalah PREFERENSI (toggle: email apa saja yang
  // mau diterima).
  //
  // Daftar peristiwa sudah punya tempatnya sendiri: tab Aktivitas.
  //
  // ── KENAPA SIMPAN OTOMATIS, TANPA TOMBOL ───────────────────────────────────
  //
  // Toggle yang butuh tombol Simpan menciptakan satu pertanyaan yang tidak
  // perlu: "apakah ini sudah tersimpan?" — dan pengguna harus mengingat keadaan
  // toggle sebelum mengubahnya.
  //
  // Dengan simpan otomatis, toggle-nya sendiri adalah konfirmasi: ia berubah
  // bentuk, dan itu artinya tersimpan.
  //
  // ── KENAPA OPTIMISTIS, BUKAN MENUNGGU SERVER ───────────────────────────────
  //
  // Toggle digeser SEKETIKA, sebelum server menjawab. Kalau server gagal,
  // posisinya dikembalikan + pesan galat muncul.
  //
  // Menunggu server membuat toggle terasa lambat (100-300ms), padahal
  // tindakannya sepele. Dan kalau gagal, pengguna melihat toggle yang tidak
  // bergerak — membingungkan.
  daftarPemuat('panelNotif', async () => {
    const res = await fetch('/api/auth/preferensi-notifikasi', { credentials: 'same-origin' });
    if (!res.ok) return;
    const d = await res.json().catch(() => ({}));
    const pref = d.preferensi || {};

    // Isi posisi toggle dari server. `aria-checked` yang menentukan tampilan
    // (lihat CSS), jadi itu yang diset — bukan class terpisah.
    const wadah = $('#kamPrefNotif');
    if (!wadah) return;

    for (const li of wadah.querySelectorAll('.kam-pref[data-kunci]')) {
      const kunci = li.dataset.kunci;
      const tombol = li.querySelector('.kam-toggle');
      if (!tombol) continue;
      tombol.setAttribute('aria-checked', pref[kunci] ? 'true' : 'false');
    }
  });

  // ── PENANGANAN KLIK TOGGLE ─────────────────────────────────────────────────
  //
  // Dipasang SEKALI di luar `daftarPemuat` — bukan di dalamnya.
  //
  // ── KENAPA ─────────────────────────────────────────────────────────────────
  // `daftarPemuat` hanya berjalan SEKALI per panel (ada penjaga `sudah`).
  // Kalau listener dipasang di dalamnya, ia tidak akan terpasang lagi saat
  // panel dibuka kedua kali — dan toggle-nya berhenti bekerja.
  //
  // Listener di luar berjalan sekali saat halaman dimuat, dan tetap hidup.
  document.addEventListener('click', async (e) => {
    const tombol = e.target.closest('.kam-toggle');
    if (!tombol) return;

    const li = tombol.closest('.kam-pref[data-kunci]');
    if (!li) return;

    const kunci = li.dataset.kunci;
    const lama = tombol.getAttribute('aria-checked') === 'true';
    const baru = !lama;

    // Optimistis: ubah tampilan dulu.
    tombol.setAttribute('aria-checked', baru ? 'true' : 'false');
    tombol.disabled = true;

    try {
      const res = await fetch('/api/auth/preferensi-notifikasi', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [kunci]: baru }),
      });

      if (!res.ok) throw new Error('gagal');

      // Konfirmasi singkat — pengguna perlu tahu ini tersimpan, karena tidak
      // ada tombol Simpan yang menandakannya.
      pesanNotif('Preferensi disimpan.', 'sukses');

    } catch {
      // Kembalikan ke posisi semula — jangan biarkan tampilan berbohong.
      tombol.setAttribute('aria-checked', lama ? 'true' : 'false');
      pesanNotif('Tidak bisa menyimpan. Coba lagi.', 'galat');
    } finally {
      tombol.disabled = false;
    }
  });

  /** Pesan khusus panel Notifikasi. Hilang sendiri kalau sukses. */
  let timerNotif = null;
  function pesanNotif(teks, jenis = '') {
    const el = $('#kamPesanNotif');
    if (!el) return;
    el.textContent = teks;
    el.classList.toggle('is-galat', jenis === 'galat');
    el.classList.toggle('is-sukses', jenis === 'sukses');
    if (timerNotif) clearTimeout(timerNotif);
    if (jenis === 'sukses') {
      timerNotif = setTimeout(() => {
        el.textContent = '';
        el.classList.remove('is-sukses');
      }, 3000);
    }
  }

  // ── 2FA ────────────────────────────────────────────────────────────────────
  // ── STATUS 2FA — DIDAFTARKAN KE panelMasuk (tab Keamanan) ──────────────────
  //
  // Dulu ini `daftarPemuat('panel2fa', ...)` karena 2FA punya tab sendiri.
  // Setelah mengikuti HorizonX, 2FA jadi BARIS di dalam tab Keamanan — jadi
  // pemuatnya didaftarkan ke `panelMasuk`.
  //
  // ── KENAPA MEMANGGIL segarkanStatus2fa() ───────────────────────────────────
  // Logika tampilan ada di SATU fungsi itu, dipakai bersama oleh pemuat ini
  // dan oleh alur setup setelah verifikasi berhasil. Kalau logikanya ditulis
  // dua kali, keduanya bisa menyimpang — dan yang menyimpang baru ketahuan
  // saat pengguna melihat status yang salah setelah mengaktifkan 2FA.
  daftarPemuat('panelMasuk', segarkanStatus2fa);


  /**
   * Tulis pesan status ke elemen tertentu.
   *
   * ── KENAPA BUKAN pesan() YANG SUDAH ADA ────────────────────────────────────
   * `pesan()` selalu menulis ke #kamPesan — elemen milik panel Keamanan. Tab
   * lain punya elemen pesannya sendiri (#kamPesanSesi, #kamPesanToken, dst).
   *
   * Memakai `pesan()` dari tab lain berarti pesannya muncul di panel yang
   * TIDAK SEDANG DILIHAT — pengguna menekan "Cabut", tidak terjadi apa-apa di
   * layar, padahal server sudah mencabut sesinya. Itu jenis kebingungan yang
   * paling mudah dihindari: pesan harus muncul di panel tempat aksinya terjadi.
   */
  function pesanPanel(sel, teks, jenis = '') {
    const el = $(sel);
    if (!el) return;
    el.textContent = teks;
    el.classList.toggle('is-galat', jenis === 'galat');
    el.classList.toggle('is-sukses', jenis === 'sukses');
  }

  async function muat() {
    const memuat = $('#kamMemuat');
    const belumMasuk = $('#kamBelumMasuk');
    const isi = $('#kamIsi');

    try {
      const [resProfil, resIdentitas] = await Promise.all([
        fetch('/api/auth/profil', { credentials: 'same-origin' }),
        fetch('/api/auth/identitas', { credentials: 'same-origin' }),
      ]);

      // 401 = belum masuk. Itu bukan galat sistem — tampilkan ajakan masuk,
      // bukan pesan merah.
      if (resProfil.status === 401 || resIdentitas.status === 401) {
        memuat.hidden = true;
        // Setelah masuk, kembali ke panel yang dituju, mis. dari tautan email.
        belumMasuk.querySelector('a[href="/sign-in"]')
          ?.setAttribute('href', '/sign-in?lanjut=' + encodeURIComponent('/keamanan' + location.hash));
        belumMasuk.hidden = false;
        return;
      }

      if (!resProfil.ok || !resIdentitas.ok) {
        throw new Error('Server tidak bisa membalas data akun.');
      }

      const profil = await resProfil.json();
      const data = await resIdentitas.json();

      if (!profil.ok || !data.ok) throw new Error('Data akun tidak lengkap.');

      // ── Identitas akun ────────────────────────────────────────────────────
      
      // Nama disimpan untuk mode edit, tapi TIDAK ditampilkan sebagai baris:
      // ia sudah ada di kartu identitas tepat di atasnya.

      // Kartu identitas di atas panel — avatar + nama + email.
      // `avatarTersimpan` diisi SEBELUM isiIdentitas() dipanggil, karena
      // fungsi itu memakainya untuk memutuskan foto mana yang ditampilkan.
      avatarTersimpan = profil.avatar_url || '';
      isiIdentitas(profil.nama, profil.email);

      // ── TANGGAL DIBUAT ────────────────────────────────────────────────────────
      // Satu-satunya data yang ditampilkan di mode lihat — karena nama dan email
      // sudah ada di kartu identitas tepat di atasnya. Mengulangnya di sini
      // membuat pengunjung melihat data yang sama dua kali dalam satu layar.
      //
      // Format tanggal Indonesia, bukan ISO. Pengguna yang membuka halaman
      // akun ingin tahu "sejak kapan akun ini ada" — bukan membaca timestamp.
      const elDibuat = $('#kamDibuat');
      if (elDibuat && profil.dibuat_at) {
        elDibuat.textContent = new Date(profil.dibuat_at).toLocaleDateString('id-ID', {
          day: 'numeric', month: 'long', year: 'numeric',
        });
      }

      // ── TERAKHIR MASUK ────────────────────────────────────────────────────────
      // Sudah dikirim backend sejak dulu (`masuk_terakhir`), belum pernah
      // ditampilkan. Berguna untuk pengguna yang ingin tahu apakah akunnya
      // dipakai di tempat lain — pertanyaan keamanan yang wajar.
      //
      // Tanggal + jam, bukan hanya tanggal: "terakhir masuk 3 hari lalu"
      // kurang berguna kalau yang dicari "apakah tadi malam ada yang masuk".
      const elMasuk = $('#kamMasukTerakhir');
      if (elMasuk && profil.masuk_terakhir) {
        elMasuk.textContent = new Date(profil.masuk_terakhir).toLocaleString('id-ID', {
          day: 'numeric', month: 'long', year: 'numeric',
          hour: '2-digit', minute: '2-digit',
        });
      }

      punyaSandi = Boolean(profil.punya_sandi);
      buktiAkun = profil.bukti || '';
      identitasCache = Array.isArray(data.identitas) ? data.identitas : [];

      // ── ORGANISASI DI MODE LIHAT ──────────────────────────────────────────
      // Ditampilkan hanya kalau terisi. Pengguna pribadi tidak perlu melihat
      // baris kosong berlabel "Organisasi —".
      isiPerusahaan(profil.perusahaan);
      isiPaket(profil.paket, profil.uang_kembali_sampai);

      // Simpan untuk mode edit — email ditampilkan tapi tidak bisa diubah.
      profilCache = {
        email: profil.email || '',
        nama: profil.nama || '',
        perusahaan: profil.perusahaan || '',
        nama_tampil: profil.nama_tampil || '',
      };
      isiEmail();
      isiNamaTampil();
      kabarSambung();

      gambarSenarai();
      initSisi();
      initDanger();

      memuat.hidden = true;
      isi.hidden = false;
      tengahkanTab($('.kam-sisi-item.is-aktif'));
      masuk(document.querySelectorAll('#panelProfil:not([hidden]) :is(.kam-atas > *, .kam-aman .kam-item)'));
      if ($('#panelMasuk').hidden) segarkanStatus2fa();
      if ($('#panelSesi').hidden) muatRingkasanSesi();

    } catch (err) {
      memuat.hidden = true;
      belumMasuk.hidden = false;
      $('#kamBelumMasuk .kam-kosong-judul').textContent = 'Data akun belum bisa dimuat';
      $('#kamBelumMasuk .kam-kosong-teks').textContent = 'Akun Anda tidak berubah. Periksa koneksi, lalu coba lagi.';
      const ulang = $('#kamBelumMasuk a');
      ulang.textContent = 'Coba lagi';
      ulang.href = location.pathname + location.search;
      console.error('[akun]', err);
    }
  }

  // ── Ringkasan keamanan di tab Profil ───────────────────────────────────────

  function isiAmanSesi({ sesi, batas }) {
    const ini = sesi.find((x) => x.sekarang) ?? sesi[0];
    const lain = sesi.length - 1;
    const jatah = Math.max(batas, sesi.length);
    $('#kamAmanSesiStatus').textContent = `${sesi.length} dari ${jatah}`;
    $('#kamAmanSesi').textContent = ini
      ? [ini.perangkat || 'Perangkat ini', teksLokasi(ini)].filter(Boolean).join(', ') + (lain > 0 ? `, dan ${lain} perangkat lain` : '')
      : 'Tidak ada perangkat yang sedang masuk.';
  }

  function isiAmanMasuk(item) {
    const nama = [...new Set(item.map((it) => LABEL[it.provider]?.nama ?? it.provider))];
    const terakhir = item.filter((it) => it.dipakai_terakhir).sort((a, b) => b.dipakai_terakhir - a.dipakai_terakhir)[0];
    $('#kamAmanMasuk').textContent = new Intl.ListFormat('id-ID').format(nama)
      + (terakhir ? `. Terakhir lewat ${LABEL[terakhir.provider]?.nama ?? terakhir.provider}, ${waktuRelatif(terakhir.dipakai_terakhir)}.` : '');
    isiSaran();
  }

  /** Satu saran, yang paling melindungi akun ini lebih dulu. */
  function isiSaran() {
    if (!status2fa) return;
    const passkey = identitasCache.some((it) => it.jenis === 'passkey');
    const cara = identitasCache.length + (punyaSandi ? 1 : 0);
    $('#kamAmanSaran').textContent = cara < 2
      ? 'Anda hanya punya satu cara masuk. Tambahkan passkey supaya akun tidak terkunci kalau cara itu bermasalah.'
      : !status2fa.aktif && punyaSandi
        ? 'Aktifkan verifikasi dua langkah, supaya sandi yang bocor saja tidak cukup untuk masuk.'
        : !passkey
          ? 'Tambahkan passkey supaya bisa masuk dengan sidik jari, wajah atau PIN.'
          : 'Akun ini punya cara masuk cadangan dan passkey.';
  }

  async function muatRingkasanSesi() {
    try {
      isiAmanSesi(await ambil('/api/auth/sesi'));
    } catch {
      $('#kamAmanSesi').textContent = 'Belum bisa dimuat. Buka tab Perangkat untuk mencoba lagi.';
    }
  }

  function gambarSenarai() {
    const senarai = $('#kamSenarai');
    senarai.innerHTML = '';

    // Sandi ditampilkan sebagai salah satu cara masuk kalau akun punya sandi.
    // Kalau tidak ditampilkan, pengguna melihat "2 cara masuk" padahal bisa
    // masuk dengan tiga cara — dan bingung kenapa jumlahnya tidak cocok.
    const item = [];

    if (punyaSandi) {
      item.push({
        id: null, // sandi tidak bisa dihapus dari sini (butuh alur ubah sandi)
        jenis: 'sandi',
        provider: 'sandi',
        hapus: false,
      });
    }

    for (const idn of identitasCache) {
      item.push({
        id: idn.id,
        jenis: idn.jenis,
        provider: idn.provider,
        email: idn.email,
        nama_perangkat: idn.nama_perangkat,
        dibuat_at: idn.dibuat_at,
        dipakai_terakhir: idn.dipakai_terakhir,
        hapus: true,
      });
    }

    // ── Lencana "Utama" ───────────────────────────────────────────────────────
    //
    // ── KESALAHAN SEBELUMNYA ──
    // Logikanya `utama: !punyaSandi && item.length === 0`, yang hanya benar
    // untuk akun TANPA sandi dengan identitas PERTAMA. Untuk akun dengan sandi
    // (kasus paling umum) tidak ada satu pun yang ditandai — lencananya tidak
    // pernah muncul.
    //
    // ── ATURAN YANG BENAR ──
    // Tandai cara masuk yang paling sering dipakai. Kalau tidak ada riwayat
    // pemakaian, tandai yang paling lama terdaftar — itu yang paling mungkin
    // jadi cara utama pengguna.
    //
    // HANYA SATU yang ditandai. Kalau semua ditandai, tidak ada yang istimewa.
    if (item.length > 0) {
      let utama = null;
      let waktuTerbaru = -1;

      for (const it of item) {
        const pakai = it.dipakai_terakhir || 0;
        if (pakai > waktuTerbaru) {
          waktuTerbaru = pakai;
          utama = it;
        }
      }

      // Tidak ada riwayat pemakaian sama sekali → pakai yang paling lama
      // terdaftar (urutan pertama di daftar, karena server mengurutkan ASC).
      if (utama && waktuTerbaru === 0) utama = item[0];

      if (utama) utama.utama = true;
    }

    const total = item.length;
    isiAmanMasuk(item);

    // Server menolak menghapus cara masuk terakhir kalau tidak ada sandi.
    // Tombolnya dinonaktifkan lebih dulu supaya pengguna tidak perlu mencoba
    // untuk tahu alasannya.
    const bolehHapus = total > 1 || punyaSandi;

    for (const it of item) {
      const label = LABEL[it.provider] || { nama: it.provider, ket: '' };

      const li = document.createElement('li');
      li.className = 'kam-item';

      const ikon = document.createElement('span');
      ikon.className = 'kam-ikon';
      ikon.setAttribute('aria-hidden', 'true');
      ikon.innerHTML = ikonUntuk(it);

      const isi = document.createElement('div');
      isi.className = 'kam-item-isi';

      const judul = document.createElement('p');
      judul.className = 'kam-item-judul';
      judul.textContent = label.nama;

      if (it.utama) {
        const lencana = document.createElement('span');
        lencana.className = 'kam-lencana';
        lencana.textContent = 'Utama';
        judul.append(' ', lencana);
      }

      const ket = document.createElement('p');
      ket.className = 'kam-item-ket';
      // Keterangan: pakai nama perangkat kalau ada (passkey), email kalau ada,
      // kalau tidak pakai keterangan umum provider.
      ket.textContent = it.nama_perangkat
        || it.email
        || label.ket;

      isi.append(judul, ket);
      if (it.dipakai_terakhir) isi.append(buat('p', 'kam-item-ket', `Dipakai ${waktuRelatif(it.dipakai_terakhir)}`));
      if (it.jenis === 'passkey') {
        const ubah = buat('button', 'kam-tautan', 'Ubah nama');
        ubah.type = 'button';
        ubah.setAttribute('aria-label', `Ubah nama passkey ${it.nama_perangkat || ''}`.trim());
        ubah.addEventListener('click', () => bukaNama(it));
        isi.append(ubah);
      }
      li.append(ikon, isi);

      if (it.hapus) {
        const tombol = document.createElement('button');
        tombol.type = 'button';
        tombol.className = 'kam-tombol-kecil';
        tombol.textContent = 'Hapus';
        tombol.disabled = !bolehHapus;

        if (!bolehHapus) {
          isi.append(buat('p', 'kam-item-ket', 'Belum bisa dihapus karena ini satu-satunya cara masuk.'));
        } else {
          tombol.addEventListener('click', () => konfirmasiHapus(it, label.nama));
        }

        li.appendChild(tombol);
      } else if (it.jenis === 'sandi') {
        const ganti = buat('button', 'kam-tombol-kecil', 'Ganti');
        ganti.type = 'button';
        ganti.setAttribute('aria-label', 'Ganti sandi');
        ganti.addEventListener('click', bukaSandi);
        li.append(ganti);
      }

      senarai.appendChild(li);
    }

    // Akun dari Google dan sejenisnya bisa membuat sandi sebagai cadangan.
    // Email sintetis tidak punya kotak masuk untuk menerima tautannya.
    if (!punyaSandi && !profilCache.email.endsWith('.invalid')) {
      const li = buat('li', 'kam-item');
      const ikon = buat('span', 'kam-ikon');
      ikon.setAttribute('aria-hidden', 'true');
      ikon.innerHTML = IKON.kunciSandi;
      const isi = buat('div', 'kam-item-isi');
      isi.append(buat('p', 'kam-item-judul', 'Sandi'), buat('p', 'kam-item-ket', 'Belum dibuat. Tautan untuk membuatnya dikirim ke email Anda.'));
      const tombolBuat = buat('button', 'kam-tombol-kecil', 'Buat');
      tombolBuat.type = 'button';
      tombolBuat.setAttribute('aria-label', 'Buat sandi');
      tombolBuat.addEventListener('click', () => kirimTautanSandi(tombolBuat));
      li.append(ikon, isi, tombolBuat);
      senarai.append(li);
    }

    gambarPenyedia();

    // Kalau tidak ada apa-apa (seharusnya tidak terjadi — minimal sandi atau
    // satu identitas), tampilkan keterangan supaya kartu tidak kosong.
    if (total === 0) {
      const li = document.createElement('li');
      li.className = 'kam-item';
      li.innerHTML = '<div class="kam-item-isi"><p class="kam-item-judul">Belum ada cara masuk</p><p class="kam-item-ket">Tulis ke vivastic.id@gmail.com.</p></div>';
      senarai.appendChild(li);
    }
  }

  // ── Dialog konfirmasi ──────────────────────────────────────────────────────

  let aksiDialog = null;
  let pembukaDialog = null;

  function jagaFokusDialog(e) {
    if (e.key !== 'Tab') return;
    const dialog = $('.kam-dialog:not([hidden])');
    if (!dialog) return;
    const elemen = Array.from(dialog.querySelectorAll('button:enabled, input:enabled, select:enabled, summary, a[href]'))
      .filter((el) => el.tabIndex >= 0 && el.getClientRects().length);
    const awal = elemen[0];
    const akhir = elemen.at(-1);
    if (!dialog.contains(document.activeElement) || document.activeElement === (e.shiftKey ? awal : akhir)) {
      e.preventDefault();
      (e.shiftKey ? akhir : awal)?.focus();
    }
  }

  /**
   * Buka dialog konfirmasi.
   *
   * ── KENAPA JUDUL DAN LABEL TOMBOL IKUT DIKIRIM ─────────────────────────────
   * Versi pertama hanya menerima teks isi, dan judulnya dipaku di HTML
   * ("Hapus cara masuk?"). Saat aksi kedua datang — mencabut sesi — dialog itu
   * akan berbunyi "Hapus cara masuk?" di atas teks tentang perangkat. Judul
   * yang tidak cocok dengan isinya membuat pengguna ragu apakah ia sedang
   * mengonfirmasi hal yang benar, dan itu kebingungan terakhir yang
   * diinginkan pada aksi yang tidak bisa dibatalkan.
   */
  function bukaDialog(teks, saatHapus, { judul, labelTombol } = {}) {
    const elJudul = $('#kamDialogJudul');
    const elTombol = $('#kamDialogHapus');
    if (elJudul) elJudul.textContent = judul || 'Hapus cara masuk?';
    if (elTombol) elTombol.textContent = labelTombol || 'Hapus';

    $('#kamDialogTeks').textContent = teks;
    pembukaDialog = document.activeElement;
    $('#kamDialog').hidden = false;
    aksiDialog = saatHapus;
    $('#kamDialogBatal').focus();
  }

  function tutupDialog() {
    $('#kamDialog').hidden = true;
    aksiDialog = null;
    if (pembukaDialog?.isConnected && pembukaDialog.getClientRects().length) pembukaDialog.focus();
    else $('.kam-sisi-item.is-aktif')?.focus();
    pembukaDialog = null;
  }

  function konfirmasiHapus(it, nama) {
    bukaDialog(
      `Cara masuk lewat ${nama} akan dihapus dari akun ini. Akun Anda tetap ada, `
      + 'tapi Anda tidak bisa lagi masuk lewat cara itu. Tindakan ini tidak bisa dibatalkan.',
      async () => {
        const tombol = $('#kamDialogHapus');
        tombol.disabled = true;
        tombol.textContent = 'Menghapus…';

        try {
          const res = await fetch('/api/auth/identitas/hapus', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ id: it.id }),
          });
          const hasil = await res.json().catch(() => ({}));

          if (!res.ok || !hasil.ok) {
            pesan(hasil.message || 'Tidak bisa menghapus. Coba lagi.', 'galat');
          } else {
            pesan(hasil.message || 'Cara masuk dihapus.', 'sukses');
            // Muat ulang supaya jumlah dan tombolnya ikut menyesuaikan —
            // menghapus dari array lokal berarti menggandakan logika
            // penghitungan yang sudah ada di gambarSenarai().
            await muatUlangIdentitas();
          }
        } catch (err) {
          pesan('Gagal menghubungi server: ' + (err.message || 'penyebab tidak diketahui'), 'galat');
        } finally {
          tombol.disabled = false;
          tombol.textContent = 'Hapus';
          tutupDialog();
        }
      },
    );
  }

  async function muatUlangIdentitas() {
    const res = await fetch('/api/auth/identitas', { credentials: 'same-origin' });
    if (!res.ok) return;
    const data = await res.json();
    if (data.ok) {
      identitasCache = Array.isArray(data.identitas) ? data.identitas : [];
      gambarSenarai();
    }
  }

  // ── Ubah nama passkey ──────────────────────────────────────────────────────

  let passkeyDiubah = null;

  function bukaNama(it) {
    passkeyDiubah = it.id;
    pembukaDialog = document.activeElement;
    pesanPanel('#kamPesanNama', '');
    $('#kamInputPasskey').value = it.nama_perangkat || '';
    $('#kamDialogNama').hidden = false;
    $('#kamInputPasskey').select();
  }

  function initNama() {
    const dialog = $('#kamDialogNama');
    const tutup = () => {
      dialog.hidden = true;
      (pembukaDialog?.isConnected ? pembukaDialog : $('#tabMasuk')).focus();
      pembukaDialog = null;
    };
    for (const el of dialog.querySelectorAll('[data-tutup-nama]')) el.addEventListener('click', tutup);
    dialog.addEventListener('keydown', (e) => { if (e.key === 'Escape') tutup(); });
    $('#kamFormNama').addEventListener('submit', async (e) => {
      e.preventDefault();
      const tombol = e.target.querySelector('[type="submit"]');
      if (tombol.disabled) return;
      tombol.disabled = true;
      const { ok, data } = await kirim('/api/auth/identitas/nama', { id: passkeyDiubah, nama: $('#kamInputPasskey').value })
        .catch(() => ({ data: {} }));
      tombol.disabled = false;
      if (!ok) {
        pesanPanel('#kamPesanNama', data.message || 'Nama belum tersimpan. Coba lagi.', 'galat');
        $('#kamInputPasskey').focus();
        return;
      }
      tutup();
      toast('Nama passkey disimpan.', 'sukses');
      await muatUlangIdentitas();
    });
  }

  // ── Email, sandi dan penyedia masuk ────────────────────────────────────────

  /** Dialog berisi formulir. Escape, latar dan Batal menutupnya, lalu fokus kembali ke pembukanya. */
  function dialogForm(dialog, saatTutup) {
    let pembuka = null;
    const tutup = () => {
      dialog.hidden = true;
      for (const i of dialog.querySelectorAll('input:not([type="checkbox"])')) { i.value = ''; i.removeAttribute('aria-invalid'); }
      saatTutup?.();
      (pembuka?.isConnected && pembuka.getClientRects().length ? pembuka : $('.kam-sisi-item.is-aktif')).focus();
    };
    for (const el of dialog.querySelectorAll('[data-tutup-form]')) el.addEventListener('click', tutup);
    dialog.addEventListener('keydown', (e) => { if (e.key === 'Escape') tutup(); });
    return {
      tutup,
      buka() {
        pembuka = document.activeElement;
        for (const m of dialog.querySelectorAll('.auth-msg')) m.textContent = '';
        dialog.hidden = false;
      },
    };
  }

  /** Kirim formulir di dialog. Penolakan server ditulis di `pesan`, dan bidangnya difokuskan. */
  async function kirimForm(form, url, isi, pesan, sibuk) {
    const tombol = form.querySelector('[type="submit"]');
    if (tombol.disabled) return null;
    const label = tombol.textContent;
    tombol.disabled = true;
    tombol.textContent = sibuk;
    pesanPanel(pesan, '');
    for (const i of form.querySelectorAll('[aria-invalid]')) i.removeAttribute('aria-invalid');
    const { ok, data } = await kirim(url, isi).catch(() => ({ data: { message: 'Koneksi terputus. Coba lagi.' } }));
    tombol.disabled = false;
    tombol.textContent = label;
    if (ok) return data;
    // Verifikasi dua langkah bisa saja baru diaktifkan dari perangkat lain.
    if (data.error === 'perlu_2fa') form.querySelector('[data-bukti="2fa"]').hidden = false;
    pesanPanel(pesan, data.message || 'Belum berhasil. Coba lagi.', 'galat');
    const salah = form.querySelector(`[data-bidang="${data.bidang || (data.error === 'perlu_2fa' ? 'kode_2fa' : '')}"]`);
    salah?.setAttribute('aria-invalid', 'true');
    salah?.focus();
    return data.error === 'kode_kedaluwarsa' ? { ulang: true, message: data.message } : null;
  }

  function isiEmail() {
    const tanpaEmail = profilCache.email.endsWith('.invalid');
    $('#kamEmailAkun').textContent = tanpaEmail ? 'Belum ada' : profilCache.email;
    $('#kamGantiEmail').hidden = tanpaEmail || buktiAkun === 'pemilik';
    const catatan = $('#kamEmailCatatan');
    catatan.textContent = tanpaEmail ? 'Penyedia masuk Anda tidak membagikan email. Tulis ke vivastic.id@gmail.com untuk menambahkannya.'
      : buktiAkun === 'pemilik' ? 'Email pemilik situs diatur di server.' : '';
    catatan.hidden = !catatan.textContent;
  }
  const isiNamaTampil = () => { $('#kamNamaTampil').textContent = profilCache.nama_tampil || profilCache.nama || 'Anggota'; };

  function initEmail() {
    const dialog = $('#kamDialogEmail');
    const [awal, akhir] = [$('#kamFormEmail'), $('#kamFormEmailKode')];
    let baru = '';
    const langkah = (kedua) => { awal.hidden = kedua; akhir.hidden = !kedua; };
    const { buka, tutup } = dialogForm(dialog, () => langkah(false));

    $('#kamGantiEmail').addEventListener('click', () => {
      for (const b of awal.querySelectorAll('[data-bukti]')) b.hidden = b.dataset.bukti !== buktiAkun;
      $('#kamEmailTeks').textContent = buktiAkun === 'email'
        ? `Kami mengirim kode ke alamat baru dan ke ${profilCache.email}, supaya hanya Anda yang bisa menggantinya.`
        : `Sekarang memakai ${profilCache.email}. Kami mengirim kode ke alamat baru untuk memastikan alamat itu milik Anda.`;
      buka();
      $('#kamEmailBaru').focus();
    });
    awal.addEventListener('submit', async (e) => {
      e.preventDefault();
      const hasil = await kirimForm(awal, '/api/auth/email/mulai', {
        email: $('#kamEmailBaru').value, sandi: $('#kamEmailSandi').value, kode_2fa: $('#kamEmail2fa').value,
      }, '#kamPesanEmail', 'Mengirim…');
      if (!hasil?.email) return;
      baru = hasil.email;
      $('#kamEmailKodeTeks').textContent = `Kode enam angka sudah dikirim ke ${baru}${hasil.kode_lama ? ` dan ${hasil.email_lama}` : ''}. Berlaku ${hasil.berlaku_menit} menit. Periksa juga folder spam.`;
      $('#kamEmailLamaBidang').hidden = !hasil.kode_lama;
      pesanPanel('#kamPesanEmailKode', '');
      langkah(true);
      $('#kamEmailKode').focus();
    });
    $('#kamEmailKembali').addEventListener('click', () => { langkah(false); $('#kamEmailBaru').focus(); });
    akhir.addEventListener('submit', async (e) => {
      e.preventDefault();
      const hasil = await kirimForm(akhir, '/api/auth/email/selesai', { kode: $('#kamEmailKode').value, kode_lama: $('#kamEmailKodeLama').value }, '#kamPesanEmailKode', 'Memeriksa…');
      if (hasil?.ulang) {
        langkah(false);
        for (const i of akhir.querySelectorAll('input')) i.value = '';
        pesanPanel('#kamPesanEmail', hasil.message, 'galat');
        $('#kamEmailBaru').focus();
        return;
      }
      if (!hasil) return;
      profilCache.email = hasil.email;
      isiEmail();
      isiIdentitas(profilCache.nama, profilCache.email);
      kabariMenu();
      tutup();
      toast('Email akun diganti.', 'sukses');
    });
  }

  let bukaSandi = () => {};
  function initSandi() {
    const form = $('#kamFormSandi');
    const { buka, tutup } = dialogForm($('#kamDialogSandi'), () => lihat(false));
    function lihat(tampak) {
      $('#kamSandiLihat').checked = tampak;
      for (const id of ['#kamSandiLama', '#kamSandiBaru']) $(id).type = tampak ? 'text' : 'password';
    }
    bukaSandi = () => {
      $('#kamSandiAkun').value = profilCache.email;
      form.querySelector('[data-bukti="2fa"]').hidden = !status2fa?.aktif;
      buka();
      $('#kamSandiLama').focus();
    };
    $('#kamSandiLihat').addEventListener('change', (e) => lihat(e.target.checked));
    $('#kamSandiLupa').addEventListener('click', async (e) => { if (await kirimTautanSandi(e.target)) tutup(); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const hasil = await kirimForm(form, '/api/auth/sandi/ganti', {
        sandi_lama: $('#kamSandiLama').value, sandi_baru: $('#kamSandiBaru').value, kode_2fa: $('#kamSandi2fa').value,
      }, '#kamPesanSandi', 'Menyimpan…');
      if (!hasil) return;
      tutup();
      toast(hasil.perangkat_keluar ? `Sandi diganti. ${hasil.perangkat_keluar} perangkat lain sudah keluar.` : 'Sandi diganti.', 'sukses');
      muatRingkasanSesi();
      muatUlangSesi();
    });
  }

  /** Tautan untuk membuat atau mengatur ulang sandi, ke email akun ini. */
  async function kirimTautanSandi(tombol) {
    tombol.disabled = true;
    const { ok, data } = await kirim('/api/auth/sandi/tautan', {}).catch(() => ({ data: {} }));
    tombol.disabled = false;
    toast(ok ? `Tautannya dikirim ke ${data.email}. Berlaku satu jam.` : data.message || 'Tautannya belum bisa dikirim. Coba lagi.', ok ? 'sukses' : 'galat', 7000);
    return ok;
  }

  /** Penyedia yang aktif di server dan belum tersambung ke akun ini. */
  let penyediaAktif = [];
  async function muatPenyedia() {
    const { sso } = await ambil('/api/config');
    penyediaAktif = ['google', 'microsoft', 'github', 'linkedin'].filter((p) => sso[p]);
    gambarPenyedia();
  }
  function gambarPenyedia() {
    const punya = new Set(identitasCache.map((i) => i.provider));
    $('#kamPenyedia').replaceChildren(...penyediaAktif.filter((p) => !punya.has(p)).map((p) => {
      const li = buat('li', 'kam-item');
      const ikon = buat('span', 'kam-ikon');
      ikon.setAttribute('aria-hidden', 'true');
      ikon.innerHTML = LOGO[p];
      const isi = buat('div', 'kam-item-isi');
      isi.append(buat('p', 'kam-item-judul', LABEL[p].nama), buat('p', 'kam-item-ket', 'Belum tersambung'));
      const tombol = buat('button', 'kam-tombol-kecil', 'Sambungkan');
      tombol.type = 'button';
      tombol.setAttribute('aria-label', `Sambungkan ${LABEL[p].nama}`);
      tombol.addEventListener('click', async () => {
        tombol.disabled = true;
        const { ok, data } = await kirim('/api/auth/identitas/sambung', { provider: p }).catch(() => ({ data: {} }));
        if (ok) { location.assign(data.url); return; }
        tombol.disabled = false;
        toast(data.message || 'Belum bisa menghubungkan. Coba lagi.', 'galat');
      });
      li.append(ikon, isi, tombol);
      return li;
    }));
  }

  /** Hasil dari halaman penyedia ada di alamat. Dibaca sekali, lalu dibuang dari sana. */
  function kabarSambung() {
    const cari = new URLSearchParams(location.search);
    const [jadi, galat] = [cari.get('tersambung'), cari.get('galat')];
    if (!jadi && !galat) return;
    history.replaceState(null, '', location.pathname + location.hash);
    if (LABEL[jadi]) toast(`${LABEL[jadi].nama} tersambung. Anda bisa masuk lewat sana.`, 'sukses', 7000);
    else if (galat) toast(SAMBUNG_GAGAL[galat] || 'Belum tersambung. Coba lagi.', 'galat', 9000);
  }
  const SAMBUNG_GAGAL = {
    ditolak_pengguna: 'Penyambungan dibatalkan.',
    identitas_dipakai: 'Akun itu sudah tersambung ke akun VIVASTIC lain.',
    sudah_tersambung: 'Akun itu sudah tersambung di sini.',
    sesi_berganti: 'Sesi Anda berganti di tengah jalan. Coba sambungkan lagi.',
  };

  // ── Tambah passkey ─────────────────────────────────────────────────────────

  async function tambahPasskey() {
    const tombol = $('#btnTambahPasskey');
    const teksAsli = tombol.textContent;

    if (!window.PublicKeyCredential) {
      pesan('Browser ini tidak mendukung passkey.', 'galat');
      return;
    }

    tombol.disabled = true;
    tombol.textContent = 'Menunggu perangkat…';

    const pulihkan = () => {
      tombol.disabled = false;
      tombol.textContent = teksAsli;
    };

    try {
      // ── Langkah 1: minta challenge ─────────────────────────────────────────
      const resMulai = await fetch('/api/auth/passkey/registrasi/mulai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: '{}',
      });
      const opsi = await resMulai.json().catch(() => ({}));

      if (!resMulai.ok || !opsi.ok) {
        pulihkan();
        pesan(opsi.message || 'Tidak bisa memulai pendaftaran passkey.', 'galat');
        return;
      }

      // ── Langkah 2: minta perangkat membuat kredensial ──────────────────────
      const kredensial = await navigator.credentials.create({
        publicKey: {
          challenge: b64keByte(opsi.challenge),
          rp: opsi.rp,
          user: {
            id: b64keByte(opsi.user.id),
            name: opsi.user.name,
            displayName: opsi.user.displayName,
          },
          pubKeyCredParams: opsi.pubKeyCredParams,
          excludeCredentials: (opsi.excludeCredentials ?? []).map((c) => ({
            ...c,
            id: b64keByte(c.id),
          })),
          authenticatorSelection: opsi.authenticatorSelection,
          timeout: opsi.timeout ?? 120000,
          attestation: opsi.attestation ?? 'none',
        },
      });

      if (!kredensial) {
        pulihkan();
        pesan('Pendaftaran passkey dibatalkan.', '');
        return;
      }

      // ── Langkah 3: kirim untuk diverifikasi ────────────────────────────────
      //
      // Nama perangkat ditebak dari platform. Ini hanya label yang dilihat
      // pengguna di daftar — bukan bagian dari verifikasi. Kalau salah,
      // akibatnya hanya label yang kurang tepat.
      const namaPerangkat = tebakPerangkat();

      const resSelesai = await fetch('/api/auth/passkey/registrasi/selesai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          id: kredensial.id,
          challenge: opsi.challenge,
          nama_perangkat: namaPerangkat,
          response: {
            attestationObject: byteKeB64(kredensial.response.attestationObject),
            clientDataJSON: byteKeB64(kredensial.response.clientDataJSON),
          },
        }),
      });
      const hasil = await resSelesai.json().catch(() => ({}));

      if (!resSelesai.ok || !hasil.ok) {
        pulihkan();
        pesan(hasil.message || 'Passkey tidak bisa diverifikasi.', 'galat');
        return;
      }

      pesan(hasil.message || 'Passkey ditambahkan.', 'sukses');
      // WAJIB: tanpa ini tombol tetap "Menunggu perangkat…" selamanya, dan
      // pengguna tidak bisa menambah passkey kedua tanpa memuat ulang halaman.
      pulihkan();
      await muatUlangIdentitas();

    } catch (err) {
      pulihkan();

      if (err?.name === 'NotAllowedError') {
        pesan('Dibatalkan atau waktu habis.', '');
      } else if (err?.name === 'InvalidStateError') {
        pesan('Perangkat ini sudah terdaftar sebagai passkey untuk akun Anda.', 'galat');
      } else {
        pesan('Passkey gagal: ' + (err?.message || 'penyebab tidak diketahui'), 'galat');
      }
    }
  }

  /** Tebak nama perangkat dari platform — hanya untuk label di daftar. */
  function tebakPerangkat() {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua)) return 'Perangkat Apple';
    if (/Macintosh/.test(ua)) return 'Mac';
    if (/Android/.test(ua)) return 'Perangkat Android';
    if (/Windows/.test(ua)) return 'Windows';
    if (/Linux/.test(ua)) return 'Linux';
    return 'Perangkat ini';
  }

  // ── Ikat ───────────────────────────────────────────────────────────────────

  // ── Token akses ────────────────────────────────────────────────────────────

  const STATUS_TOKEN = {
    aktif: ['Aktif', 'is-sukses'],
    kedaluwarsa: ['Kedaluwarsa', 'is-gagal'],
    dicabut: ['Dicabut', 'is-gagal'],
    ditangguhkan: ['Ditangguhkan', 'is-menunggu'],
  };
  let namaProyek = new Map();

  function isiJatah(kuota) {
    const buka = kuota.total > 0;
    const paket = NAMA_PAKET[kuota.paket];
    $('#kamJatahAngka').textContent = buka ? `${kuota.sisa} dari ${kuota.total} token tersisa` : 'Belum termasuk token';
    $('#kamJatahKet').textContent = buka ? `${paket}. Jatah baru tersedia ${tanggalPanjang(kuota.resetPada)}.`
      : `${paket} belum termasuk token akses. Token tersedia mulai ${NAMA_PAKET.standar}.`;
    $('#kamTokenJatah').textContent = `Memakai 1 dari ${kuota.sisa} jatah yang tersisa bulan ini.`;
    $('#kamBuatToken').hidden = !kuota.bolehBuat;
    $('#kamNaikPaket').hidden = kuota.bolehBuat || kuota.paket === 'enterprise';
    const garis = $('#kamJatahGaris');
    garis.hidden = !buka;
    if (!garis.hidden) garis.style.setProperty('--sisa', String(kuota.sisa / kuota.total));
    $('#kamJatah').removeAttribute('aria-busy');
  }

  function barisToken(t) {
    const nama = t.label || 'Token tanpa nama';
    const proyek = t.proyek === 'semua' ? 'Semua proyek' : namaProyek.get(t.proyek) || t.proyek;
    const [status, kelas] = STATUS_TOKEN[t.status] || ['', ''];
    const masa = t.status === 'dicabut' ? `dicabut ${tanggalPanjang(t.dicabutPada)}`
      : !t.berakhirPada ? 'tanpa batas waktu'
        : `${t.status === 'kedaluwarsa' ? 'berakhir' : 'berlaku sampai'} ${tanggalPanjang(t.berakhirPada)}`;
    const li = buat('li', 'kam-item');
    const isi = buat('div', 'kam-item-isi');
    const judul = buat('p', 'kam-item-judul', nama);
    judul.append(' ', buat('span', `kam-lencana ${kelas}`, status));
    isi.append(judul, buat('p', 'kam-item-ket', `${proyek}, ${masa}`));
    li.append(isi);
    if (t.bisaDicabut) {
      const cabut = buat('button', 'kam-tombol-kecil', 'Cabut');
      cabut.type = 'button';
      cabut.setAttribute('aria-label', `Cabut token ${nama}`);
      cabut.addEventListener('click', () => konfirmasiCabutToken(t.id, nama));
      li.append(cabut);
    }
    return li;
  }

  async function muatToken() {
    const d = await ambil('/api/klien/token');
    namaProyek = new Map(d.proyek.map((p) => [p.slug, p.nama]));
    isiJatah(d.kuota);
    $('#kamTokenProyek').replaceChildren(new Option('Semua proyek', ''), ...d.proyek.map((p) => new Option(p.nama, p.slug)));
    $('#kamToken').replaceChildren(...d.token.map(barisToken));
    masuk($('#kamToken').children);
    $('#kamTokenKosong').hidden = d.token.length > 0;
  }
  const muatUlangToken = () => Promise.all(pemuat.panelToken.map((m) => m(true)));

  function konfirmasiCabutToken(id, nama) {
    bukaDialog(
      `Skrip atau perangkat yang memakai ${nama} langsung kehilangan akses. Token yang dicabut tidak bisa diaktifkan lagi.`,
      async () => {
        const tombol = $('#kamDialogHapus');
        tombol.disabled = true;
        tombol.textContent = 'Mencabut…';
        const { ok, data } = await kirim('/api/klien/token/cabut', { id }).catch(() => ({ data: {} }));
        tombol.disabled = false;
        tutupDialog();
        toast(ok ? 'Token dicabut.' : data.pesan || 'Token belum bisa dicabut. Coba lagi.', ok ? 'sukses' : 'galat');
        if (ok) await muatUlangToken();
      },
      { judul: 'Cabut token ini?', labelTombol: 'Cabut token' },
    );
  }

  function initToken() {
    const dialog = $('#kamDialogToken');
    const form = $('#kamFormToken');
    const nilai = $('#kamTokenNilai');
    const jadi = $('#kamTokenJadi');
    const judul = $('#kamJudulTokenBaru');
    let kunci = '';

    const tutup = () => {
      dialog.hidden = true;
      nilai.textContent = '';
      ($('#kamBuatToken').hidden ? $('#tabToken') : $('#kamBuatToken')).focus();
    };
    $('#kamBuatToken').addEventListener('click', () => {
      // Kunci yang sama dipakai selama dialog terbuka: mengirim ulang setelah
      // koneksi putus tidak membuat token kedua.
      kunci = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
      form.reset();
      form.hidden = false;
      jadi.hidden = true;
      judul.textContent = 'Buat token';
      pesanPanel('#kamPesanTokenBaru', '');
      pesanPanel('#kamPesanSalin', '');
      dialog.hidden = false;
      $('#kamTokenLabel').focus();
    });
    for (const el of dialog.querySelectorAll('[data-tutup-token]')) {
      // Latar tidak menutup dialog selama nilai token belum disalin.
      el.addEventListener('click', () => { if (el.matches('button') || jadi.hidden) tutup(); });
    }
    dialog.addEventListener('keydown', (e) => { if (e.key === 'Escape' && jadi.hidden) tutup(); });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const tombol = $('#kamKirimToken');
      if (tombol.disabled) return;
      tombol.disabled = true;
      tombol.textContent = 'Membuat…';
      pesanPanel('#kamPesanTokenBaru', '');
      try {
        const { ok, data } = await kirim('/api/klien/token', {
          label: $('#kamTokenLabel').value.trim(), proyek: $('#kamTokenProyek').value, idempotencyKey: kunci,
        });
        if (ok) {
          nilai.textContent = data.token;
          form.hidden = true;
          jadi.hidden = false;
          judul.textContent = 'Token Anda sudah jadi';
          judul.focus();
          muatUlangToken();
        } else {
          pesanPanel('#kamPesanTokenBaru', data.pesan || 'Token belum bisa dibuat. Coba lagi.', 'galat');
          if (data.error === 'token_sudah_dibuat') muatUlangToken();
        }
      } catch {
        pesanPanel('#kamPesanTokenBaru', 'Koneksi terputus. Coba lagi.', 'galat');
      } finally {
        tombol.disabled = false;
        tombol.textContent = 'Buat token';
      }
    });

    $('#kamSalinToken').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(nilai.textContent);
        pesanPanel('#kamPesanSalin', 'Token disalin.', 'sukses');
      } catch {
        getSelection().selectAllChildren(nilai);
        pesanPanel('#kamPesanSalin', 'Belum tersalin. Teksnya sudah dipilih, tinggal disalin.', 'galat');
      }
    });
  }

  /** Harga dan jatah dari server, supaya selalu sama dengan halaman harga. */
  async function muatPaketToken() {
    const { paket } = await ambil('/api/pricing');
    const kini = paketAktif?.paket || 'gratis';
    $('#kamPaketToken').replaceChildren(...paket.map((p) => {
      const li = buat('li', 'kam-item');
      const sampul = buat('span', 'kam-ikon');
      const gambar = new Image(56, 56);
      gambar.alt = '';
      gambar.src = `/assets/img/edition-${p.id}-small.webp`;
      sampul.append(gambar);
      const isi = buat('div', 'kam-item-isi');
      const judul = buat('p', 'kam-item-judul', p.nama);
      if (p.id === kini) judul.append(' ', buat('span', 'kam-lencana is-sukses', 'Paket Anda'));
      const harga = p.harga.bulanan == null ? p.teksHarga : p.harga.bulanan ? `${rupiah(p.harga.bulanan)} per bulan` : 'Gratis';
      isi.append(judul, buat('p', 'kam-item-ket', p.fitur.find((f) => /token/i.test(f.teks))?.teks ?? ''), buat('p', 'kam-item-ket', harga));
      li.append(sampul, isi);
      if (p.id !== kini && p.id !== 'gratis') {
        const pilih = buat('a', 'kam-tombol-kecil', p.id === 'enterprise' ? 'Hubungi' : 'Pilih');
        pilih.href = p.id === 'enterprise' ? '/home#89fk39' : `/pricing?paket=${p.id}&periode=bulanan`;
        pilih.setAttribute('aria-label', `${pilih.textContent} ${p.nama}`);
        li.append(pilih);
      }
      return li;
    }));
  }

  daftarPemuat('panelBayar', muatRincianPaket, '#kamRincianPaket');
  daftarPemuat('panelBayar', muatPembelian, '#kamPembelian');
  daftarPemuat('panelMasuk', muatPenyedia);
  daftarPemuat('panelToken', muatToken, '#kamToken');
  daftarPemuat('panelToken', muatPaketToken, '#kamPaketToken');

  // ── Proyek tersimpan ───────────────────────────────────────────────────────

  async function muatSimpan() {
    const { tersimpan } = await ambil('/api/klien/tersimpan');
    gambarSimpan(tersimpan);
  }

  function gambarSimpan(tersimpan) {
    $('#kamSimpanKosong').hidden = tersimpan.length > 0;
    $('#kamSimpan').replaceChildren(...tersimpan.map((p) => {
      const li = buat('li', 'kam-item');
      const sampul = buat('span', 'kam-ikon');
      const gambar = new Image(56, 56);
      gambar.alt = '';
      gambar.addEventListener('error', () => { gambar.src = '/assets/img/edition-gratis-small.webp'; }, { once: true });
      gambar.src = `/assets/img/thumb-${p.slug}.webp`;
      sampul.append(gambar);
      const isi = buat('div', 'kam-item-isi');
      const judul = buat('p', 'kam-item-judul');
      const tautan = buat('a', 'kam-item-tautan', p.nama);
      tautan.href = p.slug === 'aura' ? '/home#aura' : `/home#case-${p.slug}`;
      judul.append(tautan);
      isi.append(judul, buat('p', 'kam-item-ket', `Disimpan ${tanggalPanjang(p.disimpanPada)}`));
      const lepas = buat('button', 'kam-tombol-kecil', 'Hapus');
      lepas.type = 'button';
      lepas.setAttribute('aria-label', `Hapus ${p.nama} dari tersimpan`);
      lepas.addEventListener('click', async () => {
        lepas.disabled = true;
        const { ok, data } = await kirim('/api/klien/tersimpan', { slug: p.slug, simpan: false }).catch(() => ({}));
        if (!ok) {
          lepas.disabled = false;
          toast('Belum bisa dihapus. Coba lagi.', 'galat');
          return;
        }
        gambarSimpan(data.tersimpan);
        toast(`${p.nama} dihapus dari tersimpan.`, 'sukses');
        ($('#kamSimpan button') || $('#tabSimpan')).focus();
      });
      li.append(sampul, isi, lepas);
      return li;
    }));
  }
  daftarPemuat('panelSimpan', muatSimpan, '#kamSimpan');

  // ── Salinan data ───────────────────────────────────────────────────────────

  /** Seluruh riwayat, 200 catatan sekali minta. */
  async function semuaAktivitas() {
    const catatan = [];
    let lanjut = '';
    do {
      const d = await ambil(`/api/auth/aktivitas?banyak=200${lanjut && `&sebelum=${lanjut}`}`);
      catatan.push(...d.aktivitas);
      lanjut = d.lanjut;
    } while (lanjut);
    return catatan;
  }

  async function unduhData() {
    const tombol = $('#kamUnduhData');
    tombol.disabled = true;
    tombol.textContent = 'Menyiapkan…';
    const sumber = {
      profil: '/api/auth/profil', cara_masuk: '/api/auth/identitas', perangkat: '/api/auth/sesi',
      preferensi_email: '/api/auth/preferensi-notifikasi', pembelian: '/api/auth/pembelian',
      token: '/api/klien/token', tersimpan: '/api/klien/tersimpan', komunitas: '/api/klien/komunitas',
    };
    try {
      const isi = await Promise.all(Object.entries(sumber).map(async ([nama, url]) => {
        const { ok, ...data } = await ambil(url);
        return [nama, data];
      }));
      isi.push(['aktivitas', await semuaAktivitas()]);
      const berkas = new Blob([JSON.stringify({ diunduh_pada: new Date().toISOString(), ...Object.fromEntries(isi) }, null, 2)], { type: 'application/json' });
      simpanBerkas(berkas, 'data-akun-vivastic.json');
      toast('Data akun diunduh.', 'sukses');
    } catch {
      toast('Data belum bisa disiapkan. Coba lagi.', 'galat');
    } finally {
      tombol.disabled = false;
      tombol.textContent = 'Unduh';
    }
  }

  function init() {
    document.addEventListener('keydown', jagaFokusDialog);
    $('#btnTambahPasskey')?.addEventListener('click', tambahPasskey);
    $('#kamDialogBatal')?.addEventListener('click', tutupDialog);
    $('#kamDialogHapus')?.addEventListener('click', () => aksiDialog?.());

    $('#kamInputFoto')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      // Kosongkan nilainya supaya memilih berkas yang SAMA dua kali tetap
      // memicu 'change' — tanpa ini, percobaan kedua tidak terjadi apa-apa.
      e.target.value = '';
      if (file) pilihFoto(file);
    });

    $('#kamSimpanFoto')?.addEventListener('click', simpanFoto);
    $('#kamBatalFoto')?.addEventListener('click', tutupPratinjau);
    $('#kamHapusFoto')?.addEventListener('click', hapusFoto);

    // ── CABUT SEMUA PERANGKAT LAIN ─────────────────────────────────────────
    // Satu aksi untuk situasi panik ("ada perangkat yang tidak saya kenali").
    // GitHub, Google, dan Stripe semuanya punya tombol ini; mencabut satu per
    // satu berarti pengguna harus menebak mana yang aman — tepat saat menebak
    // adalah hal terakhir yang ingin dilakukan.
    //
    // Konfirmasi memakai dialog yang sama, dengan judul dan label yang sesuai
    // aksinya (bukan "Hapus cara masuk?").
    $('#kamCabutSemua')?.addEventListener('click', () => {
      const tombol = $('#kamCabutSemua');
      const jumlah = document.querySelectorAll('#kamSesi .kam-item-sesi:not(.is-sekarang)').length;

      bukaDialog(
        jumlah
          ? `${jumlah} perangkat lain akan dicabut dan harus masuk ulang. `
            + 'Perangkat yang sedang Anda pakai TIDAK ikut dicabut. '
            + 'Tindakan ini tidak bisa dibatalkan.'
          : 'Browser lain yang pernah masuk akan dianggap baru. '
            + 'Anda mendapat email kalau salah satunya masuk lagi.',
        async () => {
          const hapus = $('#kamDialogHapus');
          hapus.disabled = true;
          hapus.textContent = jumlah ? 'Mencabut…' : 'Melupakan…';
          if (tombol) tombol.disabled = true;
          try {
            const r = await fetch('/api/auth/sesi/cabut-semua', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              credentials: 'same-origin',
            });
            const d = await r.json().catch(() => ({}));
            if (r.ok) {
              pesanPanel('#kamPesanSesi', d.message || 'Perangkat lain dicabut.', 'sukses');
              // Muat ulang daftarnya dari server, bukan menghapus baris satu per
              // satu di klien: server adalah sumber kebenaran soal sesi mana
              // yang benar-benar masih ada. Menghapus di klien berarti
              // menampilkan tebakan.
              await muatUlangSesi();
            } else {
              pesanPanel('#kamPesanSesi', d.message || 'Gagal mencabut sesi lain.', 'galat');
            }
          } catch {
            pesanPanel('#kamPesanSesi', 'Tidak bisa menghubungi server.', 'galat');
          } finally {
            hapus.disabled = false;
            hapus.textContent = 'Hapus';
            if (tombol) tombol.disabled = false;
            tutupDialog();
          }
        },
        jumlah
          ? { judul: 'Cabut semua perangkat lain?', labelTombol: 'Cabut semua' }
          : { judul: 'Lupakan browser lain?', labelTombol: 'Lupakan' },
      );
    });

    // Klik latar = batal. Klik di dalam kotak tidak boleh menutup.
    $('#kamDialog')?.addEventListener('click', (e) => {
      if (e.target?.dataset?.tutup === '1') tutupDialog();
    });

    // Escape menutup dialog — perilaku yang diharapkan dari dialog modal.
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('#kamDialog')?.hidden) tutupDialog();
    });

    // ══ MODE LIHAT / EDIT PROFIL ═══════════════════════════════════════════════
  //
  // ── KENAPA DUA MODE ────────────────────────────────────────────────────────
  // Form yang selalu terbuka membuat halaman terasa seperti sedang diisi,
  // bukan halaman informasi. Pengguna yang hanya ingin MEMERIKSA datanya
  // harus melihat input di mana-mana.
  //
  // Mode lihat = jawaban cepat untuk "data saya apa?".
  // Mode edit  = hanya muncul saat memang ingin mengubah.
  //
  // Pola ini sama dengan Stripe: informasi ditampilkan sebagai daftar, dan
  // tombol "Update" mengubahnya jadi form.

  function masukModeEdit() {
    const lihat = $('#kamProfilLihat');
    const edit = $('#kamProfilEdit');
    const tombolUbah = $('#kamUbahProfil');
    if (!lihat || !edit) return;

    // Isi form dengan data yang sedang tampil — pengguna mengedit dari
    // keadaan sekarang, bukan dari form kosong.
    const inpNama = $('#kamInputNama');
    const inpPerusahaan = $('#kamInputPerusahaan');
    if (inpNama) inpNama.value = profilCache.nama;
    $('#kamInputTampil').value = profilCache.nama_tampil;
    $('#kamInputTampil').placeholder = profilCache.nama;
    if (inpPerusahaan) inpPerusahaan.value = profilCache.perusahaan;

    lihat.hidden = true;
    edit.hidden = false;
    if (tombolUbah) tombolUbah.hidden = true;

    // Bersihkan pesan lama dari percobaan sebelumnya.
    pesanProfil('');

    // Fokuskan field pertama — hemat satu klik untuk pengguna keyboard.
    inpNama?.focus();
  }

  function keluarModeEdit() {
    const lihat = $('#kamProfilLihat');
    const edit = $('#kamProfilEdit');
    const tombolUbah = $('#kamUbahProfil');
    if (!lihat || !edit) return;

    const fokusDiForm = edit.contains(document.activeElement) || document.activeElement === document.body;
    lihat.hidden = false;
    edit.hidden = true;
    if (tombolUbah) tombolUbah.hidden = false;
    if (fokusDiForm && !$('#panelProfil').hidden) tombolUbah?.focus();
    pesanProfil('');
  }

  async function simpanProfil(e) {
    e.preventDefault();

    const inpNama = $('#kamInputNama');
    const inpPerusahaan = $('#kamInputPerusahaan');
    const tombol = $('#kamSimpanProfil');
    if (tombol.disabled) return;

    const nama = (inpNama?.value || '').trim();
    const perusahaan = (inpPerusahaan?.value || '').trim();

    // ── Validasi klien: umpan balik cepat ─────────────────────────────────
    // Server memvalidasi ULANG — ini hanya supaya pengguna tidak menunggu
    // perjalanan bolak-balik untuk kesalahan yang jelas.
    if (nama.length < 3 || /\d/.test(nama)) {
      pesanProfil('Nama minimal 3 huruf, tanpa angka.', 'galat');
      inpNama?.setAttribute('aria-invalid', 'true');
      inpNama?.focus();
      return;
    }

    inpNama?.removeAttribute('aria-invalid');
    tombol.disabled = true;
    $('#kamBatalProfil').disabled = true;
    tombol.textContent = 'Menyimpan…';
    pesanProfil('Menyimpan…');

    try {
      const res = await fetch('/api/auth/profil', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        // `perusahaan` ikut dikirim — backend sudah menerimanya sejak dulu
        // (users.mjs: perbaruiProfil), lengkap dengan validasinya sendiri.
        body: JSON.stringify({ nama, perusahaan, nama_tampil: $('#kamInputTampil').value }),
      });
      const hasil = await res.json().catch(() => ({}));

      if (!res.ok || !hasil.ok) {
        // ── PESAN GALAT DARI SERVER ──────────────────────────────────────────
        //
        // Server bisa menolak dengan pesan yang LEBIH SPESIFIK daripada teks
        // cadangan di sini: "Nama sudah dipakai", "Sesi kedaluwarsa", dst.
        // Pesan itu dipakai kalau ada; teks cadangan hanya untuk kasus server
        // tidak mengirim pesan sama sekali.
        //
        // Toast juga dipakai di sini — bukan hanya di `catch`. Alasannya:
        // kegagalan dari SERVER (401, 409, 500) sama-sama perlu terbaca walau
        // pengguna berpindah tab. Versi pertama hanya memasang toast di
        // `catch`, sehingga kegagalan server tidak pernah memunculkan toast.
        const pesanGalat = hasil.message || 'Tidak bisa menyimpan. Coba lagi.';
        pesanProfil(pesanGalat, 'galat');
        toast(pesanGalat, 'galat');
        return;
      }

      // Perbarui tampilan mode-lihat dengan nilai baru. Tanpa ini, pengguna
      // kembali ke mode lihat dan melihat data LAMA — dan mengira simpanannya
      // gagal, padahal berhasil.
      profilCache.nama = hasil.nama ?? nama;
      profilCache.perusahaan = hasil.perusahaan ?? perusahaan;
      profilCache.nama_tampil = hasil.nama_tampil ?? '';
      isiPerusahaan(profilCache.perusahaan);
      isiNamaTampil();

      // Avatar dibangun dari NAMA — jadi ia harus diperbarui juga. Tanpa ini,
      // pengguna yang mengubah nama melihat inisial lama sampai halaman
      // dimuat ulang, dan itu terasa seperti simpanannya gagal.
      isiIdentitas(profilCache.nama, profilCache.email);

      keluarModeEdit();
      toast('Profil diperbarui.', 'sukses');
      kabariMenu();

    } catch {
      pesanProfil('Tidak bisa menghubungi server. Coba lagi.', 'galat');
      // Galat tidak hilang sendiri — pengguna harus sempat membacanya.
      toast('Tidak bisa menghubungi server. Coba lagi.', 'galat');
    } finally {
      tombol.disabled = false;
      $('#kamBatalProfil').disabled = false;
      tombol.textContent = 'Simpan';
    }
  }

  // ── Pasang handler ─────────────────────────────────────────────────────────
  $('#kamUbahProfil')?.addEventListener('click', masukModeEdit);
  $('#kamBatalProfil')?.addEventListener('click', keluarModeEdit);
  $('#kamProfilEdit')?.addEventListener('submit', simpanProfil);

    initToken();
    initNama();
    initEmail();
    initSandi();
    initAktivitas();
    initLamaSesi();
    $('#kamUnduhData').addEventListener('click', unduhData);
    muat();

    init2fa();
  }

  // ══ NAVIGASI SIDEBAR ══════════════════════════════════════════════════════
  // Pola tab ARIA, bukan <details> atau radio: <details> tidak bisa jadi tab,
  // radio membingungkan pembaca layar. ARIA memberi tahu bahwa tombol ini
  // MENGUBAH APA YANG TERLIHAT, bukan menavigasi.
  // Panel tidak aktif pakai `hidden` saja. Pilihan disimpan di location.hash
  // supaya refresh kembali ke panel yang sama.
  /** Geser deret tab di ponsel sampai tab yang terpilih ada di tengah. */
  function tengahkanTab(t) {
    const deret = t.parentElement;
    deret.scrollLeft = t.offsetLeft - (deret.clientWidth - t.offsetWidth) / 2;
  }

  function initSisi() {
    const tab = Array.from(document.querySelectorAll('.kam-sisi-item[data-panel]'));
    if (!tab.length) return;

    const panelDari = (id) => tab.some((t) => t.dataset.panel === id);
    let siap = false;

    function pilih(id, { fokus = false } = {}) {
      const lama = tab.findIndex((t) => t.classList.contains('is-aktif'));
      const baru = tab.findIndex((t) => t.dataset.panel === id);
      for (const t of tab) {
        const aktif = t.dataset.panel === id;
        t.classList.toggle('is-aktif', aktif);
        t.setAttribute('aria-selected', aktif ? 'true' : 'false');
        // roving tabindex: hanya tab aktif yang bisa di-Tab masuk. Ini yang
        // membuat Tab berpindah KELUAR dari tablist, bukan berputar di dalamnya.
        t.tabIndex = aktif ? 0 : -1;
        if (aktif) {
          if (fokus) t.focus();
          tengahkanTab(t);
        }
      }
      for (const p of document.querySelectorAll('.kam-panel-isi')) {
        const aktif = p.id === id;
        p.hidden = !aktif;
        p.classList.toggle('is-aktif', aktif);
      }
      if (siap && lama !== baru) {
        // Garis bawah meluncur dari tab lama, dan isinya datang dari arah yang sama.
        const [dari, ke] = [tab[lama], tab[baru]];
        gerak(ke, { translate: `${dari.offsetLeft - ke.offsetLeft}px 0`, scale: `${dari.offsetWidth / ke.offsetWidth} 1` }, { durasi: 520, pseudoElement: '::after' });
        const isi = $('#kamIsi').getBoundingClientRect().top;
        if (isi < 0) scrollBy({ top: isi, behavior: 'instant' });
        masuk(document.querySelectorAll(`#${id} > *`), { x: baru > lama ? 28 : -28, y: 0 });
      }
      // ── PEMUATAN MALAS ───────────────────────────────────────────────────────
      // Isi tab dimuat saat tabnya DIBUKA, bukan saat halaman dimuat. Profil
      // dipakai setiap kunjungan; tab lain hanya sesekali. Memuat semuanya
      // bersamaan berarti setiap pengunjung menunggu permintaan yang jarang
      // dibutuhkan.
      // Pemuat kini berupa DAFTAR per panel (satu panel bisa punya beberapa
      // sumber data). Dijalankan berurutan, dan satu yang gagal tidak
      // menghentikan sisanya — tiap `muat` sudah menangani galatnya sendiri.
      if (pemuat[id]) {
        for (const muat of pemuat[id]) muat();
      }

      if (history.replaceState) history.replaceState(null, '', '#' + id);
    }

    for (const t of tab) {
      t.addEventListener('click', () => pilih(t.dataset.panel));
    }

    // Panah kiri/kanan berpindah tab, Home/End ke ujung. Tanpa ini, tablist
    // hanya bisa dipakai mouse — pola ARIA-nya jadi tidak lengkap.
    document.querySelector('.kam-sisi')?.addEventListener('keydown', (e) => {
      const i = tab.indexOf(document.activeElement);
      if (i < 0) return;
      let next = null;
      if (e.key === 'ArrowRight') next = (i + 1) % tab.length;
      else if (e.key === 'ArrowLeft') next = (i - 1 + tab.length) % tab.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tab.length - 1;
      else return;
      e.preventDefault();
      pilih(tab[next].dataset.panel, { fokus: true });
    });

    // Panel awal: dari hash kalau ada, kalau tidak yang pertama.
    const dariHash = location.hash.slice(1);
    const awal = panelDari(dariHash) ? dariHash : tab[0].dataset.panel;
    pilih(awal);
    siap = true;
    // Tautan ke tab lain saat halamannya sudah terbuka.
    window.addEventListener('hashchange', () => {
      const id = location.hash.slice(1);
      if (panelDari(id)) pilih(id);
    });

    // Setiap baris ringkasan di tab Profil membuka tab tempat mengubahnya.
    document.querySelectorAll('[data-panel-tujuan]').forEach((p) => {
      p.addEventListener('click', () => {
        const tujuan = p.dataset.panelTujuan;
        if (panelDari(tujuan)) pilih(tujuan, { fokus: true });
      });
    });
  }


  // ══ TOAST — notifikasi mengambang ══════════════════════════════════════════
  //
  // ── KENAPA PERLU, PADAHAL SUDAH ADA pesan() ──────────────────────────────
  //
  // `pesan()` menulis ke `#kamPesan` — elemen DI DALAM panel Keamanan.
  //
  // Itu benar untuk konfirmasi yang berkaitan dengan isi panel. Tapi ada aksi
  // yang pesannya tidak boleh hilang saat pengguna berpindah tab: menyimpan
  // profil, misalnya. Kalau pesannya di dalam panel Profil dan pengguna
  // langsung pindah ke tab Sesi, pesan itu tidak pernah terbaca.
  //
  // Toast hidup di lapisan `--z-float` (100) — di atas panel, tidak
  // terpengaruh perpindahan tab.
  //
  // ── KENAPA HANYA SATU TOAST ──────────────────────────────────────────────
  //
  // Dua toast bertumpuk membuat keduanya sulit dibaca. Kalau toast baru muncul
  // saat yang lama masih tampil, yang lama diganti — bukan ditambah. Pesan
  // terbaru selalu yang paling relevan.
  let toastSekarang = null;
  let timerToast = null;

  const IKON_TOAST = {
    sukses: '<svg viewBox="0 0 256 256" fill="currentColor" width="18" height="18" aria-hidden="true"><path d="M173.66,98.34a8,8,0,0,1,0,11.32l-56,56a8,8,0,0,1-11.32,0l-24-24a8,8,0,0,1,11.32-11.32L112,148.69l50.34-50.35A8,8,0,0,1,173.66,98.34Z"/></svg>',
    galat: '<svg viewBox="0 0 256 256" fill="currentColor" width="18" height="18" aria-hidden="true"><path d="M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Zm-8-80V80a8,8,0,0,1,16,0v56a8,8,0,0,1-16,0Zm20,36a12,12,0,1,1-12-12A12,12,0,0,1,140,172Z"/></svg>',
    info: '<svg viewBox="0 0 256 256" fill="currentColor" width="18" height="18" aria-hidden="true"><path d="M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm0,192a88,88,0,1,1,88-88A88.1,88.1,0,0,1,128,216Zm16-40a8,8,0,0,1-8,8,16,16,0,0,1-16-16V128a8,8,0,0,1,0-16,16,16,0,0,1,16,16v40A8,8,0,0,1,144,176ZM112,84a12,12,0,1,1,12,12A12,12,0,0,1,112,84Z"/></svg>',
  };

  /**
   * Tampilkan notifikasi mengambang.
   *
   * @param {string} teks   Isi pesan.
   * @param {string} jenis  'sukses' | 'galat' | 'info'
   * @param {number} durasi Berapa ms sebelum hilang sendiri (0 = tidak hilang).
   */
  function toast(teks, jenis = 'info', durasi = 4000) {
    if (!teks) return;

    // ── GANTI, BUKAN TUMPUK ──────────────────────────────────────────────────
    // Toast lama dihapus seketika (tanpa animasi keluar) supaya yang baru
    // tidak menunggu. Dua toast bertumpuk sulit dibaca.
    if (toastSekarang) {
      toastSekarang.remove();
      toastSekarang = null;
    }
    if (timerToast) {
      clearTimeout(timerToast);
      timerToast = null;
    }

    // ── WADAH DIBUAT SEKALI ──────────────────────────────────────────────────
    // Dibuat saat toast pertama dipanggil, bukan di HTML. Alasannya: kalau
    // ditaruh di HTML, ia ada di setiap halaman — termasuk yang tidak pernah
    // memunculkan toast. Satu elemen kosong yang tidak dipakai.
    let wadah = document.querySelector('.kam-toast-wadah');
    if (!wadah) {
      wadah = document.createElement('div');
      wadah.className = 'kam-toast-wadah';
      // `role="status"` + `aria-live="polite"`: pembaca layar membacakan
      // pesannya tanpa menghentikan apa yang sedang dibaca. Untuk galat yang
      // lebih mendesak, `alert` akan menghentikan — terlalu kasar untuk
      // konfirmasi simpan.
      wadah.setAttribute('role', 'status');
      wadah.setAttribute('aria-live', 'polite');
      document.body.append(wadah);
    }

    const el = document.createElement('div');
    el.className = `kam-toast is-${jenis}`;

    const ikon = document.createElement('span');
    ikon.className = 'kam-toast-ikon';
    // Ikon dibuat dari literal yang kita tulis sendiri — bukan dari input
    // pengguna. Karena itu `innerHTML` aman di sini.
    ikon.innerHTML = IKON_TOAST[jenis] || IKON_TOAST.info;

    const isi = document.createElement('span');
    isi.className = 'kam-toast-teks';
    // `textContent`, bukan `innerHTML`: pesan bisa berisi teks dari server.
    isi.textContent = teks;

    const tutup = document.createElement('button');
    tutup.className = 'kam-toast-tutup';
    tutup.type = 'button';
    tutup.setAttribute('aria-label', 'Tutup notifikasi');
    tutup.innerHTML = '<svg viewBox="0 0 256 256" fill="currentColor" width="14" height="14" aria-hidden="true"><path d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z"/></svg>';
    tutup.addEventListener('click', () => hilangkanToast(el));

    el.append(ikon, isi, tutup);
    wadah.append(el);
    gerak(el, { opacity: 0, translate: '0 24px', scale: 0.96 });
    toastSekarang = el;

    // ── HILANG SENDIRI ───────────────────────────────────────────────────────
    // Pesan galat TIDAK hilang sendiri — pengguna harus sempat membacanya.
    // Prinsip yang sama dipakai `pesan()`.
    if (jenis !== 'galat' && durasi > 0) {
      timerToast = setTimeout(() => hilangkanToast(el), durasi);
    }
  }

  function hilangkanToast(el) {
    if (!el || el.classList.contains('is-keluar')) return;
    el.classList.add('is-keluar');

    // ── KENAPA PAKAI `animationend`, BUKAN TIMER ─────────────────────────────
    // Durasi animasi keluar didefinisikan di CSS. Kalau timer di JS menebak
    // angkanya, keduanya bisa tidak sinkron saat CSS diubah.
    //
    // Ditambah jaring pengaman 400ms: kalau `animationend` tidak fire (animasi
    // dimatikan pengguna, tab di-background), elemen tetap dibersihkan.
    // Tanpa ini, toast yang "sudah hilang" tetap ada di DOM selamanya.
    let selesai = false;
    const bersihkan = () => {
      if (selesai) return;
      selesai = true;
      el.remove();
      if (toastSekarang === el) toastSekarang = null;
    };

    setTimeout(bersihkan, 200);
  }

  // ══ DANGER ZONE — HAPUS AKUN ═══════════════════════════════════════════════
  //
  // ── KENAPA DUA LANGKAH ─────────────────────────────────────────────────────
  //
  // Menghapus akun tidak bisa dibatalkan. Satu klik salah berarti kehilangan
  // akses selamanya.
  //
  // Langkah 1: minta kode → server kirim 6 digit ke email
  // Langkah 2: masukkan kode → akun dihapus
  //
  // ── KENAPA KODE EMAIL, BUKAN KETIK NAMA ────────────────────────────────────
  //
  // Pola umum meminta pengguna mengetik nama akun. Itu mencegah klik tidak
  // sengaja, TAPI tidak mencegah:
  //   • Seseorang memakai perangkat bersama yang masih login
  //   • Sesi yang dicuri
  //
  // Kode email membuktikan pengguna masih menguasai EMAIL-nya — bukan hanya
  // perangkat yang kebetulan masih login.
  //
  // ── KENAPA TAMPILKAN DANGER ZONE HANYA SAAT LOGIN ──────────────────────────
  //
  // Seksi ini ada di luar `#kamIsi` (lihat komentar di HTML), jadi JS yang
  // menentukan tampil-tidaknya. Kalau belum login, tidak ada akun untuk
  // dihapus — menampilkan tombolnya hanya membingungkan.

  // ══ SETUP 2FA — DIALOG DI HALAMAN PENGATURAN ══════════════════════════════
  //
  // ── KENAPA DI SINI, BUKAN DI HALAMAN MASUK ────────────────────────────────
  //
  // Alur setup 2FA sebelumnya hanya ada di /sign-in. Itu SALAH TEMPAT:
  //
  //   • /sign-in adalah halaman untuk pengguna yang BELUM punya sesi
  //   • /api/token/2fa/* butuh sesi → 401 tanpa sesi
  //   • Pengguna yang mau mengaktifkan 2FA SUDAH login
  //
  // Tombol "Aktifkan" dulu berupa <a href="/sign-in#2fa"> — tautan ke halaman
  // yang justru TIDAK BISA menyelesaikan setup. Jalan buntu.
  //
  // Sekarang: dialog di halaman ini, tempat sesinya sudah ada.
  //
  // ── KENAPA TIGA LANGKAH DALAM SATU DIALOG ─────────────────────────────────
  //
  // Langkah 1: minta QR
  // Langkah 2: pindai + masukkan kode
  // Langkah 3: simpan kode pemulihan
  //
  // Kalau masing-masing punya dialog sendiri, pengguna melihat dialog menutup
  // lalu membuka lagi di tengah SATU proses — terasa seperti tiga alur
  // terpisah, padahal ini satu.
  function init2fa() {
    const tombol = $('#kamAktifkan2fa');
    const dlg = $('#kamDialog2fa');
    if (!tombol || !dlg) return;

    const l1 = $('#kamLangkah2fa1');
    const l2 = $('#kamLangkah2fa2');
    const l3 = $('#kamLangkah2fa3');
    const pesan = $('#kamPesan2faDialog');

    // ── ENAM KOTAK OTP — pakai fungsi bersama pasangOtpSel() ──────────────────
    // Dipasang SEKARANG (saat init), bukan saat langkah 2 dibuka.
    //
    // ── KENAPA TIDAK MENUNGGU LANGKAH 2 ────────────────────────────────────────
    // Versi pertama memasangnya di dalam mulai() — setelah API QR sukses.
    // Itu rapuh: kalau API gagal atau lambat, handler tidak pernah terpasang,
    // dan pengguna yang mencoba mengetik di sel kosong tidak mendapat
    // auto-advance sama sekali.
    //
    // Event listener bisa dipasang pada elemen yang masih `hidden` — hanya
    // FOKUS yang butuh elemen terlihat. Jadi pemasangan di init aman, dan
    // fokus tetap dilakukan saat langkah 2 benar-benar dibuka.
    const otp2fa = pasangOtpSel('#kamOtp2fa', () => verifikasi());

    /** Tampilkan satu langkah, sembunyikan yang lain. */
    function langkah(n) {
      if (l1) l1.hidden = n !== 1;
      if (l2) l2.hidden = n !== 2;
      if (l3) l3.hidden = n !== 3;
    }

    function pesan2fa(teks, jenis = '') {
      if (!pesan) return;
      pesan.textContent = teks;
      pesan.classList.toggle('is-galat', jenis === 'galat');
      pesan.classList.toggle('is-sukses', jenis === 'sukses');
    }

    function reset() {
      langkah(1);
      otp2fa?.reset();
      const qr = $('#kamQr2fa');
      if (qr) qr.innerHTML = '';
      const pulih = $('#kamPemulihan2fa');
      if (pulih) pulih.innerHTML = '';
      pesan2fa('');
    }

    function buka() {
      reset();
      dlg.hidden = false;
      setTimeout(() => $('#kamMulai2fa')?.focus(), 50);
    }

    function tutup() {
      dlg.hidden = true;
      reset();
      tombol.focus();
    }

    // ── BUKA / TUTUP ──────────────────────────────────────────────────────────
    // Satu tombol, dua tujuan: "Aktifkan" membuka setup, "Kelola" (2FA sudah
    // aktif) membuka dialog kelola. Dulu keduanya membuka setup, yang ditolak
    // server (totp_sudah_aktif) — pengguna tidak punya jalan menonaktifkan.
    tombol.addEventListener('click', () => {
      if (tombol.dataset.aktif === '1') bukaKelola2fa();
      else buka();
    });

    for (const id of ['#kamBatal2fa', '#kamBatal2fa2']) {
      $(id)?.addEventListener('click', tutup);
    }

    dlg.querySelector('[data-tutup]')?.addEventListener('click', tutup);

    dlg.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); tutup(); }
    });

    // ── LANGKAH 1 → 2: MINTA QR ───────────────────────────────────────────────
    async function mulai() {
      const btn = $('#kamMulai2fa');
      if (btn) { btn.disabled = true; }
      pesan2fa('Menyiapkan kode QR…');

      try {
        const res = await fetch('/api/token/2fa/mulai', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        const d = await res.json().catch(() => ({}));

        if (!res.ok || !d.ok) {
          pesan2fa(d.message || 'Tidak bisa memulai setup. Coba lagi.', 'galat');
          return;
        }

        // ── TAMPILKAN QR ──────────────────────────────────────────────────────
        //
        // ── NAMA FIELD DIAMBIL DARI SERVER, BUKAN DIASUMSIKAN ─────────────────
        //
        // Versi pertama membaca `d.qr` — field itu TIDAK ADA. Yang dikirim
        // server bernama `qr_data_url` (dibaca dari routes.mjs, bukan dari
        // ingatan).
        //
        // Akibatnya QR tidak pernah tampil, dan karena `if (qr && d.qr)`
        // bernilai false tanpa galat, kegagalannya SENYAP — pengguna melihat
        // langkah 2 kosong tanpa penjelasan.
        //
        // ── KENAPA ADA FALLBACK `qr_tersedia` ─────────────────────────────────
        //
        // Server mengirim `qr_tersedia: false` + `qr_catatan` kalau library QR
        // gagal membuat gambar. Dalam kasus itu secret manual tetap bisa
        // dipakai — jadi pesannya harus memberitahu, bukan diam.
        const qr = $('#kamQr2fa');
        const dataUrl = d.qr_data_url;

        if (qr && dataUrl) {
          qr.innerHTML = '';
          const img = document.createElement('img');
          img.src = dataUrl;
          img.alt = 'Kode QR untuk aplikasi autentikator';
          img.width = 180;
          img.height = 180;
          qr.appendChild(img);
        } else if (qr && d.qr_tersedia === false) {
          // QR gagal dibuat — beri tahu, jangan biarkan area kosong.
          qr.innerHTML = '';
          const p = document.createElement('p');
          p.className = 'kam-qr-galat';
          p.textContent = d.qr_catatan || 'Kode QR tidak bisa dibuat. Pakai kode manual di bawah.';
          qr.appendChild(p);
        }

        // Secret manual — untuk yang tidak bisa memindai.
        const secret = $('#kamSecret2fa');
        if (secret && d.secret) secret.textContent = d.secret;

        langkah(2);
        pesan2fa('');

        // OTP sudah dipasang saat init (lihat atas). Di sini cukup reset
        // isinya dan fokuskan sel pertama — fokus baru bisa dilakukan
        // setelah wadahnya benar-benar terlihat.
        otp2fa.reset();
        setTimeout(() => otp2fa.sel[0]?.focus(), 50);

      } catch {
        pesan2fa('Tidak bisa menghubungi server. Coba lagi.', 'galat');
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    $('#kamMulai2fa')?.addEventListener('click', mulai);

    // ── LANGKAH 2 → 3: VERIFIKASI KODE ────────────────────────────────────────
    async function verifikasi() {
      const kode = otp2fa?.nilai() || '';

      if (!/^\d{6}$/.test(kode)) {
        pesan2fa('Kode harus 6 angka.', 'galat');
        otp2fa?.fokusKosong();
        return;
      }

      const btn = $('#kamVerifikasi2fa');
      if (btn) btn.disabled = true;
      pesan2fa('Memeriksa kode…');

      try {
        const res = await fetch('/api/token/2fa/selesai', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: kode }),
        });
        const d = await res.json().catch(() => ({}));

        if (!res.ok || !d.ok) {
          pesan2fa(d.message || 'Kode tidak cocok. Coba lagi.', 'galat');
          // Kode salah → kosongkan semua sel dan mulai dari digit 1.
          otp2fa?.reset();
          otp2fa?.sel[0]?.focus();
          return;
        }

        // ── TAMPILKAN KODE PEMULIHAN ──────────────────────────────────────────
        //
        // Ini SATU-SATUNYA kesempatan pengguna menyimpannya. Kalau ponsel
        // hilang dan kode ini tidak disimpan, akun terkunci permanen.
        // ── NAMA FIELD: `kode_pemulihan` (snake_case dari server) ─────────────
        //
        // Versi pertama membaca `d.kodePemulihan` — camelCase. Field itu tidak
        // ada; server mengirim `kode_pemulihan`.
        //
        // Karena `Array.isArray(undefined)` bernilai false, daftarnya kosong
        // TANPA galat — pengguna sampai di langkah 3 dan melihat kotak kosong,
        // padahal kode pemulihan itu SATU-SATUNYA cara masuk kalau ponselnya
        // hilang.
        //
        // Server mengirimnya sebagai array, tapi string dengan pemisah baris
        // juga ditangani — supaya perubahan bentuk di sisi server tidak
        // menghasilkan kotak kosong lagi.
        const daftar = $('#kamPemulihan2fa');
        if (daftar) {
          daftar.innerHTML = '';
          const mentah = d.kode_pemulihan ?? d.kodePemulihan ?? [];
          const kode2 = Array.isArray(mentah)
            ? mentah
            : String(mentah).split(/[\s,]+/).filter(Boolean);

          for (const k of kode2) {
            const li = document.createElement('li');
            li.textContent = String(k).trim();
            daftar.appendChild(li);
          }

          // Kalau tetap kosong, itu kegagalan nyata — katakan, jangan diam.
          if (kode2.length === 0) {
            const li = document.createElement('li');
            li.className = 'is-galat';
            li.textContent = 'Kode pemulihan tidak diterima dari server. Muat ulang halaman dan coba lagi.';
            daftar.appendChild(li);
          }
        }

        langkah(3);
        pesan2fa('');
        setTimeout(() => $('#kamSelesai2fa')?.focus(), 50);

        // Segarkan baris status di belakang dialog — supaya saat dialog
        // ditutup, lencananya sudah berubah jadi "Aktif" tanpa perlu muat ulang.
        segarkanStatus2fa();

      } catch {
        pesan2fa('Tidak bisa menghubungi server. Coba lagi.', 'galat');
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    $('#kamVerifikasi2fa')?.addEventListener('click', verifikasi);

    // Handler OTP (auto-advance, paste, backspace, auto-kirim) dipasang oleh
    // pasangOtpSel() saat langkah 2 dibuka — lihat fungsi mulai() di atas.

    // ── SALIN KODE PEMULIHAN ──────────────────────────────────────────────────
    $('#kamSalin2fa')?.addEventListener('click', async () => {
      const kode2 = [...document.querySelectorAll('#kamPemulihan2fa li')]
        .map((li) => li.textContent).join('\n');
      try {
        await navigator.clipboard.writeText(kode2);
        pesan2fa('Kode pemulihan disalin.', 'sukses');
      } catch {
        pesan2fa('Gagal menyalin. Salin langsung dari daftar di atas.', 'galat');
      }
    });

    // ── SELESAI ───────────────────────────────────────────────────────────────
    $('#kamSelesai2fa')?.addEventListener('click', () => {
      tutup();
      segarkanStatus2fa();
    });
  }

  /**
   * Muat ulang status 2FA di baris pengaturan.
   *
   * ── KENAPA DIPISAH DARI init2fa() ───────────────────────────────────────────
   * Dipakai di dua tempat: saat panel Keamanan dibuka, dan setelah setup
   * selesai. Kalau disatukan, salah satu pemanggil harus memanggil seluruh
   * init — yang berarti memasang ulang listener (dan itu menggandakan klik).
   */
  /** Status 2FA terakhir dari server; dipakai dialog kelola. */
  let status2fa = null;

  // ══ KELOLA 2FA ════════════════════════════════════════════════════════════
  //
  // Tiga tampilan dalam satu dialog: ringkasan → konfirmasi kode → (opsional)
  // daftar kode pemulihan baru. Kedua aksi berisiko (kode baru, nonaktifkan)
  // meminta kode authenticator atau kode pemulihan; sesi login saja tidak cukup.
  let kelolaSiap = false;
  let kelolaAksi = null;      // 'kode-baru' | 'nonaktif'
  let otpKelola = null;

  function kelolaTampil(bagian) {
    for (const [id, nama] of [['#kamKelolaRingkas', 'ringkas'], ['#kamKelolaKonfirmasi', 'konfirmasi'], ['#kamKelolaKodeBaru', 'kode']]) {
      const el = $(id);
      if (el) el.hidden = nama !== bagian;
    }
  }

  function pesanKelola(teks, jenis = '') {
    const p = $('#kamPesanKelola2fa');
    if (!p) return;
    p.textContent = teks;
    p.classList.toggle('is-galat', jenis === 'galat');
    p.classList.toggle('is-sukses', jenis === 'sukses');
  }

  function isiRingkasKelola() {
    const d = status2fa || {};
    const sejak = $('#kamKelolaSejak');
    if (sejak) sejak.textContent = d.dibuat_pada ? waktuRingkas(d.dibuat_pada, { jam: false }) : 'Tidak tercatat';
    const sisa = $('#kamKelolaSisa');
    if (sisa) {
      const n = Number(d.kode_pemulihan_tersisa ?? 0);
      sisa.textContent = `${n} dari 8 tersisa`;
      sisa.classList.toggle('is-peringatan', n <= 2);
    }
  }

  function bukaKelola2fa() {
    const dlg = $('#kamDialogKelola2fa');
    if (!dlg) return;
    pasangKelola2fa();
    kelolaAksi = null;
    otpKelola?.reset();
    const pulih = $('#kamKelolaPemulihan');
    if (pulih) pulih.value = '';
    const det = $('#kamKelolaPakaiPemulihan');
    if (det) det.open = false;
    pesanKelola('');
    isiRingkasKelola();
    kelolaTampil('ringkas');
    dlg.hidden = false;
    setTimeout(() => $('#kamKodeBaru2fa')?.focus(), 50);
  }

  function tutupKelola2fa() {
    const dlg = $('#kamDialogKelola2fa');
    if (dlg) dlg.hidden = true;
    otpKelola?.reset();
    $('#kamAktifkan2fa')?.focus();
  }

  function mintaKonfirmasi(aksi) {
    kelolaAksi = aksi;
    const teks = $('#kamKelolaKonfirmasiTeks');
    const lanjut = $('#kamKelolaLanjut');
    if (aksi === 'nonaktif') {
      if (teks) teks.textContent = 'Masukkan kode dari aplikasi autentikator untuk menonaktifkan verifikasi dua langkah. Setelah ini, akun hanya dilindungi sandi.';
      if (lanjut) { lanjut.textContent = 'Nonaktifkan'; lanjut.classList.add('auth-oauth-bahaya'); lanjut.classList.remove('auth-oauth-utama'); }
    } else {
      if (teks) teks.textContent = 'Masukkan kode dari aplikasi autentikator untuk membuat kode pemulihan baru. Kode lama akan langsung tidak berlaku.';
      if (lanjut) { lanjut.textContent = 'Buat kode baru'; lanjut.classList.add('auth-oauth-utama'); lanjut.classList.remove('auth-oauth-bahaya'); }
    }
    otpKelola?.reset();
    pesanKelola('');
    kelolaTampil('konfirmasi');
    setTimeout(() => otpKelola?.sel[0]?.focus(), 50);
  }

  async function jalankanKelola() {
    const pulih = ($('#kamKelolaPemulihan')?.value || '').trim();
    const kode = pulih || otpKelola?.nilai() || '';
    if (!pulih && !/^\d{6}$/.test(kode)) {
      pesanKelola('Masukkan 6 digit kode, atau pakai kode pemulihan.', 'galat');
      otpKelola?.fokusKosong();
      return;
    }

    const lanjut = $('#kamKelolaLanjut');
    if (lanjut) lanjut.disabled = true;
    pesanKelola('Memeriksa kode…');
    const url = kelolaAksi === 'nonaktif' ? '/api/token/2fa/cabut' : '/api/token/2fa/pulihkan';

    try {
      const res = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: kode }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.ok) {
        pesanKelola(d.message || 'Kode tidak cocok. Coba lagi.', 'galat');
        otpKelola?.reset();
        otpKelola?.sel[0]?.focus();
        return;
      }

      if (kelolaAksi === 'nonaktif') {
        await segarkanStatus2fa();
        tutupKelola2fa();
        const p = $('#kamPesan2fa');
        if (p) {
          p.textContent = 'Verifikasi dua langkah dinonaktifkan.';
          p.classList.add('is-sukses');
          p.classList.remove('is-galat');
        }
        return;
      }

      const daftar = $('#kamKelolaDaftarKode');
      if (daftar) {
        daftar.innerHTML = '';
        for (const k of d.kode_pemulihan ?? []) {
          const li = document.createElement('li');
          li.textContent = String(k).trim();
          daftar.appendChild(li);
        }
      }
      pesanKelola('');
      kelolaTampil('kode');
      segarkanStatus2fa();
      setTimeout(() => $('#kamKelolaSelesai')?.focus(), 50);
    } catch {
      pesanKelola('Tidak bisa menghubungi server. Coba lagi.', 'galat');
    } finally {
      if (lanjut) lanjut.disabled = false;
    }
  }

  function pasangKelola2fa() {
    if (kelolaSiap) return;
    const dlg = $('#kamDialogKelola2fa');
    if (!dlg) return;
    kelolaSiap = true;
    otpKelola = pasangOtpSel('#kamOtpKelola2fa', () => jalankanKelola());

    $('#kamKodeBaru2fa')?.addEventListener('click', () => mintaKonfirmasi('kode-baru'));
    $('#kamNonaktif2fa')?.addEventListener('click', () => mintaKonfirmasi('nonaktif'));
    $('#kamKelolaLanjut')?.addEventListener('click', jalankanKelola);
    $('#kamKelolaKembali')?.addEventListener('click', () => { pesanKelola(''); isiRingkasKelola(); kelolaTampil('ringkas'); });
    $('#kamTutupKelola2fa')?.addEventListener('click', tutupKelola2fa);
    $('#kamKelolaSelesai')?.addEventListener('click', () => { isiRingkasKelola(); tutupKelola2fa(); });
    dlg.querySelector('[data-tutup]')?.addEventListener('click', tutupKelola2fa);
    dlg.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); tutupKelola2fa(); } });
    $('#kamKelolaPemulihan')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); jalankanKelola(); } });

    $('#kamKelolaSalin')?.addEventListener('click', async () => {
      const teks = [...document.querySelectorAll('#kamKelolaDaftarKode li')].map((li) => li.textContent).join('\n');
      try {
        await navigator.clipboard.writeText(teks);
        pesanKelola('Kode pemulihan disalin.', 'sukses');
      } catch {
        pesanKelola('Gagal menyalin. Salin manual dari daftar di atas.', 'galat');
      }
    });
  }

  async function segarkanStatus2fa() {
    try {
      const res = await fetch('/api/auth/2fa/status', { credentials: 'same-origin' });
      if (!res.ok) return;
      const d = await res.json().catch(() => ({}));

      if (typeof d.aktif !== 'boolean') return;
      status2fa = d;
      const aman = $('#kamAman2faStatus');
      aman.textContent = d.aktif ? 'Aktif' : 'Belum aktif';
      aman.className = 'kam-lencana ' + (d.aktif ? 'is-sukses' : 'is-menunggu');
      $('#kamAman2fa').textContent = d.aktif
        ? `Kode pemulihan tersisa ${Number(d.kode_pemulihan_tersisa ?? 0)} dari 8.`
        : 'Kode dari ponsel diminta saat masuk dengan sandi, membayar, dan menghapus akun.';
      isiSaran();
      const lencana = $('#kamLencana2fa');
      const teks = $('#kamTeks2fa');
      const tombol = $('#kamAktifkan2fa');

      if (lencana) {
        lencana.className = 'kam-lencana ' + (d.aktif ? 'is-sukses' : 'is-menunggu');
        lencana.textContent = d.aktif ? 'Aktif' : 'Belum aktif';
      }
      if (teks) {
        teks.textContent = d.aktif
          ? `Aktif sejak ${waktuRingkas(d.dibuat_pada, { jam: false })}`
          : 'Bisa dengan Google Authenticator, Authy, atau 1Password.';
      }
      if (tombol) {
        tombol.dataset.aktif = d.aktif ? '1' : '0';
        tombol.textContent = d.aktif ? 'Kelola' : 'Aktifkan';
        tombol.title = d.aktif
          ? 'Lihat kode cadangan atau matikan verifikasi dua langkah'
          : 'Aktifkan verifikasi dua langkah';
      }
    } catch { /* biarkan nilai lama */ }
  }

  // ══ OTP SEL TERPISAH — SATU FUNGSI UNTUK SEMUA DIALOG ═══════════════════════
  //
  // ── KENAPA DIEKSTRAK, BUKAN DISALIN DUA KALI ────────────────────────────────
  // Ada dua dialog di halaman ini yang meminta kode 6 digit: setup 2FA dan
  // hapus akun. Kalau perilakunya ditulis dua kali, cepat atau lambat keduanya
  // berbeda — satu punya auto-advance, yang lain tidak; satu membatalkan
  // auto-kirim saat Backspace, yang lain lupa. Pengguna merasakan perbedaan
  // itu sebagai "aplikasi yang tidak konsisten".
  //
  // Satu fungsi, satu perilaku. Halaman masuk (auth.js) punya salinannya
  // sendiri karena file itu tidak dimuat di sini — tapi perilakunya identik.
  //
  // ── PERILAKU YANG DIPASANG ──────────────────────────────────────────────────
  //   1. INPUT   — hanya angka; tempelan multi-digit disebar ke sel berikutnya
  //   2. MAJU    — setelah satu digit, fokus pindah sendiri
  //   3. MUNDUR  — Backspace di sel kosong mundur dan menghapus digit sebelumnya
  //   4. PANAH   — ArrowLeft/ArrowRight memindah fokus
  //   5. ENTER   — panggil onLengkap
  //   6. AUTO    — saat digit terakhir terisi, panggil onLengkap setelah jeda
  //
  // Jeda 280ms pada auto-kirim: mata butuh waktu memastikan 6 digit benar,
  // dan pengguna masih sempat menekan Backspace kalau ada yang salah.
  //
  // @param {string}   selektor   — pemilih untuk wadah .auth-otp
  // @param {Function} onLengkap  — dipanggil saat 6 digit terisi (atau Enter)
  // @returns {{ sel, nilai, reset, fokusKosong }}
  function pasangOtpSel(selektor, onLengkap) {
    const wadah = document.querySelector(selektor);
    const sel = wadah ? Array.from(wadah.querySelectorAll('.auth-otp-cell')) : [];
    if (!sel.length) {
      return { sel: [], nilai: () => '', reset: () => {}, fokusKosong: () => {} };
    }

    let timer = null;

    const nilai = () => sel.map((s) => s.value).join('');

    const isi = (i, v) => {
      if (i < 0 || i >= sel.length) return;
      sel[i].value = v;
      sel[i].classList.toggle('is-terisi', v !== '');
    };

    const reset = () => {
      clearTimeout(timer);
      sel.forEach((s) => { s.value = ''; s.classList.remove('is-terisi'); });
    };

    /** Fokuskan sel pertama yang masih kosong — bukan selalu sel 1. */
    const fokusKosong = () => {
      (sel.find((s) => !s.value) || sel[0]).focus();
    };

    const jadwalkan = () => {
      if (nilai().length !== sel.length) return;
      clearTimeout(timer);
      timer = setTimeout(() => onLengkap?.(), 280);
    };

    sel.forEach((s, i) => {
      s.addEventListener('input', () => {
        const bersih = s.value.replace(/\D/g, '');

        if (bersih.length > 1) {
          // Beberapa digit sekaligus (paste) — sebar mulai dari sel ini.
          const digit = bersih.slice(0, sel.length - i).split('');
          digit.forEach((d, k) => isi(i + k, d));
          sel[Math.min(i + digit.length, sel.length - 1)].focus();
        } else {
          isi(i, bersih);
          if (bersih && i < sel.length - 1) sel[i + 1].focus();
        }

        clearTimeout(timer);
        jadwalkan();
      });

      s.addEventListener('keydown', (e) => {
        // Setiap perubahan membatalkan auto-kirim yang tertunda — kalau tidak,
        // kode lama tetap terkirim meski pengguna baru memperbaikinya.
        if (timer) { clearTimeout(timer); timer = null; }

        if (e.key === 'Backspace') {
          if (!s.value && i > 0) {
            e.preventDefault();
            isi(i - 1, '');
            sel[i - 1].focus();
          } else {
            isi(i, '');
          }
          return;
        }

        if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); sel[i - 1].focus(); }
        if (e.key === 'ArrowRight' && i < sel.length - 1) { e.preventDefault(); sel[i + 1].focus(); }
        if (e.key === 'Enter') { e.preventDefault(); onLengkap?.(); }
      });

      // Fokus → pilih isi, supaya mengetik langsung mengganti digit lama.
      s.addEventListener('focus', () => s.select());

      // Tempelan yang mendarat langsung di satu sel (bukan lewat `input`).
      s.addEventListener('paste', (e) => {
        const teks = (e.clipboardData?.getData('text') || '').replace(/\D/g, '');
        if (!teks) return;
        e.preventDefault();
        const digit = teks.slice(0, sel.length - i).split('');
        digit.forEach((d, k) => isi(i + k, d));
        sel[Math.min(i + digit.length, sel.length - 1)].focus();
        jadwalkan();
      });
    });

    return { sel, nilai, reset, fokusKosong };
  }

  function initDanger() {
    const seksi = $('#kamDanger');
    const tombol = $('#kamHapusAkun');
    if (!seksi || !tombol) return;

    seksi.hidden = false;

    const dlg = $('#kamDialogHapusAkun');
    const l1 = $('#kamHapusLangkah1');
    const l2 = $('#kamHapusLangkah2');
    const pesan = $('#kamHapusPesan');
    if (!dlg) return;

    // ── OTP HAPUS AKUN — fungsi bersama pasangOtpSel() ────────────────────────
    // Perilaku identik dengan dialog 2FA: auto-advance, paste, backspace,
    // auto-kirim. Dipasang saat init (bukan saat langkah 2 dibuka) — event
    // listener bekerja pada elemen yang masih `hidden`; hanya fokus yang
    // butuh elemen terlihat.
    const otpHapus = pasangOtpSel('#kamOtpHapus', () => konfirmasi());

    // ── OTP 2FA UNTUK HAPUS AKUN ──────────────────────────────────────────────
    // Dipasang dengan fungsi yang sama; hanya kotak 2FA-nya yang berbeda.
    // Tanpa callback: kode 2FA diisi BERSAMA kode email di langkah 1, jadi
    // tidak ada yang perlu dikirim otomatis saat enam digitnya lengkap.
    const otpHapus2fa = pasangOtpSel('#kamOtpHapus2fa', () => {});

    // ── Apakah akun ini memakai 2FA? ──────────────────────────────────────────
    // Dibaca dari server saat dialog dibuka. Server tetap memeriksa sendiri
    // saat kode dikirim — ini hanya supaya kolomnya muncul sebelum pengguna
    // menekan tombol, bukan setelah ditolak.
    let perlu2faHapus = false;

    const blok2fa = $('#kamHapusBlok2fa');
    const catatan2fa = $('#kamHapus2faCatatan');

    /** Nilai kode 2FA dari enam kotak, atau '' kalau belum lengkap. */
    function nilaiKode2fa() {
      const sel = Array.from(document.querySelectorAll('[data-otp-hapus2fa]'));
      if (!sel.length) return '';
      const nilai = sel.map((s) => s.value).join('');
      // Kode pemulihan (XXXXX-XXXXX) tidak muat di enam kotak angka — ia
      // diketik di kotak pertama dan panjangnya lebih dari 6. Karena itu
      // nilai yang tidak 6 digit dikembalikan apa adanya, dan server yang
      // memutuskan (verifikasi2fa mendeteksi bentuknya).
      return nilai;
    }

    /** Tanya server apakah akun ini memakai 2FA. Gagal = anggap tidak. */
    async function periksa2fa() {
      try {
        const res = await fetch('/api/auth/2fa/status', { credentials: 'same-origin' });
        const d = await res.json().catch(() => null);
        perlu2faHapus = Boolean(d?.ok && d?.aktif);
      } catch {
        perlu2faHapus = false;
      }

      if (blok2fa) blok2fa.hidden = !perlu2faHapus;
      return perlu2faHapus;
    }

    /** Kembalikan dialog ke langkah 1 — dipakai saat dibuka dan ditutup. */
    function resetDialog() {
      if (l1) l1.hidden = false;
      if (l2) l2.hidden = true;
      otpHapus?.reset();
      otpHapus2fa?.reset();
      if (pesan) { pesan.textContent = ''; pesan.className = 'auth-msg'; }
    }

    function buka() {
      resetDialog();
      const sisa = paketAktif?.sisaHari;
      $('#kamHapusPaket').hidden = !paketAktif;
      if (paketAktif) {
        $('#kamHapusPaketNama').textContent = NAMA_PAKET[paketAktif.paket] || 'Paket Anda';
        $('#kamHapusPaketMasa').textContent = sisa == null
          ? 'masih aktif dan ikut hilang.'
          : `masih berlaku sampai ${tanggalPanjang(paketAktif.selesai_at)}. Sisa ${sisa} hari ikut hilang.`;
        $('#kamHapusUang').hidden = !uangKembaliSampai;
        if (uangKembaliSampai) $('#kamHapusUangSampai').textContent = tanggalPanjang(uangKembaliSampai);
      }
      dlg.hidden = false;
      // Status 2FA diperiksa saat dialog DIBUKA, bukan saat halaman dimuat:
      // pengguna bisa mengaktifkan 2FA di tab lain, dan dialog ini selalu
      // mengambil keadaan terbaru.
      periksa2fa();
      // Fokus ke judul, bukan ke tombol: isinya panjang, dan fokus ke tombol
      // menggulir melewati peringatannya.
      dlg.querySelector('.kam-dialog-kotak').scrollTop = 0;
      $('#kamHapusJudul').focus({ preventScroll: true });
    }

    function tutup() {
      dlg.hidden = true;
      resetDialog();
      // Kembalikan fokus ke tombol yang membuka dialog.
      tombol.focus();
    }

    function pesanDanger(teks, jenis = '') {
      if (!pesan) return;
      pesan.textContent = teks;
      pesan.classList.toggle('is-galat', jenis === 'galat');
      pesan.classList.toggle('is-sukses', jenis === 'sukses');
    }

    // ── BUKA / TUTUP ─────────────────────────────────────────────────────────
    tombol.addEventListener('click', buka);

    for (const id of ['#kamHapusBatal', '#kamHapusBatal2']) {
      $(id)?.addEventListener('click', tutup);
    }

    // Klik latar gelap = tutup. `data-tutup="1"` ada di elemen latar.
    dlg.querySelector('[data-tutup]')?.addEventListener('click', tutup);

    // Escape menutup dialog — pola standar untuk modal.
    dlg.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); tutup(); }
    });

    // ── LANGKAH 1: KIRIM KODE ────────────────────────────────────────────────
    async function kirimKode() {
      const btn = $('#kamHapusKirimKode') || $('#kamHapusKirimUlang');
      if (btn) { btn.disabled = true; btn.classList.add('is-memuat'); }
      pesanDanger('Mengirim kode…');

      // ── KODE 2FA WAJIB KALAU AKUN MEMAKAINYA ──────────────────────────────
      // Kode email saja TIDAK cukup untuk akun ber-2FA: siapa pun yang
      // menguasai kotak masuk harus tetap membuktikan faktor kedua. Diperiksa
      // di klien untuk umpan balik cepat; server memeriksa ulang.
      const kode2fa = perlu2faHapus ? nilaiKode2fa() : '';

      if (perlu2faHapus && !kode2fa) {
        pesanDanger('Masukkan kode dari aplikasi autentikator Anda dulu.', 'galat');
        document.querySelector('[data-otp-hapus2fa="0"]')?.focus();
        if (btn) { btn.disabled = false; btn.classList.remove('is-memuat'); }
        return;
      }

      try {
        const res = await fetch('/api/auth/akun/hapus-mulai', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(kode2fa ? { kode_2fa: kode2fa } : {}),
        });
        const d = await res.json().catch(() => ({}));

        if (!res.ok || !d.ok) {
          // ── SERVER MINTA 2FA ────────────────────────────────────────────────
          // Terjadi kalau pemeriksaan status gagal (jaringan putus sesaat),
          // sehingga blok 2FA tidak sempat muncul. Server tetap memeriksa
          // sendiri, jadi jawabannya otoritatif — tampilkan bloknya sekarang.
          if (d.error === 'perlu_2fa') {
            perlu2faHapus = true;
            if (blok2fa) blok2fa.hidden = false;
            if (d.email_samar && catatan2fa) {
              catatan2fa.textContent =
                `Akun ${d.email_samar} memakai verifikasi dua langkah. `
                + 'Masukkan 6 digit kode dari aplikasi autentikator Anda.';
            }
          }
          pesanDanger(d.message || 'Tidak bisa mengirim kode. Coba lagi.', 'galat');
          return;
        }

        // Pindah ke langkah 2.
        if (l1) l1.hidden = true;
        if (l2) l2.hidden = false;
        pesanDanger(d.pesan || 'Kode terkirim. Periksa email Anda.', 'sukses');

        // OTP sudah dipasang saat init. Reset isinya, lalu fokus sel pertama.
        otpHapus.reset();
        setTimeout(() => otpHapus.sel[0]?.focus(), 50);

      } catch {
        pesanDanger('Tidak bisa menghubungi server. Coba lagi.', 'galat');
      } finally {
        if (btn) { btn.disabled = false; btn.classList.remove('is-memuat'); }
      }
    }

    $('#kamHapusKirimKode')?.addEventListener('click', kirimKode);
    $('#kamHapusKirimUlang')?.addEventListener('click', kirimKode);

    // ── LANGKAH 2: KONFIRMASI ────────────────────────────────────────────────
    async function konfirmasi() {
      const kode = otpHapus?.nilai() || '';

      // Validasi klien — umpan balik cepat. Server memvalidasi ULANG.
      if (!/^\d{6}$/.test(kode)) {
        pesanDanger('Kode harus 6 angka.', 'galat');
        otpHapus?.fokusKosong();
        return;
      }

      const btn = $('#kamHapusKonfirmasi');
      if (btn) { btn.disabled = true; btn.classList.add('is-memuat'); }
      pesanDanger('Menonaktifkan akun…');

      // ── KODE 2FA DIKIRIM ULANG DI SINI ────────────────────────────────────
      // Server memeriksa 2FA di SETIAP endpoint yang mengubah keadaan — bukan
      // hanya di langkah pertama. Kode yang tadi dipakai untuk meminta kode
      // email tidak disimpan di mana pun; pengguna memasukkannya sekali dan
      // nilainya masih ada di kotak, jadi ia dikirim lagi bersama konfirmasi.
      //
      // Kode TOTP yang sama TIDAK ditolak sebagai "dipakai ulang" di sini:
      // server memakai `cekReplay: false` untuk aksi ber-sesi — lihat catatan
      // di auth-routes.mjs. Kode yang sah tetap wajib.
      const kode2fa = perlu2faHapus ? nilaiKode2fa() : '';

      if (perlu2faHapus && !kode2fa) {
        pesanDanger('Kode autentikator tidak terbaca. Masukkan ulang di langkah pertama.', 'galat');
        if (l1) l1.hidden = false;
        if (l2) l2.hidden = true;
        return;
      }

      try {
        const res = await fetch('/api/auth/akun/hapus', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kode, ...(kode2fa ? { kode_2fa: kode2fa } : {}) }),
        });
        const d = await res.json().catch(() => ({}));

        if (!res.ok || !d.ok) {
          pesanDanger(d.message || 'Tidak bisa menghapus akun. Coba lagi.', 'galat');

          // ── KODE 2FA SALAH / DIMINTA ────────────────────────────────────────
          // Kembali ke langkah 1 supaya pengguna bisa memasukkan kode baru.
          // Membiarkannya di langkah 2 berarti kode email yang sudah dikirim
          // tidak bisa dipakai lagi tanpa mengulang dari awal.
          if (d.error === 'perlu_2fa' || d.error === 'kode_salah'
              || d.error === 'diblokir_sementara' || d.error === 'kode_dipakai_ulang') {
            perlu2faHapus = true;
            if (blok2fa) blok2fa.hidden = false;
            otpHapus2fa?.reset();
            if (l1) l1.hidden = false;
            if (l2) l2.hidden = true;
            return;
          }

          // Kalau kodenya kedaluwarsa, kembali ke langkah 1 supaya pengguna
          // bisa minta kode baru — tanpa menutup dialog.
          if (d.error === 'kode_kedaluwarsa') {
            if (l1) l1.hidden = false;
            if (l2) l2.hidden = true;
          }
          return;
        }

        // ── BERHASIL ──────────────────────────────────────────────────────────
        // Akun nonaktif dan masih bisa dipulihkan. Pesannya memuat jalan
        // pulihnya, jadi beri waktu membaca sebelum pindah ke beranda.
        pesanDanger(d.pesan || 'Akun dinonaktifkan.', 'sukses');
        setTimeout(() => { location.href = '/'; }, 4000);

      } catch {
        pesanDanger('Tidak bisa menghubungi server. Coba lagi.', 'galat');
      } finally {
        if (btn) { btn.disabled = false; btn.classList.remove('is-memuat'); }
      }
    }

    $('#kamHapusKonfirmasi')?.addEventListener('click', konfirmasi);

    // Handler OTP (auto-advance, paste, backspace, auto-kirim) dipasang oleh
    // pasangOtpSel() saat langkah 2 dibuka — lihat fungsi kirimKode() di atas.
  }


  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
