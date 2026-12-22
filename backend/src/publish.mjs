/**
 * Gerbang mutu dan catatan rilis untuk panel admin.
 *
 * Modul ini memeriksa berkas (preflight), memastikan alamat publik menjawab
 * (verify), dan mencatat rilis. Penerbitannya dilakukan scripts/deploy-aman.mjs.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { ENV_FILE } from './config.mjs';
import { getDb } from './db.mjs';
import { auditAssets } from './performance.mjs';

/**
 * Preflight: semua pemeriksaan SEBELUM deploy.
 * Mengembalikan { ok, checks[] } — setiap check punya status dan detail.
 *
 * `rootDir` default = root REPO (dua tingkat di atas berkas ini), bukan
 * cwd proses — karena service berjalan dengan cwd `backend/`, dan berkas
 * yang diperiksa (home.html, robots.txt, ...) ada di root repo.
 */
export function preflight(rootDir = defaultSiteRoot(), { budgets = true } = {}) {
  const checks = [];

  // 1. Berkas wajib ada.
  const required = ['home.html', 'index.html', '404.html', 'robots.txt', 'sitemap.xml'];
  for (const f of required) {
    const exists = existsSync(join(rootDir, f));
    checks.push({
      name: `file:${f}`,
      ok: exists,
      detail: exists ? 'ada' : 'HILANG — deploy akan menghasilkan 404',
    });
  }

  // 2. Anggaran performa.
  if (budgets) {
    try {
      const audit = auditAssets(rootDir);
      checks.push({
        name: 'performance-budget',
        ok: audit.ok,
        detail: audit.ok
          ? `kritis ${kb(audit.bytes.critical)} (anggaran ${kb(audit.budgets.totalBytes)}), 3D opsional ${kb(audit.bytes.studio)}`
          : audit.violations.map(v => `${v.rule}: ${kb(v.actual)} > ${kb(v.budget)}`).join('; '),
      });
    } catch (err) {
      checks.push({ name: 'performance-budget', ok: false, detail: `gagal audit: ${err.message}` });
    }
  }

  // 3. Tidak ada rahasia yang bocor ke berkas statis.
  const secretLeak = scanForSecrets(rootDir);
  checks.push({
    name: 'no-secret-leak',
    ok: secretLeak.length === 0,
    detail: secretLeak.length ? `menemukan pola rahasia di: ${secretLeak.join(', ')}` : 'bersih',
  });

  return { ok: checks.every(c => c.ok), checks };
}

/**
 * Nilai rahasia yang benar-benar dipakai layanan, dari service.env. Dipilih
 * menurut nama, jadi rahasia baru ikut diperiksa tanpa mengubah daftar.
 */
export function nilaiRahasia(berkas = ENV_FILE) {
  let isi = '';
  try { isi = readFileSync(berkas, 'utf8'); } catch { return []; }
  const publik = /SITE_KEY|CLIENT_(?:KEY|ID)|PUBLIC|PREFIX/;
  return [...isi.matchAll(/^([A-Z0-9_]+)=(.+)$/gm)]
    .filter(([, nama]) => /SECRET|TOKEN|KEY|PASS/.test(nama) && !publik.test(nama))
    .map(([, , nilai]) => nilai.trim().replace(/^["']|["']$/g, ''))
    .filter((nilai) => nilai.length >= 16 && !/^https?:/.test(nilai));
}

/**
 * Pindai berkas statis untuk RAHASIA yang tidak boleh ikut ter-deploy.
 *
 * Pendekatan dua lapis — supaya tidak ada false positive:
 *   1. Nilai rahasia SEBENARNYA (dibaca dari env service) dicari persis.
 *      Ini yang paling akurat: kalau secret key benar-benar bocor ke berkas
 *      statis, kita tahu pasti (bukan cocok-cocokan pola).
 *   2. Pola yang PASTI rahasia (private key, token GitHub, API key) —
 *      tanpa pola Turnstile, karena site key memang publik dan wajib ada
 *      di HTML (widget tidak bisa render tanpa itu).
 */
function scanForSecrets(rootDir, limit = 40) {
  // Lapis 1: nilai rahasia nyata.
  const literalSecrets = nilaiRahasia();

  // Lapis 2: pola yang tidak ambigu.
  const patterns = [
    /sk-[A-Za-z0-9]{20,}/,                              // OpenAI-style
    /ghp_[A-Za-z0-9]{20,}/,                              // GitHub PAT
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,                // private key
  ];

  const hits = [];
  const skip = new Set([
    'node_modules', '.git', '.wrangler', 'backend', 'scripts', 'docs',
    'design', 'assets-original', 'domains', 'workers',
  ]);

  function walk(dir, depth = 0) {
    if (depth > 8 || hits.length >= limit) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (hits.length >= limit) return;
      if (entry.name.startsWith('.') || skip.has(entry.name)) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) { walk(full, depth + 1); continue; }
      if (!/\.(html|js|mjs|css|json|txt|xml)$/i.test(entry.name)) continue;
      let text = '';
      try { text = readFileSync(full, 'utf8'); } catch { continue; }

      // Lapis 1: nilai rahasia nyata (exact match).
      let found = false;
      for (const secret of literalSecrets) {
        if (text.includes(secret)) {
          hits.push(`${full.slice(rootDir.length + 1)} (nilai rahasia nyata)`);
          found = true;
          break;
        }
      }
      if (found) continue;

      // Lapis 2: pola tidak ambigu.
      for (const p of patterns) {
        if (p.test(text)) { hits.push(full.slice(rootDir.length + 1)); break; }
      }
    }
  }

  try { walk(rootDir); } catch { /* abaikan */ }
  return hits;
}

/**
 * Verifikasi pasca-deploy: URL publik harus benar-benar menjawab.
 * Jangan pernah bilang "berhasil" tanpa bukti.
 */
export async function verify(url, { expectMarker = null, timeoutMs = 15000 } = {}) {
  const checks = [];
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, { signal: controller.signal, redirect: 'follow' });
    clearTimeout(timer);

    checks.push({ name: 'http-status', ok: res.ok, detail: String(res.status) });

    const body = await res.text();
    checks.push({ name: 'content-length', ok: body.length > 200, detail: `${body.length} bytes` });

    if (expectMarker) {
      const found = body.includes(expectMarker);
      checks.push({ name: `marker:${expectMarker}`, ok: found, detail: found ? 'ditemukan' : 'TIDAK ditemukan' });
    }
  } catch (err) {
    checks.push({ name: 'fetch', ok: false, detail: err.message });
  }
  return { ok: checks.every(c => c.ok), checks };
}

// ── RELEASE LOG ──────────────────────────────────────────────────────────────

export function recordRelease({ version, commit, deployedBy = 'admin', checks, ok }) {
  const db = getDb();
  const id = randomUUID();
  db.prepare(
    `INSERT INTO releases (id, version, commit_hash, deployed_by, ok, checks, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, String(version).slice(0, 60), String(commit ?? '').slice(0, 80), deployedBy, ok ? 1 : 0, JSON.stringify(checks ?? []), Date.now());
  return id;
}

export function listReleases(limit = 50) {
  return getDb().prepare('SELECT * FROM releases ORDER BY created_at DESC LIMIT ?')
    .all(Math.min(Number(limit) || 50, 200))
    .map(r => ({ ...r, checks: safeParse(r.checks, []) }));
}

export function rollbackTarget(currentVersion) {
  const db = getDb();
  return db.prepare(
    `SELECT * FROM releases WHERE version != ? AND ok = 1 ORDER BY created_at DESC LIMIT 1`
  ).get(currentVersion) ?? null;
}

function kb(n) {
  return `${Math.round(Number(n) / 1024)} KB`;
}

/**
 * Root situs = root repo. Berkas ini ada di `<repo>/backend/src/publish.mjs`,
 * jadi naik tiga tingkat. Dipakai sebagai default supaya pemanggil dari
 * cwd mana pun (termasuk service yang berjalan di `backend/`) tetap benar.
 */
function defaultSiteRoot() {
  return resolve(import.meta.dirname, '..', '..');
}

function safeParse(s, fallback) {
  try { return JSON.parse(s); } catch { return fallback; }
}
