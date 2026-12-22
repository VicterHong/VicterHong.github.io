import { pasangPanel, salin, sorot, tenang, tuju } from './panel.js';

const panduan = document.querySelector('.guide');
const isi = panduan.querySelector('.guide-copy');
const pencarian = panduan.querySelector('.guide-search');
const input = pencarian.querySelector('input');
const hapus = pencarian.querySelector('button');
const status = pencarian.querySelector('[role=status]');
const daftar = panduan.querySelector('.guide-index');
const rak = panduan.querySelector('.guide-rak');
const kosong = panduan.querySelector('.guide-empty');
const tautan = new Map([...daftar.querySelectorAll('a')].map(a => [a.hash.slice(1), a]));
const bagian = [...isi.querySelectorAll('section')].map(el => ({
  el, judul: el.querySelector('h2'),
  jawaban: [...el.querySelectorAll(':scope > div')].map(blok => ({
    blok, judul: blok.querySelector('h3'),
    teks: (el.querySelector('h2').textContent + ' ' + blok.textContent).toLowerCase().replace(/\s+/g, ' '),
  })),
}));
const judul = [...isi.querySelectorAll('h2[id], h3[id]')];

// ── Pencarian ──
function saring(nilai) {
  input.value = nilai;
  const kata = nilai.toLowerCase().trim().split(/\s+/).filter(Boolean);
  let jumlah = 0;
  for (const { el, jawaban } of bagian) {
    let ada = 0;
    for (const { blok, judul: j, teks } of jawaban) {
      const cocok = kata.every(k => teks.includes(k));
      blok.hidden = !cocok;
      tautan.get(j.id).parentElement.hidden = !cocok;
      ada += cocok;
    }
    el.hidden = !ada;
    el.querySelector('.pembuka')?.toggleAttribute('hidden', kata.length > 0);
    tautan.get(el.querySelector('h2').id).parentElement.hidden = !ada;
    jumlah += ada;
  }
  hapus.hidden = !nilai;
  kosong.hidden = jumlah > 0;
  status.textContent = kata.length ? jumlah + ' jawaban ditemukan' : '';
  sorot(isi, kata);
  jadwalkan();
}

function kunjungi(hash) {
  const tujuan = document.getElementById(decodeURIComponent(hash.slice(1)));
  if (!tujuan?.matches('.guide-copy :is(h2, h3)')) return;
  if (input.value) saring('');
  tujuan.tabIndex = -1;
  tuju(tujuan);
}

input.addEventListener('input', () => {
  saring(input.value);
  if (pencarian.getBoundingClientRect().top < 80) input.scrollIntoView({ block: 'start', behavior: 'instant' });
});
hapus.addEventListener('click', () => { saring(''); input.focus(); });
input.addEventListener('keydown', event => {
  if (event.key === 'Escape' && input.value) { event.preventDefault(); saring(''); }
  if (event.key === 'Enter') {
    event.preventDefault();
    const pertama = isi.querySelector('section:not([hidden]) > div:not([hidden]) h3');
    if (pertama) { tuju(pertama); pertama.querySelector('a').focus({ preventScroll: true }); }
  }
});
document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.target.closest('input, select, textarea, dialog')) return;
  event.preventDefault();
  input.focus();
});
kosong.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { saring(b.textContent); input.focus(); }));

// ── Panel dan tombol melayang ──
const { fab, panel } = pasangPanel({
  saatBuka(p) { p.querySelector('.panel-isi').append(daftar); },
});
panel.addEventListener('close', () => { rak.append(daftar); jadwalkan(); });
const label = fab.querySelector('.fab-label');
function namai(teks) {
  if (label.textContent === teks) return;
  label.textContent = teks;
  fab.setAttribute('aria-label', 'Buka daftar isi. Sedang dibaca: ' + teks);
  if (!tenang.matches) label.animate({ translate: ['0 14px', '0 0'], opacity: [0, 1] }, { duration: 360, easing: 'cubic-bezier(.22,1,.36,1)' });
}

// ── Posisi baca ──
let bingkai, aktif;
function ikuti() {
  bingkai = null;
  const tampak = judul.filter(j => !j.closest('[hidden]'));
  const kini = tampak.filter(j => j.getBoundingClientRect().top <= innerHeight * .3).at(-1) ?? tampak[0];
  const kotak = isi.getBoundingClientRect();
  const maju = Math.min(1, Math.max(0, (innerHeight * .5 - kotak.top) / kotak.height));
  fab.style.setProperty('--maju', maju.toFixed(4));
  fab.style.setProperty('--putar', Math.round(scrollY * .22) + 'deg');
  if (!kini || kini === aktif) return;
  aktif = kini;
  const induk = kini.closest('section').querySelector('h2');
  namai(induk.textContent);
  for (const [id, a] of tautan) {
    if (id === kini.id) a.setAttribute('aria-current', 'location');
    else a.removeAttribute('aria-current');
  }
  // Daftar isi menggulir sendiri supaya penandanya selalu terlihat.
  const a = tautan.get(kini.id);
  if (!panel.open && rak.scrollHeight > rak.clientHeight) {
    const y = a.offsetTop - rak.clientHeight * .42;
    rak.scrollTo({ top: y, behavior: tenang.matches ? 'instant' : 'smooth' });
  }
}
function jadwalkan() { bingkai ??= requestAnimationFrame(ikuti); }
addEventListener('scroll', jadwalkan, { passive: true });
addEventListener('resize', jadwalkan);
addEventListener('hashchange', () => kunjungi(location.hash));
panduan.addEventListener('click', event => {
  const a = event.target.closest('a[href^="#"]');
  if (!a || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (input.value) saring('');
  if (a.hash === location.hash) { event.preventDefault(); kunjungi(a.hash); }
});

// Satu tombol bagikan untuk jawaban yang sedang dipilih.
const bagikan = document.createElement('button');
bagikan.type = 'button';
bagikan.className = 'guide-share';
bagikan.textContent = 'Salin tautan';
bagikan.addEventListener('click', () => salin(bagikan, location.origin + location.pathname + '#' + bagikan.parentElement.querySelector('h3').id));
for (const j of isi.querySelectorAll('h3')) {
  const a = document.createElement('a');
  a.href = '#' + j.id;
  a.append(...j.childNodes);
  j.replaceChildren(a);
}
function pasangBagikan() {
  bagikan.remove();
  const j = document.getElementById(location.hash.slice(1));
  if (j?.matches('.guide-copy h3')) j.after(bagikan);
}
addEventListener('hashchange', pasangBagikan);

// ── Contoh kode ──
for (const [n, blok] of [...isi.querySelectorAll('[data-kode]')].entries()) {
  const pre = [...blok.querySelectorAll('pre')];
  for (const p of pre) {
    // Warna hanya untuk teks di dalam tanda petik, bagian yang biasanya diganti.
    const kode = p.firstElementChild;
    const potong = kode.textContent.split(/('[^'\n]*'|"[^"\n]*")/);
    kode.replaceChildren(...potong.map((t, i) => {
      if (i % 2 === 0) return t;
      const s = document.createElement('span');
      s.className = 'petik';
      s.textContent = t;
      return s;
    }));
  }
  const tombol = document.createElement('button');
  tombol.type = 'button';
  tombol.className = 'kode-salin';
  tombol.textContent = 'Salin';
  tombol.addEventListener('click', () => salin(tombol, pre.find(p => !p.hidden).textContent));
  if (pre.length === 1) { blok.append(tombol); continue; }
  const atas = document.createElement('div');
  atas.className = 'kode-atas';
  const tab = document.createElement('div');
  tab.setAttribute('role', 'tablist');
  tab.setAttribute('aria-label', 'Bahasa contoh');
  const pilih = i => {
    for (const [k, p] of pre.entries()) {
      p.hidden = k !== i;
      tab.children[k].setAttribute('aria-selected', String(k === i));
      tab.children[k].tabIndex = k === i ? 0 : -1;
    }
  };
  for (const [i, p] of pre.entries()) {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.id = 'tab-' + n + '-' + i;
    b.textContent = p.dataset.bahasa;
    p.id = 'kode-' + n + '-' + i;
    p.setAttribute('role', 'tabpanel');
    p.setAttribute('aria-labelledby', b.id);
    b.setAttribute('aria-controls', p.id);
    b.addEventListener('click', () => pilih(i));
    tab.append(b);
  }
  tab.addEventListener('keydown', event => {
    const arah = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!arah) return;
    const i = ([...tab.children].indexOf(document.activeElement) + arah + pre.length) % pre.length;
    pilih(i);
    tab.children[i].focus();
  });
  atas.append(tab, tombol);
  blok.prepend(atas);
  pilih(0);
}

// ── Tabel paket, dari sumber yang sama dengan halaman harga ──
const tabel = document.querySelector('#tabelPaket');
const badan = tabel.querySelector('tbody');
const kerangka = badan.innerHTML;
const catatan = tabel.nextElementSibling;
const catatanAwal = [...catatan.childNodes];
async function muatPaket() {
  tabel.setAttribute('aria-busy', 'true');
  try {
    const res = await fetch('/api/pricing', { signal: AbortSignal.timeout(12000) });
    const data = await res.json();
    if (!res.ok || !data.tabel?.length) throw Error('kosong');
    const baris = data.tabel.map((r, i) => {
      const tr = document.createElement('tr');
      tr.className = (r.bagian ? 'judul ' : '') + 'baru';
      tr.style.setProperty('--i', i);
      const sel = (teks, kelas) => {
        const td = document.createElement('td');
        td.textContent = teks;
        if (kelas) td.className = kelas;
        tr.append(td);
        return td;
      };
      if (r.bagian) sel(r.bagian).colSpan = 5;
      else {
        sel(r.fitur);
        for (const n of r.nilai) sel(n === true ? 'Termasuk' : n === false ? 'Tidak' : n, n === false && 'tidak');
      }
      return tr;
    });
    badan.className = '';
    badan.removeAttribute('aria-hidden');
    badan.replaceChildren(...baris);
    catatan.replaceChildren(...catatanAwal);
    const jawaban = bagian.flatMap(b => b.jawaban).find(j => j.blok.contains(tabel));
    jawaban.teks += ' ' + badan.textContent.toLowerCase();
  } catch {
    badan.className = 'tunggu diam';
    const lagi = document.createElement('button');
    lagi.type = 'button';
    lagi.textContent = 'Coba lagi';
    lagi.addEventListener('click', () => {
      badan.className = 'tunggu';
      badan.innerHTML = kerangka;
      muatPaket();
    });
    catatan.replaceChildren('Tabel belum bisa dimuat. ', lagi);
  }
  tabel.setAttribute('aria-busy', 'false');
}
// Dimuat saat browser senggang, jadi sudah terisi sebelum dibaca atau dicetak.
(window.requestIdleCallback ?? setTimeout)(muatPaket);

// ── Piringan pembuka ──
const dek = panduan.querySelector('.dek');
const lengan = dek.querySelector('.dek-lengan');
function putar() {
  if (tenang.matches || navigator.connection?.saveData) return;
  const piringan = dek.querySelector('.dek-piringan');
  // Lengan turun dulu, baru piringan mulai berputar.
  lengan.animate({ rotate: ['-86deg', '-86deg', '-56deg', '-52deg'], translate: ['0 -5px', '0 -5px', '0 -5px', '0 0'], easing: ['linear', 'cubic-bezier(.45,0,.2,1)', 'ease-out', 'linear'], offset: [0, .1, .78, 1] }, { duration: 1900 });
  let laju = 0, sasaran = 0, sudut = 0, y = scrollY, tadi = 0, bingkaiDek = 0;
  setTimeout(() => { sasaran = 1; }, 1250);
  function langkah(kini) {
    const dt = Math.min(50, kini - (tadi || kini));
    tadi = kini;
    const dorong = Math.max(-7, Math.min(7, (scrollY - y) * .16));
    y = scrollY;
    // Pelan-pelan mencapai 8,3 putaran per menit. Gulir ke atas memutarnya mundur.
    laju += (sasaran + dorong - laju) * (1 - Math.exp(-dt / 290));
    sudut = (sudut + laju * dt * .05) % 360;
    piringan.style.rotate = sudut.toFixed(2) + 'deg';
    // Jarum bergeser ke dalam seiring halaman digulir.
    lengan.style.setProperty('--lengan', (-52 + Math.min(1, y / 520) * 9 + Math.sin(kini / 900) * .35).toFixed(3) + 'deg');
    bingkaiDek = requestAnimationFrame(langkah);
  }
  new IntersectionObserver(([e]) => {
    cancelAnimationFrame(bingkaiDek);
    tadi = 0;
    if (e.isIntersecting) bingkaiDek = requestAnimationFrame(langkah);
  }).observe(dek);
}

saring(input.value);
pasangBagikan();
const mulai = () => { putar(); if (location.hash) kunjungi(location.hash); };
if (document.body.classList.contains('cf-gated')) document.addEventListener('cf-gate:lulus', mulai, { once: true });
else mulai();
