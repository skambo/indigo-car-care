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
test('ceramic coating and cabin refresh are enabled; headlight and powercore are disabled', () => {
  const on = s => allSkus().find(x => x.sku === s).available;
  assert.equal(on('CERAMIC_COATING_SEDAN'), true); assert.equal(on('CERAMIC_COATING_SUV'), true);
  assert.equal(priceFor(findSku('CERAMIC_COATING_SEDAN').variant.price, new Date('2026-12-02T10:00:00+03:00')).payable, 72000);
  assert.equal(priceFor(findSku('CERAMIC_COATING_SUV').variant.price, new Date('2026-12-02T10:00:00+03:00')).payable, 81000);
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

test('checkout: server price, minor units, KES, IGC reference (84 bits), metadata; browser price ignored', async () => {
  const r = await post(good({ price: 1, amount: 100, amountDue: 1 })); const j = await r.json();
  assert.equal(r.status, 200); assert.match(j.reference, /^IGC[2-9A-Z]{17}$/);
  const t = S.txns.get(j.reference);
  assert.equal(t.amount, 6750000); assert.equal(t.currency, 'KES'); assert.equal(t.channels, undefined); // like the booking page: dashboard default channels (card, M-Pesa)
  assert.equal(t.metadata.type, 'gift_card'); assert.equal(t.metadata.service, 'Bumper to Bumper Restoration'); assert.equal(t.metadata.vehicle_class, 'ALL');
  assert.equal(t.email, 'buyer@example.com');
  const o = await orderOf(j.reference);
  assert.equal(o.original_price, 75000); assert.equal(o.discount, 7500); assert.equal(o.amount_due, 67500); assert.equal(o.terms_version, TERMS_VERSION); assert.ok(o.terms_accepted_at); assert.equal(o.purchaser_phone, '254712345678');
});
test('checkout validation', async () => {
  for (const bad of [{ sku: 'NOPE' }, { sku: 'HEADLIGHT_RESTORATION_ALL' }, { acceptTerms: false }, { termsVersion: 'old' },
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
test('card images: preview ~1000px under 250 KB, full 1600px JPEG for Download, all nine designs', async () => {
  const seen = new Set(); const sizes = [];
  for (const x of allSkus().filter(x => x.available)) {
    const ref = (await (await post(good({ sku: x.sku, recipientName: 'Wanjiru Kamau-Mwangi', message: 'Merry Christmas! Enjoy a shiny car.' }))).json()).reference; pay(ref);
    const { token } = await settle(ref);
    const pv = await fetch(`${S.base}/api/gc?a=img&token=${token}`); assert.equal(pv.headers.get('content-type'), 'image/jpeg');
    const pb = Buffer.from(await pv.arrayBuffer()); const pm = await sharp(pb).metadata();
    assert.equal(pm.width, 1000); assert.ok(pb.length < 250 * 1024, `${x.sku} preview ${pb.length}`);
    const dl = await fetch(`${S.base}/api/gc?a=img&token=${token}&dl=1`);
    assert.match(dl.headers.get('content-disposition'), /attachment; filename="Indigo-Gift-Card-[A-Z0-9-]+\.jpg"/);
    const db = Buffer.from(await dl.arrayBuffer()); const dm = await sharp(db).metadata();
    assert.equal(dm.format, 'jpeg'); assert.equal(dm.width, 1600); assert.ok(db.length < 700 * 1024, `${x.sku} full ${db.length}`);
    sizes.push(`${x.sku}: preview ${pb.length >> 10} KB, full ${db.length >> 10} KB`);
    await sharp(pb).toFile(`${process.env.GC_SHOTS || '/tmp'}/gc-${x.sku}.jpg`).catch(() => {});
    seen.add(x.product.art || x.variant.art);
  }
  assert.equal(seen.size, 9); // seven single-design products plus the two ceramic classes
  const { renderFull } = await import('../api/_gc/render.js');
  for (const sku of ['CERAMIC_COATING_SEDAN', 'CERAMIC_COATING_SUV']) { // ceramic: each class has its own design
    const x = findSku(sku); const buf = await renderFull({ sku, vehicle_class: x.variant.cls, workshop_only: false, recipient_name: 'Wanjiru', purchaser_name: 'Sandra', message: null, code: '7K2M-9XPA', expires_on: '2027-06-02' });
    assert.equal((await sharp(buf).metadata()).width, 1600);
  }
  console.log('    ' + sizes.join('\n    '));
});
test('panel text is at least 48px and the redemption code at least 72px on the 1600px canvas', async () => {
  const { tree, CODE_SIZE } = await import('../api/_gc/render.js');
  const card = { sku: 'EXTREME_CLEAN_SUV', vehicle_class: 'SUV', workshop_only: true, recipient_name: 'A Very Long Recipient Name Indeed Yes', purchaser_name: 'Sandra', message: 'x'.repeat(280), code: '7K2M-9XPA', expires_on: '2027-06-02' };
  const sizes = []; (function walk(n) { if (n?.props) { if (typeof n.props.style.fontSize === 'number') sizes.push([n.props.style.fontSize, n.props.children]); [].concat(n.props.children).forEach(walk); } })(tree(card));
  assert.ok(sizes.length > 8); for (const [sz, c] of sizes) assert.ok(sz >= 48, `text under 48px: ${sz} ${c}`);
  assert.ok(CODE_SIZE >= 72); assert.ok(sizes.some(([sz, c]) => [].concat(c).includes('7K2M-9XPA') && sz >= 72));
});

test('thanks page JS and gift page expose no purchaser email, phone or payment details; copy is updated; lost menu present', async () => {
  const ref = await buy(); pay(ref); const { token } = await settle(ref);
  const thanksHtml = await (await fetch(`${S.base}/gift-cards/thanks?reference=${ref}`)).text();
  const thanksJs = await (await fetch(`${S.base}/gc/thanks.mjs`)).text();
  assert.match(thanksJs, /Keep this page, or download the card to print and share\./); assert.ok(!/save the card|surprise them/.test(thanksJs));
  assert.match(thanksJs, /Lost your gift card|lostHtml/); assert.ok(!/Your payment reference/.test(thanksJs));
  const info = await (await fetch(`${S.base}/api/gc?a=card&token=${token}`)).text();
  const settled = await (await fetch(`${S.base}/api/gc?a=settle&reference=${ref}`)).text();
  for (const body of [thanksHtml, info, settled]) for (const secret of ['buyer@example.com', '254712345678', '0712', '67500', ref]) assert.ok(!body.includes(secret), `leaked ${secret}`);
  const lost = await (await fetch(`${S.base}/gc/lost.mjs`)).text();
  assert.match(lost, /mailto:jkcartage2015@gmail\.com\?subject=\$\{encodeURIComponent\('Lost gift card'\)\}/); assert.match(lost, /tel:\+254112657174/);
  assert.match(lost, /Buyer's name/); assert.match(lost, /Paystack reference/);
});
test('thanks page: refresh and repeat visits give the same card; unknown or short references give nothing', async () => {
  const ref = await buy(); pay(ref);
  const a = await (await fetch(`${S.base}/api/gc?a=settle&reference=${ref}`)).json(); const b = await (await fetch(`${S.base}/api/gc?a=settle&reference=${ref}`)).json();
  assert.equal(a.state, 'issued'); assert.equal(a.token, b.token);
  for (const bad of ['IGC', 'IGC2222', 'IGC' + '2'.repeat(17), '', "' OR 1=1 --"]) assert.notEqual((await (await fetch(`${S.base}/api/gc?a=settle&reference=${encodeURIComponent(bad)}`)).json()).state, 'issued');
});
test('no find page and no rate limit table exist; terms page and links work', async () => {
  assert.equal((await fetch(`${S.base}/gift-cards/find`)).status, 404);
  const tables = (await S.pg.query("SELECT table_name FROM information_schema.tables WHERE table_name LIKE 'gc_%' ORDER BY 1")).rows.map(r => r.table_name);
  assert.deepEqual(tables, ['gc_cards', 'gc_orders']);
  const page = await fetch(`${S.base}/gift-cards/terms`); assert.equal(page.status, 200);
  const js = await (await fetch(`${S.base}/gc/terms-page.mjs`)).text(); assert.match(js, /Back to gift cards/); assert.match(js, /\/gift-cards/);
  const t = await import('../gc/terms.mjs'); assert.equal(t.TERMS_VERSION, 'GC-TERMS-2026-12-v1'); assert.equal(t.TERMS.length, 10); assert.equal(t.KEY_TERMS.length, 4);
  for (const f of ['/gift-cards', '/gift-cards/thanks']) assert.equal((await fetch(S.base + f)).status, 200);
});

// ── Joe's email ──
const sale = async (o = {}) => { const ref = await buy(o); pay(ref); const r = await settle(ref, 'http://localhost:3211'); return { ref, ...r }; };
test("Joe's email: one per sale, to Joe, subject, attachment is the Download file, all details, register row has 11 columns, WhatsApp link, no admin link", async () => {
  S.emails.length = 0;
  const { ref, token } = await sale({ purchaserName: 'Sandra Kambo', recipientName: 'Wanjiru', email: 'sandra@example.com', phone: '0712 345 678' });
  await Promise.all([settle(ref, 'http://localhost:3211'), settle(ref, 'http://localhost:3211'), settle(ref, 'http://localhost:3211')]);
  assert.equal(S.emails.length, 1);
  const m = S.emails[0]; const card = (await cards()).find(c => c.paystack_reference === ref);
  assert.deepEqual(m.to, ['jkcartage2015@gmail.com']); assert.equal(m.from, 'gifts@example.test');
  assert.equal(m.subject, '[TEST] New gift card sale: Bumper to Bumper Restoration for Wanjiru'); // test mode key, so Joe sees it is not real
  assert.match(m.text, /^TEST ORDER/);
  assert.equal(m.attachments.length, 1); assert.equal(m.attachments[0].filename, `Indigo-Gift-Card-${card.code}.jpg`);
  const att = Buffer.from(m.attachments[0].content, 'base64'); const dl = Buffer.from(await (await fetch(`${S.base}/api/gc?a=img&token=${token}&dl=1`)).arrayBuffer());
  assert.ok(att.equals(dl), 'attachment must be byte identical to the Download file');
  for (const v of [card.code, 'Bumper to Bumper Restoration', 'All vehicles', 'Sandra Kambo', 'sandra@example.com', '254712345678', 'KES 67,500', ref, `http://localhost:3211/gift/${token}`, 'Wanjiru'])
    assert.ok(m.text.includes(v) && m.html.includes(v.replace(/&/g, '&amp;')), 'missing ' + v);
  const rowLine = m.text.split('\n').find(l => l.startsWith(card.code + '\t')); const cols = rowLine.split('\t');
  assert.equal(cols.length, 11);
  const today = new Date().toISOString().slice(0, 10);
  assert.deepEqual([cols[0], cols[3], cols[4], cols[5], cols[6], cols[7], cols[8], cols[9], cols[10]], [card.code, 'Bumper to Bumper Restoration', 'All vehicles', 'Wanjiru', 'Sandra Kambo', '254712345678', 'sandra@example.com', '67500', ref]);
  assert.match(cols[1], /^\d{4}-\d{2}-\d{2}$/); assert.match(cols[2], /^\d{4}-\d{2}-\d{2}$/);
  const wa = m.text.match(/https:\/\/wa\.me\/254712345678\?text=\S+/)[0]; assert.ok(decodeURIComponent(wa).includes(`/gift/${token}`));
  assert.ok(!/admin|dashboard|login|redeem\//i.test(m.html.replace(/Redemption code/gi, '')));
  const row = await S.pg.query('SELECT owner_email_sent_at, owner_email_error FROM gc_cards WHERE id=$1', [card.id]); assert.ok(row.rows[0].owner_email_sent_at); assert.equal(row.rows[0].owner_email_error, null);
});
test("Joe's email: register row survives tabs and newlines in customer text; late payments are flagged", async () => {
  const { buildOwnerEmail } = await import('../api/_gc/ownerEmail.js');
  const card = { code: 'ABCD-2345', purchase_date: '2027-01-01', expires_on: '2027-07-01', service_name: 'S', vehicle_class: 'SUV', recipient_name: "Ann\tO'Neil\n", purchaser_name: 'Bob\r\nB', purchaser_phone: '254712345678', purchaser_email: 'b@x.co', paystack_reference: 'IGCX', token: 't'.repeat(32), workshop_only: false };
  const m = buildOwnerEmail(card, { amount_paid: 1000, paid_after_promo_deadline: true }, 'https://indigocarcare.com');
  assert.equal(m.row.split('\t').length, 11); assert.ok(!m.row.includes('\n')); assert.match(m.text, /Paid after the festive offer deadline/);
  assert.ok(!buildOwnerEmail(card, { amount_paid: 1000, paid_after_promo_deadline: false }, 'https://x').text.includes('Paid after the festive offer deadline'));
});
test("Joe's email failure never blocks the card, is recorded, and is retried by the next callback or webhook without a duplicate card", async () => {
  S.emails.length = 0; S.flags.failEmails = true;
  const ref = await buy(); pay(ref); const r = await settle(ref, 'http://localhost:3211');
  assert.equal(r.state, 'issued'); assert.equal(S.emails.length, 0);
  let c = (await S.pg.query('SELECT id, owner_email_sent_at, owner_email_error FROM gc_cards WHERE paystack_reference=$1', [ref])).rows; assert.equal(c.length, 1); assert.equal(c[0].owner_email_sent_at, null); assert.match(c[0].owner_email_error, /Resend 500/);
  S.flags.failEmails = false;
  const raw = JSON.stringify({ event: 'charge.success', data: { reference: ref, metadata: { type: 'gift_card' } } });
  await fetch(`${S.base}/api/gc?a=webhook`, { method: 'POST', body: raw, headers: { 'x-paystack-signature': S.sign(raw) } });
  c = (await S.pg.query('SELECT owner_email_sent_at, owner_email_error FROM gc_cards WHERE paystack_reference=$1', [ref])).rows; assert.equal(c.length, 1); assert.ok(c[0].owner_email_sent_at); assert.equal(c[0].owner_email_error, null); assert.equal(S.emails.length, 1);
  const k = process.env.RESEND_API_KEY; delete process.env.RESEND_API_KEY; // no key: recorded, nothing thrown
  const ref2 = await buy(); pay(ref2); assert.equal((await settle(ref2)).state, 'issued');
  assert.match((await S.pg.query('SELECT owner_email_error e FROM gc_cards WHERE paystack_reference=$1', [ref2])).rows[0].e, /RESEND_API_KEY/); process.env.RESEND_API_KEY = k;
});
test('callback path alone issues the card AND sends the email (no webhook needed)', async () => {
  S.emails.length = 0; const ref = await buy(); pay(ref);
  const r = await (await fetch(`${S.base}/api/gc?a=settle&reference=${ref}`)).json(); assert.equal(r.state, 'issued'); assert.equal(S.emails.length, 1);
});
test('WhatsApp share and book links carry the secure link and the code', async () => {
  const js = await (await fetch(`${S.base}/gc/thanks.mjs`)).text();
  assert.match(js, /wa\.me\/\?text=\$\{encodeURIComponent\(shareMsg\)\}/); assert.match(js, /Open it here: \$\{link\}/); assert.match(js, /I would like to book my gift card service\. My redemption code is \$\{info\.code\}/);
  assert.ok(!/\bSent\b/.test(js));
});

// ── Test/live guards, livemode column, purge ──
const LIVE = 'sk_live_abcdefghijklmnopqrstuvwxyz123456', TESTK = 'sk_test_abcdefghijklmnopqrstuvwxyz123456';
const withEnv = async (vars, fn) => {
  const keys = ['VERCEL_ENV', 'PAYSTACK_SECRET_KEY']; const saved = Object.fromEntries(keys.map(k => [k, process.env[k]]));
  for (const [k, v] of Object.entries(vars)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  try { return await fn(); } finally { for (const k of keys) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } }
};
test('guards: sk_live_ is refused outside Production, sk_test_ is refused in Production, and no message or log ever contains a key', async () => {
  const logged = []; const orig = { e: console.error, l: console.log, w: console.warn };
  console.error = console.log = console.warn = (...a) => logged.push(a.map(String).join(' '));
  const msgs = [];
  try {
    for (const env of [undefined, 'development', 'preview']) await withEnv({ VERCEL_ENV: env, PAYSTACK_SECRET_KEY: LIVE }, () => { try { secretKey(); assert.fail('live key accepted in ' + env); } catch (e) { msgs.push(e.message); assert.match(e.message, /LIVE Paystack key outside Production/); } });
    await withEnv({ VERCEL_ENV: 'production', PAYSTACK_SECRET_KEY: TESTK }, () => { try { secretKey(); assert.fail('test key accepted in production'); } catch (e) { msgs.push(e.message); assert.match(e.message, /TEST Paystack key in Production/); } });
    // the allowed combinations
    await withEnv({ VERCEL_ENV: 'production', PAYSTACK_SECRET_KEY: LIVE }, () => assert.equal(secretKey(), LIVE));
    for (const env of [undefined, 'development', 'preview']) await withEnv({ VERCEL_ENV: env, PAYSTACK_SECRET_KEY: TESTK }, () => assert.equal(secretKey(), TESTK));
    // the signature check and the checkout are refused too
    await withEnv({ VERCEL_ENV: 'preview', PAYSTACK_SECRET_KEY: LIVE }, async () => {
      const { validSignature } = await import('../api/_gc/paystack.js'); assert.throws(() => validSignature('{}', 'abc'));
      const before = (await S.pg.query('SELECT count(*)::int n FROM gc_orders')).rows[0].n;
      await assert.rejects(() => createCheckout(good(), 'http://x'), e => e instanceof UserError && e.status === 503);
      assert.equal((await S.pg.query('SELECT count(*)::int n FROM gc_orders')).rows[0].n, before, 'no order may be stored when the key is refused');
    });
  } finally { Object.assign(console, { error: orig.e, log: orig.l, warn: orig.w }); }
  for (const text of [...logged, ...msgs]) { assert.ok(!text.includes(LIVE) && !text.includes(TESTK) && !/sk_(live|test)_[A-Za-z0-9]{10,}/.test(text), 'a key appeared in output: ' + text.slice(0, 40)); }
  assert.ok(logged.length >= 4);
});
test('livemode: set from the key prefix on orders and cards; test mode rows are false; live Joe email has no [TEST]', async () => {
  const ref = await buy(); pay(ref); await settle(ref);
  assert.equal((await orderOf(ref)).livemode, false); assert.equal((await cards()).find(c => c.paystack_reference === ref).livemode, false);
  await withEnv({ VERCEL_ENV: 'production', PAYSTACK_SECRET_KEY: LIVE }, async () => {
    S.emails.length = 0;
    const r = await createCheckout(good(), 'http://localhost:3211'); // fake Paystack accepts whatever key is in the environment
    assert.equal((await orderOf(r.reference)).livemode, true);
    pay(r.reference); assert.equal((await settle(r.reference)).state, 'issued');
    assert.equal((await cards()).find(c => c.paystack_reference === r.reference).livemode, true);
    assert.equal(S.emails.length, 1); assert.ok(!S.emails[0].subject.includes('[TEST]')); assert.ok(!/TEST ORDER/.test(S.emails[0].text));
    // a test order can not be settled by the live key, and a live order not by the test key
    const t = (await S.pg.query("SELECT reference FROM gc_orders WHERE livemode=false AND payment_status='pending' LIMIT 1")).rows[0];
    if (t) { pay(t.reference); assert.equal((await settle(t.reference)).state, 'unknown'); assert.equal((await cards()).filter(c => c.paystack_reference === t.reference).length, 0); }
  });
  const liveRef = (await S.pg.query('SELECT reference FROM gc_orders WHERE livemode=true LIMIT 1')).rows[0].reference;
  const stuck = await withEnv({ VERCEL_ENV: 'production', PAYSTACK_SECRET_KEY: LIVE }, () => createCheckout(good(), 'http://x')); pay(stuck.reference);
  assert.equal((await settle(stuck.reference)).state, 'unknown'); assert.ok(liveRef); // now running with the test key again
});
test('purge: lists only test rows, deletes only test rows, live rows and their cards survive', async () => {
  const { planPurge, runPurge } = await import('../api/_gc/purge.js');
  const liveRefs = await withEnv({ VERCEL_ENV: 'production', PAYSTACK_SECRET_KEY: LIVE }, async () => {
    const out = []; for (let i = 0; i < 2; i++) { const r = await createCheckout(good(), 'http://x'); pay(r.reference); await settle(r.reference); out.push(r.reference); } return out;
  });
  const count = async () => (await S.pg.query('SELECT (SELECT count(*) FROM gc_orders WHERE livemode)::int lo, (SELECT count(*) FROM gc_orders WHERE NOT livemode)::int to_, (SELECT count(*) FROM gc_cards WHERE livemode)::int lc, (SELECT count(*) FROM gc_cards WHERE NOT livemode)::int tc')).rows[0];
  const before = await count(); assert.ok(before.to_ > 3 && before.tc > 3 && before.lo >= 2);
  const plan = await planPurge();
  assert.equal(plan.doomed.length, before.to_); assert.ok(plan.doomed.every(r => !liveRefs.includes(r.reference)));
  assert.equal(plan.keptOrders, before.lo); assert.equal(plan.keptCards, before.lc);
  assert.deepEqual(await count(), before, 'planning must not delete anything');
  const r = await runPurge();
  assert.equal(r.orders, before.to_); assert.equal(r.cards, before.tc);
  const after = await count(); assert.deepEqual(after, { lo: before.lo, to_: 0, lc: before.lc, tc: 0 });
  for (const ref of liveRefs) assert.ok((await cards()).some(c => c.paystack_reference === ref));
  assert.equal((await planPurge()).doomed.length, 0); assert.deepEqual(await runPurge(), { cards: 0, orders: 0 });
});
test('migration is idempotent and adds livemode with default false (existing rows become test rows)', async () => {
  const { SCHEMA } = await import('../api/_gc/schema.js'); const { query } = await import('../api/_gc/db.js');
  for (const stmt of [...SCHEMA, ...SCHEMA]) await query(stmt);
  const cols = (await S.pg.query("SELECT table_name, column_default, is_nullable FROM information_schema.columns WHERE column_name='livemode' ORDER BY 1")).rows;
  assert.deepEqual(cols.map(c => [c.table_name, c.column_default, c.is_nullable]), [['gc_cards', 'false', 'NO'], ['gc_orders', 'false', 'NO']]);
});

// ── Cash vouchers ──
import { CASH_PRODUCTS, CASH_EXPIRY_MONTHS } from '../gc/config.mjs';
import { CASH_TERMS_VERSION, CASH_TERMS, CASH_KEY_TERMS } from '../gc/terms.mjs';
const cash = (face = 15000, o = {}) => good({ sku: `CASH_VOUCHER_${face}_ALL`, termsVersion: CASH_TERMS_VERSION, ...o });
const buyCash = async (face, o) => { const r = await post(cash(face, o)); assert.equal(r.status, 200, await r.clone().text()); return (await r.json()).reference; };

test('cash vouchers: four designs at the printed face values, sold at exactly face value with no discount', async () => {
  assert.deepEqual(CASH_PRODUCTS.map(p => p.face), [5000, 15000, 20000, 50000]);
  for (const p of CASH_PRODUCTS) assert.equal(variantAvailable(p, p.variants[0]), true);
  for (const face of [5000, 15000, 20000, 50000]) {
    const ref = await buyCash(face, { price: 1, amount: 100 }); // a browser price is ignored
    const t = S.txns.get(ref), o = await orderOf(ref);
    assert.equal(t.amount, face * 100); assert.equal(t.currency, 'KES'); assert.equal(t.metadata.card_type, 'cash'); assert.equal(t.metadata.type, 'gift_card');
    assert.equal(o.type, 'cash'); assert.equal(o.original_price, face); assert.equal(o.discount, 0); assert.equal(o.amount_due, face);
  }
  assert.ok(!allSkus().some(x => x.sku.startsWith('CASH_'))); // the festive price list never includes them
});
test('cash vouchers stay on sale after the festive deadline; service gift cards do not', async () => {
  const late = new Date('2027-03-01T10:00:00+03:00');
  const r = await createCheckout(cash(20000), 'http://x', late); assert.match(r.reference, /^IGC/);
  assert.equal((await orderOf(r.reference)).amount_due, 20000);
  await assert.rejects(() => createCheckout(good(), 'http://x', late), e => e.status === 410);
});
test('cash vouchers: expiry is twelve calendar months from purchase, never flagged as paid after the festive deadline', async () => {
  assert.equal(CASH_EXPIRY_MONTHS, 12);
  const ref = await buyCash(5000); pay(ref, { paid_at: '2027-02-28T10:00:00+03:00' });
  assert.equal((await settle(ref)).state, 'issued');
  const c = (await S.pg.query(`SELECT *, to_char(purchase_date,'YYYY-MM-DD') AS pd, to_char(expires_at,'YYYY-MM-DD') AS ex FROM gc_cards WHERE paystack_reference=$1`, [ref])).rows[0];
  assert.equal(c.type, 'cash'); assert.equal(c.vehicle_class, 'ALL'); assert.equal(c.workshop_only, false); assert.equal(c.pd, '2027-02-28'); assert.equal(c.ex, addMonths('2027-02-28', 12)); assert.equal(c.ex, '2028-02-28');
  const o = await orderOf(ref); assert.equal(o.amount_paid, 5000); assert.equal(o.paid_after_promo_deadline, false);
  assert.equal(addMonths('2026-12-31', CASH_EXPIRY_MONTHS), '2027-12-31'); assert.equal(addMonths('2027-02-28', 12), '2028-02-28'); assert.equal(addMonths('2028-02-29', 12), '2029-02-28');
});
test('cash vouchers: exactly one voucher per payment, even with repeated and parallel callbacks and webhooks', async () => {
  const ref = await buyCash(50000); pay(ref);
  const raw = JSON.stringify({ event: 'charge.success', data: { reference: ref, metadata: { type: 'gift_card' } } });
  const hook = () => fetch(`${S.base}/api/gc?a=webhook`, { method: 'POST', body: raw, headers: { 'x-paystack-signature': S.sign(raw) } });
  await Promise.all([settle(ref), settle(ref), hook(), hook(), settle(ref), settle(ref)]);
  assert.equal((await cards()).filter(c => c.paystack_reference === ref).length, 1);
  const bad = await buyCash(15000); pay(bad, { paidAmount: 1500000 - 1 }); // short payment is never issued
  assert.equal((await settle(bad)).state, 'problem'); assert.equal((await cards()).filter(c => c.paystack_reference === bad).length, 0);
});
test('cash vouchers: terms version CV-TERMS-2026-12-v1 is recorded on every order and the gift card version is refused', async () => {
  assert.equal(CASH_TERMS_VERSION, 'CV-TERMS-2026-12-v1');
  const ref = await buyCash(15000); assert.equal((await orderOf(ref)).terms_version, 'CV-TERMS-2026-12-v1'); assert.ok((await orderOf(ref)).terms_accepted_at);
  assert.equal((await post(cash(15000, { termsVersion: TERMS_VERSION }))).status, 400); // the service terms do not cover a voucher
  assert.equal((await post(good({ termsVersion: CASH_TERMS_VERSION }))).status, 400); // and the reverse
  assert.equal((await post(cash(15000, { acceptTerms: false }))).status, 400);
  assert.equal((await post(good({ sku: 'CASH_VOUCHER_999_ALL', termsVersion: CASH_TERMS_VERSION }))).status, 400);
  assert.equal(CASH_TERMS.length, 10); assert.equal(CASH_KEY_TERMS.length, 4);
  const page = await fetch(`${S.base}/gift-cards/cash-terms`); assert.equal(page.status, 200);
  const html = await page.text(); assert.match(html, /data-kind="cash"/);
  const js = await (await fetch(`${S.base}/gc/storefront.mjs`)).text(); assert.match(js, /\/gift-cards\/cash-terms/);
  for (const re of [/face value/, /12 months/, /not refundable|Not refundable/i, /Industrial Area/, /No discount/, /altered/, /more than one visit/, /someone else/]) assert.ok(CASH_TERMS.some(t => re.test(t)), String(re));
});
test("cash vouchers: the image shows the amount, text is 48px or more, Joe's email says cash voucher with the same 11 column row", async () => {
  S.emails.length = 0;
  const ref = await buyCash(20000, { purchaserName: 'Sandra Kambo', recipientName: 'Wanjiru' }); pay(ref);
  const { token } = await settle(ref, 'http://localhost:3211');
  const card = { ...(await cards()).find(c => c.paystack_reference === ref) }; card.expires_on = new Date(card.expires_at).toISOString().slice(0, 10);
  const { tree, renderPreview, renderFull } = await import('../api/_gc/render.js');
  const seen = []; (function walk(n) { if (n?.props) { if (typeof n.props.style.fontSize === 'number') seen.push([n.props.style.fontSize, [].concat(n.props.children).join('')]); [].concat(n.props.children).forEach(walk); } })(tree(card));
  assert.ok(seen.some(([, c]) => c === 'KSh 20,000'), 'amount missing from the panel'); assert.ok(seen.some(([, c]) => c === 'Cash voucher')); assert.ok(seen.some(([, c]) => c === 'Terms: indigocarcare.com/gift-cards/cash-terms'));
  for (const [sz, c] of seen) assert.ok(sz >= 48, `text under 48px: ${sz} ${c}`);
  assert.equal((await sharp(await renderPreview(card)).metadata()).width, 1000); assert.equal((await sharp(await renderFull(card)).metadata()).width, 1600);
  const m = S.emails[0]; assert.equal(S.emails.length, 1);
  assert.equal(m.subject, '[TEST] New cash voucher sale: KES 20,000 for Wanjiru');
  assert.match(m.text, /tracked by hand in the register/); assert.match(m.html, /tracked by hand in the register/);
  const cols = m.text.split('\n').find(l => l.startsWith(card.code + '\t')).split('\t');
  assert.equal(cols.length, 11); assert.deepEqual([cols[3], cols[4], cols[9], cols[10]], ['Cash voucher', 'All', '20000', ref]);
  const att = Buffer.from(m.attachments[0].content, 'base64'); const dl = Buffer.from(await (await fetch(`${S.base}/api/gc?a=img&token=${token}&dl=1`)).arrayBuffer());
  assert.ok(att.equals(dl)); assert.equal(m.attachments[0].filename, `Indigo-Cash-Voucher-${card.code}.jpg`);
  for (const face of [5000, 15000, 50000]) { // every design renders, whatever its source size
    const r2 = await buyCash(face); pay(r2); const t2 = (await settle(r2)).token;
    const pb = Buffer.from(await (await fetch(`${S.base}/api/gc?a=img&token=${t2}`)).arrayBuffer()); assert.ok(pb.length < 250 * 1024, `${face} preview ${pb.length}`);
    await sharp(pb).toFile(`${process.env.GC_SHOTS || '/tmp'}/gc-CASH_${face}.jpg`).catch(() => {});
  }
  await sharp(await renderPreview(card)).toFile(`${process.env.GC_SHOTS || '/tmp'}/gc-CASH_20000.jpg`).catch(() => {});
});
