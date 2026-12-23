/** Pemilik ditentukan lewat env. Tanpa daftar, tidak ada yang dianggap pemilik. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// ── 4. Gerbang owner memakai env, bukan nilai tertanam ──────────────────────
test('owner dibaca dari env, bukan email tertanam di kode', () => {
  const cfg = readFileSync(resolve(ROOT, 'src/config.mjs'), 'utf8');
  assert.match(cfg, /OWNER_EMAIL/, 'OWNER_EMAIL harus dibaca');
  assert.match(cfg, /ownerEmails/, 'config harus mengekspos ownerEmails');

  // Email pemilik TIDAK boleh tertanam di sumber — kalau tertanam, ia ikut
  // terbaca siapa pun yang membuka repo publik ini.
  const semuaSumber = [cfg, readFileSync(resolve(ROOT, 'src/auth-routes.mjs'), 'utf8')].join('\n');
  assert.equal(
    /victerphanjaya@gmail\.com/i.test(semuaSumber),
    false,
    'email owner tidak boleh tertanam di kode sumber (repo publik)',
  );
});

// ── 5. Fail-closed: daftar kosong berarti tidak ada owner ───────────────────
test('tanpa OWNER_EMAIL dan SALES_EMAIL, tidak ada yang dianggap owner', async () => {
  // `pick()` membaca process.env DULU, lalu BERKAS env, lalu default. Di mesin
  // ini service.env sudah berisi SALES_EMAIL (alamat pemilik), jadi menghapus
  // process.env saja tidak cukup — berkasnya tetap terbaca. Arahkan
  // TOKEN_SERVICE_ENV ke berkas yang tidak ada supaya kedua sumber kosong.
  const simpan = { ...process.env };
  delete process.env.OWNER_EMAIL;
  delete process.env.SALES_EMAIL;
  process.env.TOKEN_SERVICE_ENV = '/nonexistent/uji-owner.env';

  const { pathToFileURL } = await import('node:url');
  const url = pathToFileURL(resolve(ROOT, 'src/config.mjs')).href + '?v=' + Date.now();
  const { config } = await import(url);
  assert.deepEqual(config.ownerEmails, [], 'daftar kosong → tidak ada owner (gagal-tertutup)');

  process.env = simpan;
});

// ── 6. Daftar dipisah koma & dinormalisasi ──────────────────────────────────
test('OWNER_EMAIL menerima beberapa alamat dan menormalkan huruf', async () => {
  const simpan = { ...process.env };
  process.env.OWNER_EMAIL = ' A@Example.com , b@example.com ';
  process.env.TOKEN_SERVICE_ENV = '/nonexistent/uji-owner.env';

  const { pathToFileURL } = await import('node:url');
  const url = pathToFileURL(resolve(ROOT, 'src/config.mjs')).href + '?v=' + Date.now();
  const { config } = await import(url);
  assert.deepEqual(config.ownerEmails, ['a@example.com', 'b@example.com']);

  process.env = simpan;
});
