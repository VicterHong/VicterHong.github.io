import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const source = JSON.parse(read('docs/rilis.json'));
const journal = read('changelog.html');
const docs = read('docs.html');
const feed = read('feed.xml');
const markdown = read('CHANGELOG.md');
const archive = JSON.parse(read('changelog.json'));

test('Catatan yang terbit konsisten di halaman statis, Markdown, arsip dan RSS', () => {
  const dates = source.map(item => item.tanggal).sort().reverse();
  assert.equal(dates.length, new Set(dates).size);
  assert.deepEqual(archive.rilis.map(item => item.tanggal), dates);
  assert.equal(archive.totalDicatat, source.flatMap(item => item.catatan).length);
  assert.deepEqual([...journal.matchAll(/id="tgl-([\d-]+)"/g)].map(m => m[1]), dates);
  assert.deepEqual([...feed.matchAll(/<link>[^<]+\/changelog#tgl-([\d-]+)<\/link>/g)].map(m => m[1]), dates.slice(0, 30));
  for (const item of source) {
    const release = archive.rilis.find(r => r.tanggal === item.tanggal);
    assert.equal(release.judul, item.judul);
    assert.equal(release.ringkasan, item.ringkasan);
    assert.ok(markdown.includes(item.judul));
    for (const [topic, title] of Object.entries(item.judulTopik ?? {})) {
      assert.equal(release.kategori.find(g => g.label === topic)?.judul, title);
    }
    for (const [topic, teks, aksi, href] of item.catatan) {
      const group = release.kategori.find(g => g.label === topic);
      assert.ok(group?.item.some(n => n.teks === teks && n.href === href && n.aksi === aksi), teks);
      assert.ok(journal.includes('href="' + href + '"'), href);
      assert.ok(markdown.includes(teks), teks);
    }
  }
});

test('Setiap tujuan rilis dan tautan lama panduan punya satu tujuan yang dapat dibuka', () => {
  for (const [, , , href] of source.flatMap(item => item.catatan)) {
    const [path, anchor] = href.slice(1).split('#');
    const content = read(path === 'feed.xml' ? path : path.endsWith('/') ? path + 'index.html' : path + '.html');
    if (anchor) assert.equal(content.split('id="' + anchor + '"').length, 2, href);
  }
  for (const id of ['mulai', 'menggunakan-token', 'paket', 'keamanan', 'masalah', 'tim-teknis', 'kontak', 'invoice', 'status-akun']) {
    assert.equal(docs.split('id="' + id + '"').length, 2, id);
  }
  for (const [, id] of docs.matchAll(/href="#([^"]+)"/g)) assert.ok(docs.includes('id="' + id + '"'), id);
});

test('Publikasi tidak menyertakan log internal, alamat tunnel atau judul otomatis', () => {
  for (const text of [read('changelog.json'), markdown, feed, journal, docs]) {
    assert.doesNotMatch(text, /trycloudflare\.com|localhost:\d+|\b[0-9a-f]{40}\b|\b(?:chore|feat|fix)(?:\([^)]*\))?:|\bai\b/i);
  }
});
