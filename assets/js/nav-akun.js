/**
 * Menu akun di kepala halaman. Tautan "Masuk" diganti foto profil begitu server
 * memastikan ada sesi. Kalau pemeriksaannya gagal, "Masuk" dibiarkan.
 *
 * Panelnya <dialog> modal: fokus terkunci di dalam, sedangkan Escape dan tombol
 * kembali Android menutupnya. Di ponsel tampil sebagai lembar dari bawah, di
 * layar lebar menempel di bawah foto. Gayanya baru diunduh kalau ada sesi, jadi
 * pengunjung yang belum masuk tidak ikut memuatnya.
 */
(() => {
  'use strict';

  const tautanMasuk = document.querySelector('.nav-signin');
  if (!tautanMasuk) return;

  // Nama paket sama dengan di keamanan.js.
  const NAMA_PAKET = {
    gratis: 'Sleeve Plan', standar: 'Tracklist Plan', profesional: 'Master Plan', enterprise: 'Studio Plan',
  };

  // Alamat setelah # adalah id panel di keamanan.html. Nama ikon ada di menu-akun.css.
  const GRUP = [
    [
      { teks: 'Pengaturan', href: '/keamanan#panelProfil', ikon: 'pengaturan' },
      { teks: 'Token akses', href: '/keamanan#panelToken', ikon: 'token' },
      { teks: 'Perangkat', href: '/keamanan#panelSesi', ikon: 'perangkat', nilai: 'perangkat' },
      { teks: 'Pembayaran', href: '/keamanan#panelBayar', ikon: 'pembayaran' },
    ],
    [
      { teks: 'Tersimpan', href: '/keamanan#panelSimpan', ikon: 'tersimpan', nilai: 'tersimpan' },
      { teks: 'Komunitas', href: '/komunitas', ikon: 'komunitas' },
      { teks: 'Proyek saya', href: '/klien', ikon: 'proyek' },
    ],
  ];
  const TEMA = [['terang', 'Terang'], ['gelap', 'Gelap'], ['perangkat', 'Ikuti perangkat']];

  const lembar = window.matchMedia('(max-width: 640px)');
  const gambarIkon = (nama) => `<span class="akun-ikon" data-ikon="${nama}" aria-hidden="true"></span>`;
  const baris = ({ teks, href, ikon, nilai }) => `<li><a class="akun-baris" href="${href}">${gambarIkon(ikon)}<span>${teks}</span>${nilai ? `<span class="akun-nilai" data-nilai="${nilai}"></span>` : ''}</a></li>`;

  /** Data pengguna diisi lewat textContent di isiIdentitas dan isiPaket. */
  const MARKUP = `
    <button class="akun-tombol" type="button" aria-haspopup="dialog" aria-expanded="false">
      <span class="akun-foto" aria-hidden="true"></span>
    </button>
    <dialog class="akun-panel">
      <div class="akun-isi">
        <div class="akun-kepala">
          <span class="akun-foto akun-foto-besar" aria-hidden="true"></span>
          <div class="akun-identitas"><strong></strong><span></span></div>
          <button class="akun-tutup" type="button" aria-label="Tutup menu akun"></button>
        </div>
        <div class="akun-paket">
          <div class="akun-paket-teks"><strong></strong><span></span></div>
          <a class="akun-paket-aksi" href="/pricing"></a>
        </div>
        <nav class="akun-daftar" aria-label="Akun saya">
          <span class="akun-sorot" aria-hidden="true"></span>
          ${GRUP.map((grup) => `<ul>${grup.map(baris).join('')}</ul>`).join('')}
          <fieldset class="akun-tema">
            <legend>Tema</legend>
            <span class="akun-tema-pilihan">${TEMA.map(([nilai, teks]) => `<label title="${teks}"><input type="radio" name="akun-tema" value="${nilai}" data-tema-pilihan aria-label="${teks}">${gambarIkon(nilai)}</label>`).join('')}</span>
          </fieldset>
          <ul><li><button class="akun-baris" type="button" data-keluar>${gambarIkon('keluar')}<span>Keluar</span></button></li></ul>
          <p class="akun-pesan" role="status"></p>
        </nav>
        <p class="akun-kaki"><a href="/docs">Panduan</a><a href="/privasi">Privasi</a><a href="/syarat">Syarat</a></p>
      </div>
    </dialog>`;

  function isiIdentitas(akar, { nama = '', email = '', avatar_url: foto }) {
    const label = nama.trim() || email.split('@')[0];
    const inisial = label.split(/[\s._-]+/).filter(Boolean).slice(0, 2).map((k) => Array.from(k)[0]).join('').toUpperCase();
    akar.querySelector('.akun-identitas strong').textContent = label;
    akar.querySelector('.akun-identitas span').textContent = email;
    akar.querySelector('.akun-tombol').setAttribute('aria-label', `Menu akun ${label}`);
    akar.querySelector('dialog').setAttribute('aria-label', `Akun ${label}`);
    for (const kotak of akar.querySelectorAll('.akun-foto')) {
      kotak.textContent = inisial;
      if (!foto) continue;
      // Inisial tetap ada di bawah foto, jadi foto yang gagal cukup dilepas.
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.addEventListener('error', () => img.remove());
      img.src = foto;
      kotak.append(img);
    }
  }

  function isiPaket(akar, paket) {
    const jenis = Object.hasOwn(NAMA_PAKET, paket?.paket) ? paket.paket : 'gratis';
    const sisaHari = paket?.sisaHari;
    let masa = paket ? 'Aktif tanpa batas waktu' : 'Gratis, tanpa batas waktu';
    if (sisaHari != null) {
      const sampai = new Date(paket.selesai_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
      masa = `${sisaHari} hari lagi, sampai ${sampai}`;
    }
    akar.querySelector('.akun-paket strong').textContent = NAMA_PAKET[jenis];
    akar.querySelector('.akun-paket span').textContent = masa;
    const aksi = akar.querySelector('.akun-paket-aksi');
    aksi.textContent = jenis === 'enterprise' ? 'Buka Studio' : sisaHari != null && sisaHari <= 14 ? 'Perpanjang' : 'Lihat paket';
    if (jenis === 'enterprise') aksi.href = '/studio-plan';
  }

  /** Angka di kanan baris hanya diminta saat menu pertama kali dibuka. */
  async function isiNilai(akar) {
    const ambil = async (url) => {
      try {
        const res = await fetch(url, { cache: 'no-store', credentials: 'same-origin' });
        return res.ok ? await res.json() : null;
      } catch {
        return null; // angkanya pelengkap, barisnya tetap berguna tanpa itu
      }
    };
    const tulis = (nama, teks) => { akar.querySelector(`[data-nilai="${nama}"]`).textContent = teks; };
    const [sesi, simpan] = await Promise.all([ambil('/api/auth/sesi'), ambil('/api/klien/tersimpan')]);
    if (sesi?.sesi?.length) tulis('perangkat', `${sesi.sesi.length} aktif`);
    if (simpan?.tersimpan?.length) tulis('tersimpan', String(simpan.tersimpan.length));
  }

  /** Lembar di ponsel bisa ditarik turun dari bagian kepalanya. */
  function pasangTarikan(panel) {
    const kepala = panel.querySelector('.akun-kepala');
    let mulai = null;
    let jarak = 0;
    let laju = 0;
    let akhir = null;
    kepala.addEventListener('pointerdown', (e) => {
      if (!lembar.matches || e.target.closest('button')) return;
      mulai = e.clientY;
      akhir = { y: e.clientY, waktu: e.timeStamp };
      jarak = laju = 0;
      kepala.setPointerCapture(e.pointerId);
      panel.classList.add('is-ditarik');
    });
    kepala.addEventListener('pointermove', (e) => {
      if (mulai === null) return;
      jarak = Math.max(0, e.clientY - mulai);
      // Laju dari gerakan terakhir, supaya jari yang diam dulu lalu menyentak tetap terbaca.
      laju = (e.clientY - akhir.y) / Math.max(1, e.timeStamp - akhir.waktu);
      akhir = { y: e.clientY, waktu: e.timeStamp };
      panel.style.translate = `0 ${jarak}px`;
    });
    const lepas = (e) => {
      if (mulai === null) return;
      mulai = null;
      panel.classList.remove('is-ditarik');
      panel.style.translate = '';
      if (e.type === 'pointerup' && (jarak > 110 || (jarak > 24 && laju > 0.5))) panel.close();
    };
    kepala.addEventListener('pointerup', lepas);
    kepala.addEventListener('pointercancel', lepas);
  }

  /** Satu sorotan yang meluncur mengikuti kursor, bukan latar per baris. */
  function pasangSorotan(daftar) {
    const sorot = daftar.querySelector('.akun-sorot');
    daftar.addEventListener('pointerover', (e) => {
      const tujuan = e.pointerType === 'mouse' && e.target.closest('.akun-baris');
      if (!tujuan) return;
      const letak = tujuan.getBoundingClientRect();
      // Kemunculan pertama langsung di baris itu, sesudahnya baru meluncur.
      sorot.classList.toggle('is-diam', !sorot.classList.contains('is-tampil'));
      sorot.style.translate = `0 ${letak.top - daftar.getBoundingClientRect().top}px`;
      sorot.style.height = `${letak.height}px`;
      void sorot.offsetWidth;
      sorot.classList.remove('is-diam');
      sorot.classList.add('is-tampil');
    });
    daftar.addEventListener('pointerleave', () => sorot.classList.remove('is-tampil'));
  }

  function pasangKeluar(daftar) {
    const tombol = daftar.querySelector('[data-keluar]');
    const label = tombol.querySelector('span:last-child');
    const pesan = daftar.querySelector('.akun-pesan');
    tombol.addEventListener('click', async () => {
      tombol.disabled = true;
      label.textContent = 'Mengakhiri sesi';
      pesan.textContent = '';
      try {
        const res = await fetch('/api/token/logout', { method: 'POST', credentials: 'same-origin' });
        if (!res.ok) throw new Error(String(res.status));
        location.replace('/');
      } catch {
        tombol.disabled = false;
        label.textContent = 'Keluar';
        pesan.textContent = 'Belum bisa keluar. Periksa koneksi Anda, lalu coba lagi.';
      }
    });
  }

  function bangunMenu(profil) {
    const akar = document.createElement('div');
    akar.className = 'nav-akun-dropdown';
    akar.innerHTML = MARKUP;
    isiIdentitas(akar, profil);
    isiPaket(akar, profil.paket);

    const tombol = akar.querySelector('.akun-tombol');
    const panel = akar.querySelector('dialog');
    const daftar = akar.querySelector('.akun-daftar');
    panel.querySelectorAll('.akun-kepala, .akun-paket, li, .akun-tema, .akun-kaki')
      .forEach((el, i) => el.style.setProperty('--i', String(i)));
    // Ikon diunduh sekarang supaya sudah siap saat menu dibuka.
    new Image().src = '/assets/img/ikon-akun.webp';

    // Di layar lebar panel menempel di bawah foto, rata kanan dengannya.
    const tempatkan = () => {
      const r = tombol.getBoundingClientRect();
      panel.style.setProperty('--atas', `${Math.round(r.bottom + 8)}px`);
      panel.style.setProperty('--kanan', `${Math.max(16, Math.round(document.documentElement.clientWidth - r.right))}px`);
    };

    let pernahDibuka = false;
    tombol.addEventListener('click', () => {
      tempatkan();
      panel.showModal();
      panel.scrollTop = 0;
      tombol.setAttribute('aria-expanded', 'true');
      if (!pernahDibuka) isiNilai(akar);
      pernahDibuka = true;
    });
    panel.addEventListener('close', () => tombol.setAttribute('aria-expanded', 'false'));
    // Isi panel menutupi seluruh dialog, jadi klik yang kena dialognya sendiri
    // pasti berasal dari latar di luarnya.
    panel.addEventListener('click', (e) => { if (e.target === panel) panel.close(); });
    akar.querySelector('.akun-tutup').addEventListener('click', () => panel.close());
    window.addEventListener('resize', () => { if (panel.open) tempatkan(); });

    panel.addEventListener('keydown', (e) => {
      if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || e.target.matches('input')) return;
      e.preventDefault();
      const pilihan = [...daftar.querySelectorAll('.akun-baris:not(:disabled)')];
      const kini = pilihan.indexOf(document.activeElement);
      const tuju = e.key === 'ArrowDown' ? kini + 1 : (kini < 0 ? pilihan.length : kini) - 1;
      pilihan[(tuju + pilihan.length) % pilihan.length].focus();
    });

    pasangTarikan(panel);
    pasangSorotan(daftar);
    pasangKeluar(daftar);

    // Dikirim halaman pengaturan setelah nama atau foto diganti.
    document.addEventListener('vivastic:profil', async () => {
      const baru = await ambilProfil();
      if (baru) isiIdentitas(akar, baru);
    });

    // Halaman dari tombol kembali tampil seperti saat ditinggalkan. Kalau
    // sesinya sudah berakhir, nama dan email tidak boleh ikut tampil lagi.
    window.addEventListener('pageshow', async (e) => {
      if (!e.persisted) return;
      panel.close();
      if (!await ambilProfil()) akar.replaceWith(tautanMasuk);
    });

    tautanMasuk.replaceWith(akar);
  }

  async function ambilProfil() {
    try {
      const res = await fetch('/api/auth/profil?tamu=1', { cache: 'no-store', credentials: 'same-origin' });
      const d = res.ok ? await res.json() : null;
      return d?.ok && (d.email || d.nama) ? d : null;
    } catch {
      return null;
    }
  }

  /** Menu baru dipasang setelah gaya dan temanya siap, supaya tidak sempat tampil polos. */
  function muat(tag, atribut) {
    return new Promise((selesai) => {
      const el = Object.assign(document.createElement(tag), atribut);
      el.addEventListener('load', () => selesai(true));
      el.addEventListener('error', () => selesai(false));
      document.head.append(el);
    });
  }

  ambilProfil().then(async (profil) => {
    if (!profil) return;
    const [adaGaya] = await Promise.all([
      muat('link', { rel: 'stylesheet', href: '/assets/css/menu-akun.css' }),
      window.vivasticTema ? true : muat('script', { src: '/assets/js/tema.js' }),
    ]);
    if (!adaGaya) return;
    bangunMenu(profil);
    window.vivasticTema?.segarkan();
    // Dibaca simpan.js: tombol Simpan hanya untuk pengunjung yang sudah masuk.
    document.documentElement.dataset.masuk = '';
    document.dispatchEvent(new Event('vivastic:masuk'));
  });
})();
