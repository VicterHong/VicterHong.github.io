/**
 * Halaman Studio Plan. Satu alamat, tiga keadaan: minta penawaran, membuka
 * penawaran dari email, atau ruang Studio kalau paketnya sudah aktif.
 */
import { initControls, setControlLabel } from './controls.js';
import { snapURL } from './billing.js';
import { editions } from './editions.js';
import { pantauRilis } from './rilis.js';
import { sambut, salin } from './sambutan.js';

initControls();

const $ = (id) => document.getElementById(id);
const rupiah = (n) => `${n < 0 ? 'Dikurangi ' : ''}Rp${Math.abs(n).toLocaleString('id-ID')}`;
const tanggal = (ms) => new Date(ms).toLocaleDateString('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' });
const SIMPANAN = 'vivastic-penawaran';
const BAGIAN = ['spMuat', 'spMinta', 'spTawaran', 'spRuang', 'spGagal'];
const MANFAAT = [
  'Hak memakai kode proyek yang Anda pilih di produk sendiri',
  'Akses repositori privat berisi kodenya',
  '10 token akses per bulan untuk tim Anda',
  'Pendampingan integrasi dan jaminan layanan tertulis',
  'Satu demo web 3D dengan nama dan warna merek Anda',
  'Kontak langsung ke WhatsApp saya',
];
// Kontak WhatsApp sudah disebut di langkah terakhir formulir, tepat di atas panel ini.
$('spNilaiDaftar').append(...MANFAAT.slice(0, 5).map((t) => buat('li', t)));
let kunci = '';
let akun = null;

async function minta(url, isi) {
  const res = await fetch(url, {
    credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(30_000),
    ...(isi && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(isi) }),
  }).catch(() => null);
  const data = await res?.json().catch(() => ({})) ?? {};
  return { ok: Boolean(res?.ok && data.ok), status: res?.status ?? 0, data, pesan: data.pesan || data.message || 'Layanan belum bisa dihubungi. Periksa koneksi Anda, lalu coba lagi.' };
}

function buat(tag, teks, kelas) {
  const n = document.createElement(tag);
  if (teks != null) n.textContent = teks;
  if (kelas) n.className = kelas;
  return n;
}

function tampilkan(id, fokus = false) {
  for (const b of BAGIAN) $(b).hidden = b !== id;
  $('spNilai').hidden = id !== 'spMinta';
  if (fokus) $(id).querySelector('h1')?.focus();
}

function gagal(judul, teks, bisaUlang = true) {
  $('spGagalJudul').textContent = judul;
  $('spGagalTeks').textContent = teks;
  $('spUlang').hidden = !bisaUlang;
  tampilkan('spGagal');
}

/** Tombol yang sedang bekerja tidak bisa ditekan dua kali. */
async function kerjakan(tombol, sibuk, jalankan) {
  if (tombol.getAttribute('aria-disabled') === 'true') return;
  const teks = tombol.getAttribute('aria-label') || tombol.textContent;
  tombol.setAttribute('aria-disabled', 'true');
  setControlLabel(tombol, sibuk);
  try { await jalankan(); } finally {
    tombol.removeAttribute('aria-disabled');
    setControlLabel(tombol, teks);
  }
}

// ── Minta penawaran ──────────────────────────────────────────────────────────

const mulai = Date.now();
let widget = null;

function siapkanForm() {
  tampilkan('spMinta');
  if (akun) {
    $('spNama').value ||= akun.nama ?? '';
    $('spEmail').value ||= akun.email ?? '';
  }
  if ($('spProyek').children.length) return;
  $('spProyek').append(...editions.filter((e) => e.id !== 'aura').map((e) => {
    const label = buat('label');
    const kotak = Object.assign(buat('input'), { type: 'checkbox', name: 'projects', value: e.id });
    const sampul = Object.assign(new Image(84, 84), { src: `/assets/img/thumb-${e.id}.webp`, alt: '' });
    const isi = buat('span');
    const ket = document.createTextNode('');
    pantauRilis((segera) => {
      kotak.disabled = segera.has(e.id);
      kotak.checked &&= !kotak.disabled;
      ket.data = kotak.disabled ? `${e.category}, segera hadir` : e.category;
    });
    isi.append(buat('strong', e.title), ket);
    label.append(kotak, sampul, isi);
    return label;
  }));
  pasangTurnstile();
}

async function pasangTurnstile() {
  const { data } = await minta('/api/config');
  if (!data.turnstile?.enabled) return;
  for (let i = 0; i < 60 && !window.turnstile?.render; i += 1) await new Promise((r) => { setTimeout(r, 250); });
  widget = window.turnstile?.render($('spTurnstile'), {
    sitekey: data.turnstile.site_key, theme: 'light', language: 'id', action: 'lead_form', 'refresh-expired': 'auto',
  }) ?? null;
}

const PERIKSA = [
  ['spNama', (v) => v.length >= 3 && !/\d/.test(v), 'Tulis nama Anda, minimal tiga huruf.'],
  ['spPerusahaan', (v) => v.length >= 3 && /\p{L}/u.test(v), 'Tulis nama perusahaan atau tim, minimal tiga huruf.'],
  ['spEmail', (v) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), 'Periksa alamat emailnya.'],
  ['spPesan', (v) => v.length >= 10, 'Ceritakan rencana pemakaiannya, minimal sepuluh karakter.'],
];

$('spForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const pesan = $('spFormPesan');
  const proyek = [...document.querySelectorAll('#spProyek :checked')].map((c) => c.value);
  for (const [id] of PERIKSA) $(id).removeAttribute('aria-invalid');
  if (!proyek.length) {
    pesan.textContent = 'Pilih minimal satu proyek.';
    document.querySelector('#spProyek input').focus();
    return;
  }
  const salah = PERIKSA.find(([id, benar]) => !benar($(id).value.trim()));
  if (salah) {
    pesan.textContent = salah[2];
    $(salah[0]).setAttribute('aria-invalid', 'true');
    $(salah[0]).focus();
    return;
  }
  pesan.textContent = '';
  kerjakan($('spKirim'), 'Mengirim…', async () => {
    const isi = Object.fromEntries(new FormData($('spForm')));
    const hasil = await minta('/api/contact/sales', {
      ...isi, projects: proyek, project: 'studio', elapsed_ms: Date.now() - mulai,
      'cf-turnstile-response': widget === null ? '' : window.turnstile.getResponse(widget) ?? '',
    });
    if (widget !== null) window.turnstile.reset(widget);
    if (!hasil.ok) { pesan.textContent = hasil.pesan; return; }
    $('spForm').hidden = true;
    $('spTerkirimKe').textContent = isi.email;
    $('spTerkirim').hidden = false;
    $('spTerkirim').querySelector('h2').focus();
  });
});

// ── Penawaran ────────────────────────────────────────────────────────────────

const INFO = {
  terkirim: (p) => ['Penawaran untuk Anda', `${p.perusahaan || p.nama || 'Anda'} bisa mengaktifkan Studio Plan dengan rincian ini.`],
  dibayar: () => ['Penawaran sudah dibayar', 'Terima kasih. Studio Plan aktif di akun yang membayarnya.'],
  kedaluwarsa: () => ['Penawaran sudah lewat', 'Harga ini tidak berlaku lagi. Tulis kepada saya untuk mendapat penawaran baru.'],
  dibatalkan: () => ['Penawaran ditarik', 'Penawaran ini tidak bisa dibayar lagi. Buka email terakhir dari saya, atau tulis kalau ada pertanyaan.'],
  dikembalikan: () => ['Dana dikembalikan', 'Pembayaran untuk penawaran ini sudah dikembalikan, dan Studio Plan berhenti.'],
};

function gambarTawaran(p) {
  const [judul, info] = INFO[p.status](p);
  const terbuka = p.status === 'terkirim';
  $('spNomor').textContent = `Penawaran ${p.nomor}`;
  $('spTawaranJudul').textContent = judul;
  $('spTawaranInfo').textContent = info;
  $('spCatatan').textContent = p.catatan;
  $('spManfaat').replaceChildren(...MANFAAT.map((t) => buat('li', t)));
  $('spItem').replaceChildren(...p.item.map((i) => {
    const tr = buat('tr');
    const th = buat('th', i.nama);
    th.scope = 'row';
    tr.append(th, buat('td', rupiah(i.harga)));
    return tr;
  }));
  $('spTotal').textContent = rupiah(p.total);
  $('spBerlaku').textContent = terbuka ? `Berlaku sampai ${tanggal(p.berlaku_sampai)}.` : `Dikirim ${tanggal(p.dibuat_at)}.`;
  $('spBayar').hidden = !terbuka;
  $('spTransfer').hidden = !terbuka;
  $('spTransfer').href = `mailto:vivastic.id@gmail.com?subject=${encodeURIComponent(`Transfer untuk penawaran ${p.nomor}`)}`;
  $('spAkun').textContent = akun ? `Aktif di akun ${akun.email}, langsung setelah pembayaran diterima.` : 'Masuk dulu supaya paketnya aktif di akun Anda.';
  setControlLabel($('spBayarTombol'), akun ? 'Setujui dan bayar' : 'Masuk untuk membayar');
  tampilkan('spTawaran');
}

function keHalamanMasuk() {
  // Kuncinya tetap di tab ini, tidak ikut di alamat halaman masuk.
  try { sessionStorage.setItem(SIMPANAN, kunci); } catch { /* tautan di email tetap bisa dibuka lagi */ }
  location.assign('/sign-in?lanjut=%2Fstudio-plan');
}

$('spBayar').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!akun) { keHalamanMasuk(); return; }
  const pesan = $('spBayarPesan');
  pesan.textContent = '';
  if (!$('spSetuju').checked) {
    pesan.textContent = 'Centang persetujuannya dulu.';
    $('spSetuju').focus();
    return;
  }
  kerjakan($('spBayarTombol'), 'Menyiapkan pembayaran…', async () => {
    if (!$('sp2fa').hidden) {
      const kode = await minta('/api/checkout/2fa', { code: $('spKode').value.trim() });
      if (!kode.ok) { pesan.textContent = kode.pesan; $('spKode').select(); return; }
      $('sp2fa').hidden = true;
    }
    const { ok, data, pesan: teks } = await minta('/api/penawaran/bayar', { kunci, setuju: true });
    if (data.error === 'belum_masuk') { keHalamanMasuk(); return; }
    if (data.error === 'perlu_2fa') { $('sp2fa').hidden = false; $('spKode').focus(); return; }
    const tujuan = ok && snapURL(data.url, location.hostname === 'localhost');
    if (!tujuan) { pesan.textContent = ok ? 'Halaman pembayaran belum tersedia. Coba lagi sebentar lagi.' : teks; return; }
    try { sessionStorage.setItem('pesanan_terakhir', data.pembayaran_id); } catch { /* pelengkap */ }
    location.assign(tujuan);
  });
});
$('spCetak').addEventListener('click', () => window.print());

// ── Ruang Studio ─────────────────────────────────────────────────────────────

function gambarDemo(demo) {
  $('spKata').textContent = $('spMerek').value.trim() || 'AURA';
  $('spRuang').style.setProperty('--merek', $('spWarna').value);
  if (!demo) return;
  $('spDemoBuka').href = demo.tautan;
  $('spDemoKhusus').hidden = !demo.khusus;
  if (demo.khusus) $('spDemoKhusus').href = demo.khusus;
}

function gambarRepo({ github, diundang, lisensi }) {
  const daftar = lisensi.length ? lisensi.join(', ') : 'proyek yang disepakati';
  $('spRepoKet').textContent = !github ? `Isi akun GitHub Anda, lalu saya undang ke ${daftar}.`
    : diundang ? `Undangan ke ${daftar} sudah dikirim ke ${github}. Terima lewat email GitHub Anda.`
      : `Permintaan untuk ${github} sudah masuk. Undangan ke ${daftar} saya kirim maksimal 1×24 jam pada hari kerja.`;
}

function gambarRuang(ruang, tawaran) {
  $('spSampai').textContent = ruang.sampai ? `Studio Plan aktif sampai ${tanggal(ruang.sampai)}` : 'Studio Plan aktif';
  $('spLisensi').textContent = ruang.lisensi.length ? `Lisensi pakai ulang untuk ${ruang.lisensi.join(', ')}.` : 'Lisensi mengikuti perjanjian Anda.';
  $('spWa').hidden = !ruang.whatsapp;
  if (ruang.whatsapp) $('spWa').href = ruang.whatsapp;
  $('spMerek').value = ruang.demo.merek;
  $('spWarna').value = ruang.demo.warna || '#efc58f';
  $('spGithub').value = ruang.github;
  $('spLihatTawaran').hidden = !tawaran;
  if (tawaran) $('spLihatTawaran').href = `#penawaran=${tawaran.kunci}`;
  gambarDemo(ruang.demo);
  gambarRepo(ruang);
  tampilkan('spRuang');
  sambut();
}

for (const id of ['spMerek', 'spWarna']) $(id).addEventListener('input', () => { gambarDemo(); $('spDemoPesan').textContent = ''; });
const simpanDemo = async () => {
  const { ok, data, pesan } = await minta('/api/klien/studio', { merek: $('spMerek').value, warna: $('spWarna').value });
  $('spDemoPesan').textContent = ok ? 'Tersimpan. Tautan demo ikut berubah.' : pesan;
  if (ok) gambarDemo(data.ruang.demo);
  return ok;
};
$('spDemoForm').addEventListener('submit', (e) => { e.preventDefault(); kerjakan($('spDemoSimpan'), 'Menyimpan…', simpanDemo); });
$('spDemoSalin').addEventListener('click', async () => {
  $('spDemoPesan').textContent = await salin($('spDemoBuka').href) ? 'Tautan demo tersalin.' : $('spDemoBuka').href;
});
$('spRepoForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!$('spGithub').value.trim()) { $('spRepoPesan').textContent = 'Isi nama pengguna GitHub Anda dulu.'; $('spGithub').focus(); return; }
  kerjakan($('spRepoForm').querySelector('button'), 'Mengirim…', async () => {
    const { ok, data, pesan } = await minta('/api/klien/studio', { github: $('spGithub').value });
    $('spRepoPesan').textContent = ok ? '' : pesan;
    if (ok) gambarRepo(data.ruang);
  });
});

// ── Pilih keadaannya ─────────────────────────────────────────────────────────

function kunciDariAlamat() {
  const k = new URLSearchParams(location.hash.slice(1)).get('penawaran');
  if (k) return k;
  try {
    const simpanan = sessionStorage.getItem(SIMPANAN) ?? '';
    sessionStorage.removeItem(SIMPANAN);
    return simpanan;
  } catch { return ''; }
}

async function muat() {
  tampilkan('spMuat');
  kunci = kunciDariAlamat();
  const [saya, tawaran] = await Promise.all([minta('/api/klien/studio'), kunci ? minta('/api/penawaran', { kunci }) : null]);
  akun = saya.ok ? { nama: saya.data.nama, email: saya.data.email } : null;
  if (tawaran) {
    if (tawaran.ok) return gambarTawaran(tawaran.data.penawaran);
    return gagal(tawaran.status === 404 ? 'Tautan tidak dikenali' : 'Belum bisa dimuat', tawaran.pesan, tawaran.status !== 404);
  }
  if (saya.ok && saya.data.ruang) return gambarRuang(saya.data.ruang, saya.data.penawaran);
  // Selain 401, keadaan akun belum diketahui. Jangan tawarkan paket yang mungkin sudah dibeli.
  if (!saya.ok && saya.status !== 401) return gagal('Belum bisa dimuat', saya.pesan);
  if (saya.data.penawaran?.status === 'terkirim') {
    kunci = saya.data.penawaran.kunci;
    return gambarTawaran(saya.data.penawaran);
  }
  return siapkanForm();
}
$('spUlang').addEventListener('click', muat);
window.addEventListener('hashchange', muat);
window.addEventListener('pageshow', (e) => { if (e.persisted) muat(); });
muat();
