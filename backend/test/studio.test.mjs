import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { auditAssets, BUDGETS } from '../src/performance.mjs';
import { chapterAt, chapters, pose, spring } from '../../studio/app/timeline.js';

const root = resolve(import.meta.dirname, '../..');

test('setiap tombol bab mendarat dalam rentang yang benar, termasuk saat dibaca mundur', () => {
  assert.deepEqual(chapters.map(item => item.start), [0, .15, .35, .55, .75, .9]);
  for (const [index, item] of chapters.entries()) {
    assert.equal(chapterAt(item.start), index);
    assert.equal(chapterAt(item.target), index);
    if (index) assert.equal(chapterAt(item.start - .0001), index - 1);
  }
  assert.equal(chapterAt(1), 5);
  const frames = Array.from({ length: 101 }, (_, index) => pose(index / 100));
  for (let index = 100; index >= 0; index--) {
    assert.deepEqual(pose(index / 100), frames[index]);
    const { open, zoom, finish } = frames[index];
    assert.ok(open >= 0 && open <= 1 && zoom > 0 && finish >= 0 && finish <= 2);
  }
});

test('putaran penuh, makro, pembongkaran, tiga warna, dan pose akhir', () => {
  const initial = pose(0);
  const end = pose(1);
  assert.equal(pose(.35).yaw - pose(.15).yaw, 2 * Math.PI);
  assert.ok(pose(.46).zoom > 2);
  assert.equal(pose(.67).open, 1);
  assert.equal(pose(.80).open, 0);
  assert.deepEqual([.80, .84, .89].map(time => pose(time).finish), [0, 1, 2]);
  assert.equal(end.yaw - initial.yaw, 2 * Math.PI);
  for (const prop of ['pitch', 'roll', 'zoom', 'macro', 'open', 'pan']) {
    assert.ok(Math.abs(initial[prop] - end[prop]) < 1e-12, prop);
  }
});

test('pegas melampaui target, kembali stabil, dan tidak bergantung laju frame', () => {
  const regular = spring(0, 13, .66);
  const slow = spring(0, 13, .66);
  const samples = Array.from({ length: 120 }, () => regular(1, 1 / 60));
  assert.ok(Math.max(...samples) > 1.01);
  assert.ok(Math.abs(1 - samples.at(-1)) < .0001);
  for (let index = 0; index < 60; index++) {
    assert.ok(Math.abs(slow(1, 1 / 30) - samples[index * 2 + 1]) < 1e-10);
  }
});

test('poster AURA dan tautan ke layanan tersedia sebelum React berjalan', () => {
  const home = readFileSync(join(root, 'home.html'), 'utf8');
  assert.match(home, /class="film-poster" src="\/assets\/img\/aura-x1.webp"/);
  assert.match(home, /class="film-skip" href="#studio"/);
  assert.match(home, /id="studio" tabindex="-1"/);
  const poster = readFileSync(join(root, 'assets/img/aura-x1.webp'));
  assert.equal(poster.toString('ascii', 8, 12), 'WEBP');
  assert.ok(poster.length < 160 * 1024);
  const css = readFileSync(join(root, 'assets/css/film.css'), 'utf8');
  assert.match(css, /\.film\.is-active\s*\{\s*height: 600vh/);
  assert.match(css, /\.film-screen\s*\{\s*position: sticky/);
});

test('anggaran 3D hanya berlaku pada chunk yang diimpor dinamis tanpa pramuat HTML', context => {
  const dir = mkdtempSync(join(tmpdir(), 'studio-budget-'));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  const output = join(dir, 'studio/assets');
  mkdirSync(output, { recursive: true });
  const html = '<script type="module" src="/studio/assets/start.js"></script>';
  const name = 'Experience-sample.js';
  writeFileSync(join(dir, 'home.html'), html);
  writeFileSync(join(output, 'start.js'), 'import("./' + name + '")');
  writeFileSync(join(output, name), '0'.repeat(BUDGETS.maxStudioBytes + 1));
  writeFileSync(join(output, 'Experience-unused.js'), '123');
  const optional = auditAssets(dir);
  assert.equal(optional.bytes.studio, BUDGETS.maxStudioBytes + 1);
  assert.equal(optional.bytes.total, optional.bytes.critical + optional.bytes.studio);
  assert.ok(optional.violations.some(item => item.rule === 'maxStudioBytes'));
  assert.ok(optional.files.some(item => item.path.endsWith(name)));
  writeFileSync(join(dir, 'home.html'), html + '<link rel="modulepreload" href="/studio/assets/' + name + '?v=2">');
  const direct = auditAssets(dir);
  assert.equal(direct.bytes.studio, 0);
  assert.equal(direct.bytes.total, direct.bytes.critical);
  assert.ok(direct.violations.some(item => item.rule === 'maxJsBytes'));
});

const dist = join(root, 'dist');
test('build menjaga anggaran aset kritis dan 3D serta tidak menyalin sumber JSX', {
  skip: !existsSync(join(dist, '.build-manifest.json')),
}, () => {
  const { bytes, files } = auditAssets(dist);
  assert.ok(bytes.critical <= BUDGETS.totalBytes);
  assert.ok(bytes.studio > 0 && bytes.studio <= BUDGETS.maxStudioBytes);
  assert.ok(bytes.studioGzip > 0 && bytes.studioGzip <= BUDGETS.maxStudioGzipBytes);
  assert.ok(files.every(item => !item.path.startsWith('studio/app/')));
  for (const path of ['studio/assets/jakarta.woff2', 'studio/assets/plex.woff2', 'assets/img/aura-x1.webp']) {
    assert.ok(existsSync(join(dist, path)), path);
  }
});
