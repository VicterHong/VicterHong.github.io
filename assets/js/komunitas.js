/** Halaman komunitas: baca kiriman, tulis, dan kelola kiriman sendiri. */
const $ = (id) => document.getElementById(id);
const tanggal = (ms) => new Date(ms).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
const STATUS = { menunggu: 'Menunggu ditinjau', tampil: 'Tampil', ditolak: 'Tidak ditampilkan' };
let topik = new Map([['umum', 'Umum']]);
let panjang = { min: 10, maks: 600 };
let akhir = null;
let giliran = 0;

function buat(tag, kelas, teks) {
  const el = document.createElement(tag);
  if (kelas) el.className = kelas;
  if (teks != null) el.textContent = teks;
  return el;
}

async function minta(url, isi) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...(isi && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(isi) }),
  });
  return { status: res.status, ok: res.ok, data: await res.json().catch(() => ({})) };
}

function kiriman({ nama, topik: slug, isi, dibuatPada }, keterangan = '') {
  const li = buat('li', 'kom-kiriman');
  const kepala = buat('div', 'kom-kiriman-kepala');
  const siapa = buat('div', 'kom-siapa');
  siapa.append(buat('strong', '', nama), buat('span', '', [topik.get(slug) || 'Umum', keterangan || tanggal(dibuatPada)].join(', ')));
  const huruf = buat('span', 'kom-huruf', Array.from(nama)[0]?.toUpperCase());
  huruf.setAttribute('aria-hidden', 'true');
  kepala.append(huruf, siapa);
  li.append(kepala, buat('p', 'kom-isi', isi));
  return li;
}

function kerangka() {
  return Array.from({ length: 3 }, () => {
    const li = buat('li', 'kom-kiriman kam-kerangka');
    li.setAttribute('aria-hidden', 'true');
    const kepala = buat('div', 'kom-kiriman-kepala');
    const siapa = buat('div', 'kom-siapa');
    siapa.append(buat('span', 'kam-garis-tulang'), buat('span', 'kam-garis-tulang'));
    kepala.append(buat('span', 'kom-huruf'), siapa);
    li.append(kepala);
    return li;
  });
}

function isiTopik(daftar) {
  if (topik.size > 1) return;
  topik = new Map([['umum', 'Umum'], ...daftar.map((t) => [t.slug, t.nama])]);
  for (const id of ['komTopik', 'komSaring']) {
    $(id).append(...daftar.map((t) => new Option(t.nama, t.slug)));
  }
  $('komSaring').add(new Option('Umum', 'umum'));
}

async function muatDaftar({ lanjut = false } = {}) {
  const ini = ++giliran;
  const daftar = $('komDaftar');
  const saring = $('komSaring').value;
  $('komGagal').hidden = $('komKosong').hidden = $('komLagi').hidden = true;
  if (!lanjut) {
    akhir = null;
    daftar.replaceChildren(...kerangka());
  }
  daftar.setAttribute('aria-busy', 'true');
  const cari = new URLSearchParams({ topik: saring, ...(akhir && { sebelum: akhir }) });
  const { ok, data } = await minta(`/api/komunitas?${cari}`).catch(() => ({}));
  if (ini !== giliran) return;   // saringannya sudah diganti lagi
  daftar.removeAttribute('aria-busy');
  if (!ok) {
    if (!lanjut) daftar.replaceChildren();
    $('komGagal').hidden = false;
    return;
  }
  panjang = data.panjang;
  isiTopik(data.topik);
  const baris = data.kiriman.map((k) => kiriman(k));
  if (lanjut) daftar.append(...baris); else daftar.replaceChildren(...baris);
  akhir = data.kiriman.at(-1)?.dibuatPada ?? akhir;
  $('komLagi').hidden = !data.masihAda;
  $('komKosong').hidden = daftar.children.length > 0;
  hitung();
}

function gambarSaya({ nama, kiriman: daftar }) {
  $('komSayaBagian').hidden = daftar.length === 0;
  $('komSaya').replaceChildren(...daftar.map((k) => {
    const li = kiriman({ ...k, nama }, STATUS[k.status]);
    const hapus = buat('button', 'kam-tombol-kecil', 'Hapus');
    hapus.type = 'button';
    hapus.setAttribute('aria-label', `Hapus kiriman tanggal ${tanggal(k.dibuatPada)}`);
    hapus.addEventListener('click', async () => {
      // Tekan sekali lagi untuk memastikan, tanpa dialog terpisah.
      if (hapus.dataset.yakin !== '1') {
        hapus.dataset.yakin = '1';
        hapus.textContent = 'Yakin hapus?';
        setTimeout(() => { delete hapus.dataset.yakin; hapus.textContent = 'Hapus'; }, 4000);
        return;
      }
      hapus.disabled = true;
      const { ok } = await minta('/api/klien/komunitas/hapus', { id: k.id }).catch(() => ({}));
      if (!ok) { hapus.disabled = false; hapus.textContent = 'Gagal, coba lagi'; return; }
      await Promise.all([muatSaya(), muatDaftar()]);
      $('judulSemua').scrollIntoView({ block: 'nearest' });
    });
    li.querySelector('.kom-kiriman-kepala').append(hapus);
    return li;
  }));
}

async function muatSaya() {
  const { status, ok, data } = await minta('/api/klien/komunitas').catch(() => ({}));
  $('komTulisMemuat').hidden = true;
  $('komMasuk').hidden = status !== 401;
  $('komForm').hidden = !ok;
  if (!ok) return;
  $('komNama').textContent = `Tampil sebagai ${data.nama}.`;
  gambarSaya(data);
}

function hitung() {
  const n = Array.from($('komIsi').value.trim()).length;
  $('komHitung').textContent = `${n} dari ${panjang.maks}`;
  $('komHitung').classList.toggle('is-galat', n > panjang.maks);
  return n;
}

function pesan(teks, jenis = '') {
  $('komPesan').textContent = teks;
  $('komPesan').className = `auth-msg ${jenis}`;
}

$('komIsi').addEventListener('input', hitung);
$('komSaring').addEventListener('change', () => muatDaftar());
$('komUlang').addEventListener('click', () => muatDaftar());
$('komLagi').addEventListener('click', () => muatDaftar({ lanjut: true }));
$('komForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const n = hitung();
  if (n < panjang.min || n > panjang.maks) {
    pesan(`Tulis ${panjang.min} sampai ${panjang.maks} karakter.`, 'is-galat');
    $('komIsi').focus();
    return;
  }
  const tombol = $('komKirim');
  tombol.disabled = true;
  tombol.textContent = 'Mengirim…';
  const { ok, status, data } = await minta('/api/klien/komunitas', { topik: $('komTopik').value, isi: $('komIsi').value }).catch(() => ({ data: {} }));
  tombol.disabled = false;
  tombol.textContent = 'Kirim';
  if (!ok) {
    pesan(status === 401 ? 'Sesi Anda berakhir. Masuk lagi untuk mengirim.' : data.pesan || 'Belum terkirim. Coba lagi.', 'is-galat');
    return;
  }
  $('komIsi').value = '';
  hitung();
  pesan('Terkirim. Kiriman Anda tampil setelah ditinjau.', 'is-sukses');
  muatSaya();
});

muatDaftar();
muatSaya();
