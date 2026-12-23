/**
 * Pemeriksaan statis panel admin: hal yang membuat halaman kosong atau tombol
 * mati tanpa galat apa pun, dan tidak terlihat oleh `node --check`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const akar = new URL('../../', import.meta.url);
const baca = (f) => readFileSync(new URL(f, akar), 'utf8');
const html = baca('backend/public/admin.html');
const css = baca('backend/public/assets/css/admin.css');
const server = baca('backend/src/server.mjs');
const berkasJs = readdirSync(new URL('backend/public/assets/js/', akar));
const js = Object.fromEntries(berkasJs.map((f) => [f, baca(`backend/public/assets/js/${f}`).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')]));
const semua = Object.values(js).join('\n');

/** Aset yang disajikan server, dari daftarnya sendiri: alamat ke berkas. */
const aset = new Map([...server.matchAll(/'(\/admin[^']*)': \['[^']+', '([^']+)'\]/g)].map((m) => [m[1], m[2]]));

test('setiap id yang dipakai skrip ada di halaman', () => {
  const dipakai = new Set([...semua.matchAll(/\$\('([\w-]+)'\)/g)].map((m) => m[1]));
  assert.ok(dipakai.size > 8, 'pola pemeriksaan tidak membaca apa pun');
  assert.deepEqual([...dipakai].filter((id) => !html.includes(`id="${id}"`)), []);
});

test('setiap fungsi yang dipanggil memang ada', () => {
  const bawaan = new Set(['if', 'for', 'while', 'switch', 'catch', 'function', 'async', 'return', 'import', 'super']);
  // Milik browser, tidak ada di Node.
  for (const n of ['requestAnimationFrame', 'ResizeObserver', 'scrollTo', 'getSelection']) bawaan.add(n);
  for (const [nama, isi] of Object.entries(js)) {
    const tanpaTeks = isi.replace(/'(?:\\.|[^'\\\n])*'/g, "''");
    const ada = new Set([...tanpaTeks.matchAll(/[A-Za-z_$][\w$]*/g)]
      .filter((m) => tanpaTeks[m.index + m[0].length] !== '(' || /function\s+$/.test(tanpaTeks.slice(Math.max(0, m.index - 12), m.index)))
      .map((m) => m[0]));
    const dipanggil = [...tanpaTeks.matchAll(/(?<![.\w$])([a-zA-Z_$][\w$]*)\(/g)].map((m) => m[1]);
    const hilang = [...new Set(dipanggil)].filter((n) => !ada.has(n) && !bawaan.has(n) && !(n in globalThis) && !new RegExp(`^\\s+(async )?${n}\\([^)]*\\) \\{`, 'm').test(tanpaTeks));
    assert.deepEqual(hilang, [], nama);
  }
});

test('setiap halaman di menu punya fungsi dan ikonnya sendiri', () => {
  const menu = [...js['admin.js'].matchAll(/^\s+(?:\[null, \[)?\['([a-z]+)', '[^']+', '[^']*'\]/gm)].map((m) => m[1]);
  assert.ok(menu.length >= 18, String(menu.length));
  for (const id of menu) {
    assert.match(js['admin-halaman.js'], new RegExp(`export async function ${id}\\(`), id);
    assert.ok(css.includes(`[data-ikon="${id}"]`), `ikon ${id}`);
  }
});

test('setiap aset panel terdaftar di server dan ada di repo', () => {
  assert.ok(aset.size >= 8, String(aset.size));
  for (const berkas of aset.values()) assert.ok(existsSync(new URL(berkas, akar)), berkas);
  const dirujuk = [html, css].flatMap((s) => [...s.matchAll(/(?:href|src)="(\/[^"]+)"|url\('(\/[^']+)'\)/g)].map((m) => m[1] ?? m[2]));
  assert.ok(dirujuk.length > 5);
  for (const r of dirujuk) assert.ok(aset.has(r), `${r} tidak disajikan server`);
  for (const f of berkasJs) for (const [, r] of js[f].matchAll(/from '\.\/([\w.-]+)'/g)) assert.ok(aset.has(`/admin-aset/${r}`), r);
});

test('halaman panel bersih dari skrip dan gaya sebaris, dan tidak diindeks', () => {
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)|<style|\sstyle=|\son[a-z]+=/);
  assert.match(html, /name="robots"[^>]*noindex/);
  assert.doesNotMatch(semua, /innerHTML|insertAdjacentHTML|document\.write|\beval\(/);
});

test('atribut hidden selalu menang atas display di CSS', () => {
  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important/);
});
