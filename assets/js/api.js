/**
 * Klien API layanan token.
 *
 * Semua panggilan memakai alamat situs sendiri. functions/[[path]].js
 * meneruskannya ke Worker, dan Worker ke backend, jadi halaman tidak perlu tahu
 * alamat tunnel dan cookie sesinya tetap milik situs ini.
 *
 * Alurnya:
 *   1. POST /api/token/session memeriksa token dan memasang cookie sesi proyek.
 *      Jawaban `perlu_2fa` berarti sesi baru dibuat setelah langkah 2.
 *   2. POST /api/token/2fa memeriksa kode authenticator.
 *   3. GET /api/project/:slug/locked mengambil isi terkunci.
 *   4. GET /api/project/:slug/unduhan memberi daftar PDF terkunci dan sandinya. Hanya
 *      untuk sesi yang dibuka dengan token, bukan dengan akun.
 *   5. POST /api/token/logout menutup sesi proyek. Akun pengunjung tidak ikut keluar.
 */

import { consentGiven } from './cookies.js';

/** Panggil endpoint API. Mengembalikan { ok, status, data }. */
async function call(path, body) {
  try {
    const res = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body && JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
    let data = {};
    try { data = await res.json(); } catch { /* jawaban tanpa body */ }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: {} };
  }
}

/** Tukar token dengan sesi. `extra` membawa jawaban Turnstile. */
export const createSession = (token, project, extra = {}) =>
  call('/api/token/session', { token, project, ...extra });

/** Langkah kedua untuk token yang pemiliknya memakai verifikasi dua langkah. */
export const verifySecondStep = (token, project, code, extra = {}) =>
  call('/api/token/2fa', { token, project, code, ...extra });

export const destroySession = () => call('/api/token/logout', { lingkup: 'proyek' });

export const fetchLockedContent = project => call(`/api/project/${encodeURIComponent(project)}/locked`);

export const fetchDownloads = project => call(`/api/project/${encodeURIComponent(project)}/unduhan`);

/** Mengambil satu PDF. Mengembalikan { ok, blob } atau { ok: false, status, data }. */
export async function fetchPdf(project, jenis) {
  try {
    const res = await fetch(`/api/project/${encodeURIComponent(project)}/unduhan/${jenis}`, { cache: 'no-store', signal: AbortSignal.timeout(90_000) });
    if (res.ok) return { ok: true, blob: await res.blob() };
    return { ok: false, status: res.status, data: await res.json().catch(() => ({})) };
  } catch {
    return { ok: false, status: 0, data: {} };
  }
}

export const requestAccess = payload => call('/api/contact/sales', payload);

/** Catat peristiwa setelah izin analitik diberikan. Tidak menahan halaman. */
export function trackEvent(eventType, project) {
  if (consentGiven('analytics')) call('/api/analytics/track', { event_type: eventType, project });
}
