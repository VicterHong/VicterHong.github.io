import { initControls, animateControl } from './controls.js';
import { canAnimate, reduced } from './editions.js';
import { initPassage } from './passage.js';

function initLetterpress(title) {
  const letters = [];
  for (const line of title.children) {
    const word = line.firstChild;
    if (word.nodeType !== Node.TEXT_NODE) continue;
    const parts = Array.from(word.data, character => {
      const part = document.createElement('span');
      part.textContent = character;
      letters.push(part);
      return part;
    });
    word.replaceWith(...parts);
  }

  const shapes = [
    'M10 6C1-4-4 11 6 10C-4 20 11 25 10 15C20 25 25 10 15 10C25 0 10-4 10 6Z',
    'M10.5 8C3-3 18-3 10.5 8C21-3 24 12 13 10C26 10 17 22 12 13C17 24 4 24 9 13C4 22-5 10 8 10C-3 12 0-3 10.5 8Z',
    'M10.5 21C-2 16-1 3 1 2Q6 3 8 8Q7 1 10.5 0Q14 1 13 8Q15 3 20 2C22 3 23 16 10.5 21Z',
  ];
  let busy = false;
  function bloom() {
    if (busy || !canAnimate() || document.hidden || !title.getClientRects().length) return;
    busy = true;
    letters.forEach((letter, i) => {
      const flower = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const petals = document.createElementNS(flower.namespaceURI, 'path');
      petals.setAttribute('d', shapes[i % shapes.length]);
      flower.setAttribute('viewBox', '0 0 21 21');
      flower.setAttribute('aria-hidden', 'true');
      flower.classList.add('petals');
      flower.append(petals);
      letter.append(flower);
      const delay = i * 30;
      const options = { duration: 470, delay, easing: 'cubic-bezier(.25,.6,.3,1)' };
      letter.animate([
        { color: 'var(--ink)' }, { color: 'transparent', offset: .14 },
        { color: 'transparent', offset: .37 }, { color: 'var(--ink)' },
      ], options);
      const animation = flower.animate([
        { transform: 'translate(-50%, -35%) scale(.15) rotate(-80deg)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1) rotate(0deg)', opacity: 1, offset: .24 },
        { transform: 'translate(-24%, -145%) scale(.52) rotate(98deg)', opacity: .95, offset: .64 },
        { transform: 'translate(-5%, -210%) scale(.08) rotate(158deg)', opacity: 0 },
      ], { ...options, fill: 'backwards' });
      animation.onfinish = animation.oncancel = () => {
        flower.remove();
        if (i === letters.length - 1) busy = false;
      };
    });
  }
  title.addEventListener('pointerenter', bloom);
  title.addEventListener('pointerdown', bloom);
  const start = () => {
    if (title.getBoundingClientRect().bottom > 0 && !location.hash) bloom();
  };
  if (document.documentElement.classList.contains('cf-gating')) {
    const watch = new MutationObserver(() => {
      if (document.documentElement.classList.contains('cf-gating')) return;
      watch.disconnect();
      start();
    });
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  } else start();
}

initLetterpress(document.querySelector('.desk-name'));
initControls();
initPassage();

function walkthrough(layer, source, returning = false) {
  const hero = document.querySelector('#studio');
  const box = hero.getBoundingClientRect();
  const screen = hero.querySelector('.crt').getBoundingClientRect();
  const top = returning ? 0 : box.y;
  const cx = screen.x + screen.width / 2, cy = screen.y + screen.height / 2;
  const zoom = Math.max(innerWidth / screen.width, innerHeight / screen.height) * 1.46;
  const scene = hero.cloneNode(true);
  for (const el of scene.querySelectorAll('[id], [href], canvas, .petals')) {
    if (el.matches('canvas,.petals')) el.remove();
    else {
      el.removeAttribute('id');
      el.removeAttribute('href');
    }
  }
  scene.removeAttribute('id');
  scene.querySelector('.computer-art').classList.remove('has-depth');
  scene.querySelector('.crt').style.removeProperty('transform');
  scene.querySelector('.crt svg').style.removeProperty('opacity');
  scene.style.transformOrigin = cx + 'px ' + (cy - box.y) + 'px';
  scene.style.top = top + 'px';
  scene.style.position = 'relative';
  layer.style.background = 'var(--paper)';
  layer.append(scene);
  if (source.matches('.desk-work')) animateControl(scene.querySelector('.desk-work'), true);
  const end = 'translate(' + (innerWidth / 2 - cx) + 'px,' + (innerHeight / 2 - (cy - box.y + top)) + 'px) scale(' + zoom + ')';
  const camera = scene.animate([{ transform: 'none' }, { transform: end }], {
    duration: returning ? 820 : 720, direction: returning ? 'reverse' : 'normal',
    easing: 'cubic-bezier(.72,.02,.3,1)', fill: 'both',
  });
  if (returning) {
    camera.onfinish = () => release(layer);
    return;
  }
  layer.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 310, delay: 425, easing: 'ease-in-out', fill: 'forwards',
  }).onfinish = () => release(layer);
}

function rift(layer) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return release(layer);
  const unit = Math.max(3, Math.round(innerWidth / 360));
  const w = canvas.width = Math.ceil(innerWidth / unit);
  const h = canvas.height = Math.ceil(innerHeight / unit);
  canvas.style.cssText = 'width:100%;height:100%;image-rendering:pixelated';
  layer.append(canvas);
  const start = performance.now();
  function tick(now) {
    if (!layer.isConnected) return;
    const t = Math.min(1, Math.max(0, (now - start) / 740));
    if (t === 1) return release(layer);
    const opening = Math.max(0, (t - .25) / .75);
    const radius = (1 - Math.cos(opening * Math.PI)) * w * .3;
    ctx.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const v = y / h;
      const noise = Math.sin(y * 313 + Math.floor(t * 24));
      const seam = w * (.5 + .036 * Math.sin(v * 6 - t * 6)) + noise * 1.8;
      const gap = Math.floor(radius * (1.07 - .16 * Math.abs(2 * v - 1)) + Math.max(0, t * 9 - 1));
      const left = Math.round(seam - gap), right = left + gap * 2;
      ctx.fillStyle = '#141512';
      ctx.fillRect(0, y, left, 1);
      ctx.fillRect(right, y, w - right, 1);
      for (const side of [-1, 1]) {
        const x = side < 0 ? left : right;
        ctx.fillStyle = '#ff6325';
        ctx.fillRect(x, y, side * 2, 1);
        ctx.fillRect(x + side * Math.round(4 + 9 * noise), y, 1, 1);
        ctx.fillStyle = '#fff2c4';
        if (noise > -.5) ctx.fillRect(x, y, side, 1);
      }
    }
    requestAnimationFrame(tick);
  }
  tick(start);
}

// Keep the actual link navigation: the URL, history, :target and focus
// belong to the browser. A disposable, inert layer covers the instant jump.
let pass;
function release(layer) {
  layer.remove();
  if (pass === layer) pass = null;
}
function endPass() { if (pass) release(pass); }
document.addEventListener('click', event => {
  const link = event.target.closest?.('a[href^="#"]');
  if (!link || event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const zoom = link.matches('.desk-work, .computer-art, .computer-caption a');
  const leaving = link.matches('.cahaya-kembali');
  const returning = leaving || link.matches('.footer-signature');
  if (!zoom && !returning && !link.matches('.pressing, .play-record, .aura-art, .orbit-ring a, a[href="#aura"]')) return;
  if (!canAnimate() || !document.getElementById(link.hash.slice(1))) return;
  endPass();
  pass = document.createElement('div');
  pass.inert = true;
  pass.className = 'scene-pass';
  pass.setAttribute('aria-hidden', 'true');
  document.body.append(pass);
  if (leaving) {
    // Meja belum tergambar selama dunia cahaya terbuka. Pindah dulu, baru ukur kameranya.
    event.preventDefault();
    location.hash = link.hash;
  }
  if (zoom || returning) walkthrough(pass, link, returning);
  else rift(pass);
});
for (const event of ['pagehide', 'resize', 'pointerdown', 'wheel', 'keydown']) {
  window.addEventListener(event, endPass, { passive: true });
}
reduced.addEventListener('change', endPass);
navigator.connection?.addEventListener?.('change', endPass);
