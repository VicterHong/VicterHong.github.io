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
const reportURL = slug => '/laporan?proyek=' + encodeURIComponent(slug);
const covers = new Map(editions.map(edition => [edition.id, edition]));
const readable = new Set(['terbuka', 'sudah-dibuka']);
let projects = [];
let view = 'list';
let index = 0;
let busy = false;
let stale = false;
let restricted = false;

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
  const terbuka = ['profesional', 'enterprise'].includes(account.paket) ? 'Laporan dan kode semua proyek yang sudah rilis terbuka.'
    : 'Laporan semua proyek terbuka, beserta README dan daftar berkasnya.';
  let caption = terbuka;
  if (!account.berbayar) {
    caption = meter.sisa > 0
      ? 'Anda masih bisa membuka laporan ' + meter.sisa + ' proyek. Membaca ulang tidak mengurangi kuota.'
      : 'Kuota gratis habis. Laporan yang sudah dibuka tetap bisa dibaca.';
  } else if (Number.isInteger(meter.sisa) && Number.isInteger(meter.total)) {
    caption += ' Sisa token bulan ini: ' + meter.sisa + ' dari ' + meter.total + '.';
  }
  if (restricted) caption = account.berbayar ? terbuka : 'Kuota tersimpan selama pembatasan.';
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
  if (restricted && !unlocked) {
    actions.append(make('p', 'paper-note', 'Akses dibatasi'));
  } else if (unlocked) {
    const link = make('a', 'ink-fill');
    link.href = reportURL(project.slug);
    setControlLabel(link, 'Buka laporan');
    link.setAttribute('aria-label', 'Buka laporan ' + project.nama);
    actions.append(link);
  } else if (unlock) {
    const button = make('button', 'ink-fill');
    button.type = 'button';
    setControlLabel(button, 'Buka laporan');
    button.setAttribute('aria-label', 'Buka laporan ' + project.nama);
    if (busy || stale) button.setAttribute('aria-disabled', 'true');
    const cost = make('p', 'paper-note', 'Memakai satu kuota');
    cost.id = 'cost-' + project.slug;
    button.setAttribute('aria-describedby', cost.id);
    button.addEventListener('click', () => unlockReport(project));
    actions.append(cost, button);
  } else {
    const link = make('a', 'ink-link', 'Lihat paket');
    link.href = '/pricing';
    actions.append(link);
  }
  item.append(artwork(position), copy, actions);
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

/** Kuota hanya terpakai di sini. Membuka laporan yang sudah terbuka memakai tautan biasa. */
async function unlockReport({ slug, nama }) {
  if (busy || stale || restricted) return;
  pending(true);
  note.textContent = 'Membuka laporan ' + nama + '…';
  try {
    await request(projectsURL + '/' + encodeURIComponent(slug) + '/metrik', true);
    location.assign(reportURL(slug));
  } catch {
    $('#klienPaketInfo').textContent = 'Sisa kuota belum terkonfirmasi.';
    failed('Periksa kembali status akses sebelum membuka proyek lain.');
    pending(false);
    render();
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
