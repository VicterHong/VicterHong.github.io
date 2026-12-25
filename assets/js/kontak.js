const EMAIL = 'vivastic.id@gmail.com';

export function susunEmailBrief({ nama = '', kebutuhan = '', tujuan = 'kerja-sama' } = {}) {
  const topik = String(tujuan).replace(/[\r\n]/g, ' ').slice(0, 80);
  const params = new URLSearchParams({
    subject: `VIVASTIC: ${topik}`,
    body: `Nama/tim: ${String(nama).trim().slice(0, 120)}\nTopik: ${topik}\n\n${String(kebutuhan).trim().slice(0, 2000)}`,
  });
  return `mailto:${EMAIL}?${params.toString().replaceAll('+', '%20')}`;
}

if (typeof document !== 'undefined') {
  // Tautan ke satu pertanyaan atau studi kasus, misalnya #akses-proyek, langsung membuka isinya.
  const bukaTujuan = (hash = location.hash) => {
    const tujuan = document.getElementById(hash.slice(1));
    if (tujuan?.matches('details')) tujuan.open = true;
  };
  bukaTujuan();
  addEventListener('hashchange', () => bukaTujuan());
  // Dibuka sebelum peramban menggulir, dan tetap bekerja saat alamatnya sudah sama.
  document.addEventListener('click', event => {
    const tautan = event.target.closest?.('a[href^="#"]');
    if (tautan && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) bukaTujuan(tautan.hash);
  });
  const form = document.getElementById('briefForm');
  const draft = document.getElementById('briefDraft');
  const status = document.getElementById('briefStatus');
  const topic = document.getElementById('briefTujuan');
  const panel = form?.closest('details');
  if (panel && topic) {
    // Tautan lama ke formulir Studio Plan.
    if (/^(lisensi|demo)-studio$/.test(new URLSearchParams(location.search).get('brief'))) location.replace('/studio-plan');
    if (location.hash === '#briefForm') panel.open = true;
    document.addEventListener('click', event => {
      const link = event.target.closest('a[data-brief]');
      if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const value = link.dataset.brief;
      topic.value = Array.from(topic.options).some(option => option.value === value) ? value : 'kerja-sama';
      topic.dispatchEvent(new Event('input', { bubbles: true }));
      panel.open = true;
      if (location.hash !== '#briefForm') location.hash = 'briefForm';
      else form.scrollIntoView({ block: 'start' });
      form.focus({ preventScroll: true });
    });
  }

  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form));
    data.tujuan = topic.selectedOptions[0].parentElement.tagName === 'OPTGROUP'
      ? 'Penawaran ' + topic.value
      : topic.selectedOptions[0].text;
    draft.href = susunEmailBrief(data);
    draft.hidden = false;
    status.textContent = 'Draf siap. Periksa pesan di aplikasi email sebelum mengirimnya, atau tulis langsung ke vivastic.id@gmail.com.';
    draft.focus();
  });
  form?.addEventListener('input', () => {
    draft.hidden = true;
    draft.href = `mailto:${EMAIL}`;
    status.textContent = '';
  });
}
