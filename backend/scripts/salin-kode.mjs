/**
 * Menyalin kode satu proyek ke direktori konten privat, untuk halaman laporan.
 *
 *   node backend/scripts/salin-kode.mjs <slug> <folder repo> [commit] [folder keluaran]
 *
 * Yang disalin adalah isi commit, bukan folder kerjanya, jadi berkas yang belum
 * di-commit seperti .env tidak pernah ikut. Penyalinan berhenti kalau isinya
 * terlihat memuat kunci asli.
 */
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { config } from '../src/config.mjs';

export const POLA_RAHASIA = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:ghp|gho|ghs|github_pat)_[A-Za-z0-9_]{20,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\bsk-[A-Za-z0-9_-]{24,}/,
  /\bxox[abpr]-[A-Za-z0-9-]{10,}/,
  /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/,
];

export function salinKode(repo, commit = 'HEAD') {
  const git = (...arg) => execFileSync('git', ['-C', repo, ...arg], { maxBuffer: 64 * 1024 * 1024 });
  const [versi, tanggal] = git('log', '-1', '--format=%H %cs', commit).toString().trim().split(' ');
  const berkas = [];
  for (const jalur of git('ls-tree', '-r', '-z', '--name-only', versi).toString().split('\0').filter(Boolean)) {
    const data = git('show', `${versi}:${jalur}`);
    if (!data.length || data.includes(0)) continue; // kosong atau bukan teks
    const isi = data.toString('utf8').replace(/\r\n/g, '\n').replace(/\n$/, '');
    const pola = POLA_RAHASIA.find((p) => p.test(isi));
    if (pola) throw new Error(`${jalur} terlihat memuat kunci asli (${pola.source.slice(0, 24)}). Tidak ada yang disalin.`);
    berkas.push({ jalur, baris: isi.split('\n').length, isi });
  }
  return { versi: versi.slice(0, 7), tanggal, berkas };
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const [slug, repo, commit, keluar = join(config.contentDir, 'kode')] = process.argv.slice(2);
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug ?? '') || !repo) {
    console.error('Pemakaian: node backend/scripts/salin-kode.mjs <slug> <folder repo> [commit] [folder keluaran]');
    process.exit(1);
  }
  const hasil = salinKode(repo, commit);
  mkdirSync(keluar, { recursive: true, mode: 0o700 });
  const tujuan = join(keluar, `${slug}.json`);
  writeFileSync(`${tujuan}.baru`, JSON.stringify(hasil), { mode: 0o600 });
  chmodSync(`${tujuan}.baru`, 0o600);
  renameSync(`${tujuan}.baru`, tujuan);
  console.log(`${slug} ${hasil.versi}: ${hasil.berkas.length} berkas, ${hasil.berkas.reduce((n, b) => n + b.baris, 0)} baris`);
}
