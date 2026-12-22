/**
 * Halaman memanggil API lewat alamat situs sendiri. Alamat tunnel berganti
 * setiap restart, jadi halaman yang menghubunginya langsung akan mati sampai
 * situs dibangun ulang, dan cookie sesinya menjadi cookie pihak ketiga.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

function csp() {
  const h = readFileSync(`${ROOT}_headers`, 'utf8');
  const m = h.match(/Content-Security-Policy:([^\n]+)/);
  assert.ok(m, '_headers harus memuat Content-Security-Policy');
  return m[1];
}

function connectSrc() {
  const m = csp().match(/connect-src ([^;]+)/);
  assert.ok(m, 'CSP harus memuat connect-src');
  return m[1].trim().split(/\s+/);
}

test('galeri memakai proxy satu origin tanpa mencoba Worker lama saat API gagal', async context => {
  const { ambilManifest } = await import('../../assets/js/media-loader.js');
  const request = context.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  assert.equal(await ambilManifest(), null);
  assert.deepEqual(request.mock.calls.map(call => call.arguments[0]), ['/api/media/manifest']);

  const manifest = { ok: true, aktif: true, images: [{ slug: 'mina', url: '/media/mina.webp' }] };
  request.mock.mockImplementation(async () => Response.json(manifest));
  assert.deepEqual(await ambilManifest(), manifest);
});

test('halaman tidak pernah menghubungi backend selain lewat situs', () => {
  assert.deepEqual(connectSrc(), ["'self'", 'https://challenges.cloudflare.com']);
  const folder = `${ROOT}assets/js`;
  for (const nama of readdirSync(folder).filter(f => f.endsWith('.js'))) {
    const sumber = readFileSync(`${folder}/${nama}`, 'utf8');
    assert.doesNotMatch(sumber, /backend-url\.json|trycloudflare|workers\.dev/, nama + ' memakai alamat backend langsung');
  }
});

test('alamat tunnel tidak ikut diterbitkan', () => {
  assert.match(readFileSync(`${ROOT}scripts/build-css.mjs`, 'utf8'), /'backend-url\.json',/);
});

test('connect-src tetap mengizinkan Turnstile dan origin sendiri', () => {
  const daftar = connectSrc();
  assert.ok(daftar.includes("'self'"), "connect-src harus memuat 'self'");
  assert.ok(
    daftar.includes('https://challenges.cloudflare.com'),
    'connect-src harus memuat challenges.cloudflare.com — widget Turnstile memanggil ke sana',
  );
});

test('_headers dihasilkan oleh skrip, bukan disunting tangan', () => {
  const h = readFileSync(`${ROOT}_headers`, 'utf8');
  assert.match(h, /DIHASILKAN OTOMATIS/, '_headers harus menyatakan dirinya dihasilkan otomatis');
  assert.match(h, /scripts\/build-headers\.mjs/, '_headers harus menyebut skrip penghasilnya');
  assert.ok(existsSync(`${ROOT}scripts/build-headers.mjs`), 'skrip build-headers.mjs harus ada');
});

test('build-css memanggil build-headers setiap build', () => {
  const b = readFileSync(`${ROOT}scripts/build-css.mjs`, 'utf8');
  assert.match(
    b, /build-headers\.mjs/,
    'build-css.mjs harus memanggil build-headers.mjs, karena CSP memuat hash skrip hasil build',
  );
});
