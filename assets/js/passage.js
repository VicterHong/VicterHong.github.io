import { onScrollFrame } from './scroll-manager.js';
import { canAnimate, reduced, watchEdition, editions } from './editions.js';

const unit = value => Math.max(0, Math.min(1, value));
function smooth(value) {
  const t = unit(value);
  return t * t * (3 - 2 * t);
}

// The camera moves inside the existing section. The paper edge is the matte:
// the next section and the browser's scroll position stay in normal flow.
export function initPassage() {
  const hero = document.querySelector('#studio');
  initSignature();
  const layout = hero.querySelector('.desk-layout');
  const art = hero.querySelector('.computer-art');
  const copy = hero.querySelector('.desk-copy');
  const bar = hero.querySelector('.computer-bar');
  let lens, active = false;
  function reset() {
    if (!active) return;
    active = false;
    hero.classList.remove('crossing');
    layout.style.removeProperty('opacity');
    for (const element of [art, copy, bar]) {
      for (const key of ['transform', 'opacity', 'pointer-events']) element.style.removeProperty(key);
    }
  }
  function measure() {
    reset();
    // Read the projected screen without a temporary WebGL pointer displacement.
    const frame = hero.getBoundingClientRect();
    const bounds = art.getBoundingClientRect();
    const glass = art.querySelector('.crt');
    const x = glass.offsetLeft + glass.offsetWidth * .5;
    const y = glass.offsetTop + glass.offsetHeight * .5 + glass.offsetWidth * .0755;
    lens = {
      end: frame.bottom + window.scrollY,
      x: bounds.x + x, y: bounds.y + y - frame.y,
      width: glass.offsetWidth, height: glass.offsetHeight,
    };
    art.style.transformOrigin = x + 'px ' + y + 'px';
    update();
  }
  function update() {
    if (!lens?.width || !canAnimate() || window.scrollY > lens.end) return reset();
    const frame = hero.getBoundingClientRect();
    const height = Math.min(innerHeight, frame.height);
    const p = unit((height - frame.bottom) / height);
    if (p <= .015 || frame.bottom <= 0 || hero.querySelector('a:focus-visible,button:focus-visible')) return reset();
    if (!active) hero.classList.add('crossing');
    active = true;
    const follow = smooth((p - .015) / .5);
    const push = smooth((p - .015) / .81);
    const zoom = Math.min(9, Math.max(frame.width / lens.width, height * .53 / lens.height) * 1.15);
    const dx = (frame.width / 2 - lens.x) * follow;
    const dy = (frame.bottom * .52 - frame.top - lens.y) * follow;
    const scale = Math.pow(zoom, push);
    art.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(' + scale + ')';
    layout.style.opacity = 1 - smooth((p - .58) / .33);
    art.style.pointerEvents = p > .26 ? 'none' : '';
    const leave = smooth((p - .025) / .21);
    copy.style.transform = 'translate3d(0,-' + (leave * 10) + '%,0)';
    bar.style.transform = 'translate3d(0,' + (leave * 40) + '%,0)';
    copy.style.opacity = bar.style.opacity = 1 - leave;
    copy.style.pointerEvents = bar.style.pointerEvents = leave > .8 ? 'none' : '';
  }
  measure();
  onScrollFrame(update);
  const watch = new ResizeObserver(measure);
  for (const el of [hero, art, copy, bar]) watch.observe(el);
  hero.addEventListener('focusin', update);
  hero.addEventListener('focusout', () => requestAnimationFrame(update));
  window.addEventListener('pageshow', measure);
  window.addEventListener('resize', measure);
  reduced.addEventListener('change', measure);
  navigator.connection?.addEventListener?.('change', measure);
}

// The last record is the same edition the visitor opened. The two print
// passes share a baseline, so no letters or controls jump when the ink dries.
function initSignature() {
  const signature = document.querySelector('.footer-signature');
  const word = signature.querySelector('.signature-type');
  const record = signature.querySelector('.signature-record');
  const print = new Image(800, 800);
  print.alt = '';
  print.loading = 'lazy';
  record.append(print);
  watchEdition(index => {
    const { id, color } = editions[index];
    record.style.setProperty('--label', color);
    print.src = '/assets/img/sleeve-' + id + '.webp';
  });
  if (!window.IntersectionObserver) return;
  const dots = word.cloneNode(true);
  dots.classList.add('signature-dots');
  dots.setAttribute('aria-hidden', 'true');
  word.after(dots);
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting || entry.intersectionRatio < .28) return;
    observer.disconnect();
    if (canAnimate()) signature.classList.add('printing');
  }, { threshold: .28 });
  observer.observe(word);
  signature.addEventListener('animationend', e => {
    if (e.animationName === 'settle-record') signature.classList.remove('printing');
  });
}

