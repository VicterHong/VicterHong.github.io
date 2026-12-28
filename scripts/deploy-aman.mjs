#!/usr/bin/env node
/**
 * Terbitkan situs ke Cloudflare Pages.
 *
 *   npm run deploy:aman
 *
 * Urutannya: sumber sudah di-commit, versi live tidak lebih baru, build,
 * preflight, verifikasi dist, unggah, lalu bandingkan berkas yang disajikan
 * dengan dist/. Satu langkah gagal menghentikan semuanya, dan sebelum langkah
 * unggah produksi tidak tersentuh.
 *
 * Kredensial dibaca dari environment, atau dari ~/.portfolio-token/service.env.
 *
 *   --periksa            hanya bandingkan situs live dengan dist/
 *   --abaikan-versi      terbitkan walau versi live tidak ada di riwayat ini
 *   --izinkan-perubahan  terbitkan walau ada perubahan yang belum di-commit
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const DIST = join(ROOT, 'dist');
const PROYEK = 'portfolio-victer';
const SITUS = 'https://portfolio-victer.pages.dev';
const opsi = new Set(process.argv.slice(2));

function berhenti(pesan) {
  console.error(`\nBerhenti: ${pesan}`);
  process.exit(1);
}

function langkah(judul, perintah, args, env = process.env) {
  console.log(`\n${judul}`);
  const hasil = spawnSync(perintah, args, { cwd: ROOT, stdio: 'inherit', env });
  if (hasil.status !== 0) berhenti(`${judul} gagal.`);
}

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/** Berkas yang ditulis ulang oleh build, atau disusun pengawas projects/. */
const BOLEH_BERUBAH = /^(?:CHANGELOG\.md|changelog\.(?:html|json)|feed\.xml|blog\/(?:feed\.xml|[a-z0-9-]+\.html)|sitemap\.xml|robots\.txt|llms\.txt|_headers|assets\/js\/data\/projects\.generated\.js|assets\/projects\/.*)$/;

function kredensial() {
  const env = { ...process.env };
  if (!env.CLOUDFLARE_API_TOKEN || !env.CLOUDFLARE_ACCOUNT_ID) {
    const berkas = env.TOKEN_SERVICE_ENV || join(env.HOME, '.portfolio-token', 'service.env');
    let isi = '';
    try { isi = readFileSync(berkas, 'utf8'); } catch { /* dilaporkan di bawah */ }
    for (const [, nama, nilai] of isi.matchAll(/^(CLOUDFLARE_API_TOKEN|CLOUDFLARE_ACCOUNT_ID)=(.+)$/gm)) {
      env[nama] ||= nilai.trim().replace(/^["']|["']$/g, '');
    }
  }
  if (!env.CLOUDFLARE_API_TOKEN || !env.CLOUDFLARE_ACCOUNT_ID) berhenti('kredensial Cloudflare tidak ditemukan.');
  return env;
}

async function versiLive(env) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/pages/projects/${PROYEK}`, {
    headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}` },
  });
  const { result } = await res.json();
  if (!res.ok || result?.production_branch !== 'main') berhenti(`proyek Pages tidak terbaca (HTTP ${res.status}).`);
  const live = result.canonical_deployment;
  return { id: live?.id ?? '', commit: live?.deployment_trigger?.metadata?.commit_hash ?? '' };
}

/** Bandingkan isi setiap berkas dist/ dengan yang disajikan situs. */
async function periksaLive() {
  const berkas = readdirSync(DIST, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && !/^(?:_headers|_redirects|CNAME|404\.html|\.build-manifest\.json)$/.test(e.name))
    .map((e) => join(e.parentPath, e.name).slice(DIST.length))
    // Alamat akar dialihkan ke beranda, jadi isinya diperiksa terpisah di bawah.
    .filter((jalur) => jalur !== '/index.html');
  const sidik = (b) => createHash('sha256').update(b).digest('hex');
  /** Edge butuh beberapa detik untuk berpindah ke versi baru, jadi dicoba sampai enam kali. */
  const sampaiCocok = async (periksa) => {
    for (let coba = 0; coba < 6; coba += 1) {
      if (coba) await new Promise((r) => setTimeout(r, 5000));
      try { if (await periksa()) return true; } catch { /* coba lagi */ }
    }
    return false;
  };
  const beda = [];
  const antre = [...berkas];
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (antre.length) {
      const jalur = antre.shift();
      const alamat = jalur.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
      const cocok = await sampaiCocok(async () => {
        const res = await fetch(SITUS + encodeURI(alamat), { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
        return res.ok && sidik(Buffer.from(await res.arrayBuffer())) === sidik(readFileSync(DIST + jalur));
      });
      if (!cocok) beda.push(jalur);
    }
  }));
  const akar = await sampaiCocok(async () => {
    const res = await fetch(SITUS + '/', { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(20_000) });
    return res.status === 302 && new URL(res.headers.get('location'), SITUS).pathname === '/home';
  });
  if (!akar) berhenti('alamat akar tidak mengantar ke /home.');
  console.log(`\n${berkas.length - beda.length} dari ${berkas.length} berkas live sama dengan dist/.`);
  if (beda.length) berhenti(`berkas berbeda: ${beda.slice(0, 10).join(', ')}`);
}

if (opsi.has('--periksa')) {
  await periksaLive();
  process.exit(0);
}

const kotor = git('status', '--porcelain').split('\n').filter(Boolean)
  // docs/ dan design/ tidak ikut terbit, jadi berkas baru di sana tidak menahan rilis.
  .filter((baris) => !/^\?\? (?:docs|design)\//.test(baris))
  .map((baris) => baris.slice(3)).filter((jalur) => !BOLEH_BERUBAH.test(jalur));
if (kotor.length && !opsi.has('--izinkan-perubahan')) {
  berhenti(`${kotor.length} perubahan belum di-commit, misalnya ${kotor.slice(0, 3).join(', ')}.`);
}

// Pages mencatat commit setiap rilis. Kalau commit itu tidak ada di riwayat
// ini, salinan ini tertinggal dan akan menimpa versi yang lebih baru.
const env = kredensial();
const sebelum = await versiLive(env);
if (sebelum.commit && !opsi.has('--abaikan-versi')) {
  try {
    git('merge-base', '--is-ancestor', sebelum.commit, 'HEAD');
  } catch {
    berhenti(`versi live dibuat dari commit ${sebelum.commit.slice(0, 7)}, yang tidak ada di riwayat ini. Ambil perubahan terbaru dulu.`);
  }
}
console.log(`Versi live sekarang ${sebelum.id}, commit ${sebelum.commit.slice(0, 7) || 'tidak tercatat'}.`);

langkah('Build', process.execPath, ['scripts/build-css.mjs']);
langkah('Preflight', process.execPath, ['scripts/preflight.mjs']);
langkah('Verifikasi dist', process.execPath, ['scripts/verifikasi-dist.mjs']);

if ((await versiLive(env)).id !== sebelum.id) berhenti('ada rilis lain selama build. Periksa dulu, lalu ulangi.');
langkah('Unggah', join(ROOT, 'node_modules', '.bin', 'wrangler'), [
  'pages', 'deploy', 'dist', `--project-name=${PROYEK}`, '--branch=main', '--commit-dirty=true',
], { ...env, WRANGLER_SEND_METRICS: 'false' });

const sesudah = await versiLive(env);
if (sesudah.id === sebelum.id) berhenti('Cloudflare belum menandai versi baru sebagai produksi.');
await periksaLive();
console.log(`\nTerbit: ${sesudah.id}. Untuk kembali, pilih ${sebelum.id} di Cloudflare Pages.`);
