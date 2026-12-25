#!/usr/bin/env node
/**
 * Buka setiap halaman di banyak ukuran layar dan cari tampilan yang pecah.
 *
 *   node scripts/cek-tampilan.mjs                      semua halaman, semua ukuran
 *   node scripts/cek-tampilan.mjs --halaman=home,hire  sebagian halaman
 *   node scripts/cek-tampilan.mjs --ukuran=320x568     satu ukuran
 *   node scripts/cek-tampilan.mjs --cookie             bilah cookie dibiarkan terbuka
 *   node scripts/cek-tampilan.mjs --gerak              animasi dibiarkan menyala
 *
 * BASE_URL menunjuk ke server yang menyajikan situs (bawaan http://127.0.0.1:8899).
 * SESI boleh berisi nilai header Cookie untuk memeriksa tampilan sesudah masuk.
 * Keluar dengan kode 1 kalau ada temuan.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as jeda } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:8899';
const CHROME = process.env.CHROME ?? join(homedir(), '.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome');
const opsi = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, v]) => [k, v ?? true]));

const UKURAN = ['320x568', '360x640', '390x844', '667x375', '768x1024', '1024x768', '1280x720', '1440x900', '1920x1080'];
const LEWATI = /^(index|demo-)/;
const semuaHalaman = [
  ...readdirSync(ROOT).filter((f) => f.endsWith('.html') && !LEWATI.test(f)).map((f) => existsSync(join(ROOT, f.replace('.html', ''))) ? f : f.replace('.html', '')),
  'blog/',
  ...readdirSync(join(ROOT, 'blog')).filter((f) => f.endsWith('.html') && f !== 'index.html').map((f) => 'blog/' + f.replace('.html', '')),
  ...readdirSync(join(ROOT, 's')).map((f) => `s/${f}/`),
  'akses/',
];
const halaman = opsi.halaman ? opsi.halaman.split(',') : semuaHalaman;
const ukuran = opsi.ukuran ? opsi.ukuran.split(',') : UKURAN;

/** Berjalan di dalam halaman. Mengembalikan daftar temuan sebagai teks. */
function periksa() {
  const temuan = new Set();
  const lebar = document.documentElement.clientWidth;
  const nama = (el) => {
    const kelas = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/)[0] : '';
    return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : kelas} "${(el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 36)}"`;
  };
  const tampak = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true });
  const leluhur = function* (el) { for (let n = el; n && n !== document.documentElement; n = n.parentElement) yield n; };
  // Hiasan, tautan lompat, dan teks khusus pembaca layar yang wadahnya hanya setitik.
  const hias = (el) => el.closest('[aria-hidden="true"], [inert], .skip-link') || [...leluhur(el)].some((n) => {
    const { width, height } = n.getBoundingClientRect();
    return (width < 3 || height < 3) && /hidden|clip/.test(getComputedStyle(n).overflow);
  });
  const bisaGeser = (el) => [...leluhur(el)].some((n) => /auto|scroll/.test(getComputedStyle(n).overflowX) && n.scrollWidth > n.clientWidth + 1);

  // Kalau html atau body memotong ke samping, kelebihannya tidak bisa digeser pengunjung.
  const luber = document.documentElement.scrollWidth - lebar;
  if (luber > 1 && [document.documentElement, document.body].every((n) => !/hidden|clip/.test(getComputedStyle(n).overflowX))) temuan.add(`halaman meluber ${luber}px`);

  const teks = [];
  const pejalan = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = pejalan.nextNode());) {
    const el = node.parentElement;
    if (!node.data.trim() || el.closest('script, style, noscript, svg, option, template') || !tampak(el) || hias(el)) continue;
    const rentang = document.createRange();
    rentang.selectNodeContents(node);
    for (const kotak of rentang.getClientRects()) if (kotak.width > 2 && kotak.height > 2) teks.push({ el, kotak, tinta: { atas: kotak.top + kotak.height * .24, bawah: kotak.bottom - kotak.height * .22 } });
  }

  for (const { el, kotak } of teks) {
    if ((kotak.left < -1 || kotak.right > lebar + 1) && !bisaGeser(el)) temuan.add(`teks keluar layar: ${nama(el)}`);
    for (const wadah of leluhur(el)) {
      const gaya = getComputedStyle(wadah);
      if (gaya.position === 'fixed' || /auto|scroll/.test(gaya.overflowX + gaya.overflowY)) break;
      if (!/hidden|clip/.test(gaya.overflowX + gaya.overflowY) || gaya.textOverflow === 'ellipsis' || gaya.webkitLineClamp !== 'none') continue;
      const batas = wadah.getBoundingClientRect();
      const longgar = parseFloat(gaya.overflowClipMargin) || 0;
      if (/hidden|clip/.test(gaya.overflowX) && (kotak.left < batas.left - longgar - 2 || kotak.right > batas.right + longgar + 2)) temuan.add(`teks terpotong ke samping: ${nama(el)}`);
      // Kotak huruf lebih tinggi daripada hurufnya, jadi seperempat tingginya boleh hilang.
      const sela = kotak.height * .25;
      if (/hidden|clip/.test(gaya.overflowY) && (kotak.top < batas.top - sela || kotak.bottom > batas.bottom + sela)) temuan.add(`teks terpotong ke atas atau bawah: ${nama(el)}`);
    }
  }

  teks.sort((a, b) => a.kotak.top - b.kotak.top);
  for (let i = 0; i < teks.length; i++) {
    const a = teks[i];
    for (let j = i + 1; j < teks.length && teks[j].kotak.top < a.kotak.bottom; j++) {
      const b = teks[j];
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const x = Math.min(a.kotak.right, b.kotak.right) - Math.max(a.kotak.left, b.kotak.left);
      const y = Math.min(a.tinta.bawah, b.tinta.bawah) - Math.max(a.tinta.atas, b.tinta.atas);
      if (x > 3 && y > 3) {
        const melayang = [a.el, b.el].some((el) => [...leluhur(el)].some((n) => /fixed|sticky/.test(getComputedStyle(n).position)));
        if (!melayang) temuan.add(`teks bertumpuk: ${nama(a.el)} dengan ${nama(b.el)}`);
      }
    }
  }

  const angka = (warna) => warna.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0];
  const terang = ([r, g, b]) => [r, g, b].map((c) => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
    .reduce((n, c, i) => n + c * [.2126, .7152, .0722][i], 0);
  // Teks di atas gambar yang bukan leluhurnya tidak bisa dihitung kontrasnya dari CSS.
  const gambar = [...document.querySelectorAll('body *')].filter((n) => /^(IMG|CANVAS|VIDEO|svg)$/.test(n.tagName) || getComputedStyle(n).backgroundImage.includes('url('))
    .map((n) => ({ n, kotak: n.getBoundingClientRect() })).filter(({ kotak }) => kotak.width > 8 && kotak.height > 8);
  const diAtasGambar = (el) => {
    const k = el.getBoundingClientRect(), x = k.left + k.width / 2, y = k.top + k.height / 2;
    return gambar.some(({ n, kotak }) => !n.contains(el) && !el.contains(n) && x > kotak.left && x < kotak.right && y > kotak.top && y < kotak.bottom);
  };
  const latar = (el) => {
    if (diAtasGambar(el)) return null;
    for (const n of leluhur(el)) {
      const gaya = getComputedStyle(n);
      if (gaya.backgroundImage !== 'none' || gaya.backdropFilter !== 'none' || gaya.mixBlendMode !== 'normal') return null;
      const warna = gaya.backgroundColor;
      if (!warna.startsWith('rgb')) return null;
      const [r, g, b, a = 1] = angka(warna);
      if (a === 1) return [r, g, b];
      if (a > 0 || gaya.position === 'absolute' || gaya.position === 'fixed') return null;
    }
    return null;
  };
  for (const el of new Set(teks.map((t) => t.el))) {
    const gaya = getComputedStyle(el);
    const dasar = latar(el);
    if (!dasar || !gaya.color.startsWith('rgb') || el.closest(':disabled')) continue;
    const [r, g, b, a = 1] = angka(gaya.color);
    if (a < 1) continue;
    const [gelap, cerah] = [terang([r, g, b]), terang(dasar)].sort((p, q) => p - q);
    const rasio = (cerah + .05) / (gelap + .05);
    const besar = parseFloat(gaya.fontSize) >= 24 || (parseFloat(gaya.fontSize) >= 18.6 && gaya.fontWeight >= 700);
    if (rasio < (besar ? 3 : 4.5)) temuan.add(`kontras ${rasio.toFixed(1)}: ${nama(el)}`);
  }

  const kendali = [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [role="button"], [role="tab"]')]
    .filter((el) => tampak(el) && !hias(el) && !el.disabled).map((el) => ({ el, kotak: el.getBoundingClientRect() })).filter(({ kotak }) => kotak.width >= 1 && kotak.height >= 1);
  // Tombol kecil masih aman kalau lingkaran 24px di tengahnya tidak menyentuh tombol lain.
  const berdesakan = ({ el, kotak }) => kendali.some((lain) => {
    if (lain.el === el || lain.el.contains(el) || el.contains(lain.el)) return false;
    const x = kotak.left + kotak.width / 2, y = kotak.top + kotak.height / 2;
    return Math.hypot(Math.max(lain.kotak.left - x, 0, x - lain.kotak.right), Math.max(lain.kotak.top - y, 0, y - lain.kotak.bottom)) < 12;
  });
  for (const { el, kotak } of kendali) {
    const dalamKalimat = getComputedStyle(el).display === 'inline';
    const label = el.closest('label') ?? (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`));
    const lebih = getComputedStyle(el, '::after');
    const diperluas = lebih.content !== 'none' && lebih.position === 'absolute';
    if (!dalamKalimat && !label && !diperluas && (kotak.width < 24 || kotak.height < 24) && berdesakan({ el, kotak })) temuan.add(`bidang sentuh ${Math.round(kotak.width)}x${Math.round(kotak.height)}: ${nama(el)}`);
    // Gambar yang bisa ditekan boleh menembus tepi layar, asal tengahnya masih terlihat.
    const tepi = el.textContent.trim() ? 0 : kotak.width / 2;
    if ((kotak.left + tepi < -1 || kotak.right - tepi > lebar + 1) && !bisaGeser(el)) temuan.add(`tombol keluar layar: ${nama(el)}`);
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !/checkbox|radio|range|file|hidden/.test(el.type) && parseFloat(getComputedStyle(el).fontSize) < 16 && lebar < 768) temuan.add(`isian di bawah 16px, iPhone akan memperbesar halaman: ${nama(el)} ${el.name || el.id}`);
  }

  for (const img of document.images) if (img.complete && !img.naturalWidth && img.currentSrc && tampak(img)) temuan.add(`gambar rusak: ${img.currentSrc}`);
  for (const a of document.querySelectorAll('a[href^="#"]')) {
    const id = decodeURIComponent(a.hash.slice(1));
    if (id && !document.getElementById(id) && !window.tujuanKhusus?.has(id)) temuan.add(`tautan tanpa tujuan: #${id}`);
  }
  if (!document.querySelector('h1')) temuan.add('tidak ada h1');
  return [...temuan];
}

/** Tombol yang tertutup elemen lain hanya kelihatan kalau benar-benar digulir ke sana. */
async function tertutup() {
  const temuan = new Set();
  const tunggu = () => new Promise((lanjut) => requestAnimationFrame(() => requestAnimationFrame(lanjut)));
  for (const el of document.querySelectorAll('main a[href], main button, main summary, main input, main select, main textarea, header a[href], header button, footer a[href], footer button')) {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest('[inert], [aria-hidden="true"], .skip-link') || el.disabled) continue;
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    await tunggu();
    const kotak = [...el.getClientRects()].find((k) => k.width > 1 && k.height > 1);
    if (!kotak) continue;
    const x = kotak.left + kotak.width / 2, y = kotak.top + kotak.height / 2;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
    const kena = document.elementFromPoint(x, y);
    const label = kena?.closest('label');
    if (kena && !el.contains(kena) && !kena.contains(el) && label?.control !== el) {
      temuan.add(`tertutup: ${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || el.name || '').trim().slice(0, 30)}" oleh ${kena.tagName.toLowerCase()}.${String(kena.className?.baseVal ?? kena.className).split(' ')[0]}`);
    }
  }
  // Lompat ke setiap bagian: judulnya harus utuh di bawah kepala halaman.
  const kepala = [...document.querySelectorAll('header')].find((h) => /fixed|sticky/.test(getComputedStyle(h).position));
  for (const id of new Set([...document.querySelectorAll('a[href^="#"]')].map((a) => a.hash.slice(1)))) {
    const tujuan = id && document.getElementById(id);
    const judul = tujuan?.checkVisibility() && tujuan.querySelector('h1, h2, h3, summary');
    if (!judul || !kepala) continue;
    tujuan.scrollIntoView({ behavior: 'instant' });
    await tunggu();
    const selisih = judul.getBoundingClientRect().top - kepala.getBoundingClientRect().bottom;
    if (selisih < 0 && selisih > -innerHeight / 2) temuan.add(`judul #${id} tertutup kepala halaman ${Math.round(-selisih)}px`);
  }
  scrollTo({ top: 0, behavior: 'instant' });
  return [...temuan];
}

const profil = mkdtempSync(join(tmpdir(), 'cek-tampilan-'));
const chrome = spawn(CHROME, ['--headless', '--no-sandbox', '--remote-debugging-port=0', `--user-data-dir=${profil}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
process.on('exit', () => { chrome.kill(); rmSync(profil, { recursive: true, force: true }); });
const pintu = await new Promise((ok) => {
  let catatan = '';
  chrome.stderr.on('data', (d) => { const m = (catatan += d).match(/ws:\/\/[^/]+/); if (m) ok(m[0].replace('ws', 'http')); });
});

async function bukaTab() {
  const { webSocketDebuggerUrl } = await (await fetch(`${pintu}/json/new?about:blank`, { method: 'PUT' })).json();
  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((ok) => { ws.onopen = ok; });
  const menunggu = new Map();
  const galat = [];
  let nomor = 0, dimuat;
  ws.onmessage = ({ data }) => {
    const pesan = JSON.parse(data);
    if (pesan.id) { menunggu.get(pesan.id)(pesan); menunggu.delete(pesan.id); }
    if (pesan.method === 'Page.loadEventFired') dimuat?.();
    if (pesan.method === 'Runtime.exceptionThrown') galat.push('galat skrip: ' + (pesan.params.exceptionDetails.exception?.description ?? pesan.params.exceptionDetails.text).split('\n')[0]);
    if (pesan.method === 'Network.responseReceived') {
      const { url, status } = pesan.params.response;
      if (status >= 400 && url.startsWith(BASE) && !url.includes('/api/')) galat.push(`berkas ${status}: ${url.slice(BASE.length)}`);
    }
  };
  const kirim = (method, params = {}) => new Promise((ok) => { menunggu.set(++nomor, ok); ws.send(JSON.stringify({ id: nomor, method, params })); });
  const jalankan = async (fungsi) => {
    const { result } = await kirim('Runtime.evaluate', { expression: `(${fungsi})()`, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const buka = async (url) => { const selesai = new Promise((ok) => { dimuat = ok; }); await kirim('Page.navigate', { url }); await Promise.race([selesai, jeda(15_000)]); };
  return { kirim, jalankan, buka, galat, tutup: () => ws.close() };
}

let jumlah = 0;
for (const nama of halaman) {
  const perTemuan = new Map();
  for (const u of ukuran) {
    const [width, height] = u.split('x').map(Number);
    const tab = await bukaTab();
    await Promise.all(['Page', 'Runtime', 'Network'].map((d) => tab.kirim(`${d}.enable`)));
    await tab.kirim('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
    if (!opsi.gerak) await tab.kirim('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    if (process.env.SESI) await tab.kirim('Network.setExtraHTTPHeaders', { headers: { Cookie: process.env.SESI } });
    await tab.kirim('Page.addScriptToEvaluateOnNewDocument', { source: `try {
      sessionStorage.setItem('cf_clearance_' + location.hostname, String(Date.now()));
      ${opsi.cookie ? '' : "localStorage.setItem('portfolio.consent', JSON.stringify({ v: 1, choices: { analytics: false }, at: Date.now() }));"}
    } catch {}` });
    await tab.buka(`${BASE}/${nama}`);
    await jeda(900);
    // Gulir sekali sampai bawah supaya gambar dan isi yang dimuat belakangan ikut tampil.
    await tab.jalankan(async function gulir() {
      for (let y = 0; y < document.body.scrollHeight; y += innerHeight * .8) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 70)); }
      scrollTo({ top: 0, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 250));
    });
    for (const t of [...await tab.jalankan(periksa), ...await tab.jalankan(tertutup), ...new Set(tab.galat)]) perTemuan.set(t, [...perTemuan.get(t) ?? [], u]);
    await tab.kirim('Page.close');
    tab.tutup();
  }
  console.log(perTemuan.size ? `\n/${nama}` : `/${nama} bersih`);
  for (const [t, di] of perTemuan) { jumlah++; console.log(`  ${t}  [${di.length === ukuran.length ? 'semua ukuran' : di.join(' ')}]`); }
}
console.log(jumlah ? `\n${jumlah} temuan di ${halaman.length} halaman.` : `\nBersih: ${halaman.length} halaman, ${ukuran.length} ukuran.`);
process.exit(jumlah ? 1 : 0);
