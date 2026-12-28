import { canAnimate, reduced } from './editions.js';

// Read the very same paths the unanimated screen uses, one point per lit phosphor dot.
function sample(group) {
  const tile = document.createElement('canvas');
  tile.width = 200;
  tile.height = 154;
  const brush = tile.getContext('2d', { willReadFrequently: true });
  for (const path of group.querySelectorAll('path')) {
    const shape = new Path2D(path.getAttribute('d'));
    const style = getComputedStyle(path);
    if (style.fill !== 'none') {
      brush.fillStyle = style.fill;
      brush.fill(shape);
    }
    if (style.stroke !== 'none') {
      brush.strokeStyle = style.stroke;
      brush.lineWidth = parseFloat(style.strokeWidth);
      brush.stroke(shape);
    }
  }
  const { data } = brush.getImageData(0, 0, 200, 154);
  const points = [];
  for (let x = 1; x < 200; x += 2) {
    for (let y = 1; y < 154; y += 2) {
      const k = (y * 200 + x) * 4;
      if (data[k] > 100 && data[k + 3] > 80) points.push({ x, y });
    }
  }
  return points;
}

export function createPhosphor(screen) {
  const svg = screen.querySelector('svg');
  const layer = document.createElement('canvas');
  layer.width = 400;
  layer.height = 308;
  const ctx = layer.getContext('2d');
  if (!ctx || !window.Path2D) return () => Promise.resolve();
  ctx.scale(2, 2);
  layer.className = 'phosphor';
  const cache = new Map();
  function points(id) {
    if (!cache.has(id)) cache.set(id, sample(svg.querySelector('.crt-' + id)));
    return cache.get(id);
  }

  let frame;
  let settle;
  function finish() {
    cancelAnimationFrame(frame);
    layer.remove();
    svg.style.removeProperty('opacity');
    settle?.();
    settle = undefined;
  }
  reduced.addEventListener('change', finish);
  navigator.connection?.addEventListener?.('change', finish);

  /** Resolves once the picture stands still, also when a newer one interrupts it. Without an id it only stops. */
  return function display(id) {
    finish();
    if (!id || !canAnimate() || document.hidden) return Promise.resolve();
    const lit = points(id);
    if (!lit.length) return Promise.resolve();
    const began = performance.now();
    screen.append(layer);
    svg.style.opacity = '0';
    function paint(now) {
      const time = Math.min(1, (now - began) / 680);
      if (time === 1) return finish();
      ctx.clearRect(0, 0, 200, 154);
      for (const { x, y } of lit) {
        const t = Math.min(1, Math.max(0, (time - (130 - y) / 220) / .36));
        if (!t) continue;
        const pulse = Math.sin(t * Math.PI);
        ctx.fillStyle = pulse > .8 ? '#ffe2a3' : pulse > .38 ? '#ffa149' : '#ff762b';
        ctx.beginPath();
        ctx.arc(x, y, .34 + t * .58, 0, 2 * Math.PI);
        ctx.fill();
      }
      const resolve = Math.max(0, (time - .78) / .22);
      layer.style.opacity = 1 - resolve;
      svg.style.opacity = resolve;
      frame = requestAnimationFrame(paint);
    }
    frame = requestAnimationFrame(paint);
    return new Promise(done => { settle = done; });
  };
}
