/**
 * Footer 4 kolom — versi VIVASTIC.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * ASAL USUL
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Struktur ini diadaptasi dari komponen React/shadcn `footer-column.tsx`
 * (Footer4Col dari mvpblocks). Yang diambil adalah IDENYA:
 *
 *   • Empat kolom: Tentang, Layanan, Bantuan, Kontak
 *   • Ikon sosial sebagai baris tersendiri
 *   • Baris bawah: copyright + legal
 *   • Kolom kiri lebih lebar (nama + deskripsi), tiga kolom kanan sejajar
 *
 * Yang TIDAK diambil:
 *   • Kode React/Tailwind — proyek ini HTML statis + CSS vanilla
 *   • Datanya — data contoh memakai nama perusahaan, email, nomor telepon,
 *     dan alamat orang lain (Mvpblocks, India). Memasangnya berarti memasang
 *     iklan untuk perusahaan lain di footer VIVASTIC.
 *   • Halaman yang tidak ada — /careers, /faqs, /support, /live-chat,
 *     /web-development tidak ada di situs ini. Menautkannya akan menghasilkan
 *     404, dan tautan mati di footer merusak kepercayaan lebih dari sekadar
 *     tidak adanya tautan.
 *
 * ══════════════════════════════════════════════════════════════════════════
 * KENAPA JAVASCRIPT, BUKAN HTML LANGSUNG DI SETIAP HALAMAN
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Footer muncul di 6 halaman. Menulisnya langsung di setiap berkas berarti
 * enam salinan yang harus dijaga sinkron — dan itu sumber bug yang pasti:
 * mengubah satu tautan berarti mengingat lima tempat lain.
 *
 * Satu berkas JS + satu tag <script> per halaman = satu sumber kebenaran.
 * Kalau ada yang perlu diubah, diubah sekali.
 *
 */

(function () {
  'use strict';

  // ── Data ───────────────────────────────────────────────────────────────────
  //
  // Semua tautan di sini SUDAH DIPERIKSA ada. Yang tidak ada tidak ditulis —
  // lebih baik kolom terlihat lebih pendek daripada berisi tautan mati.

  const DATA = {
    nama: 'VIVASTIC',
    deskripsi: 'Kael Anderson, Founder Vivastic. Saya membuat website 3D dan sistem otomasi yang bisa dijalankan di perangkat tim Anda.',
    kolom: [
      {
        judul: 'Layanan',
        tautan: [
          { teks: 'Pengembangan sistem', href: '/home#cckxsk' },
          { teks: 'Jasa website', href: '/jasa-website' },
          { teks: 'Minta penawaran', href: '/home#89fk39' },
          { teks: 'Ketentuan jasa', href: '/syarat#jasa' },
          { teks: 'Harga dan akses', href: '/pricing' },
          { teks: 'Studio Plan', href: '/studio-plan' },
          { teks: 'International invoices', href: '/pricing#international' },
        ],
      },
      {
        judul: 'Situs',
        tautan: [
          { teks: 'Proyek', href: '/home#utqvwf' },
          { teks: 'Cara kerja', href: '/home#5nfyzw' },
          { teks: 'Tentang', href: '/home#s6ahns' },
          { teks: 'Rekrut saya', href: '/hire' },
          { teks: 'Blog', href: '/blog/' },
          { teks: 'Visi dan misi', href: '/home#prinsip-kerja' },
          { teks: 'Komunitas', href: '/komunitas' },
          { teks: 'Arsip', href: '/arsip' },
        ],
      },
      {
        judul: 'Bantuan',
        tautan: [
          { teks: 'Akses dan token', href: '/home#akses-proyek' },
          { teks: 'Panduan', href: '/docs' },
          { teks: 'Dukungan', href: 'mailto:vivastic.id@gmail.com?subject=Dukungan%20VIVASTIC' },
          { teks: 'Pengaduan', href: '/syarat#kontak' },
          { teks: 'Changelog', href: '/changelog' },
        ],
      },
    ],

    legal: [
      { teks: 'Privasi', href: '/privasi' },
      { teks: 'Syarat', href: '/syarat' },
    ],
  };

  // ── Bangun footer ──────────────────────────────────────────────────────────

  function buat() {
    const footer = document.createElement('footer');
    footer.className = 'site-footer site-footer-4kolom';

    // Kolom kiri: nama + deskripsi + sosial.
    // Lebih lebar dari tiga kolom lainnya — memberi tempat untuk deskripsi
    // tanpa membuatnya sempit dan berbaris-baris pendek.
    const kiri = document.createElement('div');
    kiri.className = 'footer-kiri';

    // ── IDENTITAS DI FOOTER: LOGO + WORDMARK ─────────────────────────────────
    //
    // ── KENAPA DITAMBAHKAN LAGI SETELAH SEBELUMNYA DIHAPUS ──────────────────
    // Versi sebelumnya menghapus logo dari footer dengan alasan "nama merek
    // sudah muncul di header, mengulanginya membuat halaman terasa tidak
    // disunting". Alasan itu benar untuk halaman yang header-nya SELALU
    // terlihat — tapi tidak untuk halaman panjang.
    //
    // Pada beranda dan halaman harga, pengunjung bisa menggulir 4-5 layar.
    // Di titik itu header sudah jauh di atas, dan footer menjadi SATU-SATUNYA
    // penanda siapa pemilik halaman. Footer tanpa identitas pada halaman
    // sepanjang itu terasa seperti akhir yang terputus.
    //
    // ── KENAPA KECIL, BUKAN BESAR ───────────────────────────────────────────
    // Logo di sini adalah TANDA TANGAN, bukan pembuka. Ukuran 26px dengan
    // wordmark redup sudah cukup dikenali tanpa bersaing dengan navigasi —
    // yang justru menjadi isi utama footer.
    //
    // ── KENAPA PAKAI SVG INLINE, BUKAN <img> ────────────────────────────────
    // Logo footer tampil di SETIAP halaman. Satu permintaan gambar tambahan
    // per halaman hanya untuk ikon 26px tidak sebanding — apalagi bila
    // gambarnya gagal dimuat dan menyisakan kotak rusak di kaki halaman.
    // SVG inline selalu tampil, tajam di semua kerapatan piksel.
    const merek = document.createElement('a');
    merek.className = 'footer-merek';
    merek.href = '/home';
    merek.setAttribute('aria-label', `Beranda ${DATA.nama}`);
    merek.innerHTML = `
      <img class="footer-merek-mark" src="/assets/brand-vics.png" alt="" width="22" height="22" decoding="async" loading="lazy">
      <span class="footer-merek-teks">${DATA.nama}</span>
    `;
    kiri.appendChild(merek);

    const desc = document.createElement('p');
    desc.className = 'footer-deskripsi';
    desc.textContent = DATA.deskripsi;
    kiri.appendChild(desc);

    // ── TIDAK ADA TAUTAN SOSIAL DI FOOTER ───────────────────────────────────
    //
    // ── MASALAH YANG DIPERBAIKI ──────────────────────────────────────────────
    // Footer ini awalnya menampilkan ikon bulat GitHub/Ko-fi/Saweria, lalu
    // diganti tautan teks — tapi keduanya tetap SALAH, karena tiga tautan
    // yang sama sudah ada sebagai tombol di bagian "Mari bicara" tepat di
    // atasnya. Diukur: pengunjung melihat tautan yang sama DUA KALI dalam
    // satu layar.
    //
    // ── KENAPA BAGIAN KONTAK YANG DIPERTAHANKAN ─────────────────────────────
    // Bagian "Mari bicara" adalah tempat yang TEPAT untuk kontak: ia punya
    // judul, deskripsi, dan konteks ("terbuka untuk kerja sama..."). Footer
    // adalah tempat CADANGAN untuk yang tidak menemukan apa yang dicari.
    //
    // Menaruh tautan kontak di dua tempat berarti tidak ada satu pun yang
    // terasa definitif — pengunjung tidak tahu mana yang "resmi".
    //
    // ── YANG TETAP ADA DI FOOTER ────────────────────────────────────────────
    // Navigasi (3 kolom link) + legal (Privasi/Syarat) + copyright.
    // Itu yang dicari orang di footer: halaman yang tidak ketemu di header,
    // dan dokumen legal yang wajib ada.

    footer.appendChild(kiri);

    // Tiga kolom tautan
    const kanan = document.createElement('div');
    kanan.className = 'footer-kolom-grup';

    for (const kolom of DATA.kolom) {
      const div = document.createElement('div');
      div.className = 'footer-kolom';

      const h = document.createElement('p');
      h.className = 'footer-kolom-judul';
      h.textContent = kolom.judul;
      div.appendChild(h);

      const ul = document.createElement('ul');
      for (const t of kolom.tautan) {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = t.href;
        a.textContent = t.teks;
        li.appendChild(a);
        ul.appendChild(li);
      }
      div.appendChild(ul);
      kanan.appendChild(div);
    }
    footer.appendChild(kanan);

    // Nama besar bergaris tipis, penutup halaman tepat di atas hak cipta.
    const penutup = document.createElement('a');
    penutup.className = 'footer-nama';
    penutup.href = '/home';
    penutup.setAttribute('aria-label', `Beranda ${DATA.nama}`);
    penutup.textContent = DATA.nama;
    footer.appendChild(penutup);

    // Baris bawah: copyright + legal
    const bawah = document.createElement('div');
    bawah.className = 'footer-bawah';

    const hak = document.createElement('p');
    hak.className = 'footer-hak';
    // ── ID "year" DIPERTAHANKAN — BUKAN DIPERINDAH KE "footerTahun" ──────────
    //
    // BUG YANG PERNAH TERJADI DI SINI: footer ini awalnya memakai id
    // `footerTahun`. Tapi `assets/js/app.js` (baris ~556) mencari `#year` —
    // elemen yang ada di footer LAMA. Karena footer.js MENGGANTI footer lama,
    // `#year` ikut hilang, dan app.js melempar:
    //
    //   TypeError: Cannot set properties of null (setting 'textContent')
    //
    // Galat itu terjadi di SETIAP halaman yang memuat app.js — dan efeknya
    // bukan sekadar pesan di konsol: baris setelahnya (`loadHeroVideo`,
    // `observeReveals`, `watchHeader`) TIDAK PERNAH JALAN. Animasi muncul dan
    // header yang mengecil saat digulir ikut mati.
    //
    // Pelajaran: mengganti elemen yang sudah ada berarti mewarisi SEMUA id
    // yang dicari kode lain di dalamnya. Id bukan sekadar penanda internal —
    // itu kontrak antar-berkas.
    hak.innerHTML = `&copy; <span id="year"></span> ${DATA.nama}. Seluruh hak cipta dilindungi.`;
    bawah.appendChild(hak);

    const legal = document.createElement('p');
    legal.className = 'footer-legal';
    DATA.legal.forEach(l => {
      const a = document.createElement('a');
      a.href = l.href;
      a.textContent = l.teks;
      legal.appendChild(a);
    });
    bawah.appendChild(legal);

    footer.appendChild(bawah);

    // Tahun diisi dari jam perangkat, bukan ditulis tetap. Footer dengan
    // tahun lama (apalagi tahun depan) langsung terlihat tidak dirawat.
    //
    // ── KENAPA FOOTER.JS MENGISI SENDIRI ────────────────────────────────────
    // `app.js` juga mengisi `#year` — tapi hanya di halaman yang memuatnya.
    // `docs.html` TIDAK memuat app.js, jadi kalau footer.js tidak mengisi
    // sendiri, tahun di sana akan kosong selamanya.
    //
    // Mengisi dua kali tidak berbahaya: keduanya menulis nilai yang sama dari
    // jam perangkat yang sama.
    const tahun = footer.querySelector('#year');
    if (tahun) tahun.textContent = String(new Date().getFullYear());

    return footer;
  }

  // ── Pasang ─────────────────────────────────────────────────────────────────
  //
  // Mengganti footer lama kalau ada. Halaman yang belum punya footer tetap
  // mendapatkannya — footer tidak perlu ditulis manual di setiap halaman.
  const lama = document.querySelector('footer.site-footer');
  const baru = buat();

  if (lama) {
    const signature = lama.querySelector('.footer-signature');
    // Piringan tetap milik beranda; nama bergaris menyusul di bawahnya.
    if (signature) baru.querySelector('.footer-nama').before(signature);
    lama.replaceWith(baru);
  } else {
    // Tidak ada footer lama → tambahkan sebelum skrip terakhir, atau di
    // akhir body kalau tidak ada.
    document.body.appendChild(baru);
  }
})();
