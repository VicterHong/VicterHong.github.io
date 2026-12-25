import { canAnimate } from './editions.js';

// Every square comes from one contact sheet; image pixels are copied only
// while a row is entering or being inspected, never on idle scroll.
export function initCollage(list) {
  const sheet = new Image();
  const plates = Array.from(list.querySelectorAll('.service-plate'));
  const runs = new WeakMap();
  const mobile = matchMedia('(pointer: coarse)');
  const visible = new Set();
  function play(canvas) {
    if (!sheet.naturalWidth || !visible.has(canvas)) return;
    // The mobile plate is only 52–80 CSS pixels. Keep coordinates in the
    // print's 320-unit space, but avoid rasterising the full sheet each time.
    const size = Math.min(320, 4 * Math.ceil(canvas.clientWidth * Math.min(devicePixelRatio, 2) / 4));
    if (!size) return;
    if (canvas.width !== size) canvas.width = canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) return;
    canvas.dataset.printed = '';
    context.setTransform(size / 320, 0, 0, size / 320, 0, 0);
    const index = Number(canvas.dataset.gambar);
    const x = index % 3 * 400, y = Math.floor(index / 3) * 400;
    const start = performance.now();
    let last = -Infinity;
    cancelAnimationFrame(runs.get(canvas));
    function draw(now) {
      const time = (now - start) / 720;
      if (!canAnimate() || time >= 1 || document.hidden || !visible.has(canvas)) {
        context.drawImage(sheet, x, y, 400, 400, 0, 0, 320, 320);
        runs.delete(canvas);
        return;
      }
      if (mobile.matches && now - last < 32) {
        runs.set(canvas, requestAnimationFrame(draw));
        return;
      }
      last = now;
      context.clearRect(0, 0, 320, 320);
      for (let i = 0; i < 16; i++) {
        const col = i % 4, row = Math.floor(i / 4);
        const wait = ((i * 7 + index * 5) % 16) * .023;
        const t = Math.min(1, Math.max(0, (time - wait) / .65));
        const slip = Math.round(78 * Math.pow(1 - t, 3));
        const offset = slip * ((col + row) % 2 ? -1 : 1);
        const dx = col * 80 + (row % 2 ? offset : 0);
        const dy = row * 80 + (row % 2 ? 0 : offset);
        if (t < .16) {
          context.fillStyle = ['#e95520', '#ebe2cd', '#363734', '#9ab7e6'][(i + index) % 4];
          context.fillRect(dx, dy, 80, 80);
        } else context.drawImage(sheet, x + col * 100, y + row * 100, 100, 100, dx, dy, 80, 80);
      }
      runs.set(canvas, requestAnimationFrame(draw));
    }
    draw(start);
  }

  let loaded;
  function reveal(plate) {
    if (!loaded) {
      sheet.src = '/assets/img/contact-sheet.webp';
      loaded = sheet.decode().catch(() => {});
    }
    loaded.then(() => play(plate));
  }
  const observer = window.IntersectionObserver && new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        visible.add(entry.target);
        if (!entry.target.hasAttribute('data-printed')) reveal(entry.target);
      } else visible.delete(entry.target);
    }
  }, { rootMargin: '50px' });
  for (const plate of plates) {
    if (observer) observer.observe(plate);
    else {
      visible.add(plate);
      reveal(plate);
    }
    const row = plate.closest('.service-row');
    row.addEventListener('pointerenter', event => {
      if (event.pointerType !== 'touch') play(plate);
    });
    row.addEventListener('focusin', event => {
      if (event.target.matches(':focus-visible')) play(plate);
    });
  }
}
