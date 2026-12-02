// Joe's email: one per sale, sent through the same Resend integration and sender approach as /api/send-booking-email.js.
// A failure here never undoes a payment, blocks the success page or creates a second card.
import { query } from './db.js';
import { renderFull } from './render.js';
import { CLASSES } from '../../gc/config.mjs';
import { longDate } from './codes.js';

const JOE_EMAIL = 'jkcartage2015@gmail.com'; // same recipient as the booking emails
const RESEND_ENDPOINT = () => (process.env.RESEND_API_BASE || 'https://api.resend.com') + '/emails'; // override is for tests only
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cell = v => String(v ?? '').replace(/[\t\r\n]+/g, ' ').trim(); // a stray tab would break the 11 column paste

/** Pure: builds everything in the email from a card + order row. */
export function buildOwnerEmail(card, order, origin) {
  const cash = card.type === 'cash';
  const cls = cash ? 'All' : card.vehicle_class === 'ALL' ? 'All vehicles' : CLASSES[card.vehicle_class];
  const link = `${origin}/gift/${card.token}`;
  const amount = order.amount_paid ?? order.amount_due;
  // Eleven tab separated values, in exactly this order, for pasting into Joe's register.
  const row = [card.code, card.purchase_date, card.expires_on, card.service_name, cls, card.recipient_name, card.purchaser_name,
    card.purchaser_phone, card.purchaser_email, amount, card.paystack_reference].map(cell).join('\t');
  const waText = `Hi ${card.purchaser_name}, thank you for your Indigo Car Care Club gift card. Here is the gift card for ${card.recipient_name}: ${link}`;
  const waLink = `https://wa.me/${card.purchaser_phone}?text=${encodeURIComponent(waText)}`;
  const late = order.paid_after_promo_deadline === true;
  const test = card.livemode === false; // undefined (the hand-made card in gc-send-test-email) is left alone
  const what = cash ? 'cash voucher' : 'gift card';
  const subject = cash
    ? `${test ? '[TEST] ' : ''}New cash voucher sale: KES ${Number(amount).toLocaleString('en-KE')} for ${card.recipient_name}`
    : `${test ? '[TEST] ' : ''}New gift card sale: ${card.service_name} for ${card.recipient_name}`;
  const lines = [
    ['Redemption code', card.code], ['Service', card.service_name], ['Vehicle class', cls + (card.workshop_only ? ' (Workshop only)' : '')],
    ['Purchase date', card.purchase_date], ['Expiry date', card.expires_on + ' (' + longDate(card.expires_on) + ')'],
    ['Recipient', card.recipient_name], ['Purchaser', card.purchaser_name], ['Purchaser phone', card.purchaser_phone], ['Purchaser email', card.purchaser_email],
    ['Amount paid', 'KES ' + Number(amount).toLocaleString('en-KE')], ['Paystack reference', card.paystack_reference], ['Gift link', link],
  ];
  const lateNote = 'Paid after the festive offer deadline: this payment was started before 31 Dec 2026 23:59:59 EAT and completed after it. The locked festive price was honoured.';
  const testNote = `TEST ORDER: paid in Paystack test mode. No real money moved. Do not honour this ${what}.`;
  const balanceNote = 'The balance of this voucher is tracked by hand in the register. Subtract each redemption there.';
  const text = `${test ? testNote + '\n\n' : ''}New ${what} sale\n\n${lines.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${cash ? balanceNote + '\n\n' : ''}${late ? lateNote + '\n\n' : ''}WhatsApp the purchaser:\n${waLink}\n\nRegister row (11 tab separated values):\n${row}\n\nThe ${what} is attached.\n`;
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:24px 12px;background:#111;font-family:Arial,Helvetica,sans-serif;color:#ddd">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table width="100%" style="max-width:560px;background:#1a1a1a;border:1px solid #2a2a2a" cellpadding="0" cellspacing="0">
<tr><td style="background:#CC0000;padding:20px 28px"><div style="font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:rgba(255,255,255,.75)">Indigo Car Care Club</div><div style="font-size:24px;font-weight:900;color:#fff;margin-top:6px">New ${what} sale</div></td></tr>
<tr><td style="padding:24px 28px">
${test ? `<p style="margin:0 0 18px;padding:10px 12px;background:#2a0000;border:1px solid #CC0000;color:#ff8a8a;font-size:13px;font-weight:bold">${esc(testNote)}</p>` : ''}
${cash ? `<p style="margin:0 0 18px;padding:10px 12px;background:#1d1d1d;border:1px solid #444;color:#ddd;font-size:13px">${esc(balanceNote)}</p>` : ''}
${late ? `<p style="margin:0 0 18px;padding:10px 12px;background:#2a1f00;border:1px solid #5c4400;color:#f3c969;font-size:13px">${esc(lateNote)}</p>` : ''}
<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${lines.map(([k, v]) => `<tr><td style="padding:8px 0;border-bottom:1px solid #2a2a2a;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#777;width:38%;vertical-align:top">${esc(k)}</td><td style="padding:8px 0;border-bottom:1px solid #2a2a2a;font-size:14px;color:#fff;word-break:break-word">${k === 'Gift link' ? `<a href="${esc(v)}" style="color:#e66">${esc(v)}</a>` : esc(v)}</td></tr>`).join('')}</table>
<p style="margin:22px 0 8px"><a href="${esc(waLink)}" style="display:inline-block;background:#25D366;color:#000;text-decoration:none;font-weight:bold;padding:12px 18px;font-size:14px">WhatsApp the purchaser</a></p>
<p style="margin:22px 0 6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#777">Register row (select, copy, paste into the register)</p>
<pre style="margin:0;padding:10px;background:#0d0d0d;border:1px solid #2a2a2a;color:#9be09b;font-size:12px;white-space:pre-wrap;word-break:break-all;tab-size:4">${esc(row)}</pre>
<p style="margin:18px 0 0;font-size:12px;color:#888">The ${what} is attached.</p>
</td></tr></table></td></tr></table></body></html>`;
  return { to: [JOE_EMAIL], subject, html, text, row, waLink, link };
}

/**
 * Sends Joe's email once. Safe to call from the callback and the webhook: an atomic claim in the database
 * means only one caller sends, and a failed attempt is retried by the next call.
 */
export async function ensureOwnerEmail(cardId, origin) {
  const claimed = await query(
    `UPDATE gc_cards SET owner_email_claimed_at = now()
      WHERE id = $1 AND owner_email_sent_at IS NULL
        AND (owner_email_claimed_at IS NULL OR owner_email_claimed_at < now() - interval '2 minutes')
      RETURNING id`, [cardId]);
  if (!claimed[0]) return { sent: false, skipped: true };

  try {
    const key = process.env.RESEND_API_KEY;
    if (!key) throw new Error('RESEND_API_KEY is not set');
    const rows = await query(
      `SELECT c.*, to_char(c.purchase_date,'YYYY-MM-DD') AS purchase_date, to_char(c.expires_at,'YYYY-MM-DD') AS expires_on,
              o.amount_paid, o.amount_due, o.paid_after_promo_deadline
         FROM gc_cards c JOIN gc_orders o ON o.id = c.order_id WHERE c.id = $1`, [cardId]);
    const card = rows[0];
    const mail = buildOwnerEmail(card, card, origin);
    const jpg = await renderFull(card);
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 15000);
    let res, body;
    try {
      res = await fetch(RESEND_ENDPOINT(), {
        method: 'POST', signal: ctl.signal,
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: process.env.RESEND_FROM_ADDRESS || 'onboarding@resend.dev', // same sender approach as the booking emails
          to: mail.to, subject: mail.subject, html: mail.html, text: mail.text,
          attachments: [{ filename: `Indigo-${card.type === 'cash' ? 'Cash-Voucher' : 'Gift-Card'}-${card.code}.jpg`, content: jpg.toString('base64') }],
        }),
      });
      body = await res.json().catch(() => ({}));
    } finally { clearTimeout(timer); }
    if (!res.ok) throw new Error(`Resend ${res.status}: ${body?.message || body?.error || 'rejected'}`);
    await query(`UPDATE gc_cards SET owner_email_sent_at = now(), owner_email_error = NULL WHERE id = $1`, [cardId]);
    return { sent: true };
  } catch (e) {
    const msg = String(e.message || e).slice(0, 300);
    console.error('[gift-cards] owner email failed:', msg);
    await query(`UPDATE gc_cards SET owner_email_error = $2, owner_email_claimed_at = NULL WHERE id = $1`, [cardId, msg]).catch(() => {});
    return { sent: false, error: msg };
  }
}
