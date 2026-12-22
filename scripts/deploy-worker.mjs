#!/usr/bin/env node
/**
 * Pasang Worker situs (workers/site.ts) beserta kunci edge-nya.
 *
 *   npm run deploy:worker
 *
 * EDGE_KEY diturunkan dari SERVICE_SECRET dengan cara yang sama seperti backend
 * (lihat kunciEdge). Jalankan lagi kalau SERVICE_SECRET dirotasi: tanpa kunci
 * yang cocok, backend mencatat alamat Cloudflare sebagai alamat pengunjung.
 *
 * Pasang Worker sebelum memulai ulang backend, supaya tidak ada jeda tanpa kunci.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, ENV_FILE } from '../backend/src/config.mjs';
import { kunciEdge } from '../backend/src/http-util.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
if (!config.secret) {
  console.error('SERVICE_SECRET tidak ditemukan. Worker tidak dipasang.');
  process.exit(1);
}

const env = { ...process.env, WRANGLER_SEND_METRICS: 'false' };
for (const [, nama, nilai] of readFileSync(ENV_FILE, 'utf8').matchAll(/^(CLOUDFLARE_API_TOKEN|CLOUDFLARE_ACCOUNT_ID)=(.+)$/gm)) {
  env[nama] ||= nilai.trim().replace(/^["']|["']$/g, '');
}

function wrangler(args, input) {
  const hasil = spawnSync(join(ROOT, 'node_modules', '.bin', 'wrangler'), args, {
    cwd: ROOT, env, input, stdio: [input ? 'pipe' : 'ignore', 'inherit', 'inherit'],
  });
  if (hasil.status !== 0) process.exit(hasil.status ?? 1);
}

wrangler(['deploy', '--keep-vars']);
wrangler(['secret', 'put', 'EDGE_KEY'], kunciEdge());

const sehat = await fetch('https://portfolio-victer.pages.dev/api/ready', { cache: 'no-store' });
console.log(`/api/ready lewat situs: HTTP ${sehat.status}`);
if (!sehat.ok) process.exit(1);
