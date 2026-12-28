import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const home = () => readFileSync(new URL('../../home.html', import.meta.url), 'utf8');

test('kontak bisnis memiliki email langsung tanpa menunggu API atau login', () => {
  const section = home().match(/<section[^>]+id="89fk39"[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.match(section, /href="mailto:vivastic\.id@gmail\.com/);
  assert.match(section, /id="briefForm"/);
  assert.match(section, /name="email"[^>]*required/);
  assert.match(section, /id="briefTurnstile"/);
  assert.match(section, /name="kebutuhan"/);
});

test('penyusunan brief menghasilkan draft, bukan klaim pesan sudah dikirim', async () => {
  const { susunEmailBrief } = await import('../../assets/js/kontak.js');
  const url = new URL(susunEmailBrief({ nama: 'Victer & tim', kebutuhan: 'Stok <baru>\nDua lokasi', tujuan: 'spareparts' }));
  assert.equal(url.protocol, 'mailto:');
  assert.equal(url.pathname, 'vivastic.id@gmail.com');
  assert.ok(!url.href.includes('+'), 'mailto memakai persen-encoding spasi, bukan form-encoding plus');
  assert.match(url.searchParams.get('body'), /Stok <baru>\nDua lokasi/);
  assert.match(url.searchParams.get('subject'), /spareparts/);
  assert.doesNotMatch(url.href, /[<>\r\n]/);
});

test('formulir beranda dikirim ke server, dan tulisannya tidak hilang kalau gagal', () => {
  const js = readFileSync(new URL('../../assets/js/kontak.js', import.meta.url), 'utf8');
  assert.match(js, /minta\('\/api\/contact\/sales'/);
  assert.match(js, /draft\.href = susunEmailBrief\([\s\S]*?if \(!hasil\.ok\) return tawarkanEmail\(/);
  // Tanpa skrip tombolnya mati, dan pengunjung memakai tautan email di atas formulir.
  assert.match(home(), /id="briefKirim"[^>]*disabled/);
  assert.match(js, /getElementById\('briefKirim'\)\.disabled = false/);
});
