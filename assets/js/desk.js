import { canAnimate, destination, editions as slides, reduced as motion, showEdition, watchEdition, thumbnail } from './editions.js';
import { createPhosphor } from './phosphor.js';
import { pasangDisket } from './disket.js';
import { pasangLayar } from './layar.js';
import { pasangKataPembuka } from './kata-pembuka.js';
import { pantauRilis } from './rilis.js';

const gallery = document.querySelector('.computer');
const art = gallery.querySelector('.computer-art');
const name = gallery.querySelector('.computer-note a');
const keys = gallery.querySelector('.computer-keys');
const note = gallery.querySelector('#computerNote');
const screen = art.querySelector('.crt');
const display = createPhosphor(screen);
const terminal = pasangLayar(screen);
const fan = document.createElement('span');
fan.className = 'sleeve-stack';
fan.setAttribute('aria-hidden', 'true');
fan.append(...slides.slice(0, 3).reverse().map(project => thumbnail(project.id)));
gallery.closest('.desk').querySelector('.desk-work').prepend(fan);

let index = 0;
let turnId = 0;
let started = false;
let soon = new Set();
let drag;
let swipe = false;
const lens = { x: .6, y: .75, amplitude: 0 };
const canEnter = () => canAnimate() && !!window.WebGL2RenderingContext;

function describe() {
  const { id, keterangan, perintah, jawaban } = slides[index];
  const text = keterangan + (soon.has(id) ? ' Segera hadir.' : '');
  if (note.dataset.text === text) return;
  note.dataset.text = text;
  // Layarnya digambar, jadi pembaca layar mendapat isinya di sini.
  const spoken = document.createElement('span');
  spoken.className = 'computer-sr';
  spoken.textContent = ` Di layar: ${perintah}. ${jawaban.join(', ')}.`;
  note.replaceChildren(text, spoken);
}

// Disket pertama baru masuk setelah halamannya benar-benar dilihat.
const seen = new Promise(resolve => {
  const root = document.documentElement;
  const check = () => { if (!document.hidden && !root.classList.contains('cf-gating')) resolve(); };
  document.addEventListener('visibilitychange', check);
  new MutationObserver((_, watch) => { check(); if (!root.classList.contains('cf-gating')) watch.disconnect(); })
    .observe(root, { attributes: true, attributeFilter: ['class'] });
  check();
});

async function renderEdition(next) {
  const previous = slides[index];
  index = next;
  const project = slides[index];
  const demo = project.id === 'aura';
  gallery.dataset.project = project.id;
  describe();
  // Klik komputer membawa pengunjung ke balik layarnya. Tanpa gerak, langsung ke studi kasus.
  const enter = canEnter();
  const study = demo ? 'Buka demo' : 'Buka studi kasus';
  name.textContent = enter ? 'Lihat di balik layarnya' : study;
  art.href = name.href = enter ? '#cahaya' : destination(project.id);
  name.setAttribute('aria-label', enter ? 'Lihat di balik layarnya: ' + project.title : study + ' ' + project.title);
  art.setAttribute('aria-label', name.getAttribute('aria-label'));
  if (started && previous === project) return;
  // Layarnya baru menyala setelah disketnya duduk. Disket berikutnya membatalkan giliran ini.
  const mine = ++turnId;
  started = true;
  await seen;
  if (mine !== turnId) return;
  const bounds = art.getBoundingClientRect();
  const visible = bounds.bottom > 0 && bounds.top < innerHeight;
  terminal.kosongkan();
  display();
  screen.classList.add('is-loading');
  await disks.masukkan(index, !visible || !canAnimate());
  if (mine !== turnId) return;
  screen.classList.remove('is-loading');
  if (visible) await display(project.id);
  if (mine === turnId) terminal.jalankan(project);
}

// Pilihan pengunjung diumumkan ke pembaca layar, disket yang masuk sendiri tidak.
function choose(next) {
  note.setAttribute('aria-live', 'polite');
  showEdition(next);
  tahan();
}
const turn = step => choose((index + step + slides.length) % slides.length);

const disks = pasangDisket(gallery, slides, i => {
  choose(i);
  ripple(.34 + i * .092, .86);
});
pantauRilis(list => { soon = list; describe(); });
watchEdition(renderEdition);
motion.addEventListener('change', () => renderEdition(index));
const tahan = pasangKataPembuka(gallery.closest('.desk').querySelector('.desk-judul'), gallery.querySelector('.computer-jeda'), next => {
  note.removeAttribute('aria-live');
  showEdition(next);
});
gallery.addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  turn(event.key === 'ArrowRight' ? 1 : -1);
  if (keys.contains(event.target)) disks.kunci[index].focus({ preventScroll: true });
});
art.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  swipe = false;
  art.setPointerCapture(event.pointerId);
});
art.addEventListener('pointerup', event => {
  if (event.pointerId !== drag?.id) return;
  const dx = event.clientX - drag.x;
  swipe = Math.abs(dx) > Math.max(34, Math.abs(event.clientY - drag.y));
  if (swipe) turn(dx < 0 ? 1 : -1);
  drag = undefined;
});
art.addEventListener('pointercancel', () => {
  drag = undefined;
  rest();
});
gallery.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link) return;
  if (event.detail && link === art && swipe) return event.preventDefault();
});

const desk = gallery.closest('.desk');
const picture = art.querySelector('img');
const canvas = art.querySelector(':scope > canvas');
const slot = art.querySelector('.mesin-celah');
let draw, loading, frame, last;
let x = 0, y = 0, targetX = 0, targetY = 0;
const canTilt = () => canAnimate() && !!window.WebGL2RenderingContext && !desk.classList.contains('crossing');

function rest() {
  cancelAnimationFrame(frame);
  frame = x = y = targetX = targetY = 0;
  lens.amplitude = 0;
  canvas.hidden = true;
  art.classList.remove('has-depth');
  screen.style.removeProperty('transform');
  slot.style.removeProperty('translate');
}

function render(now) {
  frame = 0;
  if (!canTilt() || document.hidden) return rest();
  const elapsed = Math.min(50, now - last || 16);
  last = now;
  lens.amplitude *= Math.exp(-elapsed / 184);
  x += (targetX - x) * .18;
  y += (targetY - y) * .18;
  const moving = lens.amplitude > .02 || Math.abs(targetX - x) + Math.abs(targetY - y) > .003;
  if (!moving && !targetX && !targetY) return rest();
  draw(x, y, lens, now);
  canvas.hidden = false;
  art.classList.add('has-depth');
  if (moving) frame = requestAnimationFrame(render);
}

async function requestDraw() {
  if (!loading) {
    loading = true;
    try {
      const { createDesk } = await import('./desk-depth.js');
      draw = await createDesk(canvas, picture, screen, slot);
    } catch { return rest(); }
  }
  if (draw && !frame && canTilt()) frame = requestAnimationFrame(render);
}
function ripple(u, v) {
  if (!canTilt()) return;
  lens.x = u;
  lens.y = v;
  lens.amplitude = 1;
  requestDraw();
}
desk.addEventListener('pointermove', event => {
  if (!canTilt()) return;
  if (event.pointerType === 'touch' && (!drag || Math.abs(event.clientX - drag.x) <= Math.max(10, Math.abs(event.clientY - drag.y)))) return;
  if (event.pointerType !== 'touch') {
    const rect = desk.getBoundingClientRect();
    targetX = 2 * (event.clientX - rect.left) / rect.width - 1;
    targetY = 2 * (event.clientY - rect.top) / rect.height - 1;
  }
  if (art.contains(event.target)) {
    const bounds = art.getBoundingClientRect();
    ripple((event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height);
  } else if (draw) requestDraw();
});
desk.addEventListener('pointerleave', () => {
  targetX = targetY = 0;
  if (draw && !frame) frame = requestAnimationFrame(render);
});
canvas.addEventListener('webglcontextlost', () => {
  draw = undefined;
  rest();
});
window.addEventListener('resize', rest);
window.addEventListener('hashchange', rest);
document.addEventListener('visibilitychange', rest);
motion.addEventListener('change', rest);
navigator.connection?.addEventListener?.('change', rest);
