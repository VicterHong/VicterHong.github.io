import { quote } from './billing.js';

// The recipient and subject are fixed. Only the message contains client input.
export function initInvoice(rates) {
  const form = document.getElementById('invoiceForm');
  const find = id => form.querySelector('#' + id);
  const service = find('billService');
  const term = find('billTerm');
  const review = find('invoiceReview');
  const message = find('draftBody');
  const open = find('openDraft');
  const status = find('draftStatus');
  const submit = find('reviewDraft');
  const recipient = find('draftRecipient').href;
  const selection = find('billSelection');
  const title = find('billTitle');
  const price = find('billReference');
  const suggestion = find('billSuggestion');
  const apply = find('billApply');
  const idr = new Intl.NumberFormat('en-US');
  let requested;
  let touched = false;
  let revision = 0;

  function showSelection() {
    const tier = service.value;
    const amount = quote(rates.get(tier), term.value);
    const reference = tier === 'enterprise' ? 'Quote for licensing, a branded demo and support.'
      : tier === 'custom' ? 'Quote based on the project scope.'
      : amount ? 'List price: IDR ' + idr.format(amount.total) + (term.value === 'tahunan' ? ' for 12 months' : ' for one month')
      : 'Ask for current pricing by email.';
    if (selection.dataset.edition !== tier) selection.dataset.edition = tier;
    const name = service.selectedOptions[0].text.split(' (')[0];
    if (title.textContent !== name) title.textContent = name;
    if (price.textContent !== reference) price.textContent = reference;
    selection.hidden = false;
    // A change in the catalogue can suggest a service, never edit an existing draft.
    suggestion.hidden = !requested || (requested.tier === tier && (term.disabled || requested.period === term.value));
    if (!suggestion.hidden) {
      const suggested = service.querySelector('[value="' + requested.tier + '"]').text.split(' (')[0];
      const duration = requested.tier === 'enterprise' ? '' : requested.period === 'tahunan' ? ' annually' : ' monthly';
      apply.textContent = 'Use ' + suggested + duration;
    }
  }

  function clearReview() {
    revision++;
    term.disabled = !['standar', 'profesional'].includes(service.value);
    find('billTermLabel').hidden = term.disabled;
    review.hidden = true;
    message.value = '';
    status.textContent = '';
    open.removeAttribute('href');
    submit.hidden = false;
    showSelection();
  }

  function edit(event) {
    touched = true;
    if (event.target === service || event.target === term) requested = null;
    if (!review.hidden || event.target === service || event.target === term) clearReview();
  }
  apply.addEventListener('click', () => {
    service.value = requested.tier;
    term.value = requested.period;
    clearReview();
    service.focus();
  });
  find('editDraft').addEventListener('click', () => {
    clearReview();
    find('billName').focus();
  });
  form.addEventListener('input', edit);
  form.addEventListener('change', edit);
  form.addEventListener('submit', event => {
    event.preventDefault();
    touched = true;
    const choice = form.querySelector('input[name=method]:checked').value;
    const period = term.disabled ? '' : ' (' + term.selectedOptions[0].text + ')';
    message.value = [
      'Hello Vivastic,', '',
      'I would like to request an international invoice.',
      'Bill to: ' + find('billName').value.trim(),
      'Country or region: ' + find('billRegion').value.trim(),
      'Service: ' + service.selectedOptions[0].text + period,
      ...(service.value === 'enterprise' ? ['Please include the reuse license, branded demo and support agreement in your proposal.'] : []),
      'Payment preference: ' + choice, '',
      'Please confirm the scope, currency, total including any fees, and available payment methods before issuing an invoice.',
      '', 'Thank you.',
    ].join('\n');
    open.href = recipient + '?subject=International%20invoice%20request&body=' +
      encodeURIComponent(message.value.replaceAll('\n', '\r\n'));
    review.hidden = false;
    submit.hidden = true;
    const title = find('draftTitle');
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: 'start' });
  });

  find('copyDraft').addEventListener('click', async () => {
    const current = revision;
    try {
      await navigator.clipboard.writeText(message.value);
      if (current === revision) status.textContent = 'Message copied. Paste it into your email to send.';
    } catch {
      if (current !== revision) return;
      message.focus();
      message.select();
      status.textContent = 'The message is selected. Use Copy on your device, then paste it into your email.';
    }
  });
  clearReview();
  submit.disabled = false;

  return (tier, period) => {
    requested = tier === 'gratis' ? null : { tier, period };
    if (touched) return showSelection();
    if (tier !== 'gratis') service.value = tier;
    term.value = period;
    clearReview();
  };
}
