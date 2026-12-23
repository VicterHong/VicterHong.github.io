/**
 * Isi setiap halaman panel. Tiap fungsi menerima { proyek, situs, segarkan }
 * dan mengembalikan simpul untuk dipasang di #isi.
 */
import {
  el, ambil, kirim, kabari, tombol, bukaDialog, pastikan, isian, pilihan, pasangan, lencana, kosong, kartu, angkaBaris,
  tabel, grafikHari, angka, rupiah, tanggal, waktu, lalu, buatPasskey,
} from './admin-inti.js';

const PAKET = { gratis: 'Sleeve Plan', standar: 'Tracklist Plan', profesional: 'Master Plan', enterprise: 'Studio Plan', standard: 'Tracklist Plan', professional: 'Master Plan' };
const TIER = { standard: 'Standar', professional: 'Profesional', enterprise: 'Enterprise' };
const catatan = (teks) => el('span', { class: 'ket potong', title: teks }, teks);
const rinci = (teks, fn) => el('button', { class: 'rinci', type: 'button', onclick: fn }, teks);
const kolomWaktu = (judul, ambilNilai) => ({ judul, kelas: 'waktu', isi: (b) => waktu(ambilNilai(b)), urut: ambilNilai });
const namaProyek = (proyek, slug) => (slug === 'semua' ? 'Semua proyek' : proyek.find((p) => p.slug === slug)?.nama ?? slug ?? '');

/** Tombol di tabel: jalankan, beri tahu, lalu muat ulang halamannya. */
const aksi = (teks, jalankan, kabar, segarkan, opsi) => tombol(teks, async () => {
  await jalankan();
  kabari(kabar);
  await segarkan();
}, opsi);

// ── Ringkasan ────────────────────────────────────────────────────────────────

export async function ringkasan() {
  const d = await ambil('/api/admin/ringkasan?hari=30');
  const tugas = [
    [d.antrean.permintaan, 'permintaan akses belum dibalas', 'permintaan'],
    [d.antrean.komunitas, 'kiriman komunitas menunggu ditinjau', 'komunitas'],
    [d.antrean.akun, 'akun menunggu dihapus', 'akun'],
  ].filter(([n]) => n > 0);
  const s = d.layanan;
  return [
    kartu('Perlu ditangani', tugas.length ? null : 'Tidak ada yang menunggu Anda.', null,
      el('div', { class: 'tugas' }, tugas.map(([n, teks, ke]) => el('a', { href: `#${ke}` }, el('strong', {}, angka(n)), el('span', {}, teks), el('span', { class: 'buka' }, 'Buka'))))),
    el('section', { class: 'kartu', 'aria-label': 'Angka utama' }, angkaBaris([
      ['Pengguna aktif', angka(d.pengguna.total), `${angka(d.pengguna.baru)} baru dalam 30 hari`],
      ['Langganan berjalan', angka(d.langganan)],
      ['Pendapatan 30 hari', rupiah(d.pendapatan)],
      ['Token aktif', angka(d.token)],
    ])),
    el('div', { class: 'grafik-dua' },
      kartu('Kunjungan', '30 hari terakhir', null, el('div', { class: 'kartu-isi' }, grafikHari(d.kunjungan, 'kunjungan'))),
      kartu('Galat server', '30 hari terakhir', null, el('div', { class: 'kartu-isi' }, grafikHari(d.galat, 'galat')))),
    kartu('Layanan, 24 jam terakhir', null, el('a', { class: 'tombol', href: '#layanan' }, 'Rincian'), angkaBaris([
      ['Permintaan berhasil', `${s.uptime_percent}%`, `Target ${s.sla_target_percent}%`, s.meets_sla ? 'baik' : 'buruk'],
      ['Permintaan', angka(s.total_requests)],
      ['Waktu jawab rata-rata', `${angka(s.avg_latency_ms)} ms`],
      ['Galat', angka(s.error_count), null, s.error_count ? 'awas' : ''],
    ])),
  ];
}

// ── Pelanggan ────────────────────────────────────────────────────────────────

const STATUS_AKUN = { aktif: ['Aktif', 'baik'], menunggu_hapus: ['Menunggu dihapus', 'awas'], siap_hapus: ['Segera dihapus', 'buruk'], dibatasi: ['Dibatasi', 'awas'], ditangguhkan: ['Ditangguhkan', 'buruk'], diblokir: ['Diblokir', 'buruk'] };
const statusAkun = (s) => lencana(...(STATUS_AKUN[s] ?? [s]));

export async function pengguna() {
  const { pengguna: baris } = await ambil('/api/admin/pengguna');
  const buka = (u) => bukaDialog({
    judul: u.nama || u.email, tutup: 'Tutup',
    isi: pasangan([['Email', u.email], ['Organisasi', u.perusahaan], ['Status', statusAkun(u.status)], ['Paket', PAKET[u.paket ?? 'gratis']],
      ['Dua langkah', u.dua_langkah ? 'Aktif' : 'Belum aktif'], ['Akun dibuat', waktu(u.dibuat_at)], ['Terakhir masuk', waktu(u.masuk_terakhir) || 'Belum pernah'], ['ID', el('code', {}, u.id)]]),
  });
  return kartu(`${angka(baris.length)} pengguna`, null, null, tabel({
    baris, urut: 4,
    cari: (u) => `${u.nama} ${u.email} ${u.perusahaan}`,
    saringan: [
      { label: 'Semua status', pilihan: Object.entries(STATUS_AKUN).map(([k, [t]]) => [k, t]), cocok: (u, v) => u.status === v },
      { label: 'Semua paket', pilihan: ['gratis', 'standar', 'profesional', 'enterprise'].map((k) => [k, PAKET[k]]), cocok: (u, v) => (u.paket ?? 'gratis') === v },
    ],
    kolom: [
      { judul: 'Pengguna', isi: (u) => el('div', {}, rinci(u.nama || 'Tanpa nama', () => buka(u)), el('div', { class: 'ket' }, u.email)), urut: (u) => u.nama || u.email },
      { judul: 'Status', isi: (u) => statusAkun(u.status), urut: (u) => u.status },
      { judul: 'Paket', isi: (u) => PAKET[u.paket ?? 'gratis'], urut: (u) => u.paket ?? '' },
      { judul: 'Dua langkah', isi: (u) => (u.dua_langkah ? lencana('Aktif', 'baik') : 'Belum'), urut: (u) => u.dua_langkah },
      kolomWaktu('Dibuat', (u) => u.dibuat_at),
      kolomWaktu('Terakhir masuk', (u) => u.masuk_terakhir),
    ],
    kosong: ['Belum ada pengguna'],
  }));
}

const STATUS_BAYAR = { pending: ['Menunggu', 'awas'], dibayar: ['Dibayar', 'baik'], gagal: ['Gagal', 'buruk'], kedaluwarsa: ['Kedaluwarsa', ''], dikembalikan: ['Dikembalikan', ''] };

export async function pembayaran() {
  const { pembayaran: baris } = await ambil('/api/admin/pembayaran');
  const lunas = baris.filter((b) => b.status === 'dibayar');
  return [
    el('section', { class: 'kartu', 'aria-label': 'Angka pembayaran' }, angkaBaris([
      ['Total diterima', rupiah(lunas.reduce((n, b) => n + b.jumlah, 0))],
      ['Pembayaran lunas', angka(lunas.length)],
      ['Menunggu pembayaran', angka(baris.filter((b) => b.status === 'pending').length)],
      ['Tidak selesai', angka(baris.filter((b) => ['gagal', 'kedaluwarsa'].includes(b.status)).length)],
    ])),
    kartu('Semua pesanan', null, null, tabel({
      baris, urut: 4,
      cari: (b) => `${b.id} ${b.email} ${b.nama}`,
      saringan: [{ label: 'Semua status', pilihan: Object.entries(STATUS_BAYAR).map(([k, [t]]) => [k, t]), cocok: (b, v) => b.status === v }],
      kolom: [
        { judul: 'Pembeli', isi: (b) => el('div', {}, b.nama || 'Tanpa nama', el('div', { class: 'ket' }, b.email)), urut: (b) => b.email },
        { judul: 'Paket', isi: (b) => `${PAKET[b.tier] ?? b.tier}, ${b.periode}`, urut: (b) => b.tier },
        { judul: 'Jumlah', kelas: 'angka-kolom', isi: (b) => rupiah(b.jumlah), urut: (b) => b.jumlah },
        { judul: 'Status', isi: (b) => el('div', {}, lencana(...(STATUS_BAYAR[b.status] ?? [b.status])), b.alasan_gagal && catatan(b.alasan_gagal)), urut: (b) => b.status },
        kolomWaktu('Dibuat', (b) => b.dibuat_pada),
        { judul: 'Nomor', isi: (b) => el('code', {}, b.id) },
      ],
      kosong: ['Belum ada pesanan'],
    })),
  ];
}

const STATUS_LEAD = { new: ['Baru', 'awas'], review: ['Perlu diperiksa', 'awas'], contacted: ['Sudah dibalas', 'baik'], spam: ['Spam', ''] };

export async function permintaan({ proyek, segarkan }) {
  const { leads: baris = [] } = await ambil('/api/admin/leads?limit=1000');
  const buka = (l) => {
    const ubah = (status, teks, jenis) => tombol(teks, async () => {
      await kirim('/api/admin/lead/status', { id: l.id, status });
      kabari('Status diperbarui.');
      d.close();
      await segarkan();
    }, { jenis });
    const d = bukaDialog({
      judul: l.name || l.email, tutup: 'Tutup',
      isi: pasangan([['Email', l.email], ['Perusahaan', l.company], ['Peran', l.role], ['Proyek', namaProyek(proyek, l.project_slug)], ['Anggaran', l.budget_range],
        ['Kebutuhan', l.urgency], ['Dikirim', waktu(l.created_at)], ['Pesan', l.message]]),
      aksi: [l.status !== 'spam' && ubah('spam', 'Tandai spam'), l.status !== 'contacted' && ubah('contacted', 'Tandai sudah dibalas'),
        el('a', { class: 'tombol utama', href: `mailto:${l.email}?subject=${encodeURIComponent('Permintaan akses VIVASTIC')}` }, 'Balas lewat email')].filter(Boolean),
    });
  };
  return kartu(`${angka(baris.length)} permintaan akses`, 'Dari formulir di halaman proyek dan beranda.', null, tabel({
    baris, urut: 4,
    cari: (l) => `${l.name} ${l.email} ${l.company} ${l.message}`,
    saringan: [{ label: 'Semua status', pilihan: Object.entries(STATUS_LEAD).map(([k, [t]]) => [k, t]), cocok: (l, v) => l.status === v }],
    kolom: [
      { judul: 'Pengirim', isi: (l) => el('div', {}, rinci(l.name || l.email, () => buka(l)), el('div', { class: 'ket' }, [l.company, l.name && l.email].filter(Boolean).join(', '))), urut: (l) => l.name || l.email },
      { judul: 'Status', isi: (l) => lencana(...(STATUS_LEAD[l.status] ?? [l.status])), urut: (l) => l.status },
      { judul: 'Proyek', isi: (l) => namaProyek(proyek, l.project_slug), urut: (l) => l.project_slug },
      { judul: 'Pesan', isi: (l) => l.message && catatan(l.message) },
      kolomWaktu('Dikirim', (l) => l.created_at),
    ],
    kosong: ['Belum ada permintaan'],
  }));
}

export async function akun({ segarkan }) {
  const d = await ambil('/api/admin/akun/antrean-hapus');
  const setujui = (a) => pastikan({
    judul: `Hapus ${a.email}?`, teks: 'Setujui penghapusan', sibuk: 'Menyetujui…',
    isi: el('p', {}, 'Data pribadinya hilang permanen pada pembersihan berikutnya, tanpa menunggu 30 hari. Catatan pembayaran tetap disimpan untuk pembukuan.'),
    jalankan: async () => { await kirim('/api/admin/akun/setujui-hapus', { id: a.id, oleh: 'panel-admin' }); kabari('Penghapusan disetujui.'); await segarkan(); },
  });
  const tolak = (a) => {
    const alasan = el('textarea', { maxlength: '500', required: true });
    pastikan({
      judul: `Aktifkan kembali ${a.email}?`, teks: 'Aktifkan akun', sibuk: 'Mengaktifkan…', jenis: 'utama',
      isi: [el('p', {}, 'Pemiliknya bisa masuk lagi dan permintaan hapusnya dibatalkan.'), isian('Alasan', alasan, 'Tersimpan di catatan akun.')],
      jalankan: async () => {
        if (!alasan.value.trim()) throw new Error('Tulis alasannya dulu.');
        await kirim('/api/admin/akun/tolak-hapus', { id: a.id, oleh: 'panel-admin', alasan: alasan.value.trim() });
        kabari('Akun aktif kembali.');
        await segarkan();
      },
    });
  };
  const bersihkan = () => pastikan({
    judul: 'Jalankan pembersihan sekarang?', teks: 'Hapus permanen', sibuk: 'Menghapus…',
    isi: el('p', {}, `${angka(d.siap_hapus)} akun yang sudah disetujui, dan akun yang masa pemulihannya habis, dihapus permanen. Ini tidak bisa dibatalkan.`),
    jalankan: async () => { const r = await kirim('/api/admin/akun/bersihkan'); kabari(r.pesan ?? 'Pembersihan selesai.'); await segarkan(); },
  });
  return kartu('Akun yang minta dihapus', 'Pemiliknya sudah tidak bisa masuk. Akun terhapus sendiri setelah masa pemulihan habis.', d.total ? tombol('Bersihkan sekarang', bersihkan) : null, tabel({
    baris: d.daftar,
    kolom: [
      { judul: 'Akun', isi: (a) => el('div', {}, a.email, a.nama && el('div', { class: 'ket' }, a.nama)) },
      { judul: 'Status', isi: (a) => (a.siap_hapus ? lencana('Disetujui', 'buruk') : a.ada_langganan ? lencana('Langganan masih berjalan', 'awas') : lencana('Menunggu', 'awas')) },
      kolomWaktu('Diminta', (a) => a.dihapus_pada),
      { judul: 'Sisa', isi: (a) => (a.sisa_hari > 0 ? `${a.sisa_hari} hari` : 'Habis'), urut: (a) => a.sisa_hari },
      { judul: '', isi: (a) => (a.siap_hapus ? '' : el('div', { class: 'aksi' }, tombol('Aktifkan kembali', () => tolak(a)), tombol('Hapus lebih cepat', () => setujui(a)))) },
    ],
    kosong: ['Tidak ada akun yang menunggu', 'Permintaan hapus dari pengguna muncul di sini.'],
  }));
}

// ── Akses ────────────────────────────────────────────────────────────────────

const STATUS_TOKEN = { active: ['Aktif', 'baik'], suspended: ['Ditangguhkan', 'awas'], revoked: ['Dicabut', 'buruk'], habis: ['Kedaluwarsa', ''] };
const ASAL_TOKEN = { oauth: 'Sesi masuk akun', klien: 'Dibuat pelanggan', admin: 'Diterbitkan admin', cli: 'Terminal' };
const keadaanToken = (t) => (t.status === 'active' && t.expires_at && t.expires_at < Date.now() ? 'habis' : t.status);

function terbitkanToken({ proyek, segarkan }) {
  const utama = pilihan(proyek.map((p) => [p.slug, p.nama]));
  const lain = el('fieldset', { class: 'isian' }, el('legend', {}, 'Juga membuka'), proyek.map((p) => el('label', { class: 'centang' }, el('input', { type: 'checkbox', value: p.slug }), p.nama)));
  const samakan = () => lain.querySelectorAll('input').forEach((c) => { c.disabled = c.value === utama.value; if (c.disabled) c.checked = false; });
  utama.addEventListener('change', samakan);
  samakan();
  const jenis = pilihan(Object.entries(TIER), 'standard');
  const hari = el('input', { type: 'number', value: '30', min: '1', max: '365', inputmode: 'numeric' });
  const penerima = el('input', { maxlength: '200', autocomplete: 'off' });
  const perusahaan = el('input', { maxlength: '200', autocomplete: 'off' });
  const catat = el('textarea', { maxlength: '500' });
  pastikan({
    judul: 'Terbitkan token', teks: 'Terbitkan', sibuk: 'Menerbitkan…', jenis: 'utama',
    isi: [isian('Proyek utama', utama), lain, el('div', { class: 'dua' }, isian('Paket', jenis), isian('Berlaku, hari', hari)),
      isian('Penerima', penerima, 'Nama atau email pemegangnya.'), isian('Perusahaan', perusahaan, 'Tampil sebagai tanda air di halaman proyek.'), isian('Catatan', catat)],
    jalankan: async () => {
      if (!(Number(hari.value) >= 1)) throw new Error('Isi masa berlaku minimal 1 hari.');
      const scopes = [utama.value, ...[...lain.querySelectorAll(':checked')].map((c) => c.value)];
      const { token } = await kirim('/api/admin/token/issue', {
        project: utama.value, scopes, tier: jenis.value, expires_in_days: Number(hari.value),
        issued_to: penerima.value.trim(), company: perusahaan.value.trim(), notes: catat.value.trim(),
      });
      tampilkanRahasia('Token sudah jadi', 'Salin sekarang. Setelah ditutup, nilainya tidak bisa ditampilkan lagi.', token);
      await segarkan();
    },
  });
}

function tampilkanRahasia(judul, teks, nilai) {
  const kotak = el('code', { class: 'nilai-rahasia' }, nilai);
  bukaDialog({
    judul, tutup: 'Selesai', kunci: true, isi: [el('p', {}, teks), kotak],
    aksi: [tombol('Salin', async () => {
      await navigator.clipboard.writeText(nilai).catch(() => { getSelection().selectAllChildren(kotak); throw new Error('Belum tersalin. Teksnya sudah dipilih.'); });
      kabari('Tersalin.');
    }, { jenis: 'utama' })],
  });
}

export async function token({ proyek, segarkan }) {
  const { tokens: baris } = await ambil('/api/admin/tokens?limit=1000');
  const cabut = (t) => {
    const alasan = pilihan(['Kontrak selesai', 'Permintaan klien', 'Penyalahgunaan', 'Pengujian selesai'].map((a) => [a, a]));
    pastikan({
      judul: 'Cabut token ini?', teks: 'Cabut token', sibuk: 'Mencabut…',
      isi: [el('p', {}, `${t.issued_to || t.company || t.id} langsung kehilangan akses. Token yang dicabut tidak bisa diaktifkan lagi.`), isian('Alasan', alasan)],
      jalankan: async () => { await kirim('/api/admin/token/revoke', { id: t.id, reason: alasan.value }); kabari('Token dicabut.'); await segarkan(); },
    });
  };
  const ganti = (t, ke, teks, kabar) => aksi(teks, () => kirim(`/api/admin/token/${ke}`, { id: t.id }), kabar, segarkan);
  const buka = (t) => bukaDialog({
    judul: t.label || t.issued_to || 'Token', tutup: 'Tutup',
    isi: pasangan([['ID', el('code', {}, t.id)], ['Penerima', t.issued_to], ['Perusahaan', t.company], ['Asal', ASAL_TOKEN[t.issued_by] ?? t.issued_by],
      ['Membuka', (t.scopes ?? [t.project_slug]).map((s) => namaProyek(proyek, s)).join(', ')], ['Paket', TIER[t.tier] ?? t.tier], ['Terbit', waktu(t.issued_at)],
      ['Berlaku sampai', waktu(t.expires_at) || 'Tanpa batas'], ['Batas', `${t.max_ips} alamat IP, ${t.max_devices} perangkat`], ['Alasan dicabut', t.revoked_reason], ['Catatan', t.notes]]),
  });
  return kartu(`${angka(baris.length)} token`, 'Token sesi masuk akun ikut terdaftar di sini.', tombol('Terbitkan token', () => terbitkanToken({ proyek, segarkan }), { jenis: 'utama' }), tabel({
    baris, urut: 4,
    cari: (t) => `${t.id} ${t.label} ${t.issued_to} ${t.company}`,
    saringan: [
      { label: 'Semua status', pilihan: Object.entries(STATUS_TOKEN).map(([k, [n]]) => [k, n]), cocok: (t, v) => keadaanToken(t) === v },
      { label: 'Semua asal', pilihan: Object.entries(ASAL_TOKEN), cocok: (t, v) => t.issued_by === v },
      { label: 'Semua proyek', pilihan: proyek.map((p) => [p.slug, p.nama]), cocok: (t, v) => (t.scopes ?? [t.project_slug]).includes(v) },
    ],
    kolom: [
      { judul: 'Token', isi: (t) => el('div', {}, rinci(t.label || t.issued_to || t.id, () => buka(t)), el('div', { class: 'ket' }, ASAL_TOKEN[t.issued_by] ?? t.issued_by)), urut: (t) => t.label || t.issued_to },
      { judul: 'Status', isi: (t) => lencana(...(STATUS_TOKEN[keadaanToken(t)] ?? [t.status])), urut: (t) => keadaanToken(t) },
      { judul: 'Proyek', isi: (t) => namaProyek(proyek, t.project_slug), urut: (t) => t.project_slug },
      { judul: 'Paket', isi: (t) => TIER[t.tier] ?? t.tier, urut: (t) => t.tier },
      kolomWaktu('Terbit', (t) => t.issued_at),
      { judul: 'Berlaku sampai', kelas: 'waktu', isi: (t) => tanggal(t.expires_at) || 'Tanpa batas', urut: (t) => t.expires_at ?? Infinity },
      { judul: '', isi: (t) => {
        if (keadaanToken(t) === 'active') return el('div', { class: 'aksi' }, ganti(t, 'suspend', 'Tangguhkan', 'Token ditangguhkan.'), tombol('Cabut', () => cabut(t)));
        return t.status === 'suspended' ? el('div', { class: 'aksi' }, ganti(t, 'resume', 'Aktifkan', 'Token aktif lagi.'), tombol('Cabut', () => cabut(t))) : '';
      } },
    ],
    kosong: ['Belum ada token'],
  }));
}

export async function sesi({ segarkan }) {
  const { sesi: baris } = await ambil('/api/admin/sesi?limit=1000');
  const cabut = (s) => pastikan({
    judul: 'Akhiri sesi ini?', teks: 'Akhiri sesi', sibuk: 'Mengakhiri…',
    isi: el('p', {}, `${s.issued_to || 'Pemegangnya'} harus masuk lagi di perangkat itu.`),
    jalankan: async () => { await kirim('/api/admin/sesi/cabut', { id: s.id }); kabari('Sesi diakhiri.'); await segarkan(); },
  });
  return kartu(`${angka(baris.length)} sesi berjalan`, 'Akun dan token yang sedang dipakai. Lokasinya perkiraan dari alamat IP.', null, tabel({
    baris, urut: 3,
    cari: (s) => `${s.issued_to} ${s.ip} ${s.kota} ${s.platform} ${s.model}`,
    kolom: [
      { judul: 'Pemegang', isi: (s) => s.issued_to || 'Tidak diketahui', urut: (s) => s.issued_to },
      { judul: 'Perangkat', isi: (s) => [s.model, s.platform].filter(Boolean).join(', ') || catatan(s.user_agent), urut: (s) => s.platform },
      { judul: 'Lokasi', isi: (s) => el('div', {}, [s.kota, s.negara].filter(Boolean).join(', ') || 'Tidak diketahui', el('div', { class: 'ket mono' }, s.ip)), urut: (s) => s.negara },
      kolomWaktu('Terakhir aktif', (s) => s.terakhir_aktif),
      kolomWaktu('Berakhir', (s) => s.kedaluwarsa_pada),
      { judul: '', isi: (s) => el('div', { class: 'aksi' }, tombol('Akhiri', () => cabut(s))) },
    ],
    kosong: ['Tidak ada sesi berjalan'],
  }));
}

// ── Konten ───────────────────────────────────────────────────────────────────

export async function komunitas({ proyek, segarkan }) {
  const [menunggu, tampil, ditolak] = await Promise.all(['menunggu', 'tampil', 'ditolak'].map((s) => ambil(`/api/admin/komunitas?status=${s}`).then((d) => d.kiriman)));
  const ubah = (k, status, teks, kabar, jenis) => aksi(teks, () => kirim('/api/admin/komunitas/tinjau', { id: k.id, status }), kabar, segarkan, { jenis });
  const daftar = (baris, tombolnya, teksKosong) => tabel({
    baris, urut: 2, cari: (k) => `${k.nama} ${k.email} ${k.isi}`,
    kolom: [
      { judul: 'Kiriman', isi: (k) => el('div', {}, rinci(k.isi.slice(0, 140) + (k.isi.length > 140 ? '…' : ''), () => bukaDialog({ judul: k.nama || 'Kiriman', tutup: 'Tutup', isi: pasangan([['Email', k.email], ['Topik', k.topik === 'umum' ? 'Umum' : namaProyek(proyek, k.topik)], ['Dikirim', waktu(k.dibuatPada)], ['Isi', k.isi]]) })), el('div', { class: 'ket' }, `${k.nama || 'Anggota'}, ${k.email}`)) },
      { judul: 'Topik', isi: (k) => (k.topik === 'umum' ? 'Umum' : namaProyek(proyek, k.topik)), urut: (k) => k.topik },
      kolomWaktu('Dikirim', (k) => k.dibuatPada),
      { judul: '', isi: (k) => el('div', { class: 'aksi' }, tombolnya(k)) },
    ],
    kosong: teksKosong,
  });
  return [
    kartu('Menunggu ditinjau', 'Belum terlihat siapa pun selain penulisnya.', null, daftar(menunggu, (k) => [ubah(k, 'ditolak', 'Tolak', 'Kiriman ditolak.'), ubah(k, 'tampil', 'Tampilkan', 'Kiriman tampil di Komunitas.', 'utama')], ['Semua sudah ditinjau'])),
    kartu('Sudah tampil', null, null, daftar(tampil, (k) => ubah(k, 'ditolak', 'Tarik', 'Kiriman ditarik.'), ['Belum ada kiriman yang tampil'])),
    ditolak.length > 0 && kartu('Tidak ditampilkan', null, null, daftar(ditolak, (k) => ubah(k, 'tampil', 'Tampilkan', 'Kiriman tampil di Komunitas.'), ['Tidak ada'])),
  ];
}

export async function galeri({ situs, segarkan }) {
  const d = await ambil('/api/admin/media');
  const slug = el('input', { required: true, maxlength: '64', autocomplete: 'off' });
  const label = el('input', { maxlength: '80', autocomplete: 'off' });
  const urutan = el('input', { type: 'number', min: '1', max: '99', inputmode: 'numeric' });
  const berkas = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/avif' });
  const unggah = async () => {
    const f = berkas.files[0];
    if (!/^[\w.-]{1,64}$/.test(slug.value.trim())) throw new Error('Isi nama singkat dengan huruf, angka, titik atau tanda hubung.');
    if (!f) throw new Error('Pilih gambarnya dulu.');
    if (f.size > 8 * 1024 * 1024) throw new Error('Ukuran gambar maksimal 8 MB.');
    const q = new URLSearchParams({ slug: slug.value.trim(), ...(label.value.trim() && { label: label.value.trim() }), ...(urutan.value && { urutan: urutan.value }) });
    await kirim(`/api/admin/media?${q}`, null, { method: 'POST', headers: { 'content-type': f.type }, body: f });
    kabari('Gambar diunggah.');
    await segarkan();
  };
  const hapus = (g) => pastikan({
    judul: `Hapus gambar ${g.label ?? g.slug}?`, teks: 'Hapus gambar', sibuk: 'Menghapus…',
    isi: el('p', {}, 'Galeri kembali memakai gambar bawaan untuk proyek ini.'),
    jalankan: async () => { await kirim(`/api/admin/media/${encodeURIComponent(g.slug)}`, null, { method: 'DELETE' }); kabari('Gambar dihapus.'); await segarkan(); },
  });
  if (!d.aktif) return kartu('Galeri proyek', null, null, kosong('Penyimpanan gambar belum tersambung', 'Isi CLOUDFLARE_API_TOKEN di service.env. Sementara itu galeri memakai gambar bawaan.'));
  return [
    kartu('Unggah gambar', 'JPG, PNG, WebP atau AVIF sampai 8 MB. Nama singkat yang sama mengganti gambar lama.', null,
      el('div', { class: 'kartu-isi unggah' }, isian('Nama singkat', slug), isian('Judul', label), isian('Urutan', urutan), isian('Berkas', berkas), tombol('Unggah', unggah, { jenis: 'utama', sibuk: 'Mengunggah…' }))),
    kartu(`${angka(d.images.length)} gambar`, d.updatedAt && `Diperbarui ${waktu(Date.parse(d.updatedAt))}`, null, d.images.length
      ? el('ul', { class: 'kartu-isi galeri' }, d.images.map((g) => el('li', {}, el('img', { src: `${situs}/media/${g.key}`, alt: '', loading: 'lazy', width: '400', height: '300' }),
        el('div', {}, el('div', {}, el('strong', {}, g.label ?? g.slug), el('span', { class: 'ket' }, `${angka(g.bytes / 1024)} KB, ${g.lebar} x ${g.tinggi}`)), tombol('Hapus', () => hapus(g), { label: `Hapus gambar ${g.label ?? g.slug}` })))))
      : kosong('Belum ada gambar', 'Unggah yang pertama di atas.')),
  ];
}

export async function koleksi() {
  const { collections = [] } = await ambil('/api/cms/collections');
  const isiKoleksi = async (c) => {
    const { items = [] } = await ambil(`/api/cms/${encodeURIComponent(c.slug)}/items?draft=1`);
    bukaDialog({
      judul: c.title || c.slug, tutup: 'Tutup',
      isi: items.length ? pasangan(items.map((i) => [i.item_slug, `${i.status === 'published' ? 'Terbit' : 'Draf'}, versi ${i.version}, ${lalu(i.updated_at)}`])) : el('p', {}, 'Koleksi ini belum berisi apa pun.'),
    });
  };
  return kartu('Koleksi konten', 'Dibuat dan diisi lewat API.', null, tabel({
    baris: collections,
    kolom: [
      { judul: 'Koleksi', isi: (c) => rinci(c.title || c.slug, () => isiKoleksi(c).catch((e) => kabari(e.message))) },
      { judul: 'Alamat', isi: (c) => el('code', {}, c.slug) },
      { judul: 'Isian', kelas: 'angka-kolom', isi: (c) => angka(c.fields?.length) },
      kolomWaktu('Dibuat', (c) => c.created_at),
    ],
    kosong: ['Belum ada koleksi'],
  }));
}

export async function tinjauan({ segarkan }) {
  const [{ branches = [] }, { comments = [] }] = await Promise.all([ambil('/api/admin/branches'), ambil('/api/admin/comments')]);
  const STATUS = { approved: ['Tampil', 'baik'], pending: ['Menunggu', 'awas'], rejected: ['Ditolak', ''] };
  const ubah = (k, status, teks) => aksi(teks, () => kirim('/api/admin/comment/moderate', { id: k.id, status }), 'Komentar diperbarui.', segarkan);
  return [
    kartu('Cabang konten', 'Perubahan yang belum digabung.', null, tabel({
      baris: branches,
      kolom: [
        { judul: 'Cabang', isi: (b) => el('code', {}, b.name) },
        { judul: 'Status', isi: (b) => lencana(b.status === 'open' ? 'Terbuka' : b.status === 'merged' ? 'Digabung' : 'Dibuang', b.status === 'open' ? 'awas' : '') },
        { judul: 'Perubahan', kelas: 'angka-kolom', isi: (b) => angka(b.change_count) },
        { judul: 'Pembuat', isi: (b) => b.author },
        kolomWaktu('Diperbarui', (b) => b.updated_at),
      ],
      kosong: ['Belum ada cabang'],
    })),
    kartu('Komentar tinjauan', null, null, tabel({
      baris: comments,
      kolom: [
        { judul: 'Komentar', isi: (k) => el('div', {}, catatan(k.body), el('div', { class: 'ket' }, k.author)) },
        { judul: 'Halaman', isi: (k) => el('code', {}, k.target) },
        { judul: 'Status', isi: (k) => lencana(...(STATUS[k.status] ?? [k.status])) },
        kolomWaktu('Dikirim', (k) => k.created_at),
        { judul: '', isi: (k) => el('div', { class: 'aksi' }, k.status !== 'rejected' && ubah(k, 'rejected', 'Tolak'), k.status !== 'approved' && ubah(k, 'approved', 'Setujui')) },
      ],
      kosong: ['Belum ada komentar'],
    })),
  ];
}

// ── Pemantauan ───────────────────────────────────────────────────────────────

const LANGKAH = [['page_view', 'Kunjungan'], ['modal_open', 'Membuka formulir token'], ['token_attempt', 'Mencoba token'], ['token_success', 'Token diterima'], ['content_view', 'Membaca materi'], ['contact_sales', 'Menekan kontak'], ['lead_submit', 'Mengirim permintaan'], ['token_fail', 'Token ditolak']];

export async function kunjungan({ proyek }) {
  const pilihProyek = pilihan([['', 'Semua proyek'], ...proyek.map((p) => [p.slug, p.nama])], '', { 'aria-label': 'Proyek' });
  const pilihHari = pilihan([['7', '7 hari'], ['30', '30 hari'], ['90', '90 hari']], '30', { 'aria-label': 'Rentang waktu' });
  const hasil = el('div', { class: 'kartu-isi' });
  const muat = async () => {
    const q = new URLSearchParams({ days: pilihHari.value, ...(pilihProyek.value && { project: pilihProyek.value }) });
    const { funnel: f, unique_visitors: unik } = await ambil(`/api/admin/analytics/funnel?${q}`);
    const maks = Math.max(1, ...LANGKAH.map(([k]) => f[k] ?? 0));
    hasil.replaceChildren(el('ol', { class: 'corong', 'aria-label': `Langkah pengunjung, dari ${angka(unik)} pengunjung unik` }, LANGKAH.map(([k, teks], i) => {
      const batang = el('i');
      batang.style.width = `${((f[k] ?? 0) / maks) * 100}%`;
      batang.style.setProperty('--i', String(i));
      const persen = f.page_view ? `${((f[k] ?? 0) / f.page_view * 100).toFixed(1).replace('.', ',')}% dari kunjungan` : '';
      return el('li', { title: persen }, el('span', {}, teks), el('span', { class: 'jalur' }, batang), el('strong', {}, angka(f[k])));
    })));
    kepala.textContent = `${angka(unik)} pengunjung unik. Hanya menghitung pengunjung yang mengizinkan analitik.`;
  };
  const kepala = el('p', { class: 'ket' });
  const ulang = () => muat().catch((e) => kabari(e.message));
  pilihProyek.addEventListener('change', ulang);
  pilihHari.addEventListener('change', ulang);
  await muat();
  return el('section', { class: 'kartu' }, el('div', { class: 'kartu-kepala' }, el('div', {}, el('h2', {}, 'Langkah pengunjung'), kepala), el('div', { class: 'saringan' }, pilihProyek, pilihHari)), hasil);
}

export async function layanan() {
  const { sla } = await ambil('/api/admin/sla');
  const baris = [['24 jam', sla.day], ['7 hari', sla.week], ['30 hari', sla.month]];
  return kartu('Ketersediaan', `Target ${sla.day.sla_target_percent}% permintaan berhasil.`, null, tabel({
    baris,
    kolom: [
      { judul: 'Rentang', isi: ([n]) => n },
      { judul: 'Berhasil', kelas: 'angka-kolom', isi: ([, s]) => `${s.uptime_percent}%` },
      { judul: 'Permintaan', kelas: 'angka-kolom', isi: ([, s]) => angka(s.total_requests) },
      { judul: 'Jawab rata-rata', kelas: 'angka-kolom', isi: ([, s]) => `${angka(s.avg_latency_ms)} ms` },
      { judul: '95% di bawah', kelas: 'angka-kolom', isi: ([, s]) => `${angka(s.p95_latency_ms)} ms` },
      { judul: 'Galat', kelas: 'angka-kolom', isi: ([, s]) => angka(s.error_count) },
      { judul: 'Target', isi: ([, s]) => (s.meets_sla ? lencana('Tercapai', 'baik') : lencana('Di bawah target', 'buruk')) },
    ],
    kosong: ['Belum ada catatan'],
  }));
}

const METRIK = { lcp: ['Isi utama tampil', 'ms'], inp: ['Tanggapan sentuhan', 'ms'], cls: ['Pergeseran tata letak', ''], ttfb: ['Server menjawab', 'ms'], fcp: ['Isi pertama tampil', 'ms'] };

export async function performa() {
  const [{ vitals }, { audit }] = await Promise.all([ambil('/api/admin/performance?days=30'), ambil('/api/admin/performance/assets')]);
  const nilai = (v, s) => (v == null ? '' : `${s ? angka(v) : String(v).replace('.', ',')} ${s}`.trim());
  const kb = (n) => `${angka(n / 1024)} KB`;
  return [
    kartu('Kecepatan di perangkat pengunjung', '30 hari terakhir. Angkanya batas untuk 75% kunjungan tercepat.', null, tabel({
      baris: Object.entries(METRIK).map(([k, m]) => ({ k, nama: m[0], satuan: m[1], ...(vitals?.metrics?.[k] ?? {}) })),
      kolom: [
        { judul: 'Ukuran', isi: (m) => el('div', {}, m.nama, el('div', { class: 'ket' }, m.k.toUpperCase())) },
        { judul: 'Nilai', kelas: 'angka-kolom', isi: (m) => (m.samples ? nilai(m.p75, m.satuan) : 'Belum ada data') },
        { judul: 'Batas', kelas: 'angka-kolom', isi: (m) => nilai(m.budget, m.satuan) },
        { judul: 'Kunjungan', kelas: 'angka-kolom', isi: (m) => angka(m.samples) },
        { judul: 'Hasil', isi: (m) => (!m.samples || m.pass == null ? '' : m.pass ? lencana('Lolos', 'baik') : lencana('Lewat batas', 'buruk')) },
      ],
      kosong: ['Belum ada data'],
    })),
    kartu('Ukuran berkas situs', 'Halaman terberat dibandingkan dengan batasnya.', null, tabel({
      baris: [['Semua berkas', audit.bytes.critical ?? audit.bytes.total, audit.budgets.totalBytes], ['JavaScript', audit.heaviestPage?.js, audit.budgets.maxJsBytes], ['Gaya', audit.heaviestPage?.css, audit.budgets.maxCssBytes], ['HTML', audit.heaviestPage?.html, audit.budgets.maxHtmlBytes]].filter(([, n]) => n != null),
      kolom: [
        { judul: 'Jenis', isi: ([n]) => n },
        { judul: 'Ukuran', kelas: 'angka-kolom', isi: ([, n]) => kb(n) },
        { judul: 'Batas', kelas: 'angka-kolom', isi: ([, , b]) => kb(b) },
        { judul: 'Hasil', isi: ([, n, b]) => (n > b ? lencana('Lewat batas', 'buruk') : lencana('Aman', 'baik')) },
      ],
      kosong: ['Belum ada data'],
    })),
  ];
}

export async function eksperimen() {
  const { experiments: baris = [] } = await ambil('/api/admin/experiments');
  const hasil = async (x) => {
    const { results: r } = await ambil(`/api/admin/experiment/${encodeURIComponent(x.slug)}/results`);
    bukaDialog({
      judul: r.name || x.slug, tutup: 'Tutup',
      isi: [r.verdict?.message && el('p', {}, r.verdict.message),
        pasangan((r.variants ?? []).map((v) => [v.variant === r.control ? `${v.variant} (pembanding)` : v.variant, `${angka(v.converted)} dari ${angka(v.exposed)}, ${(v.rate * 100).toFixed(2).replace('.', ',')}%`]))],
    });
  };
  return kartu('Eksperimen A/B', 'Dibuat lewat API.', null, tabel({
    baris,
    kolom: [
      { judul: 'Eksperimen', isi: (x) => rinci(x.name || x.slug, () => hasil(x).catch((e) => kabari(e.message))) },
      { judul: 'Status', isi: (x) => (x.status === 'running' ? lencana('Berjalan', 'baik') : lencana('Berhenti')) },
      { judul: 'Varian', isi: (x) => (x.variants ?? []).join(', ') },
      kolomWaktu('Diperbarui', (x) => x.updated_at),
    ],
    kosong: ['Belum ada eksperimen'],
  }));
}

export async function log() {
  const { events: baris = [] } = await ambil('/api/admin/audit?limit=1000');
  const unduh = async () => {
    const res = await fetch('/api/admin/export/audit?format=csv&limit=50000', { cache: 'no-store' });
    if (!res.ok) throw new Error('Berkas belum bisa dibuat.');
    const a = el('a', { href: URL.createObjectURL(await res.blob()), download: `log-vivastic-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  };
  const jenis = [...new Set(baris.map((e) => e.action))].sort();
  const lolos = new Set(['ok', 'sukses', 'berhasil', 'akun_baru', 'dikirim']);
  return kartu('Seribu kejadian terakhir', 'Termasuk setiap tindakan di panel ini.', tombol('Unduh CSV', unduh, { sibuk: 'Menyiapkan…' }), tabel({
    baris, urut: 0,
    cari: (e) => `${e.action} ${e.outcome} ${e.ip} ${e.detail} ${e.token_id ?? ''}`,
    saringan: [
      { label: 'Semua kejadian', pilihan: jenis.map((j) => [j, j]), cocok: (e, v) => e.action === v },
      { label: 'Semua hasil', pilihan: [['ok', 'Berhasil'], ['gagal', 'Tidak berhasil']], cocok: (e, v) => lolos.has(e.outcome) === (v === 'ok') },
    ],
    kolom: [
      kolomWaktu('Waktu', (e) => e.at),
      { judul: 'Kejadian', isi: (e) => el('code', {}, e.action), urut: (e) => e.action },
      { judul: 'Hasil', isi: (e) => lencana(e.outcome, lolos.has(e.outcome) ? 'baik' : 'awas'), urut: (e) => e.outcome },
      { judul: 'Rincian', isi: (e) => e.detail && catatan(e.detail) },
      { judul: 'Asal', isi: (e) => el('div', { class: 'mono' }, [e.ip, e.country].filter(Boolean).join(' ')), urut: (e) => e.ip },
    ],
    kosong: ['Belum ada kejadian'],
  }));
}

// ── Sistem ───────────────────────────────────────────────────────────────────

export async function rilis() {
  const { releases: baris = [] } = await ambil('/api/admin/releases?limit=100');
  const hasil = el('div');
  const periksa = async () => {
    const { preflight: p } = await ambil('/api/admin/preflight');
    hasil.replaceChildren(...tabel({
      baris: p.checks.toSorted((a, b) => a.ok - b.ok),
      kolom: [
        { judul: 'Pemeriksaan', isi: (c) => el('code', {}, c.name) },
        { judul: 'Hasil', isi: (c) => (c.ok ? lencana('Lolos', 'baik') : lencana('Gagal', 'buruk')) },
        { judul: 'Rincian', isi: (c) => c.detail },
      ],
      kosong: ['Tidak ada pemeriksaan'],
    }));
    kabari(p.ok ? 'Semua pemeriksaan lolos.' : 'Ada pemeriksaan yang gagal.');
  };
  return [
    kartu('Pemeriksaan sebelum rilis', 'Memeriksa berkas situs di server ini.', tombol('Periksa', periksa, { jenis: 'utama', sibuk: 'Memeriksa…' }), hasil),
    kartu('Riwayat rilis', null, null, tabel({
      baris,
      kolom: [
        { judul: 'Versi', isi: (r) => el('code', {}, r.version || r.commit_hash?.slice(0, 8)) },
        { judul: 'Hasil', isi: (r) => (r.ok ? lencana('Berhasil', 'baik') : lencana('Gagal', 'buruk')) },
        { judul: 'Oleh', isi: (r) => r.deployed_by },
        kolomWaktu('Waktu', (r) => r.created_at),
      ],
      kosong: ['Belum ada rilis tercatat'],
    })),
  ];
}

// ── Webhook ──────────────────────────────────────────────────────────────────

const STATUS_PESAN = { menunggu: ['Menunggu', 'awas'], dikirim: ['Terkirim', 'baik'], dlq: ['Berhenti dicoba', 'buruk'] };
const SIRKUIT = { tertutup: ['Tersambung', 'baik'], terbuka: ['Diputus', 'buruk'], setengah_terbuka: ['Sedang diuji', 'awas'] };
const lama = (ms) => (ms < 1000 ? `${angka(ms)} ms` : ms < 60_000 ? `${angka(Math.round(ms / 1000))} detik` : ms < 3_600_000 ? `${angka(Math.round(ms / 60_000))} menit` : `${angka(Math.round(ms / 3_600_000))} jam`);
const ATURAN = [
  ['toleransiTandaTanganDetik', 'Selisih jam yang diterima', (v) => `${v} detik`],
  ['ambangGagalSirkuit', 'Gagal sebelum tujuan diputus', (v) => `${v} kali`],
  ['jendelaDuplikatMs', 'Kiriman ulang dikenali selama', lama],
  ['batasBodyByte', 'Ukuran isi terbesar', (v) => `${v / 1024} KB`],
  ['batasLajuPerMenit', 'Permintaan per alamat IP', (v) => `${v} per menit`],
];
const rapikan = (isi) => { try { return JSON.stringify(JSON.parse(isi), null, 2); } catch { return isi; } };

export async function webhook({ situs, segarkan }) {
  const [{ antrean: a, sirkuit, konfigurasi }, { pesan }, mode, { sumber, tujuan }] = await Promise.all(
    ['ringkasan', 'pesan?batas=200', 'mode', 'sumber'].map((j) => ambil(`/api/sentinel/${j}`)));
  const nama = (id) => sumber.find((s) => s.id === id)?.label ?? id;
  const pro = mode.mode === 'pro';

  const kirimUlang = async (id) => {
    const { hasil: h } = await kirim(`/api/sentinel/pesan/${encodeURIComponent(id)}/kirim-ulang`);
    kabari(h.hasil === 'terkirim' ? `Terkirim dalam ${lama(h.latensiMs)}.` : ['gagal', 'dlq'].includes(h.hasil) ? `Belum berhasil: ${h.galat || 'tujuan tidak menjawab'}` : 'Pesan masuk antrean lagi.');
    await segarkan();
  };
  const buka = async (id) => {
    const { pesan: p } = await ambil(`/api/sentinel/pesan/${encodeURIComponent(id)}`);
    const d = bukaDialog({
      judul: `Pesan dari ${nama(p.sumber)}`, tutup: 'Tutup',
      isi: pasangan([['Status', lencana(...(STATUS_PESAN[p.status] ?? [p.status]))], ['Diterima', waktu(p.diterima_at)], ['Tujuan', p.url], ['Percobaan', `${p.percobaan} dari ${p.maksPercobaan}`],
        ['Kode balasan', p.kode_balasan], ['Waktu jawab', p.latensi_ms == null ? null : lama(p.latensi_ms)], ['Galat', p.pesan_galat], ['ID peristiwa', p.id_peristiwa],
        ['Header', Object.keys(p.headers).length ? el('code', {}, JSON.stringify(p.headers, null, 2)) : null], ['Isi', el('code', {}, rapikan(p.body))]]),
      aksi: p.status !== 'dikirim' && tombol('Kirim ulang', async () => { await kirimUlang(id); d.close(); }, { jenis: 'utama', sibuk: 'Mengirim…' }),
    });
  };

  return [
    el('section', { class: 'kartu', 'aria-label': 'Antrean' }, angkaBaris([
      ['Menunggu', angka(a.menunggu)],
      ['Terkirim', angka(a.dikirim)],
      ['Berhenti dicoba', angka(a.dlq), null, a.dlq ? 'buruk' : ''],
      ['Waktu jawab rata-rata', a.latensi.rataMs == null ? 'Belum ada' : lama(a.latensi.rataMs)],
      ['Tujuan diputus', angka(sirkuit.terbuka), null, sirkuit.terbuka ? 'buruk' : ''],
    ])),
    kartu('Antrean pesan', tujuan ? `Diteruskan ke ${tujuan}` : 'Belum ada tujuan, jadi pesan hanya dicatat.', tombol('Kirim sekarang', async () => {
      const h = await kirim('/api/sentinel/kirim-sekarang');
      kabari(h.diambil ? `${angka(h.terkirim)} terkirim, ${angka(h.gagal)} gagal.` : 'Tidak ada pesan yang siap dikirim.');
      await segarkan();
    }, { sibuk: 'Mengirim…' }), tabel({
      baris: pesan, urut: 2, cari: (p) => `${nama(p.sumber)} ${p.host} ${p.id_peristiwa} ${p.pesan_galat}`,
      saringan: [{ label: 'Semua status', pilihan: Object.entries(STATUS_PESAN).map(([v, [t]]) => [v, t]), cocok: (p, v) => p.status === v }],
      kolom: [
        { judul: 'Sumber', isi: (p) => el('div', {}, rinci(nama(p.sumber), () => buka(p.id).catch((e) => kabari(e.message))), p.pesan_galat && catatan(p.pesan_galat)), urut: (p) => nama(p.sumber) },
        { judul: 'Status', isi: (p) => lencana(...(STATUS_PESAN[p.status] ?? [p.status])), urut: (p) => p.status },
        kolomWaktu('Diterima', (p) => p.diterima_at),
        { judul: 'Percobaan', kelas: 'angka-kolom', isi: (p) => angka(p.percobaan), urut: (p) => p.percobaan },
        { judul: 'Waktu jawab', kelas: 'angka-kolom', isi: (p) => (p.latensi_ms == null ? '' : lama(p.latensi_ms)), urut: (p) => p.latensi_ms },
        { judul: '', isi: (p) => p.status !== 'dikirim' && el('div', { class: 'aksi' }, tombol('Kirim ulang', () => kirimUlang(p.id), { sibuk: 'Mengirim…' })) },
      ],
      kosong: ['Belum ada pesan', 'Webhook yang lolos pemeriksaan tanda tangan muncul di sini.'],
    })),
    kartu('Sumber', 'Daftarkan alamatnya di layanan pengirim. Sumber tanpa kunci rahasia menolak semua kiriman.', null, tabel({
      baris: sumber,
      kolom: [
        { judul: 'Layanan', isi: (s) => s.label },
        { judul: 'Status', isi: (s) => (s.aktif ? lencana('Aktif', 'baik') : lencana('Belum disetel')) },
        { judul: 'Alamat', isi: (s) => el('code', {}, `${situs}/api/${s.id === 'midtrans' ? 'midtrans/webhook' : `sentinel/masuk/${s.id}`}`) },
        { judul: 'Tanda tangan', isi: (s) => (s.id === 'midtrans' ? 'Di dalam isi' : el('code', {}, s.header)) },
      ],
      kosong: ['Tidak ada sumber'],
    })),
    kartu('Tujuan', `Diputus sementara setelah ${angka(konfigurasi.ambangGagal)} kegagalan beruntun, lalu diuji lagi.`, null, tabel({
      baris: sirkuit.daftar,
      kolom: [
        { judul: 'Alamat', isi: (s) => el('div', {}, el('code', {}, s.host), s.terakhirGalat && catatan(s.terakhirGalat)) },
        { judul: 'Keadaan', isi: (s) => lencana(...(SIRKUIT[s.keadaan] ?? [s.keadaan])) },
        { judul: 'Diuji lagi', isi: (s) => (s.sisaTungguMs > 0 ? `${lama(s.sisaTungguMs)} lagi` : '') },
        { judul: 'Berhasil', kelas: 'angka-kolom', isi: (s) => angka(s.totalSukses) },
        { judul: 'Gagal', kelas: 'angka-kolom', isi: (s) => angka(s.totalGagal) },
        { judul: '', isi: (s) => s.keadaan !== 'tertutup' && el('div', { class: 'aksi' }, aksi('Sambungkan lagi', () => kirim('/api/sentinel/sirkuit/tutup', { host: s.host }), 'Tujuan disambungkan lagi.', segarkan)) },
      ],
      kosong: ['Belum ada tujuan', 'Tercatat setelah pengiriman pertama.'],
    })),
    kartu(pro ? 'Pemeriksaan ketat' : 'Pemeriksaan normal', 'Perketat saat ada tanda gangguan. Bisa dikembalikan kapan saja.',
      aksi(pro ? 'Kembalikan ke normal' : 'Perketat', () => kirim('/api/sentinel/mode', { mode: pro ? 'normal' : 'pro' }), pro ? 'Kembali ke pemeriksaan normal.' : 'Pemeriksaan diperketat.', segarkan), tabel({
        rapat: true, baris: ATURAN,
        kolom: [
          { judul: 'Aturan', isi: ([, teks]) => teks },
          { judul: 'Normal', kelas: 'angka-kolom', isi: ([k, , f]) => f(mode.semuaNilai.normal[k]) },
          { judul: 'Ketat', kelas: 'angka-kolom', isi: ([k, , f]) => f(mode.semuaNilai.pro[k]) },
        ],
        kosong: ['Tidak ada aturan'],
      })),
  ];
}

function tampilkanPemulihan(kode) {
  bukaDialog({
    judul: 'Simpan kode pemulihan', tutup: 'Sudah saya simpan', kunci: true,
    isi: [el('p', {}, 'Dipakai kalau aplikasi authenticator hilang. Setiap kode berlaku sekali, dan tidak bisa ditampilkan lagi.'),
      el('ul', { class: 'kode-pemulihan mono' }, kode.map((k) => el('li', {}, k)))],
    aksi: [tombol('Salin', async () => { await navigator.clipboard.writeText(kode.join('\n')); kabari('Tersalin.'); }, { jenis: 'utama' })],
  });
}
export { tampilkanPemulihan };

const KEJADIAN = { admin_masuk: 'Masuk', admin_keluar: 'Keluar', admin_aksi: 'Tindakan', admin_passkey: 'Passkey', admin_2fa: 'Authenticator' };

export async function keamanan({ segarkan }) {
  const d = await ambil('/api/admin/keamanan');
  const tambah = () => {
    const nama = el('input', { maxlength: '60', autocomplete: 'off' });
    pastikan({
      judul: 'Tambah passkey', teks: 'Lanjutkan', sibuk: 'Menunggu perangkat…', jenis: 'utama',
      isi: [el('p', {}, 'Buka panel ini dari perangkat yang ingin ditambahkan, atau pakai kunci keamanan USB.'), isian('Nama', nama, 'Misalnya Laptop kerja.')],
      jalankan: async () => {
        await kirim('/api/admin/yakin/cek');
        const kredensial = await buatPasskey(await kirim('/api/admin/daftar/mulai'));
        await kirim('/api/admin/daftar/selesai', { nama: nama.value.trim(), ...kredensial });
        kabari('Passkey ditambahkan.');
        await segarkan();
      },
    });
  };
  const hapus = (p) => pastikan({
    judul: `Hapus passkey ${p.nama}?`, teks: 'Hapus passkey', sibuk: 'Menghapus…',
    isi: el('p', {}, 'Perangkat itu tidak bisa membuka panel lagi, dan sesinya berakhir.'),
    jalankan: async () => { await kirim('/api/admin/keamanan/passkey-hapus', { id: p.id }); kabari('Passkey dihapus.'); await segarkan(); },
  });
  const kodeBaru = () => pastikan({
    judul: 'Buat kode pemulihan baru?', teks: 'Buat kode baru', sibuk: 'Membuat…', jenis: 'utama',
    isi: el('p', {}, 'Semua kode lama langsung tidak berlaku.'),
    jalankan: async () => { const r = await kirim('/api/admin/keamanan/kode-pemulihan'); tampilkanPemulihan(r.kode_pemulihan); await segarkan(); },
  });
  const lain = d.sesi.filter((s) => !s.sekarang).length;
  return [
    kartu('Passkey', 'Satu-satunya cara masuk ke panel ini. Daftarkan dua perangkat, supaya tidak terkunci kalau salah satunya hilang.', tombol('Tambah passkey', tambah, { jenis: 'utama' }), tabel({
      baris: d.passkey,
      kolom: [
        { judul: 'Nama', isi: (p) => p.nama },
        kolomWaktu('Didaftarkan', (p) => p.dibuat),
        kolomWaktu('Terakhir dipakai', (p) => p.dipakai),
        { judul: '', isi: (p) => (d.passkey.length > 1 ? el('div', { class: 'aksi' }, tombol('Hapus', () => hapus(p))) : '') },
      ],
      kosong: ['Belum ada passkey'],
    })),
    kartu('Authenticator', 'Kode enam digit diminta setelah passkey, setiap kali masuk.', tombol('Buat kode pemulihan baru', kodeBaru),
      el('div', { class: 'kartu-isi' }, pasangan([['Status', lencana('Aktif', 'baik')], ['Dipasang', waktu(d.authenticator.dibuat_at)], ['Kode pemulihan', `${d.authenticator.kode_pemulihan_tersisa} tersisa`]]))),
    kartu('Sesi panel', 'Berakhir setelah 30 menit tanpa kegiatan, atau 8 jam.', lain ? aksi('Akhiri sesi lain', () => kirim('/api/admin/keamanan/cabut-lain'), 'Sesi lain diakhiri.', segarkan) : null, tabel({
      baris: d.sesi,
      kolom: [
        { judul: 'Browser', isi: (s) => el('div', {}, el('div', {}, s.peramban || 'Tidak dikenali'), s.sekarang && lencana('Sesi ini', 'baik')) },
        kolomWaktu('Masuk', (s) => s.dibuat),
        { judul: 'Terakhir aktif', kelas: 'waktu', isi: (s) => lalu(s.terakhir) },
      ],
      kosong: ['Tidak ada sesi'],
    })),
    kartu('Riwayat panel', 'Seratus kejadian terakhir.', null, tabel({
      baris: d.riwayat, urut: 0,
      kolom: [
        kolomWaktu('Waktu', (r) => r.at),
        { judul: 'Kejadian', isi: (r) => KEJADIAN[r.action] ?? r.action },
        { judul: 'Hasil', isi: (r) => (r.outcome === 'ok' ? lencana('Berhasil', 'baik') : lencana('Ditolak', 'buruk')) },
        { judul: 'Rincian', isi: (r) => r.detail },
      ],
      kosong: ['Belum ada kejadian'],
    })),
  ];
}
