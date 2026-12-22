import { canAnimate, reduced } from './editions.js';

// Only split fixed labels. Changing captions, live regions and React nodes
// keep ownership of their children. No second copy of the text in the DOM.
function typeset(control) {
  const text = [...control.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.data.trim());
  if (!text) return;
  // Keep the name intact for screen readers, including contextual labels
  // such as "Bahas …" and the name of the currently displayed project.
  const owner = control.closest('a, button, summary') || control;
  if (!owner.hasAttribute('aria-label')) owner.setAttribute('aria-label', text.data.trim());
  const line = document.createElement('span');
  line.className = 'type-reel';
  line.setAttribute('aria-hidden', 'true');
  for (const c of text.data.trim()) {
    const glyph = document.createElement('i');
    glyph.textContent = c;
    line.append(glyph);
  }
  text.replaceWith(line);
}

// Prices and account state arrive asynchronously. Do not interrupt a press
// animation on the selected plan when its caption hasn't changed.
export function setControlLabel(control, caption) {
  if (control.getAttribute('aria-label') === caption && control.querySelector('.type-reel')) return;
  control.textContent = caption;
  control.setAttribute('aria-label', caption);
  typeset(control);
}

const playing = new Map();
function stop(control) {
  const action = playing.get(control);
  if (!action) return;
  playing.delete(control);
  action.forEach(anim => anim.cancel());
  control.classList.remove('is-playing', 'is-down');
}

export function animateControl(control, press = false, origin = .5, height = .8) {
  if (!canAnimate()) return;
  stop(control);
  const fromRight = origin > .5;
  control.style.setProperty('--ink-start', fromRight ? 'right' : 'left');
  control.style.setProperty('--ink-end', fromRight ? 'left' : 'right');
  if (control.matches('.desk-contact, .service-quote, .ink-fill, .auth-sso-btn, .auth-oauth')) {
    control.style.setProperty('--wave-x', origin * 100 + '%');
    control.style.setProperty('--wave-y', height * 100 + '%');
  }
  control.classList.add('is-playing');
  if (press) control.classList.add('is-down');
  const animations = [];
  playing.set(control, animations);
  function run(node, frames, duration, delay = 0) {
    const anim = node.animate(frames, { duration, delay, easing: 'cubic-bezier(.3,.07,.19,1)' });
    animations.push(anim);
    return anim;
  }

  // Keep the artwork's own transform. Only the type moves through its baseline.
  const travel = control.matches('.tracklist button, .chapter-index button') ? '5px 0' : press ? '0 2px' : '0 -1px';
  const lift = run(control, [
    { translate: '0 0' }, { translate: travel, offset: .28 }, { translate: '0 0' },
  ], press ? 430 : 540);
  lift.effect.composite = 'add';
  lift.onfinish = () => control.classList.remove('is-down');

  const letters = control.querySelectorAll('.type-reel i');
  const roll = control.matches('.site-nav a, .nav-more summary, .nav-signin, .plan-actions .ink-fill, .payment-actions .ink-fill, .record-actions .ink-fill, .auth-card .ink-fill, .auth-sso-btn, .auth-foot-aksi a, .auth-limit button, .term-switch button');
  const frames = roll ? [
    { transform: 'translateY(0)', textShadow: '0 1lh currentColor' },
    { transform: 'translateY(-100%)', textShadow: '0 1lh currentColor' },
  ] : [
    { transform: 'translateY(0)' },
    { transform: 'translateY(-.105em)', offset: .36 },
    { transform: 'translateY(0)' },
  ];
  letters.forEach((glyph, i) => {
    const offset = (fromRight ? letters.length - i - 1 : i) / letters.length;
    run(glyph, frames, press ? 245 : 325, offset * (press ? 155 : 205));
  });
  // Include any staggered glyphs in cancellation, also on a rapid second tap.
  Promise.allSettled(animations.map(a => a.finished)).then(() => {
    if (playing.get(control) === animations) stop(control);
  });
}

function clear() { for (const el of playing.keys()) stop(el); }

// Anchor navigation is immediate on mobile. Carry the envelope into the
// form so even a short tap has a visible end, without delaying focus.
function deliver(event) {
  const link = event.target.closest?.('a[data-brief]');
  if (!link || !canAnimate() || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  const source = link.getBoundingClientRect();
  const x = source.left + Math.min(30, source.width / 2);
  const y = source.top + source.height / 2;
  requestAnimationFrame(() => {
    const form = document.getElementById('briefForm');
    if (document.activeElement !== form || !canAnimate()) return;
    const box = form.getBoundingClientRect();
    const dx = box.right - 8 - x, dy = box.top + 8 - y;
    const stamp = document.getElementById('mail-art').content.firstElementChild.cloneNode(true);
    stamp.classList.add('mail-flight');
    stamp.style.left = x + 'px';
    stamp.style.top = y + 'px';
    document.body.append(stamp);
    const fly = stamp.animate([
      { transform: 'scale(.52) rotate(8deg)' },
      { transform: 'translate(' + dx + 'px,' + dy * .26 + 'px) rotate(14deg)', offset: .38 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px)', opacity: 1, offset: .8 },
      { transform: 'translate(' + dx + 'px,' + (dy + 10) + 'px) scale(.5)', opacity: 0 },
    ], { duration: 590, easing: 'cubic-bezier(.28,.05,.3,1)' });
    fly.onfinish = fly.oncancel = () => stamp.remove();
  });
}

export function initControls() {
  if (navigator.connection?.saveData) document.querySelector('.session-page')?.classList.add('still');
  document.addEventListener('click', deliver, true);
  const menu = document.querySelector('.site-nav');
  [...(menu?.children || [])].forEach((item, i) => {
    item.style.setProperty('--order', i);
  });
  document.querySelectorAll('.auth-submit-label, .auth-sso-btn > span, .auth-foot-aksi a, .auth-limit button').forEach(label => {
    if (label.textContent.trim().length <= 20) typeset(label);
  });
  document.querySelectorAll('.desk-actions a, .computer-caption a, .nav-signin, .site-nav a, .nav-more summary, .computer-keys button, .cookie-btn, .service-quote, .page-controls button, .section-contact .btn, .pricing-page .ink-fill:not([data-checkout]), .session-sheet .ink-fill, .term-switch button').forEach(typeset);
  function respond(event) {
    if (!canAnimate() || event.repeat || event.button > 0) return;
    const el = event.target.closest?.('button:enabled, a[href], summary');
    if (!el || el.matches('.computer-art, .pressing, .orbit-ring a, [aria-disabled=true]')) return;
    const hover = event.type === 'pointerover' || event.type === 'focusin';
    if (hover && (el.contains(event.relatedTarget) || event.pointerType === 'touch')) return;
    if (event.type === 'focusin' && !el.matches(':focus-visible')) return;
    if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
    const bounds = el.getBoundingClientRect();
    if (event.type.startsWith('pointer')) {
      animateControl(el, !hover, (event.clientX - bounds.x) / bounds.width, (event.clientY - bounds.y) / bounds.height);
    } else animateControl(el, !hover);
  }
  for (const event of ['pointerover', 'pointerdown', 'focusin', 'keydown']) {
    document.addEventListener(event, respond, { passive: true });
  }
  window.addEventListener('pagehide', clear);
  reduced.addEventListener('change', clear);
  navigator.connection?.addEventListener?.('change', clear);
}
