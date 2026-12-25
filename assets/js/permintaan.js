/* Bagian yang sama di formulir Studio Plan dan jasa website: panggilan ke
   server, tombol yang tidak bisa ditekan dua kali, dan pemeriksaan Turnstile. */
import { setControlLabel } from './controls.js';

export async function minta(url, isi) {
  const res = await fetch(url, {
    credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(30_000),
    ...(isi && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(isi) }),
  }).catch(() => null);
  const data = await res?.json().catch(() => ({})) ?? {};
  return { ok: Boolean(res?.ok && data.ok), status: res?.status ?? 0, data, pesan: data.pesan || data.message || 'Layanan belum bisa dihubungi. Periksa koneksi Anda, lalu coba lagi.' };
}

/** Tombol yang sedang bekerja tidak bisa ditekan dua kali. */
export async function kerjakan(tombol, sibuk, jalankan) {
  if (tombol.getAttribute('aria-disabled') === 'true') return;
  const teks = tombol.getAttribute('aria-label') || tombol.textContent;
  tombol.setAttribute('aria-disabled', 'true');
  setControlLabel(tombol, sibuk);
  try { await jalankan(); } finally {
    tombol.removeAttribute('aria-disabled');
    setControlLabel(tombol, teks);
  }
}

/** Memasang Turnstile kalau server memakainya. Tanpa Turnstile, kodenya kosong. */
export function pasangTurnstile(wadah) {
  let widget = null;
  (async () => {
    const { data } = await minta('/api/config');
    if (!data.turnstile?.enabled) return;
    for (let i = 0; i < 60 && !window.turnstile?.render; i += 1) await new Promise((r) => { setTimeout(r, 250); });
    widget = window.turnstile?.render(wadah, {
      sitekey: data.turnstile.site_key, theme: 'light', language: 'id', action: 'lead_form', 'refresh-expired': 'auto',
    }) ?? null;
  })();
  return {
    kode: () => (widget === null ? '' : window.turnstile.getResponse(widget) ?? ''),
    ulang: () => { if (widget !== null) window.turnstile.reset(widget); },
  };
}

/** Menandai isian pertama yang salah. Mengembalikan pesannya, atau teks kosong. */
export function periksaIsian(aturan) {
  for (const [isian] of aturan) isian.removeAttribute('aria-invalid');
  const salah = aturan.find(([isian, benar]) => !benar(isian.value.trim()));
  if (!salah) return '';
  salah[0].setAttribute('aria-invalid', 'true');
  salah[0].focus();
  return salah[2];
}
