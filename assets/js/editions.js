// Meja, laci sampul dan tautan studi kasus memakai katalog yang sama, urutannya mengikuti
// proyek di beranda. Yang pertama masuk sendiri ke komputer waktu halaman dibuka.
// `tulisan` ditulis di label disketnya. `perintah` dan `jawaban` paling panjang 15 huruf per
// baris supaya terbaca di ponsel. Isinya contoh, bentuknya mengikuti bot atau demo aslinya.
// `kerja` melanjutkan judul beranda "Biar sistem yang …", jadi hanya berisi hal yang memang
// dikerjakan proyeknya, paling panjang 20 huruf supaya muat satu baris di ponsel.
// `fakta` tampil sebagai stiker di foto proyek di beranda, jadi harus benar untuk proyek aslinya.
export const editions = [
  { id: 'spareparts', title: 'Spareparts Inventory', category: 'Sistem inventaris', color: '#98bcf9',
    kerja: ['mencatat stok', 'mengirim rekap pagi'],
    fakta: 'Dicek lewat Telegram', tulisan: 'stok', disket: '#3550b4', perintah: '/cekstok nozzle', jawaban: ['Nozzle injektor', 'Stok 4 unit', 'MENIPIS'],
    keterangan: 'Contoh data. Bot aslinya juga menyebut harga dan lokasi raknya.' },
  { id: 'aura', title: 'AURA X1', category: 'Demo produk 3D', color: '#dde4e9',
    kerja: ['memamerkan produk'],
    fakta: 'Demo 3D', tulisan: 'aura', disket: '#3b444b', perintah: 'ganti warna', jawaban: ['Titanium', 'Grafit', 'SAMPANYE'],
    keterangan: 'Headphone konsep. Di demonya, cangkangnya juga bisa dibuka.' },
  { id: 'mina', title: 'MINA', category: 'Kendali jarak jauh', color: '#fc5720',
    kerja: ['menyalakan komputer', 'memantau komputer'],
    fakta: 'Jalan di laptop lama', tulisan: 'mina', disket: '#e4531f', perintah: 'cek status', jawaban: ['CPU 12%', 'Memori 41%', 'NYALA 3 JAM'],
    keterangan: 'Contoh data. MINA juga menyalakan komputer rumah dari jauh.' },
  { id: 'whatsapp-bot', title: 'WhatsApp Family Assistant', category: 'Bot percakapan', color: '#c3dc74',
    kerja: ['menjawab chat', 'merangkum berita'],
    fakta: 'Diam sampai dipanggil', tulisan: 'chat', disket: '#5f7b2a', perintah: 'VIVASTIC help', jawaban: ['Foto dan gambar', 'Berita dan link', 'TANYA APA SAJA'],
    keterangan: 'Contoh balasan. Diam sampai ada yang memanggil.', belumRilis: true },
];
export const destination = id => id === 'aura' ? '#aura' : '#kisah-' + id;
export const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const canAnimate = () => !reduced.matches && !navigator.connection?.saveData;

// Only the current visit shares a selection. The computer and the footer record both render it.
let current = 0;
const views = new Set();
export function showEdition(index) {
  if (index === current || !editions[index]) return;
  current = index;
  views.forEach(render => render(current));
}
export function watchEdition(render) {
  views.add(render);
  render(current);
}

export function thumbnail(id) {
  const image = new Image(168, 168);
  image.alt = '';
  image.draggable = false;
  image.loading = 'lazy';
  image.src = '/assets/img/thumb-' + id + '.webp';
  return image;
}

