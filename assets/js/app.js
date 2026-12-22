import { about, services, projects, sideProjects, stats } from './data/projects.js';
import { initCountUp } from './count-up.js';
import { initCollage } from './collage.js';
import { initVitals } from './vitals.js';
import { initExperiments } from './experiment.js';
import { initCookieConsent, consentGiven } from './cookies.js';
import { initCinematic } from './cinematic.js';
import { pasangMonogram } from './monogram.js';
import { createTechCard } from './tech-logos.js';
import { initScrollSpy } from './scroll-spy.js';
import { ambilManifest, susunGambar, pantauPerubahan, pasangGambar } from './media-loader.js';
import { icon } from './icons.js';
import { ambilAkses, bolehLihatAngka, bolehLihatDemo, ajakanUntuk } from './akses.js';
import { createProjectCover } from './uploaded-cover.js';

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else node.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child == null) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
};

// ── ANGKA RINGKAS ──────────────────────────────────────────────────────────────
// Dihitung dari data proyek, jadi tidak bisa "basi" saat proyek baru ditambahkan.
//
// ── ANGKA INI BENEFIT LOGIN, BUKAN PAJANGAN PUBLIK ──────────────────────────
function renderStats(akses) {
  const host = $('#heroStats');
  if (!host) return;
  const boleh = Boolean(akses?.masuk);
  if (!boleh) {
    host.hidden = true;
    return;
  }
  host.hidden = false;

  const s = stats();
  // Total tes dihitung server dari SEMUA proyek. Hitungan lokal hanya mencakup
  // proyek yang sudah dibuka, jadi akun Free melihat 0. Jangan pernah tampilkan 0.
  const tes = Number.isFinite(akses.totalTes) && akses.totalTes > 0 ? akses.totalTes : s.tests;
  const entries = [
    { label: 'proyek', value: String(s.projects) },
    { label: 'tes otomatis', value: tes > 0 ? tes.toLocaleString('id-ID') : '—' },
    { label: 'teknologi', value: String(s.stacks) },
  ];
  for (const entry of entries) {
    const angka = /^\d[\d.]*$/.test(entry.value);
    host.append(el('div', {},
      el('dt', { text: entry.label }),
      el('dd', angka ? { 'data-count': '', 'data-target': entry.value.replace(/\./g, ''), text: entry.value } : { text: entry.value }),
    ));
  }
}

// ── TENTANG ────────────────────────────────────────────────────────────────────
function renderAbout() {
  const host = $('#aboutBody');
  for (const paragraph of about.paragraphs) host.append(el('p', { text: paragraph }));
  const tools = ['python', 'fastapi', 'postgresql', 'docker', 'node', 'threejs', 'linux', 'cloudflare'];
  $('#aboutSkills').append(...tools.map(createTechCard));
}

function renderServices() {
  const host = $('#servicesGrid');
  const options = el('optgroup', { label: 'Penawaran jasa' });
  for (const service of services) {
    options.append(new Option(service.title, service.title));
    host.append(el('article', { class: 'service-row', 'data-cine-clip': '' },
      el('canvas', { class: 'service-plate', width: 320, height: 320, 'aria-hidden': 'true' }),
      el('h3', { text: service.title }),
      el('p', { text: service.body }),
      el('a', {
        class: 'service-quote',
        href: '#89fk39',
        'data-brief': service.title,
        'aria-label': 'Bahas ' + service.title,
      }, 'Bahas'),
    ));
  }
  $('#briefTujuan').options[0].after(options);
  initCollage(host);
}

function addUploadedProject(p) {
  const cover = createProjectCover(p);
  const card = el('article', { id: 'case-' + p.slug, class: 'case-panel project-entry' },
    cover ? el('figure', { class: 'project-art--cover' }, cover) : null,
    el('div', { class: 'project-copy' },
      el('p', { class: 'chapter', text: p.subtitle || 'Proyek lainnya' }),
      el('h3', { text: p.name }),
      el('p', { class: 'project-intro', text: p.summary }),
      el('div', { class: 'project-links' },
        el('a', { class: 'service-quote', href: '#89fk39', 'data-brief': p.slug, text: 'Bahas proyek ini' })),
    ),
  );
  $('#featuredProjects').append(card);
  return card;
}

const daftar = (items) => new Intl.ListFormat('id', { type: 'conjunction' }).format(items);

function renderProjects(akses) {
  for (const p of projects) {
    const card = document.getElementById('case-' + p.slug) ?? addUploadedProject(p);
    const inner = $('.project-copy', card);
    const study = $('details', inner);
    const lihatAngka = bolehLihatAngka(akses, p.slug);
    const links = $('.project-links', inner);
    if (p.stack?.length) (($('.case-story', inner)) ?? inner).append(el('p', { class: 'case-stack', text: 'Dibangun dengan ' + daftar(p.stack) + '.' }));

    if (lihatAngka && p.highlights.length) {
      const highlights = el('div', { class: 'project-highlights' });
      for (const item of p.highlights) {
        highlights.append(el('div', { class: 'highlight' },
          el('h4', { text: item.title }),
          el('p', { text: item.detail }),
        ));
      }
      (study ?? inner).append(highlights);
    }
    if (lihatAngka && p.metrics.length) {
      const metrics = el('dl', { class: 'project-metrics' });
      for (const metric of p.metrics) {
        metrics.append(el('div', {},
          el('dt', { text: metric.label }),
          el('dd', { text: metric.value }),
        ));
      }
      inner.insertBefore(metrics, links);
    }

    // Halaman proyek terbuka untuk semua orang. Isi bertoken tetap diminta di
    // sana, jadi kartu ini tidak perlu tautan masuk sendiri.
    if (p.gated && p.access_codes?.length) {
      links.append(el('a', { class: 'text-link', href: `/s/${p.access_codes[0]}/`, text: 'Lihat rincian proyek' }));
    }
  }
}

const ACCENT_WARNA = {
  amina: '#f5c542',   // kuning premium — proyek unggulan
  parts: '#7fb3d5',   // biru tenang — inventory/logistik
  wa: '#8fc98f',      // hijau tenang — bot percakapan
};

async function renderSpotlight(manifestPromise) {
  const host = $('#spotlightHost');
  if (!host) return;

  const semuaProyek = [...projects, ...sideProjects];
  const manifest = await manifestPromise;
  if (!manifest && !projects.some(project => project.cover)) return;
  const petaGambar = susunGambar(semuaProyek, manifest);
  const items = semuaProyek.map(p => ({
    title: p.name,
    label: p.featured ? 'Proyek unggulan' : 'Proyek',
    meta: p.subtitle || p.description || p.summary?.slice(0, 70) || '',
    accent: ACCENT_WARNA[p.accent] || '#ffdb72',
    image: petaGambar.get(p.name)?.url ?? p.cover,
    lqip: petaGambar.get(p.name)?.lqip ?? null,
  })).filter(item => item.image);
  if (items.length < 2) return;
  document.head.append(el('link', { rel: 'stylesheet', href: host.dataset.style }));
  const { createSpotlightCarousel } = await import('./spotlight.js');
  const carousel = createSpotlightCarousel(items);
  host.append(carousel);
  pantauPerubahan((manifestBaru) => {
    const petaBaru = susunGambar(semuaProyek, manifestBaru);

    // Setiap kartu dicocokkan lewat judul proyeknya (tersimpan di dataset).
    // Cocokkan lewat judul, bukan indeks: urutan kartu bisa berubah kalau
    // data proyek diedit, sedangkan judul tetap.
    for (const kartu of carousel.querySelectorAll('.spotlight-card')) {
      const judul = kartu.dataset.judul;
      if (!judul) continue;

      const gambar = petaBaru.get(judul);
      const media = kartu.querySelector('.spotlight-card-media');
      if (!media) continue;

      // Belum ada gambar baru untuk proyek ini → biarkan seperti sekarang.
      if (!gambar?.url) continue;

      // Sudah pakai gambar yang sama → tidak ada yang perlu dilakukan.
      // Pemeriksaan ini yang mencegah kedipan pada kartu yang tidak berubah.
      if (media.dataset.url === gambar.url && media.classList.contains('is-siap')) continue;

      // Ada gambar baru: lepas holding/gagal, pasang gambarnya.
      media.classList.remove('is-holding', 'is-gagal');
      let img = media.querySelector('img');
      if (!img) {
        // Holding state menghapus elemen img (tidak ada yang menunggu).
        // Sekarang gambarnya datang — buat ulang elemennya.
        img = document.createElement('img');
        img.alt = '';
        img.decoding = 'async';
        img.loading = 'eager';
        media.append(img);
      }
      pasangGambar(img, { url: gambar.url, lqip: gambar.lqip ?? null });
    }
  });

  return carousel;
}

function renderSideProjects() {
  const host = $('#sideProjects');
  for (const p of sideProjects) {
    // ── KENAPA CARD JADI <a> ATAU <div> BERGANTUNG `p.repo` ─────────────────
    // Sebagian proyek sampingan repo-nya privat (mis. EFMS Fintech). Kalau
    // card-nya tetap <a href> ke repo privat, pengunjung mengklik dan mendarat
    // di halaman 404 — pengalaman rusak yang tidak kelihatan dari kode, hanya
    // ketahuan saat tautannya benar-benar dibuka.
    //
    // Jadi: repo ada → card jadi tautan. Repo tidak ada → card jadi <div>
    // biasa, tanpa pointer dan tanpa cursor. Tidak ada tautan mati.
    const adaRepo = Boolean(p.repo);
    const card = adaRepo
      ? el('a', { class: 'side-project', href: p.repo, target: '_blank', rel: 'noopener' })
      : el('div', { class: 'side-project is-nolink' });

    card.append(el('h3', { text: p.name }));
    card.append(el('p', { text: p.description }));
    card.append(el('p', { class: 'side-stack', text: daftar(p.stack) }));
    host.append(card);
  }
}

function pasangGerbangAkses(akses) {
  const group = $('.project-access');
  const sudahMasuk = bolehLihatDemo(akses);
  let panelSudahDipasang = false;
  for (const elHost of group.querySelectorAll('#metrikHost, #diagramHost, #sandboxHost')) {
    elHost.closest('section').hidden = !sudahMasuk;
    if (sudahMasuk) {
      elHost.hidden = false;
      continue;
    }
    elHost.replaceChildren();
    elHost.hidden = true;
    if (!panelSudahDipasang) {
      group.append(buatPanelGerbang(ajakanUntuk(akses)));
      panelSudahDipasang = true;
    }
  }
}

function buatPanelGerbang(ajakan) {
  if (!ajakan) return el('div');

  const panel = el('div', { id: 'infoAkses', class: 'gerbang-akses', role: 'note' });
  panel.append(el('p', { class: 'gerbang-akses-judul', text: ajakan.judul }));
  panel.append(el('p', { class: 'gerbang-akses-teks gerbang-akses-ringkas', text: ajakan.teks }));

  // Satu tombol saja. Kalau `ajakan.aksi` null (mis. pengguna masih punya
  // jatah), panel tetap tampil sebagai keterangan tanpa tindakan — itu benar:
  // tidak ada yang perlu diklik untuk membuka proyek, cukup pilih kartunya.
  if (ajakan.aksi && ajakan.href) {
    const aksi = el('div', { class: 'gerbang-akses-aksi' });
    aksi.append(el('a', { class: 'btn btn-primary', href: ajakan.href, text: ajakan.aksi }));
    panel.append(aksi);
  }

  return panel;
}

function watchHeader() {
  const header = $('.site-header');
  const bar = $('#scrollProgress');
  let scrolled;
  const onScroll = () => {
    const next = window.scrollY > 24;
    if (next !== scrolled) {
      scrolled = next;
      header.classList.toggle('is-scrolled', scrolled);
    }
    // Progress bar: persentase halaman yang sudah digulir.
    if (bar) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0;
      bar.style.width = pct.toFixed(1) + '%';
    }
  };
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
}

// ── JALANKAN ───────────────────────────────────────────────────────────────────
// Tandai bahwa JS berhasil dimuat — CSS memakai ini untuk jaring pengaman:
// tanpa .js-ready, konten langsung terlihat (tidak menunggu animasi).
document.documentElement.classList.add('js-ready');

pasangMonogram();
document.querySelectorAll('[data-icon]').forEach((el) => {
  const svg = icon(el.dataset.icon, { size: Number(el.dataset.iconSize) || 16 });
  if (svg) {
    svg.classList.add(...el.classList);
    el.replaceWith(svg);
  }
});

renderAbout();
renderServices();
renderSideProjects();
$('#year').textContent = String(new Date().getFullYear());
watchHeader();
initCinematic();
// The banner changes the height of the record shelf. Access data can also
// arrive after a deep link has already scrolled past the projects.
function keepReadingPosition(update, restoring = false) {
  const work = $('.portfolio-work');
  const before = work?.getBoundingClientRect().bottom;
  const savedY = window.scrollY;
  update();
  if (before <= 0) {
    // History restores the offset for the completed page. Do not add the
    // height of the projects a second time when that offset is already set.
    const shift = restoring ? savedY - window.scrollY : work.getBoundingClientRect().bottom - before;
    if (Math.abs(shift) >= 1) window.scrollBy({ top: shift, behavior: 'instant' });
  }
}

initCookieConsent(keepReadingPosition);
const manifest = ambilManifest();
const akses = await ambilAkses();
for (const p of projects) {
  const detail = akses.detailProyek?.[p.slug];
  if (bolehLihatAngka(akses, p.slug) && detail) {
    p.metrics = Array.isArray(detail.metrics) ? detail.metrics : [];
    p.highlights = Array.isArray(detail.highlights) ? detail.highlights : [];
  }
}

const navigation = performance.getEntriesByType('navigation')[0];
keepReadingPosition(() => {
  renderStats(akses);
  renderProjects(akses);
  pasangGerbangAkses(akses);
}, navigation?.type === 'reload' || navigation?.type === 'back_forward');
renderSpotlight(manifest);
const accountStats = $('#heroStats');
if (accountStats && !accountStats.hidden) initCountUp(accountStats);

let analyticsStarted = false;
function startAnalytics() {
  if (analyticsStarted || !consentGiven('analytics')) return;
  analyticsStarted = true;
  initVitals();
  initExperiments();
}

startAnalytics();
window.addEventListener('consent:change', startAnalytics);

// Tandai section aktif di navigasi saat menggulir (audit desain P1-6).
// Pakai IntersectionObserver, BUKAN listener scroll — proyek ini punya satu
// scroll-manager, dan menambah listener baru melanggar arsitektur itu.
initScrollSpy();
