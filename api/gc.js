// Gift cards: ONE serverless function (Hobby plan allows 12 per deployment; the site uses 2).
//   POST ?a=checkout   start a purchase
//   GET  ?a=settle     thanks page callback: verify with Paystack, issue exactly once
//   POST ?a=webhook    Paystack webhook (signature checked, gift card events only)
//   GET  ?a=card       public JSON for a card
//   GET  ?a=img        the personalised card: ~1000px preview JPEG (add &dl=1 for the full 1600px JPEG download)
//   GET  ?a=page       /gift/TOKEN, the secure personalised gift page
import { createCheckout, settle, cardByToken, publicCard, UserError } from './_gc/service.js';
import { renderPreview, renderFull } from './_gc/render.js';
import { validSignature } from './_gc/paystack.js';
import { CLASSES, WHATSAPP_NUMBER } from '../gc/config.mjs';
import { nairobiDate, longDate } from './_gc/codes.js';

export const config = { api: { bodyParser: false } }; // the webhook signature needs the exact raw bytes

async function rawBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function originOf(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  const ok = /^((www\.)?indigocarcare\.com|[a-z0-9-]+\.vercel\.app|localhost(:\d+)?|127\.0\.0\.1(:\d+)?)$/i.test(host);
  if (!ok) return 'https://indigocarcare.com';
  const proto = /^(localhost|127\.)/.test(host) ? 'http' : 'https';
  return `${proto}://${host}`;
}

const json = (res, status, body) => { res.status(status).setHeader('Cache-Control', 'no-store').json(body); };

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  const a = url.searchParams.get('a');
  try {
    if (a === 'checkout' && req.method === 'POST') {
      let input; try { input = JSON.parse((await rawBody(req)).toString('utf8') || '{}'); } catch { throw new UserError('Invalid request.'); }
      const out = await createCheckout(input, originOf(req));
      return json(res, 200, out);
    }

    if (a === 'settle' && req.method === 'GET') {
      const r = await settle(url.searchParams.get('reference'), originOf(req));
      const card = r.state === 'issued' ? { token: r.token } : {};
      return json(res, 200, { state: r.state, ...card });
    }

    if (a === 'webhook' && req.method === 'POST') {
      const raw = await rawBody(req);
      if (!validSignature(raw, req.headers['x-paystack-signature'])) return res.status(401).end('bad signature');
      let ev; try { ev = JSON.parse(raw.toString('utf8')); } catch { return res.status(400).end(); }
      const d = ev?.data || {};
      // Route by type: booking deposits and anything else are acknowledged and left alone.
      if (ev.event === 'charge.success' && d.metadata?.type === 'gift_card' && String(d.reference || '').startsWith('IGC')) {
        await settle(d.reference, originOf(req)); // verifies with Paystack itself; a throw returns 500 so Paystack retries
      }
      return res.status(200).end('ok');
    }

    if (a === 'card' || a === 'img' || a === 'page') {
      const card = await cardByToken(url.searchParams.get('token'));
      if (!card) {
        if (a === 'page') return notFound(res);
        return json(res, 404, { error: 'not_found' });
      }
      if (a === 'card') return json(res, 200, publicCard(card));
      if (a === 'img') {
        const full = !!url.searchParams.get('dl');
        const jpg = full ? await renderFull(card) : await renderPreview(card); // preview ~1000px for pages, full 1600px for Download
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        if (full) res.setHeader('Content-Disposition', `attachment; filename="Indigo-Gift-Card-${card.code}.jpg"`);
        return res.status(200).end(jpg);
      }
      return giftPage(res, card, originOf(req));
    }

    return json(res, 404, { error: 'unknown_action' });
  } catch (e) {
    if (e instanceof UserError) return json(res, e.status, { error: e.code, message: e.message });
    console.error('[gift-cards]', a, e);
    return json(res, 500, { error: 'server_error', message: 'Something went wrong. Please try again.' });
  }
}

function notFound(res) {
  res.status(404).setHeader('Content-Type', 'text/html; charset=utf-8').setHeader('Cache-Control', 'no-store')
    .end(shell('Gift card not found', '', `<main class="wrap"><h1>We couldn't find that gift card</h1><p class="lead">Please check the link. If you need help, message us on WhatsApp.</p><p><a class="btn-line" href="https://wa.me/${WHATSAPP_NUMBER}" rel="noopener">WhatsApp +254 112 657 174</a></p></main>`));
}

function giftPage(res, card, origin) {
  const link = `${origin}/gift/${card.token}`;
  const img = `${origin}/api/gc?a=img&token=${card.token}`;
  const expired = nairobiDate(new Date()) > card.expires_on;
  const book = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hi Indigo! I would like to book my gift card service. My redemption code is ${card.code}.`)}`;
  const head = `<title>A gift for ${esc(card.recipient_name)} | Indigo Car Care Club</title>
<meta name="robots" content="noindex,nofollow">
<meta property="og:type" content="website"><meta property="og:title" content="A gift for ${esc(card.recipient_name)}">
<meta property="og:description" content="An Indigo Car Care Club gift card: ${esc(card.service_name)}.">
<meta property="og:image" content="${esc(img)}"><meta property="og:url" content="${esc(link)}"><meta name="twitter:card" content="summary_large_image">`;
  const body = `<main class="wrap giftpage">
  <p class="eyebrow">Indigo's Gift of Gloss</p>
  <h1>A gift for <em>${esc(card.recipient_name)}</em></h1>
  <p class="lead">From ${esc(card.purchaser_name)}</p>
  <img class="cardimg" src="${esc(img)}" alt="Gift card for ${esc(card.recipient_name)}: ${esc(card.service_name)}">
  <p class="expiry">Valid until <b>${esc(longDate(card.expires_on))}</b>${expired ? ' <span class="past">Past its expiry date</span>' : ''}</p>
  <p class="verify">Subject to verification by Indigo at booking.</p>
  <div class="actions">
    <a class="btn-red" href="${esc(book)}" target="_blank" rel="noopener">Book on WhatsApp</a>
    <a class="btn-line" href="${esc(img)}&dl=1">Download card</a>
  </div>
  <p class="fine">To use this card, message us on WhatsApp at +254 112 657 174 and quote your redemption code. <a href="${card.type === 'cash' ? '/gift-cards/cash-terms">Cash Voucher Terms' : '/gift-cards/terms">Gift Card Terms'}</a></p>
</main>`;
  res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').setHeader('Cache-Control', 'private, no-cache')
    .setHeader('Referrer-Policy', 'no-referrer').end(shell(null, head, body));
}

function shell(title, head, body) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
${title ? `<title>${esc(title)} | Indigo Car Care Club</title><meta name="robots" content="noindex">` : ''}${head}
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/gc/gc.css"><link rel="stylesheet" href="/gc/pages.css"></head><body>${body}<script src="/gc/shell.js"></script></body></html>`;
}
