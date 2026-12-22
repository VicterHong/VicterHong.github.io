import { onScrollFrame } from './scroll-manager.js';

export function initClipReveal(selector = '[data-cine-clip]') {
  const targets = document.querySelectorAll(selector);
  const reveal = target => target.classList.add('cine-clip-in');
  if (!window.IntersectionObserver || window.matchMedia('(prefers-reduced-motion: reduce)').matches || window.navigator?.connection?.saveData) {
    targets.forEach(reveal);
    return;
  }

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      reveal(entry.target);
    }
  }, { rootMargin: '0px 0px -4% 0px' });
  targets.forEach(target => observer.observe(target));
}

function prepareHeadings() {
  const headings = document.querySelectorAll('.hero-title, .display-title, .project-copy h3, .service-row h3, .work-grid h3');
  for (const heading of headings) {
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    let order = 0;
    for (const node of nodes) {
      const parts = node.data.split(/(\s+)/).map(part => {
        if (!part.trim()) return part;
        const word = document.createElement('span');
        word.className = 'type-word';
        word.style.setProperty('--order', order++);
        word.textContent = part;
        return word;
      });
      node.replaceWith(...parts);
    }
  }
}

export function initCinematic() {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const connection = navigator.connection;
  const root = document.documentElement;
  const visible = new Set();
  const scenes = document.querySelectorAll('.device, .work-grid, .contact-scene');
  let prepared = false;
  let unsubscribe;

  function update() {
    const height = window.innerHeight;
    const positions = [];
    for (const scene of visible) {
      const bounds = scene.getBoundingClientRect();
      const progress = (height - bounds.top) / (height + bounds.height);
      positions.push([scene, Math.min(1, Math.max(0, progress))]);
    }
    for (const [scene, progress] of positions) {
      if (scene.classList.contains('device')) {
        const spread = Math.sin(Math.PI * progress) ** 3;
        scene.style.setProperty('--spread', (spread * 11.5).toFixed(2) + '%');
        scene.style.setProperty('--drift', ((progress - .5) * 7).toFixed(2) + 'deg');
      } else {
        scene.style.setProperty('--progress', progress.toFixed(4));
      }
    }
  }

  if (!window.IntersectionObserver) {
    initClipReveal();
    return;
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    update();
  }, { rootMargin: '100px 0px' });

  function sync() {
    const enabled = !motion.matches && !connection?.saveData;
    root.classList.toggle('cine-motion', enabled);
    unsubscribe?.();
    observer.disconnect();
    visible.clear();
    if (!enabled) return;
    if (!prepared) {
      prepareHeadings();
      prepared = true;
    }
    scenes.forEach(scene => observer.observe(scene));
    unsubscribe = onScrollFrame(update);
  }

  sync();
  initClipReveal();
  motion.addEventListener('change', sync);
  connection?.addEventListener?.('change', sync);
}
