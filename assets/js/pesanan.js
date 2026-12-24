import { planName, snapURL, validReceipt } from './billing.js';
import { initControls, setControlLabel } from './controls.js';
import { sambut } from './sambutan.js';

initControls();

const el = id => document.getElementById(id);
const form = el('order-search');
const input = el('order-number');
const receipt = el('receipt');
const refresh = el('order-refresh');
const resume = el('order-pay');
const feedback = el('order-feedback');
const title = el('receipt-title');
const info = el('receipt-info');
const params = new URLSearchParams(location.search);
const validNumber = value => /^pay_[a-f0-9]{24}$/.test(value);
const messages = new Map([
  ['pending', ['Menunggu konfirmasi', 'Sudah membayar? Tunggu konfirmasi dari Midtrans sebelum melakukan pembayaran lagi.']],
  ['dibayar', ['Pembayaran diterima', 'Masuk dengan akun yang digunakan saat memesan untuk melihat akses proyek Anda.']],
  ['gagal', ['Pembayaran gagal', 'Jika saldo sudah terpotong, hubungi saya dengan nomor pesanan ini sebelum mencoba lagi.']],
  ['kedaluwarsa', ['Pesanan kedaluwarsa', 'Batas waktu pembayaran sudah lewat. Jika Anda sudah membayar, hubungi saya dengan nomor pesanan ini.']],
  ['dikembalikan', ['Dana dikembalikan', 'Waktu dana masuk mengikuti ketentuan metode pembayaran Anda. Simpan nomor pesanan ini untuk pengecekan.']],
]);
let current = '';
let active;
let timer;
let lastStatus;

function stop() {
  clearTimeout(timer);
  active?.abort();
  active = null;
}

function search(message = '', focus = false) {
  stop();
  current = '';
  lastStatus = null;
  title.textContent = 'Cek pesanan';
  info.textContent = 'Masukkan nomor pesanan dari halaman pembayaran atau tanda terima.';
  form.hidden = false;
  refresh.hidden = receipt.hidden = el('order-other').hidden = true;
  el('order-error').textContent = message;
  input.setAttribute('aria-invalid', String(Boolean(message)));
  feedback.textContent = '';
  el('wadahPesanan').setAttribute('aria-busy', 'false');
  if (focus) input.focus();
}

function show(data) {
  const changed = data.status !== lastStatus;
  const isPending = data.status === 'pending';
  const url = isPending && snapURL(data.url_pembayaran, location.hostname === 'localhost');
  const moveFocus = (document.activeElement === resume && !url) || (document.activeElement === refresh && !isPending);
  if (url) resume.href = url;
  else resume.removeAttribute('href');
  resume.hidden = !url;
  refresh.hidden = !isPending;
  el('order-open').hidden = data.status !== 'dibayar';
  if (data.tier === 'enterprise') {
    el('order-open').href = '/studio-plan';
    setControlLabel(el('order-open'), 'Buka Studio');
  }
  if (changed) {
    [title.textContent, info.textContent] = messages.get(data.status);
    lastStatus = data.status;
  }
  el('wadahPesanan').dataset.edition = data.tier;
  el('order-plan').textContent = planName(data.tier);
  el('order-period').textContent = data.periode === 'tahunan' ? 'Tagihan tahunan' : 'Tagihan bulanan';
  el('order-total').textContent = 'Rp ' + data.jumlah.toLocaleString('id-ID');
  el('order-id').textContent = data.id;
  const paid = data.status === 'dibayar' && data.dibayar_pada;
  const date = new Date(paid || data.dibuat_pada);
  el('receipt-date').hidden = !(date.getTime() > 0);
  el('order-date-label').textContent = paid ? 'Dibayar' : 'Dipesan';
  el('order-date').textContent = date.toLocaleDateString('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' });
  receipt.hidden = false;
  if (moveFocus) title.focus();
  if (!isPending) feedback.textContent = '';
  // Hanya tampil untuk pembelinya yang sedang masuk, sekali per langganan.
  if (data.status === 'dibayar') sambut();
}

// A pending receipt is useful immediately. Recheck in place while the webhook arrives.
async function check(remaining = 3) {
  if (active || !current) return;
  clearTimeout(timer);
  const request = new AbortController();
  active = request;
  const timeout = setTimeout(() => request.abort(), 8000);
  const loading = receipt.hidden;
  if (loading) {
    el('wadahPesanan').setAttribute('aria-busy', 'true');
    title.textContent = 'Memeriksa pesanan';
    info.textContent = 'Mengambil status pembayaran terbaru.';
    feedback.textContent = '';
  }
  refresh.setAttribute('aria-disabled', 'true');
  try {
    const res = await fetch('/api/pesanan/' + current, {
      signal: request.signal, cache: 'no-store', headers: { Accept: 'application/json' },
    });
    if (active !== request) return;
    if (res.status === 404 && loading) {
      input.value = current;
      return search('Pesanan tidak ditemukan. Periksa kembali nomornya.', true);
    }
    const body = await res.json();
    if (active !== request) return;
    const data = body?.pembayaran;
    if (!res.ok || body?.ok !== true || !validReceipt(data, current) || !messages.has(data.status)) throw Error();
    show(data);
    if (data.status === 'pending') {
      const message = remaining ? 'Status diperbarui otomatis.' : 'Masih menunggu konfirmasi. Periksa lagi nanti.';
      if (feedback.textContent !== message) feedback.textContent = message;
      if (remaining) timer = setTimeout(() => check(remaining - 1), 2500);
    }
  } catch {
    if (active !== request) return;
    resume.hidden = true;
    resume.removeAttribute('href');
    if (loading) {
      title.textContent = 'Status belum tersedia';
      info.textContent = 'Periksa lagi dalam beberapa saat. Jika Anda sudah membayar, simpan bukti pembayaran.';
    }
    feedback.textContent = loading ? 'Pesanan belum bisa diperiksa.' : 'Pembaruan terhenti. Rincian di atas adalah status terakhir.';
    refresh.hidden = false;
  } finally {
    clearTimeout(timeout);
    if (active === request) {
      active = null;
      refresh.removeAttribute('aria-disabled');
      el('wadahPesanan').setAttribute('aria-busy', 'false');
    }
  }
}

function lookup(id, focus = false) {
  if (!validNumber(id)) {
    search('Salin nomor pesanan lengkap yang diawali pay_.', focus);
    return;
  }
  current = id;
  form.hidden = true;
  el('order-other').hidden = false;
  check();
  if (focus) title.focus();
}

form.addEventListener('submit', event => {
  event.preventDefault();
  lookup(input.value.trim(), true);
});
el('order-other').addEventListener('click', () => {
  input.value = '';
  history.replaceState(null, '', location.pathname);
  try { sessionStorage.removeItem('pesanan_terakhir'); } catch { /* Storage is optional. */ }
  search('', true);
});
refresh.addEventListener('click', () => check());
window.addEventListener('pagehide', stop);
window.addEventListener('pageshow', event => { if (event.persisted && current) check(); });

let number = params.get('order_id') ?? params.get('orderId');
if (number === null) {
  try { number = sessionStorage.getItem('pesanan_terakhir'); } catch { /* No stored order. */ }
}
if (number === null) search();
else lookup(number.trim());
