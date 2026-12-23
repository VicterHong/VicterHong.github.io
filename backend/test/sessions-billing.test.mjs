import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAKET, buildPricing, hargaPeriode } from '../src/pricing.mjs';
import { cariHarga } from '../src/checkout.mjs';
import { quote, orderDestination, snapURL, validReceipt } from '../../assets/js/billing.js';

test('Sessions: hanya tampilkan tagihan yang sesuai nomor pesanan dan valid', () => {
  const id = 'pay_' + 'a'.repeat(24);
  const invoice = { id, tier: 'profesional', periode: 'bulanan', jumlah: 185000 };
  assert.equal(validReceipt(invoice, id), true);
  assert.equal(validReceipt(invoice, 'pay_' + 'b'.repeat(24)), false);
  for (const values of [{ tier: 'gratis' }, { periode: 'pekan' }, { jumlah: 0 }, { jumlah: '185000' }, { jumlah: 1.5 }]) {
    assert.equal(validReceipt({ ...invoice, ...values }, id), false);
  }
});

test('Sessions: total yang ditampilkan sama dengan tagihan untuk setiap periode', () => {
  for (const plan of buildPricing().paket) {
    for (const term of ['tahunan', 'bulanan']) {
      const invoice = cariHarga(plan.id, term);
      const offer = quote(plan, term);
      if (invoice) {
        assert.equal(offer.total, invoice.total);
        assert.equal(offer.monthly, invoice.perBulan);
      } else assert.equal(offer, null);
    }
    assert.equal(quote(plan, 'mingguan'), null);
  }
  assert.equal(quote({ id: 'standar', harga: { tahunan: Number.MAX_SAFE_INTEGER } }, 'tahunan'), null);
});

test('harga perkenalan: yang dicoret adalah harga normal, dan menghapusnya mengembalikan harga itu', () => {
  const normal = { standar: [63200, 59250], profesional: [200000, 187500] };
  const terbit = buildPricing().paket;
  for (const [id, [bulanan, tahunan]] of Object.entries(normal)) {
    const { perkenalan, ...paket } = PAKET.find((p) => p.id === id);
    assert.equal(hargaPeriode(paket, 'bulanan').perBulan, bulanan);
    assert.equal(hargaPeriode(paket, 'tahunan').perBulan, tahunan);
    const { harga } = terbit.find((p) => p.id === id);
    assert.deepEqual(harga.sebelum, perkenalan ? { bulanan, tahunan } : null, `${id}: harga coret harus harga yang pernah ditagih`);
    assert.ok(harga.tahunan <= harga.bulanan && harga.bulanan <= bulanan, id);
  }
  for (const id of ['gratis', 'enterprise']) assert.equal(terbit.find((p) => p.id === id).harga.sebelum, null, id);
});

const selection = { tier: 'standar', periode: 'tahunan', total: 711000 };
const url = 'https://app.midtrans.com/snap/v2/vtweb/abc-123';
const order = { ok: true, pembayaran_id: 'pay_123', tier: 'standar', periode: 'tahunan', jumlah: 711000, url };
test('Sessions: pesanan harus sesuai dengan pilihan sebelum dibawa ke pembayaran', () => {
  assert.equal(orderDestination(order, selection), url);
  for (const fields of [{ jumlah: 59250 }, { periode: 'bulanan' }, { tier: 'profesional' }, { pembayaran_id: '' }]) {
    assert.equal(orderDestination({ ...order, ...fields }, selection), null);
  }
  const paid = { ...order, sudah_dibayar: true, jumlah: undefined, url: undefined };
  assert.equal(orderDestination(paid, selection), '/pesanan?order_id=pay_123');
});

test('Sessions: tautan pembayaran baru dan lanjut bayar hanya menerima Snap yang sesuai', () => {
  const sandbox = 'https://app.sandbox.midtrans.com/snap/v4/redirection/test';
  assert.equal(snapURL(sandbox), null);
  assert.equal(snapURL(sandbox, true), sandbox);
  for (const target of ['http://app.midtrans.com/snap/v2/vtweb/abc', 'https://example.org/',
    'https://user@app.midtrans.com/snap/v2/vtweb/abc', 'https://app.midtrans.com/', '']) {
    assert.equal(orderDestination({ ...order, url: target }, selection), null);
    assert.equal(snapURL(target), null);
  }
});
