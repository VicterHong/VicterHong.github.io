import { canAnimate, destination, editions as slides, reduced as motion, showEdition, watchEdition, thumbnail } from './editions.js';
import { createPhosphor } from './phosphor.js';

const gallery = document.querySelector('.computer');
const art = gallery.querySelector('.computer-art');
const name = gallery.querySelector('.computer-caption a');
const keys = gallery.querySelector('.computer-keys');
const title = gallery.querySelector('.crt-title');
const screen = art.querySelector('.crt');
const display = createPhosphor(screen);
const fan = document.createElement('span');
fan.className = 'sleeve-stack';
fan.setAttribute('aria-hidden', 'true');
fan.append(...slides.slice(0, 3).reverse().map(project => thumbnail(project.id)));
gallery.closest('.desk').querySelector('.desk-work').prepend(fan);

let index = 0;
let drag;
let swipe = false;
const lens = { x: .6, y: .75, amplitude: 0 };
const canEnter = () => canAnimate() && !!window.WebGL2RenderingContext;

function renderEdition(next) {
  const previous = slides[index];
  index = next;
  const project = slides[index];
  const demo = project.id === 'aura';
  gallery.dataset.project = project.id;
  title.textContent = project.icon;
  // Klik komputer membawa pengunjung ke balik layarnya. Tanpa gerak, langsung ke studi kasus.
  const enter = canEnter();
  // Teksnya wilayah aria-live. Ubah hanya saat memang berbeda.
  const caption = enter ? 'Nyalakan' : 'Buka';
  if (name.textContent !== caption) name.textContent = caption;
  art.href = name.href = enter ? '#cahaya' : destination(project.id);
  art.setAttribute('aria-label', enter ? 'Nyalakan komputer dan masuk ke dunia ' + project.title
    : (demo ? 'Buka demo ' : 'Buka studi kasus ') + project.title);
  name.setAttribute('aria-label', art.getAttribute('aria-label'));
  for (const [i, key] of Array.from(keys.children).entries()) {
    key.setAttribute('aria-pressed', i === index);
  }
  const bounds = art.getBoundingClientRect();
  if (bounds.bottom > 0 && bounds.top < innerHeight) display(project.id, previous === project ? null : previous.id);
}

function turn(step) {
  showEdition((index + step + slides.length) % slides.length);
}

for (const [i, project] of slides.entries()) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.edition = project.id;
  const sleeve = document.createElement('span');
  sleeve.className = 'mini-sleeve';
  sleeve.append(thumbnail(project.id));
  button.append(sleeve, project.icon);
  button.setAttribute('aria-label', project.icon === project.title
    ? 'Tampilkan ' + project.title : project.icon + ', tampilkan ' + project.title);
  button.addEventListener('click', () => {
    showEdition(i);
    ripple(.34 + i * .092, .86);
  });
  keys.append(button);
}
keys.hidden = false;
watchEdition(renderEdition);
motion.addEventListener('change', () => renderEdition(index));
gallery.addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  turn(event.key === 'ArrowRight' ? 1 : -1);
  if (keys.contains(event.target)) keys.children[index].focus({ preventScroll: true });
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
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const details = document.getElementById(link.hash.slice(1))?.querySelector('details');
  if (details) details.open = true;
});

const desk = gallery.closest('.desk');
const picture = art.querySelector('img');
const canvas = art.querySelector(':scope > canvas');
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
      draw = await createDesk(canvas, picture, screen);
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
