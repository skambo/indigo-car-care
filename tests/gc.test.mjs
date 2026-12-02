import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { start } from '../scripts/gc-dev.mjs';
import { PRODUCTS, allSkus, priceFor, festiveOpen, variantAvailable, findSku } from '../gc/config.mjs';
import { TERMS_VERSION } from '../gc/terms.mjs';
import { addMonths, normalisePhone, makeCode, makeToken, clean } from '../api/_gc/codes.js';
import { createCheckout, settle, UserError } from '../api/_gc/service.js';
import { secretKey } from '../api/_gc/paystack.js';

let S;
before(async () => { S = await start({ port: 3211, mockPort: 3212 }); });
after(async () => { await S.close(); });

const good = (o = {}) => ({ sku: 'BUMPER_TO_BUMPER_CRYO_ALL', purchaserName: 'Test Buyer', email: 'Buyer@Example.com', phone: '0712 345 678',
  recipientName: 'Jane', message: 'Hi', acceptTerms: true, termsVersion: TERMS_VERSION, ...o });
const post = (b, action = 'checkout') => fetch(`${S.base}/api/gc?a=${action}`, { method: 'POST', body: JSON.stringify(b) });
const pay = (ref, patch = {}) => Object.assign(S.txns.get(ref), { status: 'success', paid_at: new Date().toISOString() }, patch);
const orderOf = async ref => (await S.pg.query('SELECT * FROM gc_orders WHERE reference=$1', [ref])).rows[0];
const cards = async () => (await S.pg.query('SELECT * FROM gc_cards')).rows;
const buy = async (o) => { const r = await post(good(o)); assert.equal(r.status, 200); return (await r.json()).reference; };

test('prices: every enabled SKU is 10% off the site price and matches the printed artwork', () => {
  for (const x of allSkus().filter(x => x.available)) {
    const p = priceFor(x.variant.price, new Date('2026-12-02T10:00:00+03:00'));
    assert.equal(p.original, x.variant.printed[0]); assert.equal(p.payable, x.variant.printed[1]);
  }
  assert.equal(priceFor(75000).payable, 67500); assert.equal(priceFor(145000).payable, 130500);
});
test('ceramic coating, headlight and powercore are disabled; cabin refresh is enabled', () => {
  const on = s => allSkus().find(x => x.sku === s).available;
  assert.equal(on('CERAMIC_COATING_SEDAN'), false); assert.equal(on('CERAMIC_COATING_SUV'), false);
  assert.equal(on('HEADLIGHT_RESTORATION_ALL'), false); assert.equal(on('POWERCORE_CRYO_ALL'), false);
  assert.equal(on('CABIN_REFRESH_SUV'), true);
});
test('festive edition closes at 23:59:59 EAT on 31 Dec 2026, with no standard price fallback', () => {
  assert.equal(festiveOpen(new Date('2026-12-31T23:59:59+03:00')), true);
  assert.equal(festiveOpen(new Date('2027-01-01T00:00:00+03:00')), false);
  assert.equal(priceFor(75000, new Date('2027-01-01T00:00:00+03:00')), null);
});
test('helpers: expiry is six calendar months with month-end clamp; phones normalise; codes are unambiguous', () => {
  assert.equal(addMonths('2026-12-02', 6), '2027-06-02'); assert.equal(addMonths('2026-08-31', 6), '2027-02-28'); assert.equal(addMonths('2026-12-31', 6), '2027-06-30');
  assert.equal(normalisePhone('0712 345 678'), '254712345678'); assert.equal(normalisePhone('0112657174'), '254112657174'); assert.equal(normalisePhone('+254 712 345 678'), '254712345678'); assert.equal(normalisePhone('12345'), null);
  for (let i = 0; i < 500; i++) assert.match(makeCode(), /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
  assert.notEqual(makeToken(), makeToken()); assert.equal(makeToken().length, 32);
  assert.equal(clean('Hi 😀 Wanjiru ✓', 50), 'Hi Wanjiru');
});
test('malformed Paystack secret key fails loudly', () => {
  const k = process.env.PAYSTACK_SECRET_KEY;
  for (const bad of ['', 'pk_test_abcdefghijkl', 'sk_live', 'sk_prod_abcdefghijkl', ' abc']) { process.env.PAYSTACK_SECRET_KEY = bad; assert.throws(() => secretKey(), /sk_test_ or sk_live_/); }
  process.env.PAYSTACK_SECRET_KEY = k; assert.doesNotThrow(() => secretKey());
});

test('checkout: server price, minor units, KES, IGC reference, metadata, card + M-Pesa channels; browser price ignored', async () => {
  const r = await post(good({ price: 1, amount: 100, amountDue: 1 })); const j = await r.json();
  assert.equal(r.status, 200); assert.match(j.reference, /^IGC[2-9A-Z]{10}$/);
  const t = S.txns.get(j.reference);
  assert.equal(t.amount, 6750000); assert.equal(t.currency, 'KES'); assert.deepEqual(t.channels, ['card', 'mobile_money']);
  assert.equal(t.metadata.type, 'gift_card'); assert.equal(t.metadata.service, 'Bumper to Bumper Restoration'); assert.equal(t.metadata.vehicle_class, 'ALL');
  assert.equal(t.email, 'buyer@example.com');
  const o = await orderOf(j.reference);
  assert.equal(o.original_price, 75000); assert.equal(o.discount, 7500); assert.equal(o.amount_due, 67500); assert.equal(o.terms_version, TERMS_VERSION); assert.ok(o.terms_accepted_at); assert.equal(o.purchaser_phone, '254712345678');
});
test('checkout validation', async () => {
  for (const bad of [{ sku: 'NOPE' }, { sku: 'CERAMIC_COATING_SUV' }, { sku: 'HEADLIGHT_RESTORATION_ALL' }, { acceptTerms: false }, { termsVersion: 'old' },
    { phone: '123' }, { email: 'x' }, { purchaserName: '' }, { recipientName: '' }]) {
    const r = await post(good(bad)); assert.equal(r.status, 400, JSON.stringify(bad));
  }
});
test('checkout after the deadline is refused by the server', async () => {
  await assert.rejects(() => createCheckout(good(), 'http://x', new Date('2027-01-01T00:00:01+03:00')), e => e instanceof UserError && e.status === 410 && /Festive gift cards have ended/.test(e.message));
});

test('success: exactly one card per payment, even with repeated and parallel callbacks and webhooks', async () => {
  const ref = await buy(); pay(ref);
  const raw = JSON.stringify({ event: 'charge.success', data: { reference: ref, metadata: { type: 'gift_card' } } });
  const hook = () => fetch(`${S.base}/api/gc?a=webhook`, { method: 'POST', body: raw, headers: { 'x-paystack-signature': S.sign(raw) } });
  const results = await Promise.all([settle(ref), settle(ref), settle(ref), hook(), hook(), settle(ref)]);
  assert.ok(results.every(r => r.status === 200 || r.state === 'issued'));
  const rows = (await cards()).filter(c => c.paystack_reference === ref); assert.equal(rows.length, 1);
  assert.equal((await settle(ref)).token, rows[0].token);
  const o = await orderOf(ref); assert.equal(o.payment_status, 'paid'); assert.equal(o.amount_paid, 67500); assert.equal(o.paid_after_promo_deadline, false);
  assert.match(rows[0].code, /^[2-9A-Z]{4}-[2-9A-Z]{4}$/); assert.equal(rows[0].workshop_only, true);
});
test('tampered amount or currency is never issued', async () => {
  const a = await buy(); pay(a, { paidAmount: 100 }); assert.equal((await settle(a)).state, 'problem');
  const b = await buy(); pay(b, { paidCurrency: 'USD' }); assert.equal((await settle(b)).state, 'problem');
  assert.equal((await cards()).filter(c => [a, b].includes(c.paystack_reference)).length, 0);
  assert.equal((await orderOf(a)).payment_status, 'flagged');
});
test('failed, cancelled, pending and unknown payments', async () => {
  const f = await buy(); S.txns.get(f).status = 'failed'; assert.equal((await settle(f)).state, 'failed');
  const c = await buy(); assert.equal((await settle(c)).state, 'cancelled'); // abandoned at Paystack
  const p = await buy(); S.txns.get(p).status = 'ongoing'; assert.equal((await settle(p)).state, 'pending');
  assert.equal((await settle('IGCDOESNOTEXIST')).state, 'unknown');
  assert.equal((await cards()).filter(x => [f, c, p].includes(x.paystack_reference)).length, 0);
});
test('a paid order recovered later still issues exactly once (browser closed after paying)', async () => {
  const ref = await buy(); pay(ref); // no callback, no webhook yet
  assert.equal((await cards()).filter(c => c.paystack_reference === ref).length, 0);
  const r1 = await settle(ref), r2 = await settle(ref); assert.equal(r1.token, r2.token);
  assert.equal((await cards()).filter(c => c.paystack_reference === ref).length, 1);
});
test('payment started before the deadline and completed after it keeps the locked price and is flagged', async () => {
  const ref = (await createCheckout(good(), 'http://localhost:3211', new Date('2026-12-31T23:58:00+03:00'))).reference;
  pay(ref, { paid_at: '2027-01-01T00:03:00+03:00' });
  assert.equal((await settle(ref)).state, 'issued');
  const o = await orderOf(ref); assert.equal(o.paid_after_promo_deadline, true); assert.equal(o.amount_paid, 67500);
  const c = (await cards()).find(x => x.paystack_reference === ref); assert.equal(String(c.purchase_date.toISOString?.().slice(0, 10) ?? c.purchase_date), '2027-01-01');
});
test('webhook: bad signature rejected; booking payments and other events are ignored untouched', async () => {
  const raw = JSON.stringify({ event: 'charge.success', data: { reference: 'IGCX', metadata: { type: 'gift_card' } } });
  assert.equal((await fetch(`${S.base}/api/gc?a=webhook`, { method: 'POST', body: raw, headers: { 'x-paystack-signature': 'deadbeef' } })).status, 401);
  assert.equal((await fetch(`${S.base}/api/gc?a=webhook`, { method: 'POST', body: raw })).status, 401);
  const before = (await S.pg.query('SELECT count(*)::int n FROM gc_orders')).rows[0].n;
  for (const ev of [{ event: 'charge.success', data: { reference: 'BOOKING123', metadata: { custom_fields: [] } } }, { event: 'transfer.success', data: {} }, { event: 'charge.success', data: { reference: 'IGCZ', metadata: {} } }]) {
    const b = JSON.stringify(ev); assert.equal((await fetch(`${S.base}/api/gc?a=webhook`, { method: 'POST', body: b, headers: { 'x-paystack-signature': S.sign(b) } })).status, 200);
  }
  assert.equal((await S.pg.query('SELECT count(*)::int n FROM gc_orders')).rows[0].n, before);
});

test('secure link: public JSON and page leak no purchaser email, phone, reference or payment data; page is read-only', async () => {
  const ref = await buy(); pay(ref); const { token } = await settle(ref);
  const snapshot = async () => JSON.stringify([(await S.pg.query('SELECT * FROM gc_cards')).rows, (await S.pg.query('SELECT * FROM gc_orders')).rows]);
  const before = await snapshot();
  const json = await (await fetch(`${S.base}/api/gc?a=card&token=${token}`)).text();
  const html = await (await fetch(`${S.base}/gift/${token}`)).text();
  for (const body of [json, html]) for (const secret of ['buyer@example.com', '254712345678', '0712', '67500', '67,500', ref, 'amount', 'paystack']) assert.ok(!body.toLowerCase().includes(secret.toLowerCase()), `leaked ${secret}`);
  assert.match(html, /Subject to verification by Indigo at booking/); assert.ok(!/\b(Active|Unused|Valid)\b(?! until)/.test(html.replace(/<[^>]+>/g, ' ').replace(/Valid until/g, '')), 'no status wording');
  assert.equal(await snapshot(), before);
  for (const t of ['x', 'a'.repeat(32), token.slice(0, 31)]) assert.equal((await fetch(`${S.base}/api/gc?a=card&token=${t}`)).status, 404);
  assert.equal((await fetch(`${S.base}/gift/${'a'.repeat(32)}`)).status, 404);
});
test('card image renders for ALL enabled designs and variants, and the download is the same file', async () => {
  const seen = new Set();
  for (const x of allSkus().filter(x => x.available)) {
    const r = await post(good({ sku: x.sku, recipientName: 'Wanjiru Kamau-Mwangi', message: 'Merry Christmas! Enjoy a shiny car.' })); const ref = (await r.json()).reference; pay(ref);
    const { token } = await settle(ref);
    const img = await fetch(`${S.base}/api/gc?a=img&token=${token}`); assert.equal(img.headers.get('content-type'), 'image/png');
    const buf = Buffer.from(await img.arrayBuffer()); const m = await sharp(buf).metadata();
    assert.equal(m.width, 1600); assert.ok(m.height > 1400 && m.height < 1700, x.sku + ' ' + m.height);
    const dl = await fetch(`${S.base}/api/gc?a=img&token=${token}&dl=1`); assert.match(dl.headers.get('content-disposition'), /attachment; filename="Indigo-Gift-Card-[A-Z0-9-]+\.png"/);
    assert.ok(Buffer.from(await dl.arrayBuffer()).equals(buf));
    await sharp(buf).resize({ width: 800 }).toFile(`${process.env.GC_SHOTS || '/tmp'}/gc-${x.sku}.png`).catch(() => {});
    seen.add(x.product.art || x.variant.art);
  }
  assert.equal(seen.size, 7); // the 7 designs that are on sale
  // The two ceramic designs are on hold, but their cards must still render so they are ready when Joe confirms.
  const { renderCard } = await import('../api/_gc/render.js');
  for (const sku of ['CERAMIC_COATING_SEDAN', 'CERAMIC_COATING_SUV']) {
    const x = findSku(sku); const buf = await renderCard({ sku, vehicle_class: x.variant.cls, workshop_only: false, recipient_name: 'Wanjiru', purchaser_name: 'Sandra', message: null, code: '7K2M-9XPA', expires_on: '2027-06-02' });
    assert.equal((await sharp(buf).metadata()).width, 1600); seen.add(sku);
  }
  assert.equal(seen.size, 9);
});
