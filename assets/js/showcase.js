import { onScrollFrame } from './scroll-manager.js';
import { reduced, canAnimate } from './editions.js';

// Satu perpindahan sampul, dalam milidetik. Fase bertambah satu setiap sampul
// berikutnya tiba di depan, lalu melambat di sana supaya judulnya terbaca.
const STEP = 3600;
const settle = phase => phase - .84 * Math.sin(phase * Math.PI * 2) / (Math.PI * 2);

function initShowcase(gallery) {
  const mark = gallery.querySelector('.orbit-mark');
  const canvas = mark.querySelector('canvas');
  const covers = [...gallery.querySelectorAll('.orbit-ring li')];
  const tide = gallery.querySelector('.tide');
  const touch = matchMedia('(pointer: coarse)');
  const count = covers.length;

  let width = 0;
  let size = 0;
  let phase = 0;
  let pace = 1;
  let push = 0;
  let frame = 0;
  let last = 0;
  let painted = 0;
  let visible = false;
  let held = false;
  let release;
  let goal = null;
  let draw = null;
  let attempted = false;
  let waiting;
  let scrolled = window.scrollY;

  function place() {
    const reach = width * (width < 760 ? .64 : .54);
    const turn = settle(phase);
    covers.forEach((cover, slot) => {
      const angle = (slot - turn) * Math.PI * 2 / count;
      const near = Math.cos(angle);
      const side = Math.sin(angle);
      const depth = (near + 1) / 2;
      const scale = .5 + .58 * depth * depth;
      const x = side * reach;
      const y = (near * .15 - .1 - .05 * side) * size;
      cover.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) perspective(1100px) rotateY('
        + (-side * 38).toFixed(2) + 'deg) rotate(' + (side * 9 - 2 * near).toFixed(2) + 'deg) scale(' + scale.toFixed(4) + ')';
      // Sampul di sisi jauh melintas di belakang ombak dan monogram.
      cover.style.zIndex = near > 0 ? 40 + Math.round(near * 9) : 10 + Math.round((near + 1) * 5);
      cover.firstElementChild.firstElementChild.style.opacity = (.34 + .66 * Math.min(1, depth * 1.7)).toFixed(3);
    });
    const drift = Math.sin(phase * .9) * .5 + (scrollOffset() * 1.3);
    tide.style.setProperty('--sway', (drift * width * .035).toFixed(1) + 'px');
    return turn;
  }

  function scrollOffset() {
    const box = gallery.getBoundingClientRect();
    return Math.max(-1, Math.min(1, (box.top + box.height / 2 - innerHeight / 2) / innerHeight));
  }

  function render(now) {
    frame = 0;
    if (!visible || document.hidden || !canAnimate()) return rest();
    const delta = Math.min(60, now - last);
    last = now;
    pace += ((held ? 0 : 1) - pace) * (1 - Math.exp(-delta / 190));
    if (goal === null) {
      phase += delta / STEP * pace + push * delta / 900;
    } else {
      phase += (goal - phase) * (1 - Math.exp(-delta / 170));
    }
    push *= Math.exp(-delta / 260);
    const turn = place();
    // Model WebGL cukup diperbarui 30 kali per detik. Sampul tetap mengikuti layar.
    if (draw && now - painted > 31) {
      painted = now;
      const swing = Math.sin(turn * Math.PI * 2 / count);
      draw({
        yaw: .3 - swing * .34,
        pitch: .1 + Math.cos(now / 1700) * .06,
        shine: .5 + swing * .42,
        spread: Math.max(0, scrollOffset()) * .16 + Math.min(.1, Math.abs(push) * .1),
      });
      gallery.classList.add('is-rendered');
    }
    frame = requestAnimationFrame(render);
  }

  function rest() {
    cancelAnimationFrame(frame);
    frame = 0;
    if (canAnimate()) return;
    gallery.classList.remove('is-turning', 'is-rendered');
    tide.style.removeProperty('--sway');
    for (const cover of covers) {
      cover.style.removeProperty('transform');
      cover.style.removeProperty('z-index');
      cover.querySelector('img').style.removeProperty('opacity');
    }
  }

  function sync() {
    if (!visible || document.hidden || !canAnimate()) return rest();
    gallery.classList.add('is-turning');
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(render);
    // Konteks WebGL pertama bisa menahan guliran. Tunggu jari berhenti dulu.
    clearTimeout(waiting);
    if (!attempted) waiting = setTimeout(enable, touch.matches ? 360 : 0);
  }

  async function enable() {
    if (attempted || !visible || !canAnimate()) return;
    attempted = true;
    try {
      const { createGlass } = await import('./glass.js');
      draw = await createGlass(canvas);
    } catch {
      draw = null;
    }
  }

  const hold = (state, wait = 0) => {
    clearTimeout(release);
    if (wait) release = setTimeout(() => { held = state; }, wait);
    else held = state;
  };
  for (const [slot, cover] of covers.entries()) {
    const link = cover.querySelector('a');
    link.addEventListener('click', () => {
      const study = document.getElementById(link.hash.slice(1))?.querySelector('details');
      if (study) study.open = true;
    });
    // Tab membawa sampul yang difokus ke depan, bukan mencari sampul yang bergerak.
    link.addEventListener('focus', () => {
      if (!link.matches(':focus-visible')) return;
      goal = Math.round((phase - slot) / count) * count + slot;
    });
    link.addEventListener('blur', () => { goal = null; });
    cover.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') hold(true); });
    cover.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') hold(false); });
  }
  gallery.addEventListener('pointerdown', event => { if (event.pointerType !== 'mouse') hold(true); }, { passive: true });
  for (const type of ['pointerup', 'pointercancel']) {
    window.addEventListener(type, event => { if (held && event.pointerType !== 'mouse') hold(false, 700); }, { passive: true });
  }

  if (!window.IntersectionObserver || !window.ResizeObserver) return;
  new ResizeObserver(() => {
    width = gallery.clientWidth;
    size = gallery.clientHeight;
    const density = Math.min(2, devicePixelRatio);
    const pixels = Math.min(touch.matches ? 660 : 1100, Math.round(mark.clientWidth * density));
    if (pixels && canvas.width !== pixels) canvas.width = canvas.height = pixels;
    if (canAnimate()) place();
  }).observe(gallery);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }, { rootMargin: '80px 0px' }).observe(gallery);

  onScrollFrame(({ y }) => {
    if (visible) push = Math.max(-2.2, Math.min(2.2, push + (y - scrolled) / 420));
    scrolled = y;
  });
  reduced.addEventListener('change', sync);
  navigator.connection?.addEventListener?.('change', sync);
  document.addEventListener('visibilitychange', sync);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    draw = null;
    gallery.classList.remove('is-rendered');
  });
  canvas.addEventListener('webglcontextrestored', () => {
    attempted = false;
    enable();
  });
}

const gallery = document.getElementById('showcase');
if (gallery) initShowcase(gallery);
