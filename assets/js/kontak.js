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

  // Pengirim, pemeriksa isian dan Turnstile baru dimuat saat panelnya dibuka.
  let alat;
  let dibuka;
  const siapkan = () => alat ??= import('./permintaan.js').then(modul => {
    dibuka = Date.now();
    return { ...modul, turnstile: modul.pasangTurnstile(document.getElementById('briefTurnstile')) };
  });
  panel?.addEventListener('toggle', () => { if (panel.open) siapkan(); });
  if (panel?.open) siapkan();

  const pesan = document.getElementById('briefPesan');
  // Pesan kesalahannya ditulis di bawah isian, bukan balon bawaan peramban.
  if (form) form.noValidate = true;
  const aturan = form && [
    [form.elements.nama, v => v.length >= 3 && !/\d/.test(v) && /\p{L}/u.test(v), 'Tulis nama Anda, minimal tiga huruf tanpa angka.'],
    [form.elements.email, v => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), 'Periksa alamat emailnya.'],
    [form.elements.kebutuhan, v => v.length >= 10, 'Ceritakan kebutuhannya, minimal sepuluh karakter.'],
  ];

  form?.addEventListener('submit', async event => {
    event.preventDefault();
    const { kerjakan, minta, periksaIsian, turnstile } = await siapkan();
    if (!periksaIsian(aturan, pesan)) return;
    const { nama, email, kebutuhan, website } = Object.fromEntries(new FormData(form));
    const pilihan = topic.selectedOptions[0];
    const tujuan = pilihan.parentElement.tagName === 'OPTGROUP' ? 'Penawaran ' + topic.value : pilihan.text;

    kerjakan(document.getElementById('briefKirim'), 'Mengirim…', async () => {
      const hasil = await minta('/api/contact/sales', {
        name: nama, email, website, message: `Topik: ${tujuan}\n\n${kebutuhan}`, project: 'beranda',
        budget_range: 'Belum ditentukan', urgency: 'Masih mencari tahu',
        elapsed_ms: Date.now() - dibuka, 'cf-turnstile-response': turnstile.kode(),
      });
      turnstile.ulang();
      if (!hasil.ok) {
        // Tulisannya tidak hilang: pesan yang sama bisa dikirim lewat aplikasi email.
        pesan.textContent = hasil.pesan;
        draft.href = susunEmailBrief({ nama, kebutuhan, tujuan });
        draft.hidden = false;
        return;
      }
      form.hidden = true;
      status.textContent = `Pesan terkirim. Balasannya saya kirim ke ${email}. Periksa juga folder spam.`;
      status.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'center' });
    });
  });
  form?.addEventListener('input', event => {
    draft.hidden = true;
    pesan.textContent = '';
    event.target.removeAttribute('aria-invalid');
  });
}
