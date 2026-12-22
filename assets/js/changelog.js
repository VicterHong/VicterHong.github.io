(() => {
  const tools = document.querySelector('.journal-tools');
  const entries = [...document.querySelectorAll('.entry')];
  const filters = [...tools.querySelectorAll('[data-filter]')];
  const select = tools.querySelector('select');
  const feedback = tools.querySelector('[role=status]');
  const notes = document.querySelectorAll('[data-topic]');
  if (!entries.length) return;

  const titles = entries.map(entry => entry.querySelector('h2').textContent);
  function filter(topic) {
    tools.closest('.journal').classList.toggle('has-filter', !!topic);
    for (const item of filters) item.setAttribute('aria-pressed', String(item.dataset.filter === topic));
    for (const note of notes) note.hidden = !!topic && note.dataset.topic !== topic;
    select.replaceChildren(new Option('Tanggal', ''));
    for (const [index, entry] of entries.entries()) {
      const visible = entry.querySelector('[data-topic]:not([hidden])');
      entry.hidden = !visible;
      if (!visible) continue;
      entry.querySelector('h2').textContent = (topic && visible.dataset.title) || titles[index];
      select.add(new Option(entry.querySelector('time').textContent, entry.id));
      entry.querySelector('details').open = topic !== '' || index === 0;
    }
    feedback.textContent = (select.options.length - 1) + ' rilis ditampilkan.';
  }

  function jump() {
    const entry = document.getElementById(location.hash.slice(1));
    if (!entry?.matches('.entry')) return;
    if (entry.hidden) filter('');
    entry.querySelector('details').open = true;
    select.value = '';
    entry.focus({ preventScroll: true });
    entry.scrollIntoView({ behavior: 'instant' });
  }

  for (const button of filters) {
    if (![...notes].some(n => !button.dataset.filter || button.dataset.filter === n.dataset.topic)) {
      button.hidden = true;
    }
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      if (location.hash.startsWith('#tgl-')) history.replaceState(null, '', location.pathname + location.search);
      filter(button.dataset.filter);
    });
  }
  select.addEventListener('change', () => {
    if (!select.value) return;
    if (location.hash === '#' + select.value) jump();
    else location.hash = select.value;
  });
  for (const entry of entries) {
    entry.querySelector('.entry-date').addEventListener('click', event => {
      if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey &&
          location.hash === '#' + entry.id) jump();
    });
  }
  window.addEventListener('hashchange', jump);
  filter('');
  tools.hidden = false;
  jump();
})();
