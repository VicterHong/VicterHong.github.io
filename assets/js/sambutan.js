/**
 * Dialog sambutan setelah paket aktif. Isinya berbeda di setiap paket, dan
 * server mencatat kapan ditutup, jadi tampil sekali di semua perangkat.
 */
const ISI = {
  standar: {
    judul: 'Laporan semua proyek terbuka',
    teks: 'Tracklist Plan sudah aktif. Buka satu proyek untuk membaca catatan arsitektur, README dan daftar berkasnya.',
    aksi: [['Lihat proyek', '/klien'], ['Buat token pertama', '/keamanan#panelToken']],
  },
  profesional: {
    judul: 'Silakan baca kodenya',
    teks: 'Master Plan sudah aktif. Buka laporan satu proyek, ikuti alurnya sampai ke baris kode, lalu tanyakan bagian yang ingin Anda dalami.',
    aksi: [['Baca kodenya', '/klien'], ['Tanya soal teknis', 'mailto:vivastic.id@gmail.com?subject=Diskusi%20teknis%20Master%20Plan']],
  },
  enterprise: {
    judul: 'Studio Anda siap dipakai',
    teks: 'Studio Plan sudah aktif. Demo web 3D dan kontak WhatsApp saya terbuka mulai sekarang.',
  },
};

export async function salin(teks) {
  try { await navigator.clipboard.writeText(teks); return true; } catch { return false; }
}

function buat(tag, sifat = {}, ...anak) {
  const n = Object.assign(document.createElement(tag), sifat);
  n.append(...anak);
  return n;
}

const tautan = (teks, href, utama) => {
  const a = buat('a', { className: utama ? 'ink-fill' : 'ink-link', href, textContent: teks });
  if (/^https:\/\/wa\.me\//.test(href)) Object.assign(a, { target: '_blank', rel: 'noopener noreferrer' });
  return a;
};

function dialog({ id, paket, nama, sampai, manfaat, studio }) {
  const isi = ISI[paket];
  const aksi = isi.aksi ?? [
    ...(studio?.whatsapp ? [['Chat saya di WhatsApp', studio.whatsapp]] : []),
    ['Buka demo 3D', studio?.demo.tautan ?? '/home#aura'],
    ...(location.pathname.startsWith('/studio-plan') ? [] : [['Atur merek dan repositori', '/studio-plan']]),
  ];
  const tutup = buat('button', { type: 'button', className: 'ink-link', textContent: 'Tutup' });
  const d = buat('dialog', { className: 'sambutan' },
    buat('div', { className: 'sambutan-gambar', ariaHidden: 'true' }, ...(paket === 'enterprise'
      ? [buat('img', { src: '/assets/img/aura-x1.webp', alt: '', width: 1080, height: 1080 })]
      : [buat('span', { className: 'pocket-sleeve' })])),
    buat('div', { className: 'sambutan-isi record-actions' },
      buat('p', { className: 'paper-note', textContent: `${nama}${sampai ? ` sampai ${new Date(sampai).toLocaleDateString('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' })}` : ''}` }),
      buat('h2', { id: 'sambutanJudul', tabIndex: -1, textContent: isi.judul }),
      buat('p', { textContent: isi.teks }),
      buat('div', { className: 'sambutan-aksi' }, ...aksi.map(([teks, href], i) => tautan(teks, href, i === 0)), tutup),
      buat('ul', {}, ...manfaat.map((t) => buat('li', { textContent: t })))));
  d.dataset.edition = paket;
  d.setAttribute('aria-labelledby', 'sambutanJudul');

  let tercatat = false;
  const catat = () => {
    if (tercatat) return;
    tercatat = true;
    fetch('/api/klien/sambutan', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }).catch(() => {});
  };
  tutup.addEventListener('click', () => d.close());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); if (e.target.closest?.('a')) catat(); });
  d.addEventListener('close', () => { catat(); setTimeout(() => d.remove(), 400); });
  return d;
}

let sudah = false;
export async function sambut() {
  if (sudah) return;
  sudah = true;
  const res = await fetch('/api/klien/sambutan', { cache: 'no-store', credentials: 'same-origin' }).catch(() => null);
  const { sambutan } = await res?.json().catch(() => ({})) ?? {};
  if (!sambutan || !Object.hasOwn(ISI, sambutan.paket) || document.querySelector('dialog[open]')) return;
  const d = dialog(sambutan);
  document.querySelector('.session-page').append(d);
  d.showModal();
  d.querySelector('h2').focus({ preventScroll: true });
}
