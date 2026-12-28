import { canAnimate, reduced } from './editions.js';

function make(tag, style, text) {
  const node = document.createElement(tag);
  if (style) node.className = style;
  if (text) node.textContent = text;
  return node;
}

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
