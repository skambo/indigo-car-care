// Regression: the existing booking email function must still load and behave with package.json ("type": "module") present.
// Resend is faked, nothing is sent.
import test from 'node:test';
import assert from 'node:assert/strict';

test('send-booking-email still sends the client and Joe emails and always answers 200', async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ url, body: JSON.parse(init.body), auth: init.headers.Authorization }); return { ok: true, json: async () => ({ id: 'fake' }) }; };
  process.env.RESEND_API_KEY = 're_fake'; process.env.RESEND_FROM_ADDRESS = 'bookings@example.com';
  try {
    const { default: handler } = await import('../api/send-booking-email.js');
    let out = {}; const res = { status(c) { out.status = c; return this; }, json(b) { out.body = b; return this; } };
    await handler({ method: 'POST', body: { name: 'Test', email: 'guest@example.com', phone: '0700', service: 'Signature Spa', date: 'x', timeSlot: 'y', vehicle: 'z', paystackRef: 'REF1', depositAmount: 'KES 2,000' } }, res);
    assert.equal(out.status, 200); assert.equal(out.body.clientEmail.ok, true); assert.equal(out.body.internalEmail.ok, true);
    assert.equal(calls.length, 2); assert.deepEqual(calls[0].body.to, ['guest@example.com']); assert.deepEqual(calls[1].body.to, ['jkcartage2015@gmail.com']);
    assert.equal(calls[0].body.from, 'bookings@example.com'); assert.equal(calls[0].auth, 'Bearer re_fake');
    out = {}; await handler({ method: 'GET' }, res); assert.equal(out.status, 405);
  } finally { globalThis.fetch = realFetch; }
});
