// The desktop, sleeves and case links share the same catalogue.
export const editions = [
  { id: 'mina', icon: 'MINA', title: 'MINA', category: 'Kendali jarak jauh', color: '#fc5720' },
  { id: 'spareparts', icon: 'STOK', title: 'Spareparts Inventory', category: 'Sistem inventaris', color: '#98bcf9' },
  { id: 'whatsapp-bot', icon: 'CHAT', title: 'WhatsApp Family Assistant', category: 'Bot percakapan, segera hadir', color: '#c3dc74', belumRilis: true },
  { id: 'aura', icon: 'AURA', title: 'AURA X1', category: 'Demo produk 3D', color: '#efe5d0' },
];
export const destination = id => id === 'aura' ? '#aura' : '#case-' + id;
export const reduced = matchMedia('(prefers-reduced-motion: reduce)');
export const canAnimate = () => !reduced.matches && !navigator.connection?.saveData;

// Only the current visit shares a selection. Both the computer and the
// record wall render it, including when the user goes back to the desk.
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
  image.src = '/assets/img/thumb-' + id + '.webp';
  return image;
}

