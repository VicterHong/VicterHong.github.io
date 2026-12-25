/**
 * Pembaca naskah blog di docs/blog/*.md.
 *
 * Dipakai generate-blog.mjs (halaman) dan generate-discovery.mjs (sitemap,
 * RSS, llms.txt), supaya daftar artikelnya selalu sama di semua tempat.
 *
 * Markdown yang didukung sengaja sedikit: subjudul ##, paragraf, daftar - dan
 * 1., kutipan >, `kode`, **tebal** dan [tautan](alamat). Semua teks di-escape
 * lebih dulu, jadi HTML di dalam naskah tampil sebagai tulisan biasa.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SUMBER = join(ROOT, 'docs', 'blog');

export const TOPIK = ['Untuk klien', 'Proyek', 'Rekayasa', 'Keamanan'];
const WAJIB = ['judul', 'ringkasan', 'tanggal', 'topik', 'sampul', 'alt'];
const KATA_PER_MENIT = 200;

export const escHtml = (teks) => String(teks)
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export const jadiSlug = (teks) => teks.toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function tautan(label, alamat) {
  if (!/^(?:\/(?!\/)|https:\/\/|mailto:|#)/.test(alamat)) throw Error(`alamat tautan tidak diizinkan: ${alamat}`);
  const luar = alamat.startsWith('https://') ? ' rel="noopener"' : '';
  return `<a href="${alamat}"${luar}>${label}</a>`;
}

function sebaris(teks) {
  // Potongan `kode` dipisahkan dulu supaya isinya tidak dibaca sebagai markdown.
  return escHtml(teks).split(/(`[^`]+`)/).map((bagian) => {
    if (/^`[^`]+`$/.test(bagian)) return `<code>${bagian.slice(1, -1)}</code>`;
    const jadi = bagian
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, alamat) => tautan(label, alamat))
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    if (/\*\*|\]\(/.test(jadi)) throw Error(`tanda tebal atau tautan tidak lengkap: ${teks.slice(0, 60)}`);
    return jadi;
  }).join('');
}

function blok(potongan) {
  const baris = potongan.split('\n');
  const semua = (pola) => baris.every((b) => pola.test(b));
  const butir = (pola) => baris.map((b) => `<li>${sebaris(b.replace(pola, ''))}</li>`).join('');
  if (semua(/^- /)) return `<ul>${butir(/^- /)}</ul>`;
  if (semua(/^\d+\. /)) return `<ol>${butir(/^\d+\. /)}</ol>`;
  if (semua(/^> ?/)) return `<blockquote><p>${sebaris(baris.map((b) => b.replace(/^> ?/, '')).join(' '))}</p></blockquote>`;
  // Baris yang tampak seperti daftar, subjudul atau kutipan di tengah paragraf akan terbit mentah.
  if (/^(?:#|```|!\[|\||>|[-*+] |\d{1,2}[.)] )/m.test(potongan)) throw Error(`beri baris kosong, atau markdown belum didukung: ${potongan.slice(0, 60)}`);
  return `<p>${sebaris(baris.join(' '))}</p>`;
}

/** Naskah menjadi pembuka dan daftar bagian; setiap ## memulai bagian baru. */
export function uraikan(markdown) {
  const pembuka = [];
  const bagian = [];
  for (const potongan of markdown.trim().split(/\n{2,}/)) {
    const subjudul = potongan.match(/^## (.+)$/);
    if (subjudul) {
      const id = jadiSlug(subjudul[1]);
      if (!id || bagian.some((b) => b.id === id)) throw Error(`subjudul ganda atau kosong: ${subjudul[1]}`);
      bagian.push({ id, judul: subjudul[1], isi: [] });
    } else {
      (bagian.at(-1)?.isi ?? pembuka).push(blok(potongan));
    }
  }
  return { pembuka, bagian };
}

export function bacaNaskah(nama, mentah) {
  const cocok = mentah.replaceAll('\r\n', '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]+)$/);
  if (!cocok) throw Error(`${nama}: bagian data di awal naskah tidak ditemukan`);
  const data = Object.fromEntries(cocok[1].split('\n').map((baris) => {
    const titik = baris.indexOf(':');
    return [baris.slice(0, titik).trim(), baris.slice(titik + 1).trim()];
  }));
  for (const kunci of WAJIB) if (!data[kunci]) throw Error(`${nama}: ${kunci} belum diisi`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.tanggal) || Number.isNaN(Date.parse(data.tanggal))
    || new Date(data.tanggal).toISOString().slice(0, 10) !== data.tanggal) throw Error(`${nama}: tanggal salah`);
  if (!TOPIK.includes(data.topik)) throw Error(`${nama}: topik "${data.topik}" tidak dikenal`);

  const slug = nama.replace(/\.md$/, '');
  if (slug !== jadiSlug(slug) || slug === 'index') throw Error(`${nama}: nama berkas harus huruf kecil dan tanda hubung`);
  const kata = cocok[2].split(/\s+/).filter(Boolean).length;
  return { ...data, slug, menit: Math.max(1, Math.round(kata / KATA_PER_MENIT)), ...uraikan(cocok[2]) };
}

/** Semua artikel, terbaru lebih dulu. */
export function bacaArtikel() {
  const artikel = readdirSync(SUMBER).filter((f) => f.endsWith('.md'))
    .map((f) => bacaNaskah(f, readFileSync(join(SUMBER, f), 'utf8')));
  if (!artikel.length) throw Error('docs/blog belum punya artikel');
  for (const a of artikel) {
    if (!a.sampul.startsWith('/assets/img/') || !existsSync(join(ROOT, a.sampul))) throw Error(`${a.slug}: sampul tidak ditemukan`);
  }
  return artikel.sort((a, b) => b.tanggal.localeCompare(a.tanggal) || a.slug.localeCompare(b.slug));
}
