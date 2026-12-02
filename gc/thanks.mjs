import { WHATSAPP_NUMBER } from './config.mjs';
import { lostHtml } from './lost.mjs';

const root = document.getElementById('root');
const qs = new URLSearchParams(location.search);
const reference = qs.get('reference') || qs.get('trxref');
const wa = t => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(t)}`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const say = (title, body, extra = '') => { root.innerHTML = `<p class="eyebrow">Indigo's Gift of Gloss</p><h1>${title}</h1><p class="lead">${body}</p>${extra}`; };
const help = `${lostHtml()}<p class="actions"><a class="btn-line" href="${wa('Hi Indigo! I need help with my gift card payment' + (reference ? ' (ref ' + reference + ')' : '') + '.')}" target="_blank" rel="noopener">WhatsApp us</a><a class="btn-line" href="/gift-cards">Back to gift cards</a></p>`;

async function run(attempt = 0) {
  if (!reference) return say('No payment found', 'Open this page from the link Paystack sends you after paying.', help);
  let r;
  try { r = await (await fetch('/api/gc?a=settle&reference=' + encodeURIComponent(reference))).json(); }
  catch { r = { state: 'pending' }; }
  if (r.state === 'issued') return showCard(r.token);
  if (r.state === 'pending') {
    if (attempt < 12) { document.getElementById('status')?.replaceChildren('Your payment is still being confirmed. This can take a minute with M-Pesa…'); return setTimeout(() => run(attempt + 1), 4000); }
    return say('Still confirming', 'Your payment has not been confirmed yet. If you have paid, your gift card will be issued as soon as it clears. You can also come back to this page in a few minutes.', help);
  }
  if (r.state === 'failed') return say('Payment did not go through', 'No gift card was issued and you have not been charged for it. Please try again.', help);
  if (r.state === 'cancelled') return say('Payment was not completed', 'It looks like checkout was cancelled. No gift card was issued.', help);
  if (r.state === 'problem') return say('We need to check your payment', 'The amount we received did not match this order, so we have paused it. Please message us on WhatsApp and quote your reference: <b>' + esc(reference) + '</b>.', help);
  return say('We could not find that order', 'Please check the link, or message us on WhatsApp.', help);
}

async function showCard(token) {
  const info = await (await fetch('/api/gc?a=card&token=' + token)).json();
  const link = `${location.origin}/gift/${token}`;
  const img = `/api/gc?a=img&token=${token}`;
  const shareMsg = `A gift for ${info.recipient}: an Indigo Car Care Club gift card (${info.service}). Open it here: ${link}`;
  const mailBody = `Your Indigo gift card link (keep it safe):\n${link}\n\nRedemption code: ${info.code}\nValid until: ${info.expiresOn}`;
  const book = wa(`Hi Indigo! I would like to book my gift card service. My redemption code is ${info.code}.`);
  root.innerHTML = `
    <p class="eyebrow">Payment received</p>
    <h1>Your gift card for <em>${esc(info.recipient)}</em></h1>
    <p class="lead">Keep this page, or download the card to print and share.</p>
    <img class="cardimg" src="${img}" alt="Gift card for ${esc(info.recipient)}: ${esc(info.service)}">
    <p class="expiry">Valid until <b>${esc(new Date(info.expiresOn + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }))}</b></p>
    <p class="verify">Subject to verification by Indigo at booking.</p>
    <div class="actions">
      <a class="btn-red" href="${img}&dl=1">Download card</a>
      <a class="btn-line" href="https://wa.me/?text=${encodeURIComponent(shareMsg)}" target="_blank" rel="noopener">Share on WhatsApp</a>
      <button class="btn-line" type="button" id="copy">Copy link</button>
      <a class="btn-line" href="mailto:?subject=${encodeURIComponent('Indigo gift card for ' + info.recipient)}&body=${encodeURIComponent(mailBody)}">Email this to myself</a>
    </div>
    <p class="hint" id="hint"></p>
    <div class="steps"><b>How the recipient uses it</b>
      <ol><li>Message Indigo on WhatsApp at +254 112 657 174 and quote the code <b>${esc(info.code)}</b>.</li>
      <li>We confirm the service, vehicle type and expiry, then agree a date.</li>
      ${info.workshopOnly ? '<li>This service is done at our Industrial Area workshop.</li>' : ''}</ol>
      <p><a class="btn-line" href="${book}" target="_blank" rel="noopener">Book on WhatsApp</a></p>
      <p class="fine"><a href="${info.type === 'cash' ? '/gift-cards/cash-terms' : '/gift-cards/terms'}">${info.type === 'cash' ? 'Cash Voucher Terms' : 'Gift Card Terms'}</a></p></div>
    ${lostHtml()}`;
  document.getElementById('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(link); document.getElementById('hint').textContent = 'Link copied.'; }
    catch { document.getElementById('hint').textContent = link; }
  });
  history.replaceState(null, '', '/gift-cards/thanks?reference=' + encodeURIComponent(reference)); // a refresh shows the same card
}

run();
