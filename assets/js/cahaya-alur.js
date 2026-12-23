// Urutan dunia titik cahaya, dalam satuan tinggi layar. Nol berarti belum digulir.
// Di antara dua perpindahan, bentuknya diam supaya teksnya sempat dibaca.
// Bentuk: 0 ikon komputer, 1 anak kucing, 2 rak, 3 hamparan suara, 4 headphone, 5 debu, 6 monogram.
export const scenes = [
  { start: -1, end: 0, style: 0 },
  { start: .55, end: 1.12, style: 1 },
  { start: 1.68, end: 2.2, style: 2 },
  { start: 2.7, end: 3.3, style: 0 },
  { start: 4.0, end: 4.46, style: 3 },
  { start: 5.7, end: 6.3, style: 4 },
];
export const length = 6.8;
export const reel = { start: 4.16, end: 5.92 };

export const unit = value => Math.max(0, Math.min(1, value));
export function smooth(value) {
  const t = unit(value);
  return t * t * (3 - 2 * t);
}

export function sceneAt(position) {
  let index = scenes.length - 1;
  while (index && position < scenes[index].start) index--;
  const { start, end, style } = scenes[index];
  return { from: index, to: index + 1, style, step: unit((position - start) / (end - start)) };
}

// Teks masuk setelah bentuknya hampir jadi dan pergi sebelum titiknya lepas.
export function captionAt(position, index) {
  const enter = scenes[index].end - .26;
  const leave = (scenes[index + 1]?.start ?? Infinity) + .04;
  const span = Math.min(leave, length) - enter;
  return {
    enter: unit((position - enter) / .24),
    opacity: smooth((position - enter) / .1) * (1 - smooth((position - leave + .16) / .16)),
    travel: unit((position - enter) / span) * 2 - 1,
  };
}

// Posisi gulir yang aman untuk membaca satu adegan.
export function restAt(index) {
  if (!index) return 0;
  return ((scenes[index].end) + (scenes[index + 1]?.start ?? length)) / 2;
}
