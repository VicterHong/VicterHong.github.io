/**
 * Daftar latihan di /arsip. Isinya dibaca dari proyekLatihan supaya nama dan
 * tautan repo tidak ditulis dua kali. Tanpa `repo`, nama tampil sebagai teks:
 * tautan ke repo privat akan mendarat di halaman 404.
 */
import { proyekLatihan } from './data/projects.js';

const node = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = text;
  return el;
};

const host = document.getElementById('arsipDaftar');
for (const project of host ? proyekLatihan : []) {
  const item = node('article', 'archive-item');
  const title = node('h2', '', project.repo ? null : project.name);
  if (project.repo) {
    const link = node('a', '', project.name);
    link.href = project.repo;
    link.target = '_blank';
    link.rel = 'noopener';
    title.append(link);
  }
  item.append(title, node('p', '', project.description), node('p', 'archive-tools', project.stack.join(', ')));
  host.append(item);
}
