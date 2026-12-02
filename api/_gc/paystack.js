import { createHmac, timingSafeEqual } from 'node:crypto';

const BASE = () => process.env.PAYSTACK_API_BASE || 'https://api.paystack.co'; // override is for tests only

/** The secret key must look like a real Paystack secret key. We have had a malformed key before. */
export function secretKey() {
  const k = process.env.PAYSTACK_SECRET_KEY;
  if (!k || !/^sk_(test|live)_[A-Za-z0-9]{10,}$/.test(k.trim())) {
    const msg = 'PAYSTACK_SECRET_KEY is missing or malformed. It must start with sk_test_ or sk_live_.';
    console.error('[gift-cards] ' + msg);
    throw new Error(msg);
  }
  return k.trim();
}

// Fail loudly in the logs at cold start, without breaking read only endpoints (gift page, card image).
try { secretKey(); } catch { /* logged above */ }

async function call(path, init = {}) {
  const res = await fetch(BASE() + path, {
    ...init,
    headers: { Authorization: `Bearer ${secretKey()}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  let body = null;
  try { body = await res.json(); } catch { /* non JSON */ }
  return { http: res.status, body };
}

export async function initialize({ email, amountKes, reference, callbackUrl, metadata }) {
  const { http, body } = await call('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email,
      amount: amountKes * 100, // KES minor units (cents)
      currency: 'KES',
      reference,
      callback_url: callbackUrl,
      // No `channels` list: like the booking page, use whatever the Paystack dashboard has enabled (card, M-Pesa).
      metadata,
    }),
  });
  if (!body?.status || !body.data?.authorization_url) throw new Error(`Paystack initialize failed (${http}): ${body?.message || 'no response'}`);
  return body.data;
}

/** Returns { found:false } when Paystack has no such transaction, else { found:true, data }. Throws on network or server errors. */
export async function verify(reference) {
  const { http, body } = await call('/transaction/verify/' + encodeURIComponent(reference));
  if (http === 404 || (body && body.status === false && /not found/i.test(body.message || ''))) return { found: false };
  if (!body?.status || !body.data) throw new Error(`Paystack verify failed (${http}): ${body?.message || 'no response'}`);
  return { found: true, data: body.data };
}

export function validSignature(rawBody, header) {
  if (!header) return false;
  const expected = createHmac('sha512', secretKey()).update(rawBody).digest('hex');
  const a = Buffer.from(expected), b = Buffer.from(String(header));
  return a.length === b.length && timingSafeEqual(a, b);
}
