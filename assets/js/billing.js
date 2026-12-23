// Both the initial order and the resume link must lead to a hosted Snap page.
export function snapURL(value, sandbox = false) {
  try {
    const url = new URL(value);
    if (url.origin !== 'https://app.midtrans.com' && !(sandbox && url.origin === 'https://app.sandbox.midtrans.com')) return null;
    if (url.username || url.password) return null;
    return /^\/snap\/v\d+\/(?:redirection|vtweb)\/[a-z0-9_-]+\/?$/i.test(url.pathname) ? url.href : null;
  } catch { return null; }
}

export function quote(plan, period) {
  if (!['standar', 'profesional'].includes(plan?.id) || !['bulanan', 'tahunan'].includes(period)) return null;
  const monthly = plan.harga?.[period];
  const total = monthly * (period === 'tahunan' ? 12 : 1);
  if (!Number.isSafeInteger(monthly) || monthly <= 0 || !Number.isSafeInteger(total)) return null;
  return { tier: plan.id, periode: period, monthly, total };
}

export function orderDestination(order, selection, sandbox = false) {
  if (!order?.ok || typeof order.pembayaran_id !== 'string' || !order.pembayaran_id.trim()
      || order.tier !== selection.tier || order.periode !== selection.periode) return null;
  if (order.sudah_dibayar === true) return '/pesanan?order_id=' + encodeURIComponent(order.pembayaran_id);
  if (order.jumlah !== selection.total) return null;
  return snapURL(order.url, sandbox);
}
const plans = new Map([
  ['gratis', 'Sleeve Plan'],
  ['standar', 'Tracklist Plan'],
  ['profesional', 'Master Plan'],
  ['enterprise', 'Studio Plan'],
]);

export const planName = tier => plans.get(tier);

// A past receipt uses the amount actually billed, not today's catalogue.
export function validReceipt(data, expected) {
  return /^pay_[a-f0-9]{24}$/.test(expected) && data?.id === expected
    && ['standar', 'profesional', 'enterprise'].includes(data.tier)
    && ['bulanan', 'tahunan'].includes(data.periode)
    && Number.isSafeInteger(data.jumlah) && data.jumlah > 0;
}

