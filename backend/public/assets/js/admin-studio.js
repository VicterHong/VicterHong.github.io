/** Menjawab formulir klien: token, penawaran Studio Plan, atau penolakan. Ditambah halaman Studio. */
import {
  el, ambil, kirim, kabari, tombol, bukaDialog, pastikan, isian, pilihan, pasangan, lencana, kartu, angkaBaris, tabel, angka, rupiah, tanggal, waktu,
} from './admin-inti.js';

export const TIER = { standard: 'Tracklist Plan', professional: 'Master Plan', enterprise: 'Studio Plan' };
const catatan = (teks) => el('span', { class: 'ket potong', title: teks }, teks);

// ── Template ─────────────────────────────────────────────────────────────────

const PESAN_AKSES = 'Permintaan akses Anda sudah saya tinjau dan setujui. Token di bawah membuka materi privat proyeknya.\n\nKalau ada bagian yang ingin dibahas, balas saja email ini.';
const PESAN_PENAWARAN = 'Terima kasih sudah menceritakan kebutuhan tim Anda. Ini penawaran lisensi sesuai lingkup yang Anda sebutkan.\n\nBegitu pembayaran diterima, Studio Plan langsung aktif di akun Anda.';
const PENOLAKAN = [
  ['Perlu keterangan tambahan', 'Terima kasih sudah menghubungi saya. Supaya bisa menilai permintaan Anda, saya perlu tahu produk yang sedang dibangun, siapa yang akan memakainya, dan kapan targetnya.\n\nBalas email ini dengan keterangan itu, dan saya tinjau lagi.'],
  ['Di luar lingkup', 'Terima kasih sudah menghubungi saya. Setelah saya tinjau, kebutuhan Anda berada di luar lingkup proyek yang saya lisensikan, jadi permintaannya belum bisa saya setujui.\n\nKalau lingkupnya berubah, silakan kirim permintaan baru.'],
  ['Jadwal penuh', 'Terima kasih sudah menghubungi saya. Jadwal pendampingan saya sedang penuh, dan saya tidak ingin menjanjikan waktu yang tidak bisa saya tepati.\n\nSilakan hubungi saya lagi bulan depan.'],
];

const kotakPesan = (nilai) => el('textarea', { maxlength: '4000', rows: '6', value: nilai });
const lihatEmail = (jenis, isi) => tombol('Lihat emailnya', async () => {
  const { subjek, teks } = await kirim('/api/admin/jawab/pratinjau', { jenis, ...isi() });
  bukaDialog({ judul: subjek, tutup: 'Tutup', isi: el('p', { class: 'surat' }, teks) });
}, { sibuk: 'Menyiapkan…' });
const kabarEmail = (r, ke) => (r.terkirim ? `Email terkirim ke ${ke}.` : `Email ke ${ke} belum terkirim. Kirim sendiri dari sini.`);

export function salinDialog({ judul, isi, nilai, tutup = 'Selesai' }) {
  const kotak = el('code', { class: 'nilai-rahasia' }, nilai);
  bukaDialog({
    judul, tutup, kunci: true, isi: [isi, kotak],
    aksi: [tombol('Salin', async () => {
      await navigator.clipboard.writeText(nilai).catch(() => { getSelection().selectAllChildren(kotak); throw new Error('Belum tersalin. Teksnya sudah dipilih.'); });
      kabari('Tersalin.');
    }, { jenis: 'utama' })],
  });
}

// ── Terbitkan token ──────────────────────────────────────────────────────────

const JENIS_TOKEN = {
  standard: 'Untuk peminat yang ingin menilai satu proyek dulu. Membuka catatan arsitektur dan PDF arsitekturnya.',
  professional: 'Untuk pembaca kode yang belum punya akun berlangganan. Juga membuka PDF seluruh kode sumber.',
  enterprise: 'Untuk anggota tim pelanggan Studio Plan. Juga membuka PDF seluruh kode sumber.',
};

/** `lead` mengisi formulirnya dari permintaan yang disetujui. */
export function terbitkanToken({ proyek: semua, segarkan, lead }) {
  const proyek = semua.filter((p) => !p.belumRilis);
  const awal = proyek.some((p) => p.slug === lead?.project_slug) ? lead.project_slug : proyek[0]?.slug;
  const kotak = proyek.map((p) => el('input', { type: 'checkbox', value: p.slug, checked: p.slug === awal }));
  const jenis = pilihan(Object.entries(TIER), 'standard');
  const ketJenis = el('p', { class: 'ket' }, JENIS_TOKEN.standard);
  jenis.addEventListener('change', () => { ketJenis.textContent = JENIS_TOKEN[jenis.value]; });
  const hari = pilihan([['7', '7 hari'], ['30', '30 hari'], ['90', '90 hari'], ['180', '6 bulan'], ['365', '12 bulan']], '30');
  const email = el('input', { type: 'email', maxlength: '200', autocomplete: 'off', value: lead?.email ?? '' });
  const nama = el('input', { maxlength: '120', autocomplete: 'off', value: lead?.name ?? '' });
  const perusahaan = el('input', { maxlength: '200', autocomplete: 'off', value: lead?.company ?? '' });
  const catat = el('input', { maxlength: '500', autocomplete: 'off' });
  const kirimkan = el('input', { type: 'checkbox', checked: true });
  const pesan = kotakPesan(PESAN_AKSES);
  const dipilih = () => kotak.filter((k) => k.checked).map((k) => k.value);
  const surat = el('div', { class: 'isian' }, isian('Isi email', pesan, 'Token, proyek dan masa berlakunya ditambahkan otomatis.'),
    el('div', {}, lihatEmail('akses', () => ({
      nama: nama.value.trim(), pesan: pesan.value, paket: TIER[jenis.value], hari: Number(hari.value),
      proyek: proyek.filter((p) => dipilih().includes(p.slug)).map((p) => p.nama).join(', '),
    }))));
  kirimkan.addEventListener('change', () => { surat.hidden = !kirimkan.checked; });

  pastikan({
    judul: lead ? 'Setujui dan kirim token' : 'Terbitkan token', teks: 'Terbitkan', sibuk: 'Menerbitkan…', jenis: 'utama',
    isi: [
      el('p', {}, 'Token membuka materi privat proyek tanpa akun. Untuk mengaktifkan Studio Plan, kirim penawaran dari halaman Studio.'),
      el('fieldset', { class: 'isian' }, el('legend', {}, 'Membuka'), proyek.map((p, i) => el('label', { class: 'centang' }, kotak[i], p.nama))),
      el('div', { class: 'isian' }, isian('Paket', jenis), ketJenis),
      isian('Berlaku selama', hari),
      isian('Email penerima', email),
      el('div', { class: 'dua' }, isian('Nama', nama), isian('Perusahaan', perusahaan)),
      el('label', { class: 'centang' }, kirimkan, 'Kirim token ke email ini'), surat,
      isian('Catatan untuk admin', catat),
    ],
    jalankan: async () => {
      const scopes = dipilih();
      if (!scopes.length) throw new Error('Pilih minimal satu proyek.');
      if (kirimkan.checked && !email.checkValidity()) throw new Error('Periksa alamat email penerimanya.');
      if (!email.value.trim() && (kirimkan.checked || !nama.value.trim())) throw new Error('Isi email atau nama penerimanya.');
      const ke = email.value.trim();
      const r = await kirim('/api/admin/token/issue', {
        project: scopes[0], scopes, tier: jenis.value, expires_in_days: Number(hari.value), issued_to: ke || nama.value.trim(), nama: nama.value.trim(),
        company: perusahaan.value.trim(), notes: catat.value.trim(), kirim_email: kirimkan.checked, pesan: pesan.value, lead_id: lead?.id,
      });
      salinDialog({
        judul: 'Token sudah jadi', nilai: r.token,
        isi: el('p', {}, `${kirimkan.checked ? `${kabarEmail(r, ke)} ` : ''}Nilainya tidak bisa ditampilkan lagi setelah ditutup.`),
      });
      await segarkan();
    },
  });
}

export function tolakPermintaan({ lead, perihal, segarkan }) {
  const alasan = pilihan(PENOLAKAN.map(([k]) => [k, k]));
  const pesan = kotakPesan(PENOLAKAN[0][1]);
  alasan.addEventListener('change', () => { pesan.value = PENOLAKAN.find(([k]) => k === alasan.value)[1]; });
  const isi = () => ({ nama: lead.name, pesan: pesan.value, perihal });
  pastikan({
    judul: `Tolak permintaan ${lead.name || lead.email}?`, teks: 'Kirim penolakan', sibuk: 'Mengirim…', jenis: 'utama',
    isi: [isian('Template', alasan), isian('Isi email', pesan), el('div', {}, lihatEmail('tolak', isi))],
    jalankan: async () => {
      if (!pesan.value.trim()) throw new Error('Tulis jawabannya dulu.');
      await kirim('/api/admin/jawab/tolak', { ...isi(), lead_id: lead.id });
      kabari(`Jawaban terkirim ke ${lead.email}.`);
      await segarkan();
    },
  });
}

// ── Penawaran ────────────────────────────────────────────────────────────────

const angkaDari = (kotak) => Number(kotak.value.replace(/\D/g, '')) || 0;
function kotakRupiah(nilai = 0) {
  const k = el('input', { inputmode: 'numeric', maxlength: '15', autocomplete: 'off', placeholder: '0', value: nilai ? angka(nilai) : '' });
  k.addEventListener('input', () => { const n = angkaDari(k); k.value = n ? angka(n) : ''; });
  return k;
}

export async function kirimPenawaran({ proyek: semua, segarkan, lead }) {
  const proyek = semua.filter((p) => !p.belumRilis);
  const { pengaturan } = await ambil('/api/admin/studio');
  const minat = (lead?.minat ?? '').split(',').filter(Boolean);
  const baris = proyek.map((p) => ({ ...p, pakai: el('input', { type: 'checkbox', checked: minat.includes(p.slug) }), harga: kotakRupiah(pengaturan.harga[p.slug]) }));
  const email = el('input', { type: 'email', maxlength: '200', autocomplete: 'off', value: lead?.email ?? '' });
  const nama = el('input', { maxlength: '120', autocomplete: 'off', value: lead?.name ?? '' });
  const perusahaan = el('input', { maxlength: '160', autocomplete: 'off', value: lead?.company ?? '' });
  const dampingan = kotakRupiah();
  const potongan = kotakRupiah();
  const lingkup = el('textarea', { maxlength: '2000', rows: '4' });
  const hari = pilihan([['14', '14 hari'], ['30', '30 hari'], ['60', '60 hari']], '30');
  const pesan = kotakPesan(PESAN_PENAWARAN);
  const total = el('strong', {});
  const isi = () => ({
    lead_id: lead?.id, email: email.value.trim(), nama: nama.value.trim(), perusahaan: perusahaan.value.trim(),
    lisensi: baris.filter((b) => b.pakai.checked).map((b) => ({ slug: b.slug, harga: angkaDari(b.harga) })),
    pendampingan: angkaDari(dampingan), potongan: angkaDari(potongan), catatan: lingkup.value, hari: Number(hari.value), pesan: pesan.value,
  });
  const hitung = () => {
    const { lisensi, pendampingan, potongan: kurang } = isi();
    for (const b of baris) b.wadah.hidden = !b.pakai.checked;
    total.textContent = rupiah(Math.max(0, lisensi.reduce((n, l) => n + l.harga, pendampingan) - kurang));
  };
  const formulir = el('div', { class: 'dialog-isi', oninput: hitung }, [
    isian('Email klien', email), el('div', { class: 'dua' }, isian('Nama', nama), isian('Perusahaan', perusahaan)),
    el('fieldset', { class: 'isian' }, el('legend', {}, 'Kode yang dilisensikan'), baris.map((b) => {
      b.wadah = isian(`Harga ${b.nama}, 12 bulan`, b.harga);
      return [el('label', { class: 'centang' }, b.pakai, b.nama), b.wadah];
    })),
    el('div', { class: 'dua' }, isian('Pendampingan', dampingan), isian('Potongan', potongan)),
    el('p', { class: 'jumlah' }, 'Total untuk 12 bulan', total),
    isian('Lingkup dan catatan', lingkup, 'Tampil di halaman penawaran. Tulis batas lisensi, jadwal dan jaminan layanannya.'),
    isian('Penawaran berlaku', hari), isian('Isi email', pesan, 'Nomor, total dan tautan pembayarannya ditambahkan otomatis.'),
    el('div', {}, lihatEmail('penawaran', isi)),
  ]);
  hitung();
  pastikan({
    judul: 'Penawaran Studio Plan', teks: 'Kirim penawaran', sibuk: 'Mengirim…', jenis: 'utama', isi: formulir,
    jalankan: async () => {
      const r = await kirim('/api/admin/jawab/penawaran', isi());
      salinDialog({ judul: `Penawaran ${r.nomor} siap`, nilai: r.tautan, isi: el('p', {}, `${kabarEmail(r, email.value.trim())} Tautan ini membuka rincian dan pembayarannya.`) });
      await segarkan();
    },
  });
}

// ── Halaman Studio ───────────────────────────────────────────────────────────

const STATUS = { terkirim: ['Menunggu klien', 'awas'], dibayar: ['Dibayar', 'baik'], kedaluwarsa: ['Kedaluwarsa', ''], dibatalkan: ['Ditarik', ''], dikembalikan: ['Dikembalikan', ''] };
const lisensi = (p) => p.item.filter((i) => i.slug).map((i) => i.nama.replace(/^Lisensi /, '')).join(', ');

export async function studio({ proyek: semua, segarkan }) {
  const proyek = semua.filter((p) => !p.belumRilis);
  const { pengaturan, layanan, penawaran, pelanggan, email_siap: emailSiap } = await ambil('/api/admin/studio');
  const ubah = (id, isi) => kirim('/api/admin/studio/penawaran', { id, ...isi });

  const kirimUlang = (p) => {
    const pesan = kotakPesan(PESAN_PENAWARAN);
    pastikan({
      judul: `Kirim ulang ${p.nomor}?`, teks: 'Kirim ulang', sibuk: 'Mengirim…', jenis: 'utama', isi: [el('p', {}, `Email yang sama dikirim lagi ke ${p.email}.`), isian('Isi email', pesan)],
      jalankan: async () => { await ubah(p.id, { aksi: 'kirim-ulang', pesan: pesan.value }); kabari('Penawaran dikirim ulang.'); },
    });
  };
  const lunas = (p) => {
    const akun = el('input', { type: 'email', maxlength: '200', autocomplete: 'off', value: p.email });
    pastikan({
      judul: `Tandai ${p.nomor} lunas?`, teks: 'Aktifkan Studio Plan', sibuk: 'Mengaktifkan…', jenis: 'utama',
      isi: [el('p', {}, `Lakukan setelah transfer ${rupiah(p.total)} benar-benar masuk. Studio Plan aktif 12 bulan dan klien menerima struknya.`),
        p.bayar_terbuka && el('p', { class: 'awas' }, 'Klien ini juga membuka halaman bayar Midtrans. Pastikan tidak dibayar dua kali.'),
        isian('Email akun yang diaktifkan', akun, 'Akunnya harus sudah terdaftar di situs.')],
      jalankan: async () => { await ubah(p.id, { aksi: 'lunas', email: akun.value.trim() }); kabari('Studio Plan aktif.'); await segarkan(); },
    });
  };
  const tarik = (p) => pastikan({
    judul: `Tarik ${p.nomor}?`, teks: 'Tarik penawaran', sibuk: 'Menarik…', isi: el('p', {}, p.bayar_terbuka ? 'Klien ini sudah membuka halaman bayar Midtrans, yang tetap berlaku sampai 24 jam. Beri tahu mereka lewat email juga.'
      : 'Tautannya tetap terbuka, tetapi klien tidak bisa membayarnya lagi.'),
    jalankan: async () => { await ubah(p.id, { aksi: 'batal' }); kabari('Penawaran ditarik.'); await segarkan(); },
  });
  const kembalikan = (p) => pastikan({
    judul: `Kembalikan dana ${p.nomor}?`, teks: 'Akhiri aksesnya', sibuk: 'Mengakhiri…',
    isi: el('p', {}, `Studio Plan dan token pelanggan ini berakhir sekarang. Transfer kembali ${rupiah(p.total)} dan cabut undangan GitHub-nya tetap Anda lakukan sendiri.`),
    jalankan: async () => { await ubah(p.id, { aksi: 'kembalikan' }); kabari('Akses diakhiri.'); await segarkan(); },
  });
  const buka = (p) => {
    const d = bukaDialog({
      judul: `Penawaran ${p.nomor}`, tutup: 'Tutup',
      isi: pasangan([['Klien', [p.nama, p.perusahaan].filter(Boolean).join(', ')], ['Email', p.email], ['Status', lencana(...STATUS[p.status])], ...p.item.map((i) => [i.nama, rupiah(i.harga)]),
        ['Total', rupiah(p.total)], ['Dikirim', waktu(p.dibuat_at)], ['Berlaku sampai', tanggal(p.berlaku_sampai)], ['Disetujui', waktu(p.disetujui_at)], ['Dibayar', waktu(p.dibayar_at)], ['Versi lisensi', p.versi_lisensi], ['Lingkup', p.catatan]]),
      aksi: [p.status === 'terkirim' && ['Tarik', tarik], p.status === 'terkirim' && ['Kirim ulang', kirimUlang], p.manual && ['Kembalikan dana', kembalikan]].filter(Boolean)
        .map(([teks, fn]) => el('button', { class: 'tombol', type: 'button', onclick: () => { d.close(); fn(p); } }, teks))
        .concat(tombol('Salin tautan', async () => { await navigator.clipboard.writeText(p.tautan); kabari('Tautan tersalin.'); }, { jenis: 'utama' })),
    });
  };
  const aturDemo = (u) => {
    const alamat = el('input', { type: 'url', maxlength: '500', placeholder: 'https://', autocomplete: 'off', value: u.demo_url ?? '' });
    pastikan({
      judul: `Demo khusus ${u.nama || u.email}`, teks: 'Simpan', sibuk: 'Menyimpan…', jenis: 'utama',
      isi: [el('p', {}, 'Demo 3D bermerek sudah tersedia otomatis. Isi ini kalau Anda membuatkan demo terpisah.'), isian('Alamat demo', alamat)],
      jalankan: async () => { await kirim('/api/admin/studio/pelanggan', { id: u.id, demo_url: alamat.value.trim() }); kabari('Tersimpan.'); await segarkan(); },
    });
  };
  const undang = (u, sudah) => tombol(sudah ? 'Batalkan tanda' : 'Sudah diundang', async () => {
    await kirim('/api/admin/studio/pelanggan', { id: u.id, diundang: !sudah });
    kabari('Diperbarui.');
    await segarkan();
  });

  const wa = el('input', { inputmode: 'tel', maxlength: '20', autocomplete: 'off', value: pengaturan.whatsapp && `+${pengaturan.whatsapp}` });
  const harga = proyek.map((p) => [p, kotakRupiah(pengaturan.harga[p.slug])]);
  const simpan = async () => {
    await kirim('/api/admin/studio/pengaturan', { whatsapp: wa.value, harga: Object.fromEntries(harga.map(([p, k]) => [p.slug, angkaDari(k) || null])) });
    kabari('Pengaturan Studio tersimpan.');
    await segarkan();
  };
  const PAKET_WEB = [['standar', 'Tracklist Plan'], ['profesional', 'Master Plan'], ['enterprise', 'Studio Plan']];
  const diskon = PAKET_WEB.map(([id, nama]) => [id, nama, el('input', { type: 'number', min: '0', max: '50', step: '1', inputmode: 'numeric', value: String(layanan.diskon[id]) })]);
  const simpanDiskon = async () => {
    await kirim('/api/admin/layanan-web', { diskon: Object.fromEntries(diskon.map(([id, , k]) => [id, Number(k.value)])) });
    kabari('Diskon website tersimpan.');
    await segarkan();
  };
  const ubahRilis = (p) => pastikan({
    judul: p.belumRilis ? `Rilis ${p.nama}?` : `Tunda ${p.nama}?`,
    teks: p.belumRilis ? 'Rilis sekarang' : 'Tunda proyek', sibuk: 'Menyimpan…', jenis: p.belumRilis ? 'utama' : 'bahaya',
    isi: p.belumRilis
      ? [el('p', {}, 'Tulisan Segera hadir langsung hilang dari situs, dan kodenya bisa ditawarkan.'),
        el('p', { class: 'awas' }, 'Pastikan versi untuk kliennya siap: tanpa data pribadi, tanpa riwayat lama, dan lisensi pustakanya sudah diperiksa.')]
      : el('p', {}, 'Situs langsung menulis Segera hadir. Penawaran, token baru dan materi privatnya ditutup, termasuk untuk pelanggan yang sudah punya akses.'),
    jalankan: async () => {
      await kirim('/api/admin/studio/rilis', { slug: p.slug, rilis: p.belumRilis });
      kabari(p.belumRilis ? `${p.nama} sudah rilis.` : `${p.nama} kembali ke Segera hadir.`);
      await segarkan();
    },
  });
  const menunggu = penawaran.filter((p) => p.status === 'terkirim');

  return [
    el('section', { class: 'kartu', 'aria-label': 'Angka Studio Plan' }, angkaBaris([
      ['Menunggu klien', angka(menunggu.length)], ['Nilai yang ditawarkan', rupiah(menunggu.reduce((n, p) => n + p.total, 0))],
      ['Pelanggan aktif', angka(pelanggan.length)], ['Sudah dibayar', rupiah(penawaran.filter((p) => p.status === 'dibayar').reduce((n, p) => n + p.total, 0))],
    ])),
    kartu('Penawaran', emailSiap ? 'Klien membayar dari tautan di emailnya, lalu Studio Plan aktif sendiri.' : 'Pengiriman email belum disetel, jadi salin tautannya dan kirim sendiri.',
      tombol('Buat penawaran', () => kirimPenawaran({ proyek, segarkan }), { jenis: 'utama' }), tabel({
        baris: penawaran, urut: 4, cari: (p) => `${p.nomor} ${p.nama} ${p.email} ${p.perusahaan}`,
        saringan: [{ label: 'Semua status', pilihan: Object.entries(STATUS).map(([k, [t]]) => [k, t]), cocok: (p, v) => p.status === v }],
        kolom: [
          { judul: 'Penawaran', isi: (p) => el('div', {}, el('button', { class: 'rinci', type: 'button', onclick: () => buka(p) }, p.nomor), el('div', { class: 'ket' }, p.perusahaan || p.nama || p.email)), urut: (p) => p.nomor },
          { judul: 'Lisensi', isi: (p) => catatan(lisensi(p)) },
          { judul: 'Total', kelas: 'angka-kolom', isi: (p) => rupiah(p.total), urut: (p) => p.total },
          { judul: 'Status', isi: (p) => lencana(...STATUS[p.status]), urut: (p) => p.status },
          { judul: 'Dikirim', kelas: 'waktu', isi: (p) => waktu(p.dibuat_at), urut: (p) => p.dibuat_at },
          { judul: '', isi: (p) => (['terkirim', 'kedaluwarsa'].includes(p.status) ? el('div', { class: 'aksi' }, tombol('Tandai lunas', () => lunas(p))) : '') },
        ],
        kosong: ['Belum ada penawaran', 'Setujui permintaan Studio Plan, atau buat penawaran baru di sini.'],
      })),
    kartu('Pelanggan Studio Plan', 'Undang akun GitHub-nya ke salinan repositori tanpa riwayat, bukan ke repositori aslinya, lalu tandai di sini.', null, tabel({
      baris: pelanggan,
      kolom: [
        { judul: 'Pelanggan', isi: (u) => el('div', {}, u.nama || u.email, el('div', { class: 'ket' }, [u.perusahaan, u.email].filter(Boolean).join(', '))) },
        { judul: 'Penawaran', isi: (u) => u.nomor ?? 'Tanpa penawaran' },
        { judul: 'GitHub', isi: (u) => (u.github ? el('div', {}, el('code', {}, u.github), ' ', u.diundang_at ? lencana('Diundang', 'baik') : lencana('Menunggu undangan', 'awas')) : 'Belum diisi') },
        { judul: 'Aktif sampai', kelas: 'waktu', isi: (u) => tanggal(u.sampai) || 'Tanpa batas' },
        { judul: '', isi: (u) => el('div', { class: 'aksi' }, u.github && undang(u, Boolean(u.diundang_at)), tombol('Demo khusus', () => aturDemo(u))) },
      ],
      kosong: ['Belum ada pelanggan', 'Muncul setelah penawaran pertama dibayar.'],
    })),
    kartu('Status proyek', 'Berubah langsung di beranda, Studio Plan, panduan dan halaman harga.', null, tabel({
      baris: semua, rapat: true,
      kolom: [
        { judul: 'Proyek', isi: (p) => p.nama },
        { judul: 'Status', isi: (p) => (p.belumRilis ? lencana('Segera hadir', 'awas') : lencana('Rilis', 'baik')) },
        { judul: '', isi: (p) => el('div', { class: 'aksi' }, tombol(p.belumRilis ? 'Rilis' : 'Tunda', () => ubahRilis(p), { label: `${p.belumRilis ? 'Rilis' : 'Tunda'} ${p.nama}` })) },
      ],
    })),
    kartu('Harga dan kontak', 'Harga terisi otomatis di penawaran baru. Nomor WhatsApp hanya terlihat pelanggan Studio Plan yang aktif.', null,
      el('div', { class: 'kartu-isi unggah' }, isian('Nomor WhatsApp', wa), harga.map(([p, k]) => isian(`${p.nama}, 12 bulan`, k)), tombol('Simpan', simpan, { jenis: 'utama', sibuk: 'Menyimpan…' }))),
    kartu('Diskon jasa website', 'Persen potongan biaya pembuatan website untuk pemilik paket aktif. Isi 0 untuk menyembunyikannya dari halaman Jasa website.', null,
      el('div', { class: 'kartu-isi unggah' }, diskon.map(([, nama, k]) => isian(`${nama}, persen`, k)), tombol('Simpan diskon', simpanDiskon, { jenis: 'utama', sibuk: 'Menyimpan…' }))),
  ];
}
