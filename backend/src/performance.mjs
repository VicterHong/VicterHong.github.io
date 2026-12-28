/**
 * Performance — ukuran berkas dan kecepatan situs.
 *
 * Ukuran berkas hanya dilaporkan, tidak dibatasi (keputusan pemilik, 25 Des 2026:
 * kualitas halaman lebih penting daripada angkanya). Yang dinilai adalah kecepatan
 * yang dirasakan pengunjung, dengan ambang Core Web Vitals dari Google.
 *
 * Dua bagian:
 *   1. Ukuran berkas  — per halaman dan seluruh situs, untuk laporan.
 *   2. Field metrics  — Core Web Vitals dari pengunjung nyata (via /api/vitals).
 */

import { statSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { gzipSync } from 'node:zlib';
import { getDb } from './db.mjs';

/** Ambang "Good" Core Web Vitals menurut Google, untuk persentil 75. */
const AMBANG = { lcp: 2500, inp: 200, cls: 0.1, ttfb: 800 };

const EXCLUDE = new Set(['.mp4', '.webm', '.jpg', '.jpeg', '.png', '.gif', '.avif', '.webp']);

/**
 * Direktori yang BUKAN bagian situs — kode server, tooling, dokumentasi.
 * Tanpa pengecualian ini, audit menghitung `backend/src/routes.mjs` (54 KB)
 * sebagai "aset situs" dan laporan jadi menyesatkan.
 */
const EXCLUDE_DIRS = new Set([
  'node_modules', '.git', '.wrangler', 'backend', 'scripts', 'docs', 'design',
  'assets-original', 'domains', 'workers',
]);

/**
 * Ukuran aset statis. Video dan gambar dikecualikan karena tidak menahan tampilan.
 *
 * CSS dan JS dihitung per halaman: hanya berkas yang benar-benar dirujuk halaman itu,
 * karena pengunjung mengunduh satu halaman, bukan seluruh repo.
 */
export function auditAssets(rootDir) {
  const files = [];
  let totalBytes = 0, jsBytes = 0, cssBytes = 0, htmlBytes = 0;

  function walk(dir, depth = 0) {
    if (depth > 8) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || EXCLUDE_DIRS.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) { walk(full, depth + 1); continue; }

      const ext = extname(entry.name).toLowerCase();
      if (EXCLUDE.has(ext)) continue;

      // ── Lewati CSS yang punya kembaran .min.css ──────────────────────────
      //
      // build-css.mjs menulis auth.min.css DAN menyalin auth.css. HTML hanya
      // memuat yang .min. Menghitung keduanya berarti mengukur isi disk,
      // bukan yang diunduh pengunjung (terukur: 1166 KB vs 816 KB nyata).
      //
      // Kalau .min.css TIDAK ada, .css aslinya tetap dihitung — jadi tidak
      // ada berkas yang lolos dari audit.
      if (ext === '.css' && !entry.name.endsWith('.min.css')) {
        const kembaran = join(dir, entry.name.replace(/\.css$/, '.min.css'));
        if (existsSync(kembaran)) continue;
      }

      let size = 0;
      try { size = statSync(full).size; } catch { continue; }

      const rel = full.slice(rootDir.length + 1);
      files.push({ path: rel, bytes: size, ext });
      totalBytes += size;
      if (ext === '.js' || ext === '.mjs') jsBytes += size;
      else if (ext === '.css') cssBytes += size;
      else if (ext === '.html') htmlBytes += size;
    }
  }

  walk(rootDir);

  // ── Ukuran nyata per halaman ────────────────────────────────────────────────
  //
  // ── KENAPA DIDAFTAR OTOMATIS ────────────────────────────────────────────────
  // Daftar hardcoded berarti halaman baru TIDAK PERNAH diperiksa sampai ada
  // yang ingat menambahkannya. Itu sudah terjadi: pricing.html dibuat, dan
  // audit tetap melaporkan angka lama — seolah halaman itu tidak ada.
  //
  // Dengan deteksi otomatis, setiap halaman baru langsung masuk audit.
  //
  // Yang dikecualikan: 404.html (halaman error, tidak pernah jadi tujuan),
  // dan halaman di dalam folder berkode (/s/<kode>/) karena itu halaman
  // akses sementara, bukan bagian tetap situs. Folder blog ikut diperiksa.
  const PAGES = files
    .filter((f) => f.ext === '.html')
    .map((f) => f.path)
    .filter((p) => (!p.includes('/') || p.startsWith('blog/')) && p !== '404.html')
    .sort();

  const sizeByPath = new Map(files.map((f) => [f.path, f.bytes]));
  const perPage = [];
  const direct = new Set();

  for (const page of PAGES) {
    let html = '';
    try { html = readFileSync(join(rootDir, page), 'utf8'); } catch { continue; }

    // Kumpulkan rujukan berkas lokal: <link href> dan <script src>.
    // Yang absolut (CDN) dilewati — tidak dihitung sebagai aset situs.
    const refs = new Set();
    for (const m of html.matchAll(/(?:href|src)=["']([^"'?#]+\.(?:css|js|mjs))(?:[?#][^"']*)?["']/g)) {
      const url = m[1];
      if (/^https?:/.test(url)) continue;
      // Normalisasi: buang awalan "/" dan "./" supaya cocok dengan path repo.
      refs.add(url.replace(/^\.?\//, ''));
    }

    let pageCss = 0, pageJs = 0, pageHtml = sizeByPath.get(page) ?? 0;
    for (const ref of refs) {
      direct.add(ref);
      const size = sizeByPath.get(ref) ?? 0;
      if (ref.endsWith('.css')) pageCss += size;
      else pageJs += size;
    }

    perPage.push({
      page,
      html: pageHtml,
      css: pageCss,
      js: pageJs,
      total: pageHtml + pageCss + pageJs,
      refs: refs.size,
    });
  }

  // Halaman terberat: pengalaman terburuk satu kunjungan.
  const heaviestPage = perPage.reduce(
    (max, p) => (p.total > (max?.total ?? 0) ? p : max),
    null,
  );

  const entry = 'studio/assets/start.js';
  const start = direct.has(entry) && sizeByPath.has(entry) ? readFileSync(join(rootDir, entry), 'utf8') : '';
  const chunk = start.match(/\bimport\(\s*["'`]\.\/(Experience-[\w-]+\.js)["'`]\s*\)/)?.[1];
  const path = 'studio/assets/' + chunk;
  const studio = chunk && !direct.has(path) ? sizeByPath.get(path) ?? 0 : 0;
  const studioGzip = studio ? gzipSync(readFileSync(join(rootDir, path))).length : 0;
  const critical = totalBytes - studio;

  // Berkas terbesar — untuk tahu apa yang harus dioptimalkan lebih dulu.
  const heaviest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 10);

  return {
    counts: { files: files.length },
    // bytes.* = total repo (berguna untuk memantau pertumbuhan repo),
    // perPage.* = yang benar-benar dimuat pengunjung .
    bytes: { total: totalBytes, critical, studio, studioGzip, js: jsBytes, css: cssBytes, html: htmlBytes },
    // Daftar berkas yang IKUT dihitung — dipakai pemindaian rahasia di
    // preflight. Dikembalikan supaya pemanggil tidak perlu menelusuri
    // direktori sendiri dengan aturan yang bisa berbeda.
    files,
    perPage,
    heaviestPage,
    heaviest,
  };
}

// ── FIELD METRICS (Core Web Vitals dari pengunjung nyata) ────────────────────

const METRIC_NAMES = new Set(['lcp', 'inp', 'cls', 'ttfb', 'fcp']);

/** Catat satu metrik dari browser. */
export function recordVital({ name, value, rating, path, country, userAgent, connection }) {
  const metric = String(name ?? '').toLowerCase();
  if (!METRIC_NAMES.has(metric)) return false;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return false;

  getDb().prepare(
    `INSERT INTO web_vitals (name, value, rating, path, country, user_agent, connection, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    metric,
    num,
    String(rating ?? '').slice(0, 20),
    String(path ?? '/').slice(0, 300),
    String(country ?? '').slice(0, 8),
    String(userAgent ?? '').slice(0, 300),
    String(connection ?? '').slice(0, 40),
    Date.now(),
  );
  return true;
}

/**
 * Ringkasan metrik: p75 (persentil yang dipakai Google), p50, jumlah sampel,
 * dan apakah lolos ambangnya. Persentil dihitung di SQL supaya tidak memuat
 * seluruh baris ke memori.
 */
export function vitalsSummary({ days = 7 } = {}) {
  const since = Date.now() - Math.min(Number(days) || 7, 90) * 86400000;
  const db = getDb();
  const out = {};

  for (const name of METRIC_NAMES) {
    const row = db.prepare(
      `SELECT
         COUNT(*) AS n,
         MIN(value) AS min,
         MAX(value) AS max,
         AVG(value) AS avg
       FROM web_vitals WHERE name = ? AND created_at >= ?`
    ).get(name, since);

    if (!row || !row.n) { out[name] = { samples: 0 }; continue; }

    const p50 = percentile(db, name, since, 0.50);
    const p75 = percentile(db, name, since, 0.75);
    const p95 = percentile(db, name, since, 0.95);

    const ambang = AMBANG[name] ?? null;
    out[name] = {
      samples: row.n,
      min: round(row.min), max: round(row.max), avg: round(row.avg),
      p50, p75, p95,
      ambang,
      pass: ambang == null ? null : p75 <= ambang,
    };
  }

  return { window_days: days, metrics: out };
}

/** Ambil nilai pada persentil tertentu — pakai LIMIT/OFFSET, bukan muat semua. */
function percentile(db, name, since, p) {
  const { n } = db.prepare(
    'SELECT COUNT(*) AS n FROM web_vitals WHERE name = ? AND created_at >= ?'
  ).get(name, since);
  if (!n) return null;
  const offset = Math.min(Math.floor(n * p), n - 1);
  const row = db.prepare(
    'SELECT value FROM web_vitals WHERE name = ? AND created_at >= ? ORDER BY value ASC LIMIT 1 OFFSET ?'
  ).get(name, since, offset);
  return row ? round(row.value) : null;
}

function round(v) {
  if (v == null) return null;
  return Math.round(Number(v) * 1000) / 1000;
}
