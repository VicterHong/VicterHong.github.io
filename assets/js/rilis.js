/**
 * Status rilis proyek, dibaca langsung dari server. Diubah dari panel admin,
 * halaman Studio Plan, tanpa menerbitkan ulang situs.
 *
 * data-rilis="slug" tampil setelah proyeknya rilis, data-segera="slug" sebelum itu.
 */
import { editions } from './editions.js';

const SIMPANAN = 'vivastic-rilis';
const pemantau = new Set();
let segera = new Set(editions.filter((e) => e.belumRilis).map((e) => e.id));
try {
  const lama = JSON.parse(localStorage.getItem(SIMPANAN));
  if (Array.isArray(lama)) segera = new Set(lama);
} catch { /* pakai bawaan */ }

function gambar() {
  for (const el of document.querySelectorAll('[data-rilis], [data-segera]')) {
    el.hidden = el.dataset.rilis ? segera.has(el.dataset.rilis) : !segera.has(el.dataset.segera);
    if (el.tagName === 'OPTION') el.disabled = el.hidden;
  }
  pemantau.forEach((fn) => fn(segera));
}

/** Panggil `fn` sekarang dan setiap kali statusnya berubah, dengan slug yang belum rilis. */
export function pantauRilis(fn) {
  pemantau.add(fn);
  fn(segera);
}

async function periksa() {
  if (document.hidden) return;
  const res = await fetch('/api/proyek/status', { cache: 'no-store', signal: AbortSignal.timeout(10_000) }).catch(() => null);
  const data = res?.ok ? await res.json().catch(() => null) : null;
  if (!Array.isArray(data?.segera)) return;
  if (data.segera.length === segera.size && data.segera.every((slug) => segera.has(slug))) return;
  segera = new Set(data.segera);
  try { localStorage.setItem(SIMPANAN, JSON.stringify(data.segera)); } catch { /* pelengkap */ }
  gambar();
}

gambar();
periksa();
setInterval(periksa, 60_000);
document.addEventListener('visibilitychange', periksa);
