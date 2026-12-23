/**
 * Berkas dan kode satu proyek di halaman laporan. Server yang menentukan
 * berkas mana yang boleh dibuka. Alamatnya ikut berubah, jadi satu berkas atau
 * beberapa barisnya bisa ditandai dan dibuka lagi.
 */
const PEMBUKA = 'README.md';
const angka = (n) => n.toLocaleString('id-ID');
const KOMENTAR = { py: '#', yaml: '#', yml: '#', sh: '#', ps1: '#', txt: '#', toml: '#', sql: '--', js: '//', mjs: '//' };

export function buat(tag, sifat = {}, ...anak) {
  const node = Object.assign(document.createElement(tag), sifat);
  node.append(...anak.flat().filter(Boolean));
  return node;
}

/** "12-30" menjadi [12, 30]. Null kalau bentuknya lain. */
export function bacaRentang(teks) {
  const [, a, b = a] = /^(\d{1,6})(?:-(\d{1,6}))?$/.exec(teks ?? '') ?? [];
  return a ? [Math.min(a, b), Math.max(a, b)] : null;
}

/** Berkas di folder yang sama dikumpulkan. Isi folder utama tampil lebih dulu. */
export function perFolder(daftar) {
  const grup = new Map();
  for (const b of daftar) {
    const i = b.jalur.lastIndexOf('/');
    const folder = i < 0 ? '' : b.jalur.slice(0, i);
    if (!grup.has(folder)) grup.set(folder, []);
    grup.get(folder).push({ ...b, nama: b.jalur.slice(i + 1) });
  }
  return [...grup].sort(([a], [b]) => a.localeCompare(b));
}

export function pasangKode(wadah, { slug, nama, daftar, semua }) {
  const kabar = buat('p', { className: 'kode-kabar' });
  kabar.setAttribute('role', 'status');
  const judul = buat('h3', { tabIndex: -1 });
  const tanya = buat('a', { className: 'ink-link', textContent: 'Tanya bagian ini' });
  const isi = buat('code');
  const layar = buat('pre', { tabIndex: 0 }, isi);
  const pembaca = buat('div', { className: 'kode-pembaca', hidden: true },
    buat('div', { className: 'kode-atas' }, judul, semua && tanya), layar);
  const hasil = buat('div', { className: 'kode-hasil', hidden: true });
  const tombol = new Map();
  let terbuka = '';
  let urutan = 0;

  async function ambil(jalur) {
    const res = await fetch(`/api/klien/proyek/${slug}/${jalur}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) }).catch(() => null);
    if (res?.status === 401) location.reload();
    const data = await res?.json().catch(() => null);
    if (!data?.ok) throw Error(data?.pesan ?? 'Belum bisa dimuat. Periksa koneksi, lalu coba lagi.');
    return data;
  }

  function sorot(rentang) {
    for (const b of isi.querySelectorAll('.is-pilih')) b.classList.remove('is-pilih');
    const baris = rentang ? [...isi.children].slice(rentang[0] - 1, rentang[1]) : [];
    for (const b of baris) b.classList.add('is-pilih');
    const letak = `${terbuka}${baris.length ? ` baris ${rentang[0]}${rentang[1] > rentang[0] ? ` sampai ${rentang[1]}` : ''}` : ''}`;
    tanya.href = `mailto:vivastic.id@gmail.com?subject=${encodeURIComponent(`Pertanyaan kode ${nama}`)}&body=${encodeURIComponent(`Tentang ${letak}.\n\n`)}`;
    layar.scrollTop = baris[0] ? baris[0].offsetTop - 24 : 0;
    const url = new URL(location.href);
    url.searchParams.set('berkas', terbuka);
    if (baris.length) url.searchParams.set('baris', rentang.join('-')); else url.searchParams.delete('baris');
    history.replaceState(history.state, '', url);
  }

  async function buka(jalur, rentang = null, fokus = true) {
    const giliran = ++urutan;
    try {
      if (jalur !== terbuka) {
        kabar.textContent = `Membuka ${jalur}…`;
        const data = await ambil(`berkas?jalur=${encodeURIComponent(jalur)}`);
        if (giliran !== urutan) return;
        terbuka = jalur;
        judul.textContent = jalur;
        layar.setAttribute('aria-label', `Isi ${jalur}`);
        isi.classList.toggle('is-teks', jalur.endsWith('.md'));
        const tanda = KOMENTAR[jalur.split('.').pop()];
        isi.replaceChildren(...data.isi.split('\n').map((t) => buat('span', {
          className: tanda && t.trimStart().startsWith(tanda) ? 'baris is-komentar' : 'baris', textContent: t || '​',
        })));
        for (const [j, t] of tombol) t.toggleAttribute('aria-current', j === jalur);
      }
      kabar.textContent = '';
      pembaca.hidden = false;
      sorot(rentang);
      if (fokus) {
        pembaca.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
        judul.focus({ preventScroll: true });
      }
    } catch (galat) {
      if (giliran === urutan) kabar.textContent = galat.message;
    }
  }

  const barisBerkas = (b) => {
    const teks = [buat('strong', { textContent: b.nama }), b.ket && buat('span', { className: 'paper-note', textContent: b.ket })];
    if (!semua && b.jalur !== PEMBUKA) return buat('li', {}, buat('div', {}, teks));
    const t = buat('button', { type: 'button' }, teks);
    t.addEventListener('click', () => buka(b.jalur));
    tombol.set(b.jalur, t);
    return buat('li', {}, t);
  };
  const rak = buat('div', { className: 'kode-rak' }, perFolder(daftar).map(([folder, berkas]) => buat('details', { open: !folder || folder === 'scripts' || folder.startsWith('app') },
    buat('summary', {}, buat('strong', { textContent: folder || 'Folder utama' }), buat('span', { className: 'paper-note', textContent: `${berkas.length} berkas` })),
    buat('ul', {}, berkas.map(barisBerkas)))));

  if (semua) {
    const kolom = buat('input', { id: 'kodeCari', type: 'search', minLength: 2, maxLength: 80, required: true, autocomplete: 'off', spellcheck: false, placeholder: 'Nama fungsi atau kata' });
    const form = buat('form', { className: 'kode-cari' },
      buat('label', { htmlFor: 'kodeCari', textContent: 'Cari di semua berkas' }), kolom, buat('button', { className: 'ink-link', textContent: 'Cari' }));
    form.setAttribute('role', 'search');
    kolom.addEventListener('input', () => { if (!kolom.value) hasil.hidden = true; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      kabar.textContent = 'Mencari…';
      try {
        const data = await ambil(`cari?kata=${encodeURIComponent(kolom.value.trim())}`);
        kabar.textContent = !data.total ? `Tidak ada baris yang memuat “${kolom.value.trim()}”.`
          : data.total > data.hasil.length ? `${angka(data.total)} baris cocok. ${data.hasil.length} yang pertama ditampilkan.` : `${angka(data.total)} baris cocok.`;
        hasil.hidden = !data.total;
        hasil.replaceChildren(buat('ul', {}, data.hasil.map((h) => {
          const t = buat('button', { type: 'button' }, buat('span', { className: 'paper-note', textContent: `${h.jalur} baris ${h.baris}` }), buat('code', { textContent: h.teks }));
          t.addEventListener('click', () => buka(h.jalur, [h.baris, h.baris]));
          return buat('li', {}, t);
        })));
      } catch (galat) { kabar.textContent = galat.message; }
    });
    wadah.append(form);
  }
  wadah.append(kabar, hasil, buat('div', { className: 'kode-ruang' }, rak, pembaca));

  const minta = new URLSearchParams(location.search);
  const awal = minta.get('berkas');
  if (tombol.has(awal)) buka(awal, bacaRentang(minta.get('baris')));
  else if (tombol.has(PEMBUKA) && matchMedia('(min-width: 961px)').matches) buka(PEMBUKA, null, false);
  return buka;
}
