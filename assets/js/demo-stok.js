/**
 * Demo stok Spareparts. Semuanya terjadi di peramban: tidak ada permintaan ke
 * server, jadi tidak ada yang bisa mengotori database.
 */
const rupiah = (n) => 'Rp' + n.toLocaleString('id-ID');
const tanggal = (t) => new Date(`${t}T00:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const hariIni = () => new Date().toLocaleDateString('en-CA');

/** Aturannya sama dengan API aslinya: menipis berarti sampai di batas minimum atau kurang. */
export const menipis = (b) => b.stok <= b.min;

export function ringkas(barang) {
  return { jenis: barang.length, nilai: barang.reduce((n, b) => n + b.stok * b.harga, 0), menipis: barang.filter(menipis).length };
}

/** Mengembalikan pesan kesalahan, atau kosong kalau tercatat. */
export function catat(barang, gerak, { kode, jenis, jumlah, catatan = '', tanggal: hari }) {
  const b = barang.find((x) => x.kode === kode);
  if (!b || !Number.isInteger(jumlah) || jumlah < 1 || jumlah > 1_000_000) return 'Isi jumlah dengan angka bulat, minimal 1.';
  if (jenis === 'keluar' && jumlah > b.stok) return `Stoknya tinggal ${b.stok} ${b.satuan}.`;
  b.stok += jenis === 'masuk' ? jumlah : -jumlah;
  gerak.unshift({ kode, jenis, jumlah, catatan: catatan.trim() || 'Tanpa alasan', oleh: 'Anda', tanggal: hari });
  return '';
}

const URUTAN = {
  nama: ['Nama', (a, b) => a.nama.localeCompare(b.nama, 'id')],
  stok: ['Paling mendesak', (a, b) => a.stok / a.min - b.stok / b.min],
  nilai: ['Nilai tertinggi', (a, b) => b.stok * b.harga - a.stok * a.harga],
};

function buat(tag, sifat = {}, ...anak) {
  const node = Object.assign(document.createElement(tag), sifat);
  node.append(...anak.flat().filter(Boolean));
  return node;
}

export function pasangDemoStok(host, data) {
  const barang = data.barang.map((b) => ({ ...b }));
  const gerak = data.gerak.map((g) => ({ ...g }));
  let terpilih = '';

  const total = buat('dl', { className: 'stok-total' });
  const cari = buat('input', { type: 'search', id: 'stokCari', autocomplete: 'off', placeholder: 'Bearing, oli atau FLT-4002' });
  const urut = buat('select', { id: 'stokUrut' }, Object.entries(URUTAN).map(([nilai, [teks]]) => buat('option', { value: nilai, textContent: teks })));
  const daftar = buat('ul', { className: 'stok-daftar' });
  const kosong = buat('p', { hidden: true, textContent: 'Tidak ada barang yang cocok.' });
  const kabar = buat('p', { className: 'stok-kabar' });
  kabar.setAttribute('role', 'status');

  const pasangan = (nama, nilai) => buat('div', {}, buat('dt', { textContent: nama }), buat('dd', { textContent: nilai }));

  function gambarTotal() {
    const r = ringkas(barang);
    total.replaceChildren(pasangan('Nilai stok', rupiah(r.nilai)), pasangan('Jenis barang', r.jenis), pasangan('Perlu ditambah', r.menipis));
  }

  function rincian(b) {
    const jumlah = buat('input', { type: 'number', id: 'stokJumlah', min: 1, step: 1, value: 1, inputMode: 'numeric', required: true });
    const alasan = buat('input', { type: 'text', id: 'stokAlasan', maxLength: 80, autocomplete: 'off', placeholder: 'Servis berkala' });
    const salah = buat('p', { className: 'paper-error', id: 'stokSalah' });
    salah.setAttribute('role', 'alert');
    jumlah.setAttribute('aria-describedby', 'stokSalah');
    const tombol = (jenis, teks) => {
      const t = buat('button', { type: 'button', className: 'stok-tombol', textContent: teks });
      t.addEventListener('click', () => simpan(jenis));
      return t;
    };
    function simpan(jenis) {
      const pesan = catat(barang, gerak, { kode: b.kode, jenis, jumlah: jumlah.valueAsNumber, catatan: alasan.value, tanggal: hariIni() });
      salah.textContent = pesan;
      jumlah.toggleAttribute('aria-invalid', Boolean(pesan));
      if (pesan) return jumlah.focus();
      kabar.textContent = `${b.nama} sekarang ${b.stok} ${b.satuan}.`;
      gambar();
      daftar.querySelector('[aria-expanded=true]')?.focus({ preventScroll: true });
    }
    const riwayat = gerak.filter((g) => g.kode === b.kode);
    const form = buat('form', { className: 'stok-form', noValidate: true },
      buat('div', {}, buat('label', { htmlFor: 'stokJumlah', textContent: `Jumlah (${b.satuan})` }), jumlah),
      buat('div', {}, buat('label', { htmlFor: 'stokAlasan', textContent: 'Alasan' }), alasan), salah,
      buat('div', { className: 'stok-aksi' }, tombol('masuk', 'Catat masuk'), tombol('keluar', 'Catat keluar')));
    form.addEventListener('submit', (event) => event.preventDefault());
    return buat('div', { className: 'stok-rincian', id: 'stokRincian' },
      buat('dl', {}, pasangan('Kategori', b.kategori), pasangan('Batas minimum', `${b.min} ${b.satuan}`), pasangan('Harga satuan', rupiah(b.harga)), pasangan('Nilai stok', rupiah(b.stok * b.harga))),
      form,
      buat('div', { className: 'stok-riwayat' }, buat('h3', { textContent: 'Riwayat' }),
        riwayat.length
          ? buat('ul', {}, riwayat.map((g) => buat('li', {},
            buat('span', { textContent: `${g.jumlah} ${b.satuan} ${g.jenis}` }),
            buat('span', { className: 'paper-note', textContent: `${g.catatan}, ${g.oleh}, ${tanggal(g.tanggal)}` }))))
          : buat('p', { className: 'paper-note', textContent: 'Belum ada catatan untuk barang ini.' })));
  }

  function gambar() {
    gambarTotal();
    const q = cari.value.trim().toLowerCase();
    const cocok = barang.filter((b) => `${b.nama} ${b.kode} ${b.kategori}`.toLowerCase().includes(q)).sort(URUTAN[urut.value][1]);
    kosong.hidden = cocok.length > 0;
    daftar.replaceChildren(...cocok.map((b) => {
      const buka = b.kode === terpilih;
      const baris = buat('button', { type: 'button', className: 'stok-baris' },
        buat('span', {}, buat('strong', { textContent: b.nama }), buat('span', { className: 'paper-note', textContent: b.kode })),
        buat('span', { className: menipis(b) ? 'stok-menipis' : '' }, buat('strong', { textContent: `${b.stok} ${b.satuan}` }),
          buat('span', { className: 'paper-note', textContent: menipis(b) ? 'Perlu ditambah' : 'Cukup' })));
      baris.setAttribute('aria-expanded', String(buka));
      if (buka) baris.setAttribute('aria-controls', 'stokRincian');
      baris.addEventListener('click', () => {
        terpilih = buka ? '' : b.kode;
        kabar.textContent = '';
        gambar();
        daftar.querySelector(`[data-kode="${b.kode}"] button`).focus({ preventScroll: true });
      });
      const li = buat('li', {}, baris, buka && rincian(b));
      li.dataset.kode = b.kode;
      return li;
    }));
  }

  cari.addEventListener('input', gambar);
  urut.addEventListener('change', gambar);
  host.append(total, buat('div', { className: 'stok-alat' },
    buat('div', {}, buat('label', { htmlFor: 'stokCari', textContent: 'Cari barang' }), cari),
    buat('div', {}, buat('label', { htmlFor: 'stokUrut', textContent: 'Urutkan' }), urut)), daftar, kosong, kabar);
  gambar();
}
