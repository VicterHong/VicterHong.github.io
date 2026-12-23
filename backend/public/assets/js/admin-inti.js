/**
 * Alat bersama panel admin: elemen, permintaan ke server, dialog, tabel, grafik.
 *
 * Semua teks dipasang lewat textContent. Server juga melarang innerHTML
 * (Trusted Types), jadi isi dari pengunjung tidak bisa menjadi markup.
 */
export const $ = (id) => document.getElementById(id);

/** el('p', { class: 'ket' }, 'teks', simpulLain) */
export function el(nama, sifat = {}, ...anak) {
  const n = document.createElement(nama);
  for (const [k, v] of Object.entries(sifat)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k in n && typeof v !== 'string') n[k] = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...anak.flat(Infinity).filter((a) => a != null && a !== false));
  return n;
}

const nf = new Intl.NumberFormat('id-ID');
export const angka = (n) => nf.format(Number(n) || 0);
export const rupiah = (n) => `Rp ${angka(n)}`;
export const tanggal = (ms) => (ms ? new Date(Number(ms)).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const waktu = (ms) => (ms ? new Date(Number(ms)).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

export function lalu(ms) {
  if (!ms) return '';
  const menit = Math.round((Date.now() - ms) / 60_000);
  if (menit < 1) return 'baru saja';
  if (menit < 60) return `${menit} menit lalu`;
  if (menit < 1440) return `${Math.round(menit / 60)} jam lalu`;
  return menit < 43_200 ? `${Math.round(menit / 1440)} hari lalu` : tanggal(ms);
}

// ── Server ───────────────────────────────────────────────────────────────────

let sesiHabis = () => {};
export const saatSesiHabis = (fn) => { sesiHabis = fn; };

export class Galat extends Error {
  constructor(status, data) {
    super(data.pesan || data.message || (status ? `Server menjawab ${status}.` : 'Server tidak bisa dihubungi.'));
    this.status = status;
    this.kode = data.error;
  }
}

async function panggil(url, opsi) {
  const res = await fetch(url, { cache: 'no-store', credentials: 'same-origin', ...opsi }).catch(() => null);
  const data = await res?.json().catch(() => ({})) ?? {};
  if (!res?.ok || data.ok === false) throw new Galat(res?.status ?? 0, data);
  return data;
}

export async function ambil(url) {
  try {
    return await panggil(url);
  } catch (err) {
    if (err.status === 401) sesiHabis();
    throw err;
  }
}

const kirimJson = (url, isi) => panggil(url, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(isi ?? {}),
});
export const kirimPintu = kirimJson;

/** Kirim perintah. Kalau server minta kepastian, passkey diminta lalu dikirim ulang. */
export async function kirim(url, isi, opsi) {
  const jalan = () => (opsi ? panggil(url, opsi) : kirimJson(url, isi));
  try {
    return await jalan();
  } catch (err) {
    if (err.status === 401) sesiHabis();
    if (err.kode !== 'perlu_konfirmasi') throw err;
    kabari('Pastikan dengan passkey Anda.');
    const p = await kirimJson('/api/admin/yakin/mulai');
    await kirimJson('/api/admin/yakin', await mintaPasskey(p));
    return jalan();
  }
}

// ── Passkey ──────────────────────────────────────────────────────────────────

const keByte = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const keB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const daftarId = (ids) => ids.map((id) => ({ type: 'public-key', id: keByte(id) }));

async function jalankanPasskey(fn) {
  if (!window.PublicKeyCredential) throw new Error('Browser ini tidak mendukung passkey.');
  try {
    return await fn();
  } catch (err) {
    if (err.name === 'InvalidStateError') throw new Error('Perangkat ini sudah terdaftar.');
    throw new Error('Passkey dibatalkan atau tidak tersedia di perangkat ini.');
  }
}

export async function mintaPasskey({ challenge, rpId, izinkan }) {
  const { id, response: r } = await jalankanPasskey(() => navigator.credentials.get({
    publicKey: { challenge: keByte(challenge), rpId, allowCredentials: daftarId(izinkan), userVerification: 'required', timeout: 120_000 },
  }));
  return { id, clientDataJSON: keB64(r.clientDataJSON), authenticatorData: keB64(r.authenticatorData), signature: keB64(r.signature) };
}

export async function buatPasskey({ challenge, rpId, kecuali }) {
  const { id, response: r } = await jalankanPasskey(() => navigator.credentials.create({
    publicKey: {
      challenge: keByte(challenge),
      rp: { id: rpId, name: 'VIVASTIC Admin' },
      user: { id: new TextEncoder().encode('panel-admin'), name: 'admin', displayName: 'Admin VIVASTIC' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      excludeCredentials: daftarId(kecuali),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      timeout: 120_000,
    },
  }));
  return { id, clientDataJSON: keB64(r.clientDataJSON), attestationObject: keB64(r.attestationObject) };
}

// ── Kabar dan dialog ─────────────────────────────────────────────────────────

let timerKabar;
export function kabari(teks) {
  const k = $('kabar');
  k.textContent = teks;
  if (k.matches(':popover-open')) k.hidePopover();
  k.showPopover();
  clearTimeout(timerKabar);
  timerKabar = setTimeout(() => k.hidePopover(), 4500);
}

/** Tombol yang menunjukkan prosesnya dan tidak bisa ditekan dua kali. */
export function tombol(teks, fn, { jenis = '', sibuk = 'Memproses…', label } = {}) {
  return el('button', {
    class: `tombol ${jenis}`, type: 'button', 'aria-label': label,
    onclick: async ({ currentTarget: t }) => {
      t.disabled = true;
      t.textContent = sibuk;
      try { await fn(t); } catch (err) { kabari(err.message); } finally { t.disabled = false; t.textContent = teks; }
    },
  }, teks);
}

let nomorDialog = 0;
export function bukaDialog({ judul, isi, aksi = [], tutup = 'Batal', kunci = false }) {
  const id = `dialog${++nomorDialog}`;
  const d = el('dialog', { 'aria-labelledby': id });
  const selesai = () => d.close();
  d.append(
    el('h2', { class: 'dialog-judul', id, tabindex: '-1' }, judul),
    el('div', { class: 'dialog-isi' }, isi),
    el('div', { class: 'dialog-aksi' }, el('button', { class: 'tombol', type: 'button', onclick: selesai }, tutup), aksi),
  );
  d.addEventListener('close', () => setTimeout(() => d.remove(), 320));
  // `kunci`: isi yang hanya tampil sekali tidak boleh hilang karena salah ketuk.
  d.addEventListener('cancel', (e) => { if (kunci) e.preventDefault(); });
  d.addEventListener('click', (e) => { if (e.target === d && !kunci) selesai(); });
  document.body.append(d);
  d.showModal();
  if (!d.querySelector('input, select, textarea')) d.querySelector('.dialog-judul').focus();
  return d;
}

/** Tanya dulu, jalankan, lalu tutup. Galatnya muncul di dalam dialog. */
export function pastikan({ judul, isi, teks, sibuk, jenis = 'bahaya', jalankan }) {
  const pesan = el('p', { class: 'pesan buruk', role: 'alert' });
  const d = bukaDialog({
    judul,
    isi: [isi, pesan],
    aksi: [tombol(teks, async () => {
      pesan.textContent = '';
      try {
        await jalankan(d);
        d.close();
      } catch (err) { pesan.textContent = err.message; }
    }, { jenis, sibuk })],
  });
  return d;
}

let nomorIsian = 0;
export function isian(label, kendali, ket) {
  const id = `isian${++nomorIsian}`;
  kendali.id = id;
  if (ket) kendali.setAttribute('aria-describedby', `${id}k`);
  return el('div', { class: 'isian' }, el('label', { for: id }, label), kendali, ket && el('p', { class: 'ket', id: `${id}k` }, ket));
}
export const pilihan = (daftar, nilai = '', sifat = {}) => el('select', sifat, daftar.map(([v, t]) => el('option', { value: v, selected: v === nilai }, t)));
export const pasangan = (daftar) => el('dl', { class: 'pasangan' }, daftar.filter(([, v]) => v != null && v !== '').map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v))));
export const lencana = (teks, jenis = '') => el('span', { class: `lencana ${jenis}` }, teks);
export const kosong = (judul, teks, aksi) => el('div', { class: 'kosong' }, el('strong', {}, judul), teks && el('p', {}, teks), aksi);

export function kartu(judul, ket, kendali, ...isi) {
  return el('section', { class: 'kartu' },
    el('div', { class: 'kartu-kepala' }, el('div', {}, el('h2', {}, judul), ket && el('p', { class: 'ket' }, ket)), kendali), isi);
}

export const angkaBaris = (daftar) => el('dl', { class: 'angka' }, daftar.map(([k, v, ket, jenis]) => el('div', {}, el('dt', {}, k), el('dd', { class: jenis }, v, ket && el('div', { class: 'ket' }, ket)))));

// ── Tabel ────────────────────────────────────────────────────────────────────

const PER_HALAMAN = 25;

/**
 * Tabel dengan pencarian, saringan, urutan dan halaman.
 * kolom: { judul, isi(b), urut?(b), kelas? }  saringan: { label, pilihan, cocok(b, nilai) }
 * `rapat`: tabel dua atau tiga kolom yang tetap berupa tabel di ponsel.
 */
export function tabel({ kolom, baris, cari, saringan = [], kosong: teksKosong, urut = null, rapat = false }) {
  const keadaan = { teks: '', nilai: saringan.map(() => ''), urut, turun: true, halaman: 0 };
  const badan = el('tbody');
  const kepala = kolom.map((k, i) => {
    const th = el('th', { scope: 'col', class: k.kelas });
    if (!k.urut) { th.append(k.judul ? k.judul : el('span', { class: 'sr' }, 'Aksi')); return th; }
    th.append(el('button', {
      type: 'button',
      onclick: () => {
        keadaan.turun = keadaan.urut === i ? !keadaan.turun : true;
        keadaan.urut = i;
        keadaan.halaman = 0;
        gambar();
      },
    }, k.judul));
    return th;
  });
  const t = el('div', { class: rapat ? 'bungkus rapat' : 'bungkus' }, el('table', {}, el('thead', {}, el('tr', {}, kepala)), badan));
  const kaki = el('div', { class: 'halaman' });
  const tanpa = el('div');

  function gambar() {
    let hasil = baris.filter((b) => (!keadaan.teks || cari(b).toLowerCase().includes(keadaan.teks))
      && saringan.every((s, i) => !keadaan.nilai[i] || s.cocok(b, keadaan.nilai[i])));
    if (keadaan.urut != null) {
      const { urut: ambilNilai } = kolom[keadaan.urut];
      const arah = keadaan.turun ? -1 : 1;
      hasil = hasil.toSorted((a, b) => {
        const [x, y] = [ambilNilai(a) ?? '', ambilNilai(b) ?? ''];
        return arah * (typeof x === 'string' || typeof y === 'string' ? String(x).localeCompare(String(y), 'id') : x - y);
      });
    }
    kepala.forEach((th, i) => (i === keadaan.urut ? th.setAttribute('aria-sort', keadaan.turun ? 'descending' : 'ascending') : th.removeAttribute('aria-sort')));
    const total = Math.max(1, Math.ceil(hasil.length / PER_HALAMAN));
    keadaan.halaman = Math.min(keadaan.halaman, total - 1);
    const mulai = keadaan.halaman * PER_HALAMAN;
    badan.replaceChildren(...hasil.slice(mulai, mulai + PER_HALAMAN).map((b) => el('tr', {}, kolom.map((k) => {
      const isi = k.isi(b);
      return el('td', { class: k.kelas, 'data-label': k.judul || null }, isi === '' || isi == null ? [] : isi);
    }))));
    t.hidden = hasil.length === 0;
    tanpa.replaceChildren(...(hasil.length ? [] : [baris.length ? kosong('Tidak ada yang cocok', 'Ubah kata pencarian atau saringannya.') : kosong(...teksKosong)]));
    kaki.hidden = hasil.length <= PER_HALAMAN;
    const pindah = (teks, arah, mati) => el('button', { class: 'tombol', type: 'button', disabled: mati, onclick: () => { keadaan.halaman += arah; gambar(); t.closest('.kartu')?.scrollIntoView({ block: 'nearest' }); } }, teks);
    kaki.replaceChildren(el('span', {}, `${angka(mulai + 1)} sampai ${angka(Math.min(mulai + PER_HALAMAN, hasil.length))} dari ${angka(hasil.length)}`),
      el('div', {}, pindah('Sebelumnya', -1, keadaan.halaman === 0), pindah('Berikutnya', 1, keadaan.halaman === total - 1)));
  }

  const alat = baris.length ? el('div', { class: 'saringan' },
    cari && el('input', { class: 'cari', type: 'search', placeholder: 'Cari', 'aria-label': 'Cari di tabel ini', oninput: (e) => { keadaan.teks = e.target.value.trim().toLowerCase(); keadaan.halaman = 0; gambar(); } }),
    saringan.map((s, i) => pilihan([['', s.label], ...s.pilihan], '', { 'aria-label': s.label, onchange: (e) => { keadaan.nilai[i] = e.target.value; keadaan.halaman = 0; gambar(); } }))) : null;
  gambar();
  return [alat, t, tanpa, kaki].filter(Boolean);
}

// ── Grafik ───────────────────────────────────────────────────────────────────

const NS = 'http://www.w3.org/2000/svg';
const svg = (nama, sifat = {}, ...anak) => {
  const n = document.createElementNS(NS, nama);
  for (const [k, v] of Object.entries(sifat)) n.setAttribute(k, v);
  n.append(...anak);
  return n;
};
const hariPendek = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Puncak sumbu yang bulat: 1, 2 atau 5 dikali pangkat sepuluh. */
function puncak(maks) {
  if (maks <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(maks));
  return [1, 2, 4, 5, 10].map((k) => k * p).find((v) => v >= maks);
}

/** Grafik kolom per hari. Bisa dibaca dengan tetikus, panah kiri kanan, atau tabelnya. */
export function grafikHari(data, satuan) {
  const wadah = el('div', { class: 'grafik-wadah' });
  const gelembung = el('div', { class: 'gelembung', hidden: true }, el('strong'), el('span'));
  const total = data.reduce((n, d) => n + d.nilai, 0);
  const g = svg('svg', { class: 'grafik', role: 'img', tabindex: '0', 'aria-label': `${angka(total)} ${satuan} dalam ${data.length} hari. Rinciannya ada di tabel di bawah grafik.` });
  let kini = -1;
  let pusat = [];

  function pilih(i) {
    kini = i;
    g.querySelectorAll('g[data-i]').forEach((n) => n.classList.toggle('is-kini', Number(n.dataset.i) === i));
    gelembung.hidden = i < 0;
    if (i < 0) return;
    gelembung.firstChild.textContent = `${angka(data[i].nilai)} ${satuan}`;
    gelembung.lastChild.textContent = hariPendek(data[i].tanggal);
    const { x, y } = pusat[i];
    const x0 = Math.min(Math.max(0, x - gelembung.offsetWidth / 2), g.clientWidth - gelembung.offsetWidth);
    gelembung.style.translate = `${x0}px ${Math.max(0, y - gelembung.offsetHeight - 8)}px`;
  }

  function gambar() {
    const L = g.clientWidth;
    if (!L) return;
    const [T, kiri, bawah, atas] = [220, 40, 26, 12];
    const maks = puncak(Math.max(0, ...data.map((d) => d.nilai)));
    const y = (v) => atas + (T - atas - bawah) * (1 - v / maks);
    const pita = (L - kiri) / data.length;
    const lebar = Math.max(1, Math.min(24, pita - 2));
    const garis = [0, .5, 1].flatMap((f) => {
      const v = maks * f;
      const t = svg('text', { x: kiri - 8, y: y(v) + 5, 'text-anchor': 'end' });
      t.textContent = angka(v);
      return [svg('line', { x1: kiri, x2: L, y1: y(v), y2: y(v) }), t];
    });
    pusat = [];
    const kolom = data.map((d, i) => {
      const x = kiri + pita * i + (pita - lebar) / 2;
      const [a, b, r] = [y(d.nilai), y(0), Math.min(4, lebar / 2, y(0) - y(d.nilai))];
      pusat.push({ x: x + lebar / 2, y: a });
      const isi = d.nilai ? [svg('path', { class: 'kolom', d: `M${x} ${b}V${a + r}q0-${r} ${r}-${r}h${lebar - 2 * r}q${r} 0 ${r} ${r}V${b}z` })] : [];
      const n = svg('g', { 'data-i': i }, svg('rect', { class: 'kena', x: kiri + pita * i, y: 0, width: pita, height: T - bawah }), ...isi);
      n.style.setProperty('--i', String(i));
      n.addEventListener('pointerenter', () => pilih(i));
      return n;
    });
    const tanda = [0, Math.floor((data.length - 1) / 2), data.length - 1].map((i, urut) => {
      const t = svg('text', { x: urut === 0 ? kiri : urut === 2 ? L : pusat[i].x, y: T - 4, 'text-anchor': ['start', 'middle', 'end'][urut] });
      t.textContent = hariPendek(data[i].tanggal);
      return t;
    });
    g.replaceChildren(...garis, ...kolom, ...tanda);
  }
  g.addEventListener('pointerleave', () => pilih(-1));
  g.addEventListener('blur', () => pilih(-1));
  g.addEventListener('keydown', (e) => {
    const arah = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!arah) return;
    e.preventDefault();
    pilih(Math.min(Math.max(kini < 0 ? (arah > 0 ? 0 : data.length - 1) : kini + arah, 0), data.length - 1));
  });
  let lebarLama = 0;
  new ResizeObserver(() => { if (g.clientWidth !== lebarLama) { lebarLama = g.clientWidth; gambar(); } }).observe(g);

  wadah.append(g, gelembung);
  return [wadah, el('details', { class: 'tabel-grafik' }, el('summary', {}, 'Lihat sebagai tabel'),
    el('div', { class: 'bungkus rapat', tabindex: '0', role: 'region', 'aria-label': `Tabel ${satuan} per hari` },
      el('table', {}, el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Tanggal'), el('th', { scope: 'col', class: 'angka-kolom' }, satuan))),
        el('tbody', {}, data.toReversed().map((d) => el('tr', {}, el('td', {}, hariPendek(d.tanggal)), el('td', { class: 'angka-kolom' }, angka(d.nilai))))))))];
}
