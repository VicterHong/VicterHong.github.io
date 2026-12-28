import { initControls, setControlLabel } from './controls.js';
import { initPreview } from './studio-brand.js';
import { initInvoice } from './invoice.js';
import { quote, orderDestination } from './billing.js';
import { canAnimate } from './editions.js';

const byId = id => document.getElementById(id);
const rows = [...document.querySelectorAll('[data-tier]')];
const rates = new Map();
const currency = new Intl.NumberFormat('id-ID');
const price = value => 'Rp' + currency.format(value);
const prefill = initInvoice(rates);
const status = byId('priceStatus');
const retry = byId('reloadPricing');
const sleeves = document.querySelector('.album-stack');
let currentTier = 'standar';
let period = 'tahunan';
let activeTier;
let renewable = false;

// Add the two actual charges beside the purchase action. All switches share
// the same selection, including the one at the top of the catalogue.
const switcher = document.querySelector('.term-row .term-switch');
for (const total of document.querySelectorAll('[data-total]')) {
  const row = total.closest('[data-tier]');
  const comparison = switcher.cloneNode(true);
  comparison.classList.add('term-prices');
  comparison.setAttribute('aria-label', 'Periode tagihan ' + row.querySelector('.edition-name').textContent);
  for (const button of comparison.querySelectorAll('button')) button.append(' ', document.createElement('strong'));
  total.id = 'total-' + row.dataset.tier;
  row.querySelector('[data-checkout]').setAttribute('aria-describedby', total.id);
  comparison.hidden = true;
  total.before(comparison);
}
const toggle = [...document.querySelectorAll('[data-period]')];
initControls();
initPreview();

async function request(path, body, timeout = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch('/api/' + path, {
      credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
      headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) },
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
    });
    const result = await response.json();
    if (!response.ok || !result?.ok) {
      const message = [result?.message, result?.saran].filter(Boolean).join(' ');
      throw Object.assign(new Error(message || 'Permintaan belum berhasil. Silakan coba kembali.'), { code: result?.error || 'api' });
    }
    return result;
  } catch (error) {
    if (typeof error.code === 'string') throw error;
    throw new Error('Layanan belum bisa dihubungi. Periksa koneksi Anda dan coba lagi.');
  } finally {
    clearTimeout(timer);
  }
}

function select(row) {
  for (const other of rows) if (other !== row) other.open = false;
  const tier = row.dataset.tier;
  currentTier = tier;
  prefill(tier, period);
  const sleeve = sleeves.querySelector('[data-cover="' + tier + '"]');
  sleeves.append(sleeve);
  for (const img of sleeves.children) img.getAnimations().forEach(anim => anim.cancel());
  if (!canAnimate()) return;
  sleeve.animate([
    { transform: 'translate(-24%, 8%) rotate(-18deg) rotateY(50deg)', opacity: .25 },
    { transform: 'translate(2%, -2%) rotate(0deg) rotateY(-6deg)', opacity: 1, offset: .64 },
    { transform: 'rotate(-4deg)' },
  ], { duration: 700, easing: 'cubic-bezier(.19,.75,.26,1)' });
  sleeves.firstElementChild.animate([
    { translate: '0' }, { translate: '12% 1%' }, { translate: '0' },
  ], { duration: 720, easing: 'ease-in-out' });
}

function renderPrices() {
  for (const button of toggle) button.setAttribute('aria-pressed', button.dataset.period === period);
  for (const row of rows) {
    const tier = row.dataset.tier;
    const button = row.querySelector('[data-checkout]');
    if (!button) continue;
    const plan = rates.get(tier);
    const annual = quote(plan, 'tahunan');
    const monthly = quote(plan, 'bulanan');
    const amount = period === 'tahunan' ? annual : monthly;
    const comparison = row.querySelector('.term-prices');
    comparison.hidden = !monthly && !annual;
    for (const choice of comparison.querySelectorAll('button')) {
      const charge = choice.dataset.period === 'tahunan' ? annual : monthly;
      choice.disabled = !charge;
      choice.querySelector('strong').textContent = charge ? price(charge.total) : 'Tidak tersedia';
      choice.setAttribute('aria-label', choice.textContent);
    }
    const current = tier === activeTier && !renewable;
    button.disabled = current || !amount;
    button.classList.toggle('tombol--aktif', current);
    setControlLabel(button, current ? 'Sedang digunakan' : (tier === activeTier ? 'Perpanjang ' : 'Pilih ') + row.querySelector('.edition-name').textContent);
    const saved = annual && monthly ? 12 * monthly.total - annual.total : 0;
    const tag = row.querySelector('[data-price]');
    const usual = plan?.harga?.sebelum;
    const was = amount && usual?.[period];
    tag.textContent = amount ? price(amount.monthly) + ' per\u00a0bulan' : 'Belum tersedia';
    if (was) {
      const before = document.createElement('s');
      const label = document.createElement('span');
      label.textContent = 'Harga normal ';
      before.append(label, price(was));
      tag.prepend(before, ' ');
    }
    if (amount && period === 'tahunan') {
      const note = document.createElement('small');
      note.textContent = price(annual.total) + ' di muka';
      tag.append(note);
    }
    const yearText = annual ? 'Bayar ' + price(annual.total) + ' di muka untuk 12 bulan. Setara '
      + price(annual.monthly) + ' per bulan.' + (usual?.tahunan ? ' Harga normalnya ' + price(12 * usual.tahunan) + '.' : saved > 0 ? ' Hemat ' + price(saved) + ' setahun.' : '') : '';
    const monthText = monthly ? 'Bayar ' + price(monthly.total) + ' untuk satu bulan akses.'
      + (usual?.bulanan ? ' Harga normalnya ' + price(usual.bulanan) + '.' : saved > 0 ? ' Jika dibayar bulanan, total 12 bulan ' + price(12 * monthly.total) + '.' : '') : '';
    const total = row.querySelector('[data-total]');
    total.dataset.alternative = period === 'tahunan' ? monthText : yearText;
    total.querySelector('span').textContent = period === 'tahunan' ? yearText : monthText;
    const quota = plan?.fitur?.find(f => f.termasuk && /token akses per bulan/i.test(f.teks));
    row.querySelector('[data-quota]').textContent = quota?.teks || 'Token akses bulanan';
  }
  byId('promoNote').hidden = ![...rates.values()].some(plan => plan.harga?.sebelum);
  prefill(currentTier, period);
}

function setAccount(ctx) {
  activeTier = ctx.masuk ? ctx.paket : null;
  // Perpanjangan dibuka dua minggu sebelum akses berakhir. Masanya disambung.
  renewable = Number(ctx.paket_berakhir_pada) > 0 && ctx.paket_berakhir_pada - Date.now() < 14 * 86_400_000;
  const free = rows[0].querySelector('.ink-fill');
  free.href = ctx.masuk ? '/klien' : '/sign-up?lanjut=%2Fklien';
  setControlLabel(free, ctx.masuk ? 'Buka Proyek saya' : 'Buat akun gratis');
  if (activeTier === 'enterprise') setControlLabel(byId('studioMinta'), 'Buka Studio');
  if (rates.size) renderPrices();
}

for (const row of rows) {
  row.addEventListener('toggle', () => {
    if (!row.open) return;
    select(row);
    const { top, bottom } = row.getBoundingClientRect();
    const inset = document.querySelector('.portfolio-header').getBoundingClientRect().height;
    if (top < inset || bottom > innerHeight - 12) {
      row.scrollIntoView({ block: 'start', behavior: canAnimate() && top >= inset ? 'smooth' : 'instant' });
    }
  });
  row.querySelector('[data-checkout]')?.addEventListener('click', () => start(row));
}
for (const button of toggle) button.addEventListener('click', () => {
  if (period === button.dataset.period) return;
  period = button.dataset.period;
  renderPrices();
  if (retry.hidden) status.textContent = button.closest('[data-tier]')?.querySelector('[data-total]').textContent
    || (period === 'tahunan' ? 'Harga untuk 12 bulan.' : 'Harga untuk satu bulan.');
  if (canAnimate()) for (const tag of document.querySelectorAll('[data-price]')) {
    tag.animate([{ opacity: .1, translate: '0 8px' }, { opacity: 1, translate: '0' }], { duration: 340 });
  }
});

async function loadPrices() {
  retry.hidden = true;
  status.textContent = '';
  try {
    const data = await request('pricing');
    for (const plan of data.paket) rates.set(plan.id, plan);
    const url = new URL(location.href);
    const tier = url.searchParams.get('paket');
    const term = url.searchParams.get('periode');
    const returnPlan = quote(rates.get(tier), term);
    if (returnPlan) period = term;
    renderPrices();
    if (['standar', 'profesional'].some(id => !quote(rates.get(id), 'tahunan') || !quote(rates.get(id), 'bulanan'))) {
      throw new Error('Harga belum lengkap');
    }
    if (tier) {
      url.searchParams.delete('paket');
      url.searchParams.delete('periode');
      history.replaceState(history.state, '', url);
    }
    if (returnPlan) {
      const row = rows.find(item => item.dataset.tier === tier);
      row.open = true;
      start(row);
    }
  } catch {
    renderPrices();
    status.textContent = 'Sebagian harga belum bisa dimuat. ';
    retry.hidden = false;
  }
}

const dialog = byId('dialogBayar');
const code = byId('bayarKode');
const alert = byId('bayarGalat');
const progress = byId('bayarStatus');
const next = byId('bayarLanjut');
const verify = byId('bayarVerifikasi');
const login = byId('bayarKeMasuk');
const recheck = byId('bayarUlang');
const invoiceLink = byId('bayarInvoice');
let order;

function step(name) {
  for (const section of ['Masuk', '2fa', 'Siap']) byId('bayarBlok' + section).hidden = name !== section;
  verify.hidden = name !== '2fa';
  next.hidden = name !== 'Siap';
  login.hidden = name !== 'Masuk';
  recheck.hidden = name !== 'Ulang';
  code.value = '';
  if (name === '2fa') code.focus();
  if (name === 'Masuk') login.focus();
  if (name === 'Ulang') recheck.focus();
  if (name === 'Siap') next.focus();
}

function showError(message) {
  alert.textContent = message;
  alert.hidden = false;
}

function current(selection) {
  return order === selection && dialog.open;
}

async function run(label, action) {
  const selection = order;
  if (!selection || selection.busy) return;
  selection.busy = true;
  progress.textContent = label;
  alert.hidden = true;
  next.disabled = verify.disabled = true;
  try {
    await action(selection);
  } catch (error) {
    if (!current(selection)) return;
    if (error.code === 'belum_masuk') step('Masuk');
    else if (error.code === 'perlu_2fa') step('2fa');
    else if (next.hidden && verify.hidden) step('Ulang');
    if (!verify.hidden) {
      code.value = '';
      code.focus();
    }
    showError(error.message);
  } finally {
    if (current(selection)) {
      progress.textContent = '';
      next.disabled = verify.disabled = false;
      selection.busy = false;
      if (!next.hidden) next.focus();
    }
  }
}

function account(ctx) {
  setAccount(ctx);
  if (!ctx.masuk) return step('Masuk');
  if (activeTier === order.tier && !renewable) {
    step(null);
    invoiceLink.hidden = true;
    showError('Paket ini sudah aktif di akun Anda. Perpanjangan dibuka 14 hari sebelum masanya berakhir.');
    return;
  }
  byId('bayarAkun').textContent = ctx.email;
  step(ctx.perlu_verifikasi ? '2fa' : 'Siap');
}

function start(row) {
  const tier = row.dataset.tier;
  const selection = quote(rates.get(tier), period);
  if (!selection || (activeTier === tier && !renewable) || dialog.open) return;
  order = { ...selection, idempotency_key: crypto.randomUUID() };
  dialog.dataset.edition = tier;
  byId('dialogBayarJudul').textContent = row.querySelector('.edition-name').textContent;
  byId('bayarAkses').textContent = tier === 'standar' ? 'Laporan lengkap, catatan arsitektur dan README' : 'Kode sumber lengkap dan diskusi teknis';
  byId('bayarKuota').textContent = row.querySelector('[data-quota]').textContent;
  byId('bayarHarga').textContent = price(order.total);
  byId('bayarPeriode').textContent = period === 'tahunan' ? 'untuk 12 bulan' : 'untuk satu bulan';
  login.href = '/sign-in?lanjut=' + encodeURIComponent('/pricing?paket=' + tier + '&periode=' + period);
  invoiceLink.hidden = false;
  alert.hidden = true;
  step(null);
  dialog.showModal();
  dialog.scrollTop = 0;
  checkAccount();
}

async function refreshAccount(selection) {
  // A failed lookup after successful verification should retry the lookup, not the code.
  step(null);
  const ctx = await request('checkout/konteks');
  if (current(selection)) account(ctx);
}

function checkAccount() {
  run('Memeriksa akun Anda…', refreshAccount);
}

dialog.addEventListener('close', () => {
  if (dialog.open) return;
  order = null;
  code.value = '';
  byId('bayarAkun').textContent = '';
});
byId('bayarBatal').addEventListener('click', () => dialog.close());
recheck.addEventListener('click', checkAccount);
invoiceLink.addEventListener('click', event => {
  if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  prefill(order.tier, order.periode);
  dialog.close();
});
byId('bayarBlok2fa').addEventListener('submit', event => {
  event.preventDefault();
  if (verify.hidden) return;
  run('Memverifikasi kode…', async selection => {
    await request('checkout/2fa', { code: code.value });
    if (!current(selection)) return;
    progress.textContent = 'Kode diterima. Memeriksa akun Anda…';
    await refreshAccount(selection);
  });
});
next.addEventListener('click', () => {
  if (next.hidden) return;
  run('Menyiapkan pembayaran…', async selection => {
    const { tier, periode, idempotency_key } = selection;
    const data = await request('checkout', { tier, periode, idempotency_key }, 30000);
    if (!current(selection)) return;
    const destination = orderDestination(data, selection, location.hostname === 'localhost');
    if (!destination) {
      step(null);
      showError('Rincian pesanan tidak sesuai. Muat ulang halaman dan periksa pesanan sebelum melanjutkan.');
      return;
    }
    try { sessionStorage.setItem('pesanan_terakhir', data.pembayaran_id); } catch { /* storage optional */ }
    next.hidden = true;
    location.assign(destination);
  });
});

retry.addEventListener('click', loadPrices);
loadPrices();
request('checkout/konteks').then(ctx => { if (!order) setAccount(ctx); }).catch(() => {
  // The dialog always rechecks the account before an order can be created.
});
