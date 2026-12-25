import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { profile } from '../../assets/js/data/projects.js';

const root = new URL('../../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const pages = ['home', 'pricing', 'docs', 'arsip', 'changelog', 'privasi', 'syarat', 'lisensi', 'jasa-website', 'hire', 'blog/index', 'blog/brief-website'].map(name => name + '.html');
const details = ['s/e7kz4swubfvg/index.html', 's/zsvjp554dkt4/index.html'];
const home = read('home.html');

test('identitas publik sama di profil, JSON-LD, informasi layanan dan kontak resmi', () => {
  const graph = JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const business = graph['@graph'].find(item => item['@type'] === 'Organization');
  assert.equal(profile.name, 'VIVASTIC');
  assert.equal(profile.founder, 'Kael Anderson');
  assert.equal(profile.role, 'Founder Vivastic');
  assert.equal(profile.email, 'vivastic.id@gmail.com');
  assert.equal(profile.location, 'Indonesia');
  assert.equal(business.name, profile.name);
  assert.equal(business.founder.name, profile.founder);
  assert.equal(business.founder.jobTitle, profile.role);
  assert.equal(business.email, profile.email);
  assert.deepEqual(business.address, { '@type': 'PostalAddress', addressCountry: 'ID' });
  assert.equal(business.areaServed.name, profile.location);
  for (const path of ['home.html', 'syarat.html', 'privasi.html', 'llms.txt', 'assets/js/footer.js']) {
    const content = read(path).replaceAll('&amp;', '&');
    assert.doesNotMatch(content, /digital\s*(?:&|dan)\s*kreatif/i, path);
    for (const value of [profile.name, profile.founder, profile.role, profile.email]) {
      assert.ok(content.includes(value), path + ': ' + value);
    }
    if (path !== 'assets/js/footer.js') assert.ok(content.includes('1×24 jam pada hari kerja'), path);
  }
});

test('tidak ada nomor, tautan WhatsApp atau kontak pribadi di halaman publik', () => {
  const paths = [...pages, ...details, 'index.html', 'keamanan.html', 'llms.txt', 'assets/js/footer.js',
    'assets/js/kontak.js', 'assets/js/app.js', 'assets/js/data/projects.js', 'akses/app/App.tsx'];
  for (const path of paths) {
    const content = read(path).replaceAll(/https:\/\/[\w.-]+\.(pages|workers)\.dev/g, '');
    assert.ok(!/\bvicter\w*|pematangsiantar|\bNIB\b|wa\.me\/|api\.whatsapp\.com|whatsapp:\/\/|tel:\+?\d|(?:\+62|08)[\d -]{8,}/i.test(content), path);
    for (const [, email] of content.matchAll(/mailto:([\w.+-]+@[\w.-]+)/gi)) assert.equal(email, profile.email, path);
  }
});

test('halaman publik berbagi navigasi dan tautan brief yang bisa dituju', () => {
  const anchors = [...home.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const navigation = content => [...content.match(/<nav [^>]*id="siteNav"[^>]*>([\s\S]*?)<\/nav>/)[1]
    .matchAll(/href="([^"]+)"/g)].map(match => match[1].replace(/^#/, '/home#'));
  const expected = navigation(home);
  for (const link of expected.filter(value => value.startsWith('/home#'))) assert.ok(anchors.includes(link.slice(6)), link);
  for (const link of ['/pricing', '/akses/', '/docs', '/changelog', '/arsip', '/privasi', '/syarat']) assert.ok(expected.includes(link));
  for (const path of [...pages, ...details]) {
    const content = read(path);
    assert.deepEqual(navigation(content), expected, path);
    assert.doesNotMatch(content, /getElementById\(['"]navToggle['"]\)/, path);
    const toggle = content.match(/<button [^>]*id="navToggle"[^>]*>([\s\S]*?)<\/button>/);
    assert.match(toggle?.[1] ?? '', /<span class="menu-label">Menu<\/span>/, path);
  }
  for (const [name, anchor] of [['syarat', 'jasa'], ['syarat', 'kontak'], ['privasi', 'brief']]) {
    assert.ok(home.includes('href="/' + name + '#' + anchor + '"'));
    assert.ok(read(name + '.html').includes('id="' + anchor + '"'));
  }
  assert.match(home, /<form [^>]*id="briefForm"[^>]*action="mailto:vivastic\.id@gmail\.com"/);
});

test('verifikasi memakai merek dan privasi situs tanpa membuat ID layanan pihak lain', () => {
  for (const path of ['index.html', 'assets/js/cf-gate.js']) {
    const content = read(path);
    assert.match(content, /<h1>VIVASTIC<\/h1>/);
    assert.match(content, /href="\/privasi"/);
    assert.doesNotMatch(content, /data-cf-ray|\brayId\b|Just a moment\.\.\.<\/title>/);
  }
});

test('semua gerbang memuat terjemahan dan memverifikasi pada origin situs', () => {
  const templates = [...readdirSync(root).filter(name => name.endsWith('.html')), ...details];
  for (const path of templates) {
    const content = read(path);
    if (!content.includes('cf-gate.js')) continue;
    assert.match(content, /cf-gate-i18n\.js[\s\S]*cf-gate\.js/, path);
    for (const [, endpoint] of content.matchAll(/verifyEndpoint:\s*['"]([^'"]+)['"]/g)) {
      assert.equal(endpoint, '/api/verify-turnstile', path);
    }
  }
  assert.doesNotMatch(read('404.html'), /(?:src|href)="assets\//);
});

test('distribusi tidak memuat konfigurasi pribadi, arsip kreatif, atau sumber server', {
  skip: !existsSync(new URL('dist/home.html', root)) && 'Jalankan npm run build dahulu',
}, () => {
  const names = readdirSync(new URL('dist/', root));
  for (const name of ['domains', 'assets-original', 'design-system', 'functions', 'email-src', 'backend', 'scripts']) {
    assert.ok(!names.includes(name), name);
  }
  assert.deepEqual(names.filter(name => /\.(?:md|mjs|sh)$/i.test(name)), []);
  assert.ok(read('dist/llms.txt').includes(profile.name));
  assert.ok(existsSync(new URL('dist/assets/img/vivastic-studio.jpg', root)));
});
