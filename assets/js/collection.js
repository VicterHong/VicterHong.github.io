import { canAnimate, destination, editions, reduced, showEdition, watchEdition, thumbnail } from './editions.js';
import { pantauRilis } from './rilis.js';

function make(tag, style, text) {
  const node = document.createElement(tag);
  if (style) node.className = style;
  if (text) node.textContent = text;
  return node;
}

function initRecords(wall) {
  const art = wall.querySelector('.pressing');
  const disc = art.querySelector('.disc');
  const rack = art.querySelector('.sleeves');
  const list = wall.querySelector('[role=group]');
  const open = wall.querySelector('.play-record');
  let current = -1;

  function select(index) {
    if (index === current) return;
    const animate = canAnimate() && current !== -1 && wall.getBoundingClientRect().top < innerHeight;
    const next = editions[index];
    const previous = current;
    current = index;

    art.href = open.href = destination(next.id);
    open.textContent = next.id === 'aura' ? 'Buka demo AURA X1' : 'Baca studi kasus';
    const label = next.id === 'aura' ? open.textContent : open.textContent + ' ' + next.title;
    art.setAttribute('aria-label', label);
    open.setAttribute('aria-label', label);
    wall.style.setProperty('--label', next.color);
    items.forEach(({ cover, button }, i) => {
      button.setAttribute('aria-pressed', i === index);
      cover.hidden = index !== i;
    });
    if (!animate) return;
    const direction = previous < index ? 1 : -1;
    const cover = items[index].cover;
    for (const node of [cover, disc]) node.getAnimations().forEach(a => a.cancel());
    cover.animate([
      { transform: 'perspective(900px) translateY(16%) rotateY(' + direction * 32 + 'deg) scale(.78)', opacity: 0 },
      { transform: 'perspective(900px) translateY(-2%) rotateY(-3deg)', opacity: 1, offset: .62 },
      { transform: 'perspective(900px) rotateY(0deg)' },
    ], { duration: 510, easing: 'cubic-bezier(.18,.65,.22,1)' });
    eject();
  }

  function eject(delay = 0) {
    disc.animate([
      { translate: '5% 0', transform: 'rotate(-150deg)' },
      { translate: '58% 0', transform: 'rotate(-36deg)', offset: .68 },
      { translate: '54% 0', transform: 'rotate(0deg)' },
    ], { duration: 850, delay, fill: 'backwards', easing: 'cubic-bezier(.24,.6,.2,1)' });
  }

  const items = editions.map(({ title, category, id }, index) => {
    const button = make('button');
    button.type = 'button';
    const cover = new Image(800, 800);
    cover.alt = '';
    cover.loading = 'lazy';
    cover.src = '/assets/img/sleeve-' + id + '.webp';
    const thumb = thumbnail(id);
    const text = make('span', '', title);
    const note = make('small');
    pantauRilis(segera => { note.textContent = category + (segera.has(id) ? ', segera hadir' : ''); });
    text.append(note);
    button.append(text, thumb);
    list.append(button);
    rack.append(cover);
    button.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse') showEdition(index);
    });
    button.addEventListener('focus', () => showEdition(index));
    button.addEventListener('click', () => showEdition(index));
    return { cover, button };
  });

  watchEdition(select);
  wall.hidden = false;
  for (const link of [art, open]) {
    link.addEventListener('click', event => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      const study = document.getElementById(link.hash.slice(1))?.querySelector('details');
      if (study) study.open = true;
    });
  }
  if (!window.IntersectionObserver) return;
  function revealArt(delay) {
    eject(delay + 110);
    rack.animate([
      { transform: 'perspective(820px) translate3d(14%,-14%,140px) rotateY(-24deg) rotateZ(7deg)' },
      { transform: 'perspective(820px) translateZ(0) rotateY(0) rotateZ(0)' },
    ], { delay, duration: 680, easing: 'cubic-bezier(.23,.73,.22,1)', fill: 'backwards' });
  }
  function revealList(delay) {
    items.forEach(({ button }, index) => {
      const options = { delay: delay + index * 58, duration: 430, fill: 'backwards', easing: 'cubic-bezier(.16,.72,.24,1)' };
      button.firstElementChild.animate([
        { clipPath: 'inset(0 0 100% 0)', transform: 'translateY(12px)' },
        { clipPath: 'inset(-10%)', transform: 'none' },
      ], options);
      button.lastElementChild.animate([
        { transform: 'perspective(240px) rotateY(-84deg)' },
        { transform: 'perspective(240px) rotateY(0)' },
      ], options);
    });
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting || entry.intersectionRatio < .18) continue;
      observer.unobserve(entry.target);
      if (!canAnimate()) continue;
      const delay = document.querySelector('.scene-pass') ? 420 : 0;
      if (entry.target === art) revealArt(delay);
      else revealList(delay);
    }
  }, { threshold: .18 });
  observer.observe(art);
  observer.observe(list);
  function stop() {
    if (!canAnimate()) wall.getAnimations({ subtree: true }).forEach(a => a.cancel());
  }
  reduced.addEventListener('change', stop);
  navigator.connection?.addEventListener?.('change', stop);
}

initRecords(document.querySelector('.record-wall'));


// Guilloché prints: each chapter uses a different set of overlapping
// ellipses. Drawing once as SVG keeps the two faces of a turning leaf crisp.
function printPlate(index) {
  const plate = make('div', 'book-print');
  plate.setAttribute('aria-hidden', 'true');
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '-150 -150 300 300');
  for (let i = 0; i < 56; i++) {
    const stroke = document.createElementNS(ns, 'ellipse');
    const angle = i * Math.PI / 28;
    const offset = Math.cos(angle * (index + 2));
    stroke.setAttribute('rx', 88 + 13 * offset);
    stroke.setAttribute('ry', 27 + 12 * Math.sin(angle * 2));
    stroke.setAttribute('cx', 33);
    stroke.setAttribute('transform', 'rotate(' + i * 360 / 56 + ')');
    svg.append(stroke);
  }
  plate.append(make('span', '', 'VIVASTIC'), svg);
  return plate;
}

function initBook(section) {
  const list = section.querySelector('.work-grid');
  const pages = Array.from(list.children);
  const book = make('div', 'handbook');
  const tabs = make('div', 'chapter-index');
  const actions = make('div', 'page-controls');
  const reader = make('div', 'reader');
  const spread = make('div', 'spread');
  const prev = make('button', '', 'Sebelumnya');
  const next = make('button', '', 'Berikutnya');
  const heading = section.querySelector('.process-heading');
  const tabList = [];
  let active = 0;
  let plate = printPlate(active);
  let turning;
  function stop() {
    if (!canAnimate()) turning?.finish();
  }
  reduced.addEventListener('change', stop);
  navigator.connection?.addEventListener?.('change', stop);

  function update() {
    pages.forEach((page, n) => {
      page.setAttribute('aria-hidden', n !== active);
      tabList[n].setAttribute('aria-pressed', n === active);
    });
    prev.disabled = active === 0;
    next.disabled = active === pages.length - 1;
  }

  function turn(to) {
    if (to === active || !pages[to]) return;
    turning?.finish();
    const from = active;
    const previous = plate;
    active = to;
    plate = printPlate(active);
    update();
    const forward = active > from;
    const onePage = !previous.offsetWidth;
    if (!canAnimate()) return previous.replaceWith(plate);
    // When moving forward, the old plate stays under the turning sheet.
    if (!forward || onePage) previous.replaceWith(plate);
    const leaf = make('div', 'turn-leaf');
    leaf.inert = true;
    leaf.setAttribute('aria-hidden', 'true');
    // The text and print share one hinge, with opposite face normals.
    const copy = pages[forward ? from : active].cloneNode(true);
    copy.className = 'book-text';
    copy.removeAttribute('aria-hidden');
    const illustration = (forward ? plate : previous).cloneNode(true);
    leaf.append(copy, illustration);
    spread.append(leaf);
    const end = onePage ? -104 : -180;
    // A filter on the hinge would flatten the two sides into a single face.
    const frames = [
      { transform: 'rotateY(0deg)' },
      { transform: 'rotateY(-69deg)', offset: .43 },
      { transform: 'rotateY(' + end + 'deg)' },
    ];
    const flip = leaf.animate(frames, {
      duration: onePage ? 490 : 790, direction: forward ? 'normal' : 'reverse',
      easing: 'cubic-bezier(.56,.08,.22,1)', fill: 'both',
    });
    function finish() {
      if (turning?.finish !== finish) return;
      if (previous.isConnected) previous.replaceWith(plate);
      leaf.remove();
      turning = null;
    }
    turning = { finish };
    flip.onfinish = flip.oncancel = finish;
  }

  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Pilih bab proses kerja');
  pages.forEach((page, n) => {
    const button = make('button');
    button.type = 'button';
    button.textContent = page.dataset.tab;
    button.addEventListener('click', () => turn(n));
    tabs.append(button);
    tabList.push(button);
  });
  for (const button of [prev, next]) button.type = 'button';
  prev.addEventListener('click', () => turn(active - 1));
  next.addEventListener('click', () => turn(active + 1));
  section.addEventListener('keydown', event => {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!direction || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    turn(active + direction);
    tabList[active].focus({ preventScroll: true });
  });
  let start;
  spread.addEventListener('pointerdown', e => {
    if (e.isPrimary && e.pointerType === 'touch') start = e.clientX;
  });
  spread.addEventListener('pointerup', e => {
    if (e.pointerType !== 'touch' || start === undefined) return;
    if (Math.abs(start - e.clientX) > 44) turn(active + Math.sign(start - e.clientX));
    start = undefined;
  });
  spread.addEventListener('pointercancel', () => { start = undefined; });

  update();
  list.setAttribute('aria-live', 'polite');
  section.classList.add('with-book');
  heading.append(tabs);
  actions.append(prev, next);
  section.append(reader);
  reader.append(book, actions);
  book.append(spread);
  spread.append(plate, list);
}

initBook(document.querySelector('.process-steps'));
