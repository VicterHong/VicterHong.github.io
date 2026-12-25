/**
 * Guntingan kertas di sekitar dialog "Langganan berhasil".
 *
 * Potongannya digunting dari sampul keempat paket: irisan piringan, pita alur,
 * label, dan sisa potongan. Sebagian terselip di balik kartu, sisanya
 * tertumpuk di dasar layar. Studio Plan menghamburkannya dari lipatan brosur
 * sampai jatuh ke tempat yang sama. Paket lain langsung menampilkan hasilnya.
 */
const SVG = 'http://www.w3.org/2000/svg';

/** [lebar, tinggi, garis gunting, pusat piringan x, y, jarinya, jari label]. Garisnya sengaja tidak rapi. */
const BENTUK = {
  iris: [100, 94, 'M7 87 45 5c16 5 29 15 38 29 8 12 12 25 13 41L58 79Z', 10, 90, 74, 27],
  paruh: [112, 66, 'M4 57C5 41 11 27 22 17 33 7 45 3 58 4c14 1 26 7 35 17 9 9 14 21 15 33L61 60Z', 57, 60, 47, 16],
  pita: [124, 40, 'M3 17C22 5 41 3 60 10c20 8 39 9 60-3l1 19c-22 12-43 12-64 4-18-7-34-6-51 6Z', 64, -96, 116, 0],
  sabit: [66, 104, 'M44 3C22 20 9 41 8 63c0 14 4 27 13 38l17-7C30 82 27 71 29 58c2-19 12-35 30-48Z', 114, 62, 96, 0],
  label: [60, 60, 'M31 3c9 0 16 4 21 10 5 7 6 14 4 23-2 8-7 14-14 18-8 4-16 4-24 0C9 50 4 43 3 34c-1-9 2-17 9-23 5-5 12-8 19-8Z', 30, 30, 0, 19],
  serpih: [58, 46, 'M5 13 41 3l13 27L17 43Z', 92, 74, 76, 0],
  sudut: [64, 58, 'M4 6 60 15 27 54Z', -24, 34, 58, 0],
};
/** Kertas dan tintanya, diambil dari keempat sampul. */
const KERTAS = {
  jingga: ['#f15a24', '#16150f', '#f9fafb'],
  biru: ['#a6bff0', '#161d34', '#f9fafb'],
  gading: ['#eef2f4', '#171a13', '#ef6637'],
  hijau: ['#1f5a44', '#efdbb1', '#ef6637'],
  hitam: ['#23271f', '#eef2f4', '#ef6637'],
};
/** Terselip di balik kartu: bentuk, kertas, lebar, letak dari kiri dan atas kartu (%), putaran. */
const SELIP = [
  ['paruh', 'biru', 128, 17, 0, -13],
  ['pita', 'gading', 96, 47, -1.5, 9],
  ['iris', 'jingga', 104, 82, 1, 24],
  ['sabit', 'hijau', 74, 101, 27, 16],
  ['serpih', 'gading', 46, 100, 47, -28],
  ['label', 'jingga', 50, -1, 36, 0],
  ['pita', 'hijau', 112, -2, 63, 68],
  ['iris', 'gading', 110, 4, 98, 188],
  ['sudut', 'biru', 58, 35, 101, 14],
  ['paruh', 'jingga', 120, 66, 99.5, 172],
  ['sabit', 'biru', 72, 97, 92, 128],
];
function lukis(tag, sifat, ...anak) {
  const n = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(sifat)) n.setAttribute(k, v);
  n.append(...anak);
  return n;
}

/** Setiap bentuk digambar sekali, lalu dipakai berulang dengan warna kertas yang berbeda. */
function pola() {
  return lukis('svg', { class: 'guntingan-pola', 'aria-hidden': 'true' }, lukis('defs', {}, ...Object.entries(BENTUK).flatMap(([nama, [, , tepi, x, y, jari, label]]) => {
    const alur = Array.from({ length: Math.max(0, Math.floor((jari - label) / 6)) }, (_, i) => lukis('circle', { cx: x, cy: y, r: jari - (i + 1) * 6, class: 'potong-alur' }));
    return [
      lukis('clipPath', { id: `gunting-${nama}` }, lukis('path', { d: tepi })),
      lukis('g', { id: `potong-${nama}` },
        lukis('path', { d: tepi, class: 'potong-bayang', transform: 'translate(1.5 3)' }),
        lukis('path', { d: tepi, class: 'potong-kertas' }),
        lukis('g', { 'clip-path': `url(#gunting-${nama})` },
          ...(jari ? [lukis('circle', { cx: x, cy: y, r: jari, class: 'potong-piring' }), ...alur] : []),
          ...(label ? [lukis('circle', { cx: x, cy: y, r: label, class: 'potong-label' }), lukis('circle', { cx: x, cy: y, r: 2.6, class: 'potong-lubang' })] : []))),
    ];
  })));
}

function potongan(bentuk, kertas, lebar, putar = 0) {
  const [w, h] = BENTUK[bentuk];
  const n = document.createElement('i');
  const [k, g, l] = KERTAS[kertas];
  n.style.cssText = `--k:${k};--g:${g};--l:${l};width:${lebar}px;height:${Math.round((lebar * h) / w)}px`;
  // Diputar di gambarnya, bukan di pembungkusnya: kalau tidak, arah lemparannya ikut berputar.
  const gambar = lukis('svg', { viewBox: `0 0 ${w} ${h}` }, lukis('use', { href: `#potong-${bentuk}` }));
  gambar.style.rotate = `${Math.round(putar)}deg`;
  n.append(gambar);
  return n;
}
function lapisan(kelas, ...isi) {
  const n = document.createElement('div');
  n.className = `guntingan ${kelas}`;
  n.setAttribute('aria-hidden', 'true');
  n.append(...isi);
  return n;
}
const taruh = (n, x, y) => { n.style.left = x; n.style.top = y; return n; };

/** Angka acak yang selalu sama, jadi hamburannya bisa diperiksa. */
function dadu(benih) {
  let n = benih;
  return (a = 0, b = 1) => { n = (n * 16807) % 2147483647; return a + (n / 2147483647) * (b - a); };
}

/** Pasang tumpukannya di balik `kartu`. Yang berwarna sama dengan kartunya ditukar supaya tidak menyatu. */
export function pasangGuntingan(d, kartu, paket) {
  const tukar = { standar: ['jingga', 'gading'], profesional: ['biru', 'jingga'] }[paket] ?? [];
  const warna = (k) => (k === tukar[0] ? tukar[1] : k);
  const lebar = Math.max(document.documentElement.clientWidth, 320);
  const luas = lebar > 860;
  // Layar lebar memakai potongan yang sedikit lebih besar, bukan hanya lebih banyak.
  const besar = luas ? 1.35 : 1;
  const selip = lapisan('is-selip', ...SELIP.map(([b, k, l, x, y, r]) => taruh(potongan(b, warna(k), Math.round(l * (paket === 'enterprise' ? besar : 1)), r), `${x}%`, `${y}%`)));

  // Tumpukan di dasar layar: menggunung di kedua sudut, menipis di tengah. Yang belakang lebih tinggi.
  const r = dadu(paket.length * 97);
  const ambil = (daftar, lalu) => { const n = daftar[Math.floor(r() * daftar.length)]; return n === lalu ? daftar[(daftar.indexOf(n) + 1) % daftar.length] : n; };
  const dasar = lapisan('is-dasar');
  let b; let k;
  for (const [baris, jarak, kecil, lebih] of [[1, 38, 44, 96], [0, 34, 64, 128]]) {
    for (let x = -30; x < lebar + 30; x += jarak * besar * r(0.6, 1.4)) {
      const tepi = Math.abs((2 * x) / lebar - 1);
      const gunung = (luas ? 92 : 46) * tepi ** 2.4;
      b = ambil(Object.keys(BENTUK), b);
      k = ambil(Object.keys(KERTAS), k);
      const l = Math.round((b === 'label' || b === 'serpih' || b === 'sudut' ? r(26, 50) : r(kecil, lebih)) * besar);
      const naik = baris * (gunung + 22) + r(0.1, 0.55) * l * 0.7 + (baris ? 0 : gunung * r(0, 0.6));
      dasar.append(taruh(potongan(b, k, l, Math.round(r(-180, 180))), `${Math.round(x - l / 2)}px`, `calc(100% - ${Math.round(naik)}px)`));
    }
  }
  d.prepend(pola(), dasar);
  kartu.prepend(selip);
}

/**
 * Jalur kertas: terlempar ke puncak, lalu turun sambil berayun dan berbalik,
 * makin tenang mendekati tempatnya. Semua angka relatif terhadap tempat akhir.
 */
function jalur([ax, ay], [px, py], [zx, zy], naik, { ayun, balik, putar, sumbu }) {
  const kunci = [];
  const N = 44;
  for (let i = 0; i <= N; i += 1) {
    const t = i / N;
    let x; let y;
    if (t < naik) {
      const e = 1 - (1 - t / naik) ** 3;
      x = ax + (px - ax) * e * 0.82;
      y = ay + (py - ay) * e;
    } else {
      const q = (t - naik) / (1 - naik);
      const awal = ax + (px - ax) * 0.82;
      x = awal + (zx - awal) * (q * (2 - q)) + Math.sin(q * Math.PI * 3.2) * ayun * (1 - q);
      y = py + (zy - py) * (q * 0.55 + q * q * 0.45);
    }
    const sisa = (1 - t) ** 1.25;
    kunci.push({
      offset: t,
      transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate3d(${sumbu},0,${(balik * sisa).toFixed(1)}deg) rotate(${(putar * sisa).toFixed(1)}deg) scale(${Math.min(1, 0.3 + (t / naik) * 0.7).toFixed(2)})`,
      ...(i === 0 && { opacity: 0 }), ...(i === 1 && { opacity: 1 }), ...(i === N && { opacity: 1 }),
    });
  }
  return kunci;
}

/**
 * Hamburkan dari lipatan brosur (`asal`, titik di layar) mulai `mulai` ms.
 * Mengembalikan semua animasinya supaya bisa dilompati sekaligus.
 */
export function hamburkan(d, asal, mulai) {
  const r = dadu(2029);
  const W = innerWidth;
  const H = innerHeight;
  const semua = [];
  const jalan = (n, kunci, durasi, tunda, easing = 'linear') => {
    const a = n.animate(kunci, { duration: durasi, delay: tunda, easing, fill: 'backwards' });
    semua.push(a);
    return a;
  };
  const gerak = () => ({ ayun: r(16, 46) * (r() > 0.5 ? 1 : -1), balik: r(420, 1100), putar: r(-260, 260), sumbu: `${r(0.3, 1).toFixed(2)},${r(-0.7, 0.7).toFixed(2)}` });

  // Yang terselip mencuat dari balik kartu.
  const kotak = d.querySelector('.guntingan.is-selip').getBoundingClientRect();
  for (const n of d.querySelectorAll('.is-selip > i')) {
    const dx = (asal[0] - kotak.left - (n.offsetLeft + n.offsetWidth / 2)) * 0.5;
    const dy = (asal[1] - kotak.top - (n.offsetTop + n.offsetHeight / 2)) * 0.5;
    jalan(n, [{ transform: `translate(${dx}px,${dy}px) rotate(${r(-70, 70).toFixed(0)}deg) scale(.5)`, opacity: 0 }, { opacity: 1, offset: 0.12 }, { transform: 'none', opacity: 1 }], 1100, mulai + 420 + r(0, 420), 'cubic-bezier(.2,1.2,.36,1)');
  }
  // Yang tertumpuk di dasar layar terlempar dulu, baru jatuh ke tempatnya.
  for (const n of d.querySelectorAll('.is-dasar > i')) {
    const x = n.offsetLeft;
    const y = n.offsetTop;
    const puncak = [(x - asal[0]) * r(0.35, 0.8) + asal[0] - x, r(-0.06, 0.3) * H - y];
    jalan(n, jalur([asal[0] - x, asal[1] - y], puncak, [0, 0], 0.17, gerak()), r(3300, 5200), mulai + r(0, 420));
  }
  // Serpihan yang hanya lewat: beberapa di depan kartu, sisanya turun pelan di belakangnya.
  const bentuk = Object.keys(BENTUK);
  const warna = ['jingga', 'gading', 'biru', 'hijau', 'gading', 'jingga'];
  const banyak = W > 860 ? [22, 20] : [13, 13];
  const lewat = (jumlah, buat) => Array.from({ length: jumlah }, (_, i) => {
    const n = taruh(potongan(bentuk[(i * 3) % bentuk.length], warna[i % warna.length], Math.round(r(16, 44)), r(0, 360)), '0px', '0px');
    n.className = 'is-lewat';
    return [n, buat];
  });
  const depan = lewat(banyak[0], (n) => {
    const x = asal[0] + r(-0.62, 0.62) * Math.min(W, 1000);
    return jalan(n, jalur(asal, [x, r(-0.1, 0.28) * H], [x + r(-60, 60), H + 80], 0.2, gerak()), r(2500, 3700), mulai + r(0, 260));
  });
  const belakang = lewat(banyak[1], (n) => {
    const x = r(0.02, 0.98) * W;
    return jalan(n, jalur([x, -90], [x, -70], [x + r(-90, 90), H + 90], 0.02, gerak()), r(6200, 8800), mulai + r(1300, 4600));
  });
  d.querySelector('.is-dasar').before(lapisan('is-belakang', ...belakang.map(([n]) => n)));
  d.append(lapisan('is-depan', ...depan.map(([n]) => n)));
  for (const [n, buat] of [...depan, ...belakang]) buat(n).finished.then(() => n.remove(), () => n.remove());
  return semua;
}
