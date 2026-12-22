const search = document.querySelector('.guide-search');
const input = search.querySelector('input');
const clear = search.querySelector('button');
const status = search.querySelector('[role=status]');
const index = document.querySelector('.guide-index');
const empty = document.querySelector('.guide-empty');
const sections = [...document.querySelectorAll('.guide-copy section')].map(section => {
  const title = section.querySelector('h2');
  return {
    section, title, link: index.querySelector('[href="#' + title.id + '"]'),
    answers: [...section.querySelectorAll(':scope > div')].map(block => ({
      block, text: (title.textContent + ' ' + block.innerText).toLowerCase().replace(/\s+/g, ' '),
    })),
  };
});

// Native hashes still work without scripting. A topic link always leaves the
// reader with the complete answer, even if the last search excluded it.
function filter(value) {
  input.value = value;
  const words = value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  let count = 0;
  for (const { section, answers } of sections) {
    let found = false;
    for (const { block, text } of answers) {
      block.hidden = !words.every(word => text.includes(word));
      if (!block.hidden) {
        found = true;
        count++;
      }
    }
    section.hidden = !found;
  }
  clear.hidden = !value;
  empty.hidden = count > 0;
  status.textContent = words.length ? count + ' jawaban ditemukan' : '';
  updateIndex();
}

function visit(hash) {
  const target = document.getElementById(hash.slice(1));
  if (!target?.matches('.guide-copy :is(h2, h3)')) return;
  if (input.value) filter('');
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ behavior: 'instant' });
  updateIndex();
}

let frame;
function updateIndex() {
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = null;
    const shown = sections.filter(({ section }) => !section.hidden);
    const active = shown.filter(({ title }) => title.getBoundingClientRect().top <= 128).at(-1) ?? shown[0];
    for (const item of sections) {
      if (item === active) item.link.setAttribute('aria-current', 'location');
      else item.link.removeAttribute('aria-current');
    }
  });
}

search.hidden = false;
input.addEventListener('input', () => {
  filter(input.value);
  // Filtering from a shared answer can shorten the page above the keyboard.
  if (search.getBoundingClientRect().top < 80) {
    input.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
});
clear.addEventListener('click', () => {
  filter('');
  input.focus();
});
input.addEventListener('keydown', event => {
  if (event.key === 'Escape' && input.value) {
    event.preventDefault();
    filter('');
  }
  if (event.key === 'Enter') {
    event.preventDefault();
    document.querySelector('.guide-copy section:not([hidden]) > div:not([hidden]) h3 a')?.focus();
  }
});
empty.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
  filter(button.textContent);
  input.focus();
}));
const print = index.querySelector('button');
print.hidden = false;
print.addEventListener('click', () => window.print());
const changed = () => visit(location.hash);
window.addEventListener('scroll', updateIndex, { passive: true });
window.addEventListener('resize', updateIndex);
window.addEventListener('hashchange', changed);
document.querySelector('.guide').addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (input.value) filter('');
  if (link.hash === location.hash) visit(link.hash);
});

// One share action for the selected answer, not a toolbar on every paragraph.
const copy = document.createElement('button');
copy.type = 'button';
copy.className = 'guide-share';
copy.textContent = 'Salin tautan';
const notice = document.createElement('span');
notice.className = 'sr-only';
notice.setAttribute('role', 'status');
document.querySelector('.guide').append(notice);
let timer;
copy.addEventListener('click', async () => {
  const url = new URL(location.pathname + '#' + copy.previousElementSibling.id, location.origin);
  try {
    await navigator.clipboard.writeText(url.href);
    copy.textContent = 'Tersalin';
    notice.textContent = 'Tautan disalin.';
    clearTimeout(timer);
    timer = setTimeout(() => {
      copy.textContent = 'Salin tautan';
      notice.textContent = '';
    }, 2000);
  } catch {
    window.prompt('Salin tautan ini', url.href);
  }
});
function share() {
  // On a direct visit the browser may apply :target after module execution.
  const title = document.getElementById(location.hash.slice(1));
  clearTimeout(timer);
  copy.textContent = 'Salin tautan';
  notice.textContent = '';
  copy.remove();
  if (title?.matches('.guide-copy h3')) title.after(copy);
}
for (const title of document.querySelectorAll('.guide-copy h3')) {
  const link = document.createElement('a');
  link.href = '#' + title.id;
  link.textContent = title.textContent;
  title.replaceChildren(link);
}
window.addEventListener('hashchange', share);
share();
filter(input.value);
changed();
