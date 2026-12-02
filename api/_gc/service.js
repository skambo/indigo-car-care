import { query, tx } from './db.js';
import * as paystack from './paystack.js';
import { findSku, artOf, priceFor, festiveOpen, PROMO, EXPIRY_MONTHS, CASH_EXPIRY_MONTHS, variantAvailable, CLASSES, CLOSED_MESSAGE } from '../../gc/config.mjs';
import { TERMS_VERSION, CASH_TERMS_VERSION } from '../../gc/terms.mjs';
import { ensureOwnerEmail } from './ownerEmail.js';
import { makeReference, makeCode, makeToken, nairobiDate, addMonths, clean, normalisePhone } from './codes.js';

export class UserError extends Error {
  constructor(message, status = 400, code = 'bad_request') { super(message); this.status = status; this.code = code; }
}

// Standard shape only: no spaces, no double dots, labels start and end with a letter or digit, letters-only ending. Stricter than before so Paystack does not reject what we accepted.
const EMAIL_RE = /^[A-Za-z0-9._%+'-]{1,64}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;
const BAD_EMAIL = 'Please check your email address.';

/** Validate the form, lock the price on the SERVER, store the order, start Paystack. The browser sends no price. */
export async function createCheckout(input, origin, now = new Date()) {
  const hit = findSku(input.sku);
  if (!hit || !variantAvailable(hit.product, hit.variant)) throw new UserError('That gift card is not available.', 400, 'unavailable');
  const cash = hit.product.cash === true; // cash vouchers: face value, no discount, not tied to the festive deadline
  if (!cash && !festiveOpen(now)) throw new UserError(CLOSED_MESSAGE, 410, 'closed');
  const termsVersion = cash ? CASH_TERMS_VERSION : TERMS_VERSION;

  const purchaserName = clean(input.purchaserName, 80);
  const recipientName = clean(input.recipientName, 60);
  const message = clean(input.message, 280) || null;
  const email = String(input.email ?? '').trim().toLowerCase();
  const phone = normalisePhone(input.phone);
  if (purchaserName.length < 2) throw new UserError('Please enter your full name.');
  if (!EMAIL_RE.test(email) || email.length > 120) throw new UserError(BAD_EMAIL);
  if (!phone) throw new UserError('Please enter a valid Kenyan phone number, for example 0712 345 678.');
  if (recipientName.length < 1) throw new UserError("Please enter the recipient's name.");
  if (input.acceptTerms !== true || input.termsVersion !== termsVersion) throw new UserError(cash ? 'Please accept the Cash Voucher Terms to continue.' : 'Please accept the Gift Card Terms to continue.');

  // The key decides test or live. A key that does not match the environment stops the checkout BEFORE any order is stored.
  let live;
  try { live = paystack.isLive(); }
  catch { throw new UserError('Gift card payments are temporarily unavailable. Please WhatsApp us.', 503, 'payments_unavailable'); }

  const price = cash ? { original: hit.variant.price, discount: 0, payable: hit.variant.price } : priceFor(hit.variant.price, now); // service: null only when closed, handled above
  const reference = makeReference();
  const { product, variant } = hit;

  await query(
    `INSERT INTO gc_orders (reference, type, payment_status, sku, service_code, vehicle_class, original_price, discount, amount_due,
       currency, price_locked_at, promo_ends_at, purchaser_name, purchaser_email, purchaser_phone, recipient_name, message, terms_version, terms_accepted_at, livemode)
     VALUES ($1,$17,'pending',$2,$3,$4,$5,$6,$7,'KES',$8,$9,$10,$11,$12,$13,$14,$15,$8,$16)`,
    [reference, hit.sku, product.code, variant.cls, price.original, price.discount, price.payable, now.toISOString(), cash ? now.toISOString() : PROMO.endsAt, // cash has no deadline: the column just holds the lock time
      purchaserName, email, phone, recipientName, message, termsVersion, live, cash ? 'cash' : 'service'],
  );

  try {
    const init = await paystack.initialize({
      email, amountKes: price.payable, reference,
      callbackUrl: `${origin}/gift-cards/thanks`,
      metadata: { // type stays 'gift_card' for cash too: the webhook routes on it
        type: 'gift_card', card_type: cash ? 'cash' : 'service', service: product.name, vehicle_class: variant.cls, sku: hit.sku,
        custom_fields: [{ display_name: 'Gift card', variable_name: 'gift_card', value: cash ? `${product.name} (KSh ${price.payable.toLocaleString('en-KE')})` : `${product.name} (${CLASSES[variant.cls]})` }],
      },
    });
    return { reference, url: init.authorization_url };
  } catch (e) {
    await query(`UPDATE gc_orders SET payment_status='init_failed' WHERE reference=$1`, [reference]);
    console.error('[gift-cards] initialize failed', e.message);
    if (/email/i.test(e.message)) throw new UserError(BAD_EMAIL, 400, 'bad_email'); // Paystack rejected the address itself
    throw new UserError('We could not start the payment. Please try again in a moment.', 502, 'paystack_unavailable');
  }
}

const CARD_COLS = `c.id, c.type, c.code, c.token, c.sku, c.service_name, c.vehicle_class, c.workshop_only, c.recipient_name, c.message,
  c.purchaser_name, to_char(c.purchase_date,'YYYY-MM-DD') AS purchase_date, to_char(c.expires_at,'YYYY-MM-DD') AS expires_on`;

export async function cardByToken(token) {
  if (!/^[A-Za-z0-9_-]{32}$/.test(String(token || ''))) return null;
  const rows = await query(`SELECT ${CARD_COLS} FROM gc_cards c WHERE c.token=$1`, [token]);
  return rows[0] || null;
}

/** Public view of a card. Never includes purchaser email or phone, or anything about payment. */
export function publicCard(c) {
  return {
    type: c.type, code: c.code, service: c.service_name, vehicleClass: c.vehicle_class, workshopOnly: c.workshop_only,
    recipient: c.recipient_name, sender: c.purchaser_name, message: c.message, expiresOn: c.expires_on, token: c.token,
  };
}

/**
 * Verify a payment with Paystack and issue the card exactly once.
 * Used by the thanks page (callback), the webhook, and later the retrieval page. Safe to call repeatedly.
 */
export async function settle(reference, origin = 'https://indigocarcare.com') {
  const orders = await query(`SELECT * FROM gc_orders WHERE reference=$1`, [String(reference || '')]);
  const order = orders[0];
  if (!order) return { state: 'unknown' };

  const existing = await query(`SELECT c.id, c.token FROM gc_cards c WHERE c.order_id=$1`, [order.id]);
  if (existing[0]) {
    await ensureOwnerEmail(existing[0].id, origin); // no-op if already sent; retries if an earlier attempt failed
    return { state: 'issued', token: existing[0].token, orderId: order.id };
  }

  // A test order can never be settled with a live key, or the reverse: the modes are separate worlds.
  if (order.livemode !== paystack.isLive()) { console.error('[gift-cards] order mode does not match the current Paystack key mode', order.reference); return { state: 'unknown' }; }

  let v;
  try { v = await paystack.verify(reference); }
  catch (e) { console.error('[gift-cards] verify error', e.message); return { state: 'pending', note: 'verify_unavailable' }; }

  if (!v.found) return { state: 'cancelled' };
  const d = v.data;
  if (d.status === 'success') {
    // Never trust a callback: reference, amount and currency must all match what we locked at order time.
    if (d.reference !== order.reference || d.currency !== order.currency || Number(d.amount) !== order.amount_due * 100) {
      console.error('[gift-cards] PAYMENT MISMATCH', { ref: order.reference, paid: d.amount, expected: order.amount_due * 100, cur: d.currency });
      await query(`UPDATE gc_orders SET payment_status='flagged' WHERE id=$1 AND payment_status<>'paid'`, [order.id]);
      return { state: 'problem' };
    }
    return issue(order, d, origin);
  }
  if (['failed', 'reversed'].includes(d.status)) {
    await query(`UPDATE gc_orders SET payment_status='failed' WHERE id=$1 AND payment_status<>'paid'`, [order.id]);
    return { state: 'failed' };
  }
  if (d.status === 'abandoned') return { state: 'cancelled' };
  return { state: 'pending' }; // ongoing, pending, processing, queued
}

async function issue(order, d, origin) {
  const hit = findSku(order.sku);
  if (!hit) throw new Error('Unknown SKU on order ' + order.reference);
  const paidAt = d.paid_at ? new Date(d.paid_at) : new Date();
  const cash = order.type === 'cash';
  const afterDeadline = !cash && paidAt.getTime() > new Date(order.promo_ends_at).getTime(); // honour the locked price, just flag it
  const purchaseDate = nairobiDate(paidAt);
  const expires = addMonths(purchaseDate, cash ? CASH_EXPIRY_MONTHS : EXPIRY_MONTHS);

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      // One transaction. UNIQUE(order_id) + ON CONFLICT DO NOTHING means a second call can never create a second card.
      await tx([
        [`UPDATE gc_orders SET payment_status='paid', amount_paid=$2, paid_at=$3, paid_after_promo_deadline=$4 WHERE id=$1 AND payment_status<>'paid'`,
          [order.id, Math.round(Number(d.amount) / 100), paidAt.toISOString(), afterDeadline]],
        [`INSERT INTO gc_cards (order_id, code, token, type, sku, service_name, vehicle_class, workshop_only, paystack_reference,
            purchaser_name, purchaser_email, purchaser_phone, recipient_name, message, purchase_date, expires_at, livemode)
          VALUES ($1,$2,$3,$17,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) ON CONFLICT (order_id) DO NOTHING`,
          [order.id, makeCode(), makeToken(), order.sku, hit.product.name, order.vehicle_class, hit.product.workshopOnly, order.reference,
            order.purchaser_name, order.purchaser_email, order.purchaser_phone, order.recipient_name, order.message, purchaseDate, expires, order.livemode, cash ? 'cash' : 'service']],
      ]);
      break;
    } catch (e) {
      if (e.code === '23505' && attempt < 4) continue; // random code or token collided: pick new ones
      throw e;
    }
  }
  const rows = await query(`SELECT c.id, c.token FROM gc_cards c WHERE c.order_id=$1`, [order.id]);
  await ensureOwnerEmail(rows[0].id, origin); // awaited: a serverless function may be frozen once the response is sent
  return { state: 'issued', token: rows[0].token, orderId: order.id };
}

export { artOf };
