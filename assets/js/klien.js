import { initControls, setControlLabel } from './controls.js';
import { planName } from './billing.js';
import { editions } from './editions.js';
import { sambut } from './sambutan.js';

initControls();

const $ = selector => document.querySelector(selector);
const list = $('#klienDaftar');
const note = $('#klienStatus');
const retry = $('#klienUlang');
const projectsURL = '/api/klien/proyek';
const covers = new Map(editions.map(edition => [edition.id, edition]));
const readable = new Set(['terbuka', 'sudah-dibuka']);
let projects = [];
let view = 'list';
let index = 0;
let openSlug = null;
let busy = false;
let stale = false;
let restricted = false;
const details = new Map();

function make(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text != null) item.textContent = text;
  return item;
}

async function request(path, unlock = false) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(path, {
      cache: 'no-store', signal: controller.signal,
      ...(unlock ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' } : {}),
    });
    if (response.status === 401) {
      location.replace('/sign-in?lanjut=%2Fklien');
      throw Error();
    }
    if (!response.ok) throw Error();
    const body = await response.json();
    if (body.ok !== true) throw Error();
    return body;
  } finally {
    clearTimeout(timeout);
  }
}

function plan(account) {
  const status = account.pembatasan;
  restricted = status?.status === 'dibatasi';
  $('.library-limit').hidden = !restricted;
  if (restricted) {
    $('#limitReason').textContent = status.alasan || '';
    const until = new Date(status.berakhir_pada);
    $('#limitUntil').textContent = status.berakhir_pada && Number.isFinite(until.getTime())
      ? 'Berakhir pada ' + until.toLocaleString('id-ID', {dateStyle: 'long', timeStyle: 'long'}) + '.' : '';
    const ref = status.rujukan || '';
    $('#limitReview').href = 'mailto:vivastic.id@gmail.com?subject=' + encodeURIComponent('Peninjauan akun VIVASTIC ' + ref);
    $('#limitRef').textContent = ref ? 'Rujukan ' + ref : '';
  }
  const meter = account.berbayar ? account.kuota : account.metrik;
  const name = account.nama?.trim().split(/\s+/)[0];
  $('#klienHalo').textContent = name ? 'Halo, ' + name : 'Akun VIVASTIC';
  $('#klienPaketNama').textContent = planName(account.paket);
  $('#klienPaket').dataset.edition = account.paket;
  $('#klienPaket').hidden = false;
  $('#klienStudio').hidden = account.paket !== 'enterprise';
  let caption = 'Metrik semua proyek terbuka.';
  if (!account.berbayar) {
    caption = meter.sisa > 0
      ? 'Anda masih bisa membuka metrik ' + meter.sisa + ' proyek. Membaca ulang tidak mengurangi kuota.'
      : 'Kuota gratis habis. Metrik yang sudah dibuka tetap bisa dibaca.';
  } else if (meter.tanpaBatas) {
    caption += ' Token tanpa batas.';
  } else if (Number.isInteger(meter.sisa) && Number.isInteger(meter.total)) {
    caption += ' Sisa token bulan ini: ' + meter.sisa + ' dari ' + meter.total + '.';
  }
  if (restricted) caption = account.berbayar ? 'Metrik semua proyek terbuka.' : 'Kuota tersimpan selama pembatasan.';
  $('#klienPaketInfo').textContent = caption;
}

function artwork(position) {
  const box = make('div', 'library-art');
  box.setAttribute('aria-hidden', 'true');
  const sleeves = view === 'pack' ? Math.min(projects.length, 3) : 1;
  for (let offset = sleeves - 1; offset >= 0; offset--) {
    const {slug} = projects[(position + offset) % projects.length];
    const image = new Image(640, 640);
    image.alt = '';
    image.draggable = false;
    image.className = 'library-sleeve layer-' + offset;
    const size = view === 'list' || navigator.connection?.saveData ? 'thumb-' : 'sleeve-';
    image.src = covers.has(slug) ? '/assets/img/' + size + slug + '.webp' : '/assets/img/edition-gratis.webp';
    box.append(image);
  }
  return box;
}

function report(data) {
  const section = make('div', 'library-report');
  const scores = make('dl');
  for (const metric of data.metrik) {
    const row = make('div');
    row.append(make('dt', '', metric.label), make('dd', '', metric.value));
    scores.append(row);
  }
  if (scores.childElementCount) section.append(scores);
  for (const point of data.highlights || []) {
    section.append(make('h3', '', point.title), make('p', '', point.detail));
  }
  if (!section.childElementCount) section.append(make('p', '', 'Belum ada hasil uji untuk ditampilkan.'));
  return section;
}

function entry(project, position) {
  const item = make('li', 'library-item');
  item.dataset.slug = project.slug;
  const print = covers.get(project.slug);
  if (print) item.style.setProperty('--disc', print.color);
  const copy = make('div', 'library-copy');
  copy.append(make('h2', '', project.nama));
  const intro = (view !== 'list' && project.ringkas) || project.subtitle || print?.category || project.ringkas;
  if (intro) copy.append(make('p', 'paper-note', intro));
  const actions = make('div', 'library-action');
  const unlocked = readable.has(project.status);
  const unlock = project.status === 'terkunci-bisa-buka';
  const expanded = project.slug === openSlug && details.has(openSlug) && unlocked;
  const target = 'detail-' + project.slug;
  if (restricted && !unlocked) {
    actions.append(make('p', 'paper-note', 'Akses dibatasi'));
  } else if (unlocked || unlock) {
    const button = make('button', 'ink-fill');
    button.type = 'button';
    button.setAttribute('aria-expanded', String(expanded));
    button.setAttribute('aria-controls', target);
    const label = expanded ? 'Tutup metrik' : unlock ? 'Buka metrik' : 'Lihat metrik';
    setControlLabel(button, label);
    button.setAttribute('aria-label', label + ' ' + project.nama);
    if (busy || (stale && unlock)) button.setAttribute('aria-disabled', 'true');
    if (unlock) {
      const cost = make('p', 'paper-note', 'Memakai satu kuota');
      cost.id = 'cost-' + project.slug;
      button.setAttribute('aria-describedby', cost.id);
      actions.append(cost);
    }
    button.addEventListener('click', () => inspect(project));
    actions.append(button);
  } else {
    const link = make('a', 'ink-link', 'Lihat paket');
    link.href = '/pricing';
    actions.append(link);
  }
  const panel = expanded ? report(details.get(project.slug)) : make('div');
  panel.id = target;
  panel.hidden = !expanded;
  item.append(artwork(position), copy, actions, panel);
  return item;
}

function render() {
  const focused = document.activeElement.closest('.library-item')?.dataset.slug;
  list.dataset.tampilan = view;
  $('.library-index').hidden = projects.length === 0;
  $('#klienPack').hidden = view !== 'pack' || projects.length < 2;
  for (const button of document.querySelectorAll('#klienTab button')) {
    button.setAttribute('aria-pressed', String(button.dataset.tampilan === view));
  }
  const items = view === 'pack' && projects.length ? [entry(projects[index], index)] : projects.map(entry);
  list.replaceChildren(...items);
  if (focused) {
    items.find(n => n.dataset.slug === focused)?.querySelector('.library-action button, .library-action a')?.focus({ preventScroll: true });
  }
}

function pending(active) {
  busy = active;
  if (active) note.classList.remove('announce-only');
  list.setAttribute('aria-busy', String(active));
  for (const button of list.querySelectorAll('button')) {
    button.setAttribute('aria-disabled', String(active));
  }
  retry.setAttribute('aria-disabled', String(active));
}

function announce() {
  if (busy || stale) return;
  note.classList.toggle('announce-only', view === 'pack' && projects.length > 0);
  note.textContent = projects.length === 0 ? 'Belum ada proyek di akun Anda.'
    : view === 'pack' ? projects[index].nama : '';
}

async function updateCatalogue() {
  const [account, catalogue] = await Promise.all([request('/api/klien/ringkasan'), request(projectsURL)]);
  const next = catalogue.proyek;
  if (!planName(account.paket) || !(account.berbayar ? account.kuota : account.metrik)
    || !Array.isArray(next) || next.some(p => !p?.slug || !p.nama || !p.status)) throw Error();
  const previous = projects[index]?.slug;
  plan(account);
  projects = next;
  index = Math.max(0, projects.findIndex(p => p.slug === previous));
  for (const slug of details.keys()) {
    if (!projects.some(p => p.slug === slug && readable.has(p.status))) details.delete(slug);
  }
  if (!details.has(openSlug)) openSlug = null;
  stale = false;
  const focus = document.activeElement === retry;
  retry.hidden = true;
  if (focus) $('.library-intro h1').focus();
}

function failed(message) {
  stale = true;
  note.classList.remove('announce-only');
  note.textContent = message;
  retry.hidden = false;
}

async function reload() {
  if (busy) return;
  pending(true);
  note.textContent = 'Memuat proyek Anda…';
  try {
    await updateCatalogue();
    sambut();
  } catch {
    failed('Proyek dan kuota belum bisa diperbarui. Periksa koneksi, lalu coba lagi.');
  } finally {
    pending(false);
    render();
    announce();
  }
}

async function inspect(project) {
  const { slug, status } = project;
  const unlock = status === 'terkunci-bisa-buka';
  if (busy || (unlock ? stale || restricted : !readable.has(status))) return;
  index = projects.indexOf(project);
  if (openSlug === slug || details.has(slug)) {
    openSlug = openSlug === slug ? null : slug;
    render();
    announce();
    return;
  }
  pending(true);
  if (!stale) note.textContent = 'Memuat metrik ' + project.nama + '…';
  try {
    // Changing views and rereading an open project must never spend quota.
    const result = await request(projectsURL + '/' + encodeURIComponent(slug) + '/metrik', unlock);
    if (result.slug !== slug || !Array.isArray(result.metrik) ||
      (result.highlights && !Array.isArray(result.highlights))) throw Error();
    details.set(slug, result);
    openSlug = slug;
    if (unlock) {
      project.status = 'sudah-dibuka';
      await updateCatalogue();
    }
  } catch {
    if (unlock) {
      $('#klienPaketInfo').textContent = 'Sisa kuota belum terkonfirmasi.';
      failed('Periksa kembali status akses sebelum membuka proyek lain.');
    } else if (!stale) {
      note.textContent = 'Metrik belum bisa dimuat. Coba lagi dari judul proyek.';
    }
  } finally {
    pending(false);
    render();
    if (details.has(slug)) announce();
  }
}

$('#klienTab').addEventListener('click', event => {
  const target = event.target.closest('button[data-tampilan]');
  if (!target || target.dataset.tampilan === view) return;
  view = target.dataset.tampilan;
  render();
  announce();
});
$('#klienPack').addEventListener('click', event => {
  const target = event.target.closest('button[data-step]');
  if (!target || !projects.length) return;
  index = (index + Number(target.dataset.step) + projects.length) % projects.length;
  render();
  announce();
});
retry.addEventListener('click', reload);
window.addEventListener('pageshow', event => {
  if (event.persisted) location.reload();
});
reload();
