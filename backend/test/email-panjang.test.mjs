/** Satu isian email yang sangat panjang tidak boleh menahan server untuk semua orang. */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Readable } from 'node:stream';
import { config } from '../src/config.mjs';
import { closeDb, openDb } from '../src/db.mjs';
import { initRoutes, resolveRoute } from '../src/routes.mjs';
import { emailValid } from '../src/users.mjs';

before(() => {
  openDb(':memory:');
  initRoutes();
  Object.assign(config, { secret: 'rahasia-uji-yang-cukup-panjang-sekali', turnstileSecretKey: '' });
});
after(closeDb);

test('isian email raksasa dijawab seketika di semua formulir publik', async () => {
  const email = `a@${'.'.repeat(60_000)}@`;
  for (const jalur of ['/api/contact/sales', '/api/auth/masuk', '/api/auth/daftar', '/api/auth/lupa-sandi']) {
    const { route } = resolveRoute('POST', jalur);
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify({ email, sandi: 'x', nama: 'x' }))]), { method: 'POST', url: jalur, headers: { 'content-type': 'application/json' }, socket: { remoteAddress: '203.0.113.9' } });
    const res = { status: 0, getHeader() {}, setHeader() {}, writeHead(s) { this.status = s; }, end() {} };
    const mulai = performance.now();
    await route.handler(req, res, {}, new URL(jalur, 'https://contoh.id'));
    assert.ok(performance.now() - mulai < 300, `${jalur}: ${Math.round(performance.now() - mulai)} ms`);
    assert.equal(res.status >= 400 && res.status < 500, true, `${jalur}: ${res.status}`);
  }
});

test('alamat yang wajar tetap diterima', () => {
  for (const baik of ['a@b.id', 'nama.depan+tag@sub.contoh.co.id', '测试@例子.公司']) assert.equal(emailValid(baik), true, baik);
  for (const salah of ['a@b', 'a@b..id', 'a@.id', 'a@b.', 'a b@c.id', '@c.id', `${'a'.repeat(250)}@b.id`, null]) assert.equal(emailValid(salah), false, String(salah).slice(0, 20));
});

test('pola yang longgar tidak kembali di berkas yang membaca isian pengunjung', () => {
  for (const f of readdirSync(new URL('../src/', import.meta.url)).filter((x) => x.endsWith('.mjs') && x !== 'config.mjs')) {
    assert.doesNotMatch(readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'), /\[\^@\\s\]\+\\\.\[\^@\\s\]\+/, f);
  }
});
