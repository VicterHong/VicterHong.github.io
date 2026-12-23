/** Proyek yang disimpan pengguna untuk dibaca lagi nanti. */
import { getDb, now } from './db.mjs';
import { listProjects } from './projects.mjs';

// AURA hanya demo di beranda, jadi tidak ada di daftar proyek berizin.
const TAMBAHAN = [{ slug: 'aura', name: 'AURA X1' }];

export const proyekBisaDisimpan = () => [...listProjects(), ...TAMBAHAN];

export function daftarTersimpan(userId) {
  const nama = new Map(proyekBisaDisimpan().map((p) => [p.slug, p.name]));
  return getDb()
    .prepare('SELECT project_slug, disimpan_at FROM proyek_tersimpan WHERE user_id = ? ORDER BY disimpan_at DESC')
    .all(userId)
    // Proyek yang sudah ditarik dari situs tidak punya halaman untuk dibuka.
    .filter((b) => nama.has(b.project_slug))
    .map((b) => ({ slug: b.project_slug, nama: nama.get(b.project_slug), disimpanPada: b.disimpan_at }));
}

/** Mengembalikan false kalau proyeknya tidak dikenal. */
export function aturTersimpan(userId, slug, simpan) {
  if (!proyekBisaDisimpan().some((p) => p.slug === slug)) return false;
  if (simpan) {
    getDb().prepare('INSERT OR IGNORE INTO proyek_tersimpan (user_id, project_slug, disimpan_at) VALUES (?, ?, ?)')
      .run(userId, slug, now());
  } else {
    getDb().prepare('DELETE FROM proyek_tersimpan WHERE user_id = ? AND project_slug = ?').run(userId, slug);
  }
  return true;
}
