// Concurrency test against the REAL Neon database. In-memory Postgres cannot prove one card per payment under real locking.
//   npm run gc:test:live                 Part A: real Neon + fake Paystack, 96 simultaneous calls. Safe, automatic.
//   npm run gc:test:live -- --paystack   Part B: also one real Paystack TEST mode payment (you pay with a test card).
// Needs DATABASE_URL and PAYSTACK_SECRET_KEY (must be sk_test_) in the environment or in .env.local. Use a Neon BRANCH, not production.
// Only rows this script creates are removed at the end. Nothing is ever emailed to Joe (a fake Resend is used).
import assert from 'node:assert/strict';
try { process.loadEnvFile('.env.local'); } catch { /* optional */ }

const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const key = process.env.PAYSTACK_SECRET_KEY || '';
if (!dbUrl) { console.error('DATABASE_URL is not set. See the setup steps in GIFT_CARDS_STATUS.md.'); process.exit(2); }
if (!/^sk_test_[A-Za-z0-9]{10,}$/.test(key)) { console.error('PAYSTACK_SECRET_KEY must be a TEST key (sk_test_...). Refusing to run against live keys.'); process.exit(2); }
console.log('Database host:', new URL(dbUrl).host, '(use a Neon branch, not production)');

const { start } = await import('./gc-dev.mjs');
const { query } = await import('../api/_gc/db.js');
const { createHmac } = await import('node:crypto');
const refs = [];
let failures = 0;
const check = async (name, fn) => { try { await fn(); console.log('PASS', name); } catch (e) { failures++; console.log('FAIL', name, '\n    ', e.message); } };

const S = await start({ port: 3221, mockPort: 3222, realDb: true });
const good = (i) => ({ sku: 'BUMPER_TO_BUMPER_CRYO_ALL', purchaserName: `Live Test ${i}`, email: `live-test-${i}@example.invalid`, phone: '0712345678', recipientName: 'Tester', message: null, acceptTerms: true, termsVersion: 'GC-TERMS-2026-12-v1' });

try {
  await check('Part A: 8 paid orders x (12 callbacks + 4 webhooks) at once give exactly one card and one Joe email each', async () => {
    const orders = [];
    for (let i = 0; i < 8; i++) {
      const r = await (await fetch(`${S.base}/api/gc?a=checkout`, { method: 'POST', body: JSON.stringify(good(i)) })).json();
      assert.ok(r.reference, JSON.stringify(r)); refs.push(r.reference); orders.push(r.reference);
      Object.assign(S.txns.get(r.reference), { status: 'success', paid_at: new Date().toISOString() });
    }
    const calls = [];
    for (const ref of orders) {
      const raw = JSON.stringify({ event: 'charge.success', data: { reference: ref, metadata: { type: 'gift_card' } } });
      const sig = createHmac('sha512', key).update(raw).digest('hex');
      for (let k = 0; k < 12; k++) calls.push(fetch(`${S.base}/api/gc?a=settle&reference=${ref}`).then(r => r.json()));
      for (let k = 0; k < 4; k++) calls.push(fetch(`${S.base}/api/gc?a=webhook`, { method: 'POST', body: raw, headers: { 'x-paystack-signature': sig } }));
    }
    await Promise.all(calls);
    for (const ref of orders) {
      const cards = await query('SELECT id, token, owner_email_sent_at FROM gc_cards WHERE paystack_reference=$1', [ref]);
      assert.equal(cards.length, 1, `${ref}: ${cards.length} cards`);
      assert.ok(cards[0].owner_email_sent_at, `${ref}: email not recorded as sent`);
    }
    assert.equal(S.emails.length, 8, `expected 8 emails, got ${S.emails.length}`);
  });

  if (process.argv.includes('--paystack')) {
    await check('Part B: one real Paystack TEST payment, 20 parallel verifications give exactly one card', async () => {
      delete process.env.PAYSTACK_API_BASE; // talk to the real Paystack test API
      const { createCheckout, settle } = await import('../api/_gc/service.js');
      const { reference, url } = await createCheckout({ ...good('paystack'), email: 'giftcard.test@example.com' }, 'https://example.com');
      refs.push(reference);
      console.log('\n  Open this URL and pay with a Paystack TEST card (shown on the Paystack page):\n  ' + url + '\n  Waiting up to 10 minutes...');
      let state = 'pending';
      for (let i = 0; i < 120 && state !== 'issued'; i++) { await new Promise(r => setTimeout(r, 5000)); state = (await settle(reference)).state; }
      assert.equal(state, 'issued', 'payment was not completed in time');
      await Promise.all(Array.from({ length: 20 }, () => settle(reference)));
      assert.equal((await query('SELECT 1 FROM gc_cards WHERE paystack_reference=$1', [reference])).length, 1);
    });
  }
} finally {
  if (refs.length) {
    await query('DELETE FROM gc_cards WHERE paystack_reference = ANY($1)', [refs]);
    await query('DELETE FROM gc_orders WHERE reference = ANY($1)', [refs]);
    console.log(`Cleaned up ${refs.length} test orders.`);
  }
  await S.close();
}
console.log(failures ? `\n${failures} FAILED` : '\nAll live tests passed.');
process.exit(failures ? 1 : 0);
