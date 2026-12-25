import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { services } from '../../assets/js/data/projects.js';

globalThis.matchMedia ??= () => ({ matches: false });
const { editions } = await import('../../assets/js/editions.js');
const { tegak } = await import('../../assets/js/disket.js');

const baca = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const beranda = baca('home.html');

test('layar pertama menyebut hasil untuk klien, lalu siapa pembuatnya', () => {
  const pembuka = beranda.match(/<section class="desk"[\s\S]*?<\/section>/)[0];
  const judul = pembuka.match(/<h1[^>]*>([\s\S]+?)<\/h1>/)[1].replace(/<[^>]*>/g, '');
  assert.doesNotMatch(judul, /Kael|Anderson/);
  assert.ok(judul.length <= 75, judul);
  assert.match(pembuka, /<a href="#s6ahns">Kael Anderson<\/a>/);
  assert.ok(pembuka.indexOf('desk-contact') < pembuka.indexOf('desk-work'), 'ajakan bertanya lebih dulu');
});

test('proyek dan cara kerja dibaca sebelum cerita tentang pembuatnya, dan menunya mengikuti urutan itu', () => {
  const letak = ['utqvwf', 'cckxsk', '5nfyzw', 's6ahns', '89fk39'].map((id) => beranda.indexOf(`id="${id}"`));
  assert.ok(letak.every((n) => n > 0));
  assert.deepEqual(letak, letak.toSorted((a, b) => a - b));
  const menu = [...beranda.match(/id="siteNav"[\s\S]*?<details/)[0].matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(menu, ['utqvwf', 'cckxsk', '5nfyzw', 's6ahns', '89fk39']);
  const kartu = [...beranda.matchAll(/id="case-([a-z-]+)"/g)].map((m) => m[1]);
  assert.deepEqual(kartu, ['spareparts', 'mina', 'whatsapp-bot']);
});

test('tidak ada klaim klien, angka pelanggan atau penghargaan yang tidak bisa dibuktikan', () => {
  const teks = beranda.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]*>/g, ' ');
  assert.doesNotMatch(teks, /dipercaya oleh|testimoni|klien puas|\d+\s*\+?\s*(klien|pelanggan|proyek selesai)|konsultasi gratis|solusi digital/i);
});

test('setiap disket punya perintah dan jawaban yang muat di layar, dengan keterangan bahwa isinya contoh', () => {
  assert.equal(editions[0].id, 'spareparts', 'yang masuk sendiri harus membuktikan judulnya');
  for (const e of editions) {
    assert.ok(e.tulisan && /^#[0-9a-f]{6}$/.test(e.disket), e.id);
    assert.equal(e.jawaban.length, 3, e.id);
    for (const baris of [e.perintah, ...e.jawaban]) assert.ok(baris.length <= 15, `${e.id}: "${baris}"`);
    assert.match(e.keterangan, /contoh|konsep/i, e.id);
  }
  const kartu = [...beranda.matchAll(/<article class="[^"]*project-entry[^"]*"(?: id="case-([a-z-]+)")?/g)].map((m) => m[1] ?? 'aura');
  assert.deepEqual(kartu, editions.map((e) => e.id), 'urutan disket sama dengan urutan proyek');
});

test('tombol utama membuka formulir dengan judul yang sama', () => {
  const tombol = beranda.match(/class="desk-contact"[^>]*>([^<]+)</)[1];
  assert.equal(beranda.match(/class="brief-panel">\s*<summary>([^<]+)</)[1], tombol);
});

test('jawaban soal token tetap bisa dituju dari kaki halaman', () => {
  assert.match(baca('assets/js/footer.js'), /\/home#akses-proyek/);
  assert.match(beranda, /<details id="akses-proyek"><summary>Kapan perlu token\?<\/summary>/);
});

test('disket di baki tegak lurus layar walaupun celahnya miring', () => {
  const [a, b, c, d] = [0.892, 0.1347, -0.4521, 0.2657];
  const m = tegak(40, 90, 0.5);
  const layar = ([x, y]) => [a * x + c * y, b * x + d * y].map((n) => Math.round(n * 1e6) / 1e6 + 0);
  assert.deepEqual(layar([m[0], m[1]]), [0.5, 0]);
  assert.deepEqual(layar([m[2], m[3]]), [0, 0.5]);
  assert.deepEqual(layar([m[4], m[5]]), [40, 90]);
  assert.match(baca('assets/css/desk.css'), /transform: matrix\(\.892, \.1347, -\.4521, \.2657, 0, 0\)/);
});

test('setiap layanan punya gambarnya sendiri', () => {
  assert.deepEqual(services.map((s) => s.gambar).toSorted(), [0, 1, 2, 3, 4, 5]);
});
