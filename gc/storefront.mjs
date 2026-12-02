import {
  PRODUCTS, CASH_PRODUCTS, CASH_EXPIRY_MONTHS, CLASSES, PROMO, EXPIRY_MONTHS, CLOSED_MESSAGE, WHATSAPP_NUMBER, ART_SIZE,
  artOf, skuOf, variantAvailable, resolveDeepLink, priceFor, festiveOpen, fmtKes, fmtPromoEnd,
} from './config.mjs';
import { TERMS_VERSION, KEY_TERMS, CASH_TERMS_VERSION, CASH_KEY_TERMS } from './terms.mjs';
import { lostHtml } from './lost.mjs';

// Display only. The server recalculates the price and refuses orders after the deadline, whatever this page says.
const open = festiveOpen(new Date());
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const wa = text => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

document.getElementById('offer').innerHTML = open
  ? `<strong><span class="dot">&#9679;</span> ${PROMO.percent}% festive offer</strong><span>On service gift cards until 31 December 2026. Cash vouchers are always at face value.</span>`
  : `<strong>${esc(CLOSED_MESSAGE)}</strong><span><a href="${wa('Hi Indigo! I would like to enquire about gift cards.')}" target="_blank" rel="noopener">Chat on WhatsApp</a></span>`;
if (!open) document.getElementById('offer').classList.add('ended');

const products = PRODUCTS.filter(p => p.variants.some(v => variantAvailable(p, v)));
const deep = resolveDeepLink(new URLSearchParams(location.search).get('sku'));
const state = {};

function card(p) {
  const variants = p.variants.filter(v => variantAvailable(p, v));
  state[p.code] = deep && deep.product.code === p.code && variants.some(v => v.cls === deep.cls) ? deep.cls : variants[0].cls;
  const el = document.createElement('article');
  el.className = 'pcard'; el.id = p.code;
  el.innerHTML = '<div class="art"></div><div class="pbody"></div>';
  paint(el, p, variants);
  return el;
}

function paint(el, p, variants) {
  const v = variants.find(x => x.cls === state[p.code]);
  const art = artOf(p, v);
  const [w, h] = ART_SIZE[art];
  const sku = skuOf(p, v);
  el.querySelector('.art').innerHTML =
    `<img src="/images/gift-cards/${art}-640.webp" srcset="/images/gift-cards/${art}-640.webp 640w, /images/gift-cards/${art}-1200.webp 1200w" ` +
    `sizes="(min-width:1040px) 360px, (min-width:720px) 48vw, 92vw" width="${w}" height="${h}" loading="lazy" decoding="async" ` +
    `alt="${esc(p.name)} gift card${v.cls !== 'ALL' ? ', ' + CLASSES[v.cls] : ''}">`;
  // The artwork prints the festive price, so once the festive edition closes no price or Buy button is shown at all.
  const picker = open && variants.length > 1
    ? `<div class="classes" role="group" aria-label="Vehicle type">${variants.map(x =>
        `<button type="button" data-cls="${x.cls}" aria-pressed="${x.cls === v.cls}">${CLASSES[x.cls]}</button>`).join('')}</div>` : '';
  const pr = priceFor(v.price);
  el.querySelector('.pbody').innerHTML =
    `<h3>${esc(p.name)}</h3>` +
    (p.workshopOnly ? `<span class="tag">Workshop only</span>` : '') +
    `<p class="blurb">${esc(p.blurb)}${p.workshopOnly ? ' Done at our Industrial Area workshop.' : ''}</p>` +
    picker +
    (open
      ? `<div class="price"><span class="now">${fmtKes(pr.payable)}</span><span class="was">${fmtKes(pr.original)}</span><span class="save">${PROMO.percent}% off</span></div>` +
        `<button class="buy" type="button" data-sku="${sku}">Buy Gift Card</button>` +
        `<p class="valid">Valid for ${EXPIRY_MONTHS} months from purchase</p>`
      : `<a class="btn-line" href="${wa('Hi Indigo! I would like to enquire about the ' + p.name + ' gift card.')}" target="_blank" rel="noopener">Enquire on WhatsApp</a>`);
  el.querySelectorAll('.classes button').forEach(b => b.addEventListener('click', () => {
    state[p.code] = b.dataset.cls;
    paint(el, p, variants);
    history.replaceState(null, '', '?sku=' + skuOf(p, variants.find(x => x.cls === b.dataset.cls)));
  }));
  const buy = el.querySelector('.buy');
  if (buy) buy.addEventListener('click', () => openCheckout(p, v));
}

// Cash vouchers: one card per design, face value only, on sale all year (the festive deadline does not apply).
function cashCard(p) {
  const v = p.variants[0], art = p.art, [w, h] = ART_SIZE[art];
  const el = document.createElement('article');
  el.className = 'pcard'; el.id = p.code;
  el.innerHTML =
    `<div class="art"><img src="/images/gift-cards/${art}-640.webp" srcset="/images/gift-cards/${art}-640.webp 640w, /images/gift-cards/${art}-1200.webp 1200w" ` +
    `sizes="(min-width:1040px) 360px, (min-width:720px) 48vw, 92vw" width="${w}" height="${h}" loading="lazy" decoding="async" alt="Cash voucher, ${fmtKes(p.face)}"></div>` +
    `<div class="pbody"><h3>Cash Voucher</h3><p class="blurb">${esc(p.blurb)}</p>` +
    `<div class="price"><span class="now">${fmtKes(p.face)}</span></div>` +
    `<button class="buy" type="button" data-sku="${skuOf(p, v)}">Buy Cash Voucher</button>` +
    `<p class="valid">Valid for ${CASH_EXPIRY_MONTHS} months from purchase</p></div>`;
  el.querySelector('.buy').addEventListener('click', () => openCheckout(p, v));
  return el;
}

// ── Checkout dialog ────────────────────────────────────────────────────────
let dlg;
function openCheckout(p, v) {
  const cash = p.cash === true;
  const pr = cash ? { payable: v.price } : priceFor(v.price);
  const termsVersion = cash ? CASH_TERMS_VERSION : TERMS_VERSION;
  if (!dlg) { dlg = document.createElement('dialog'); dlg.className = 'co'; document.body.appendChild(dlg); }
  const cls = v.cls === 'ALL' ? '' : ` &middot; ${CLASSES[v.cls]}`;
  dlg.innerHTML = `
  <form method="dialog" id="coForm" novalidate>
    <button type="button" class="x" aria-label="Close">&times;</button>
    <p class="eyebrow">${cash ? 'Your cash voucher' : 'Your gift card'}</p>
    <h2>${cash ? 'Cash Voucher' : esc(p.name)}<small>${cls}</small></h2>
    <p class="co-price"><b>${fmtKes(pr.payable)}</b>${cash ? '' : ` <s>${fmtKes(pr.original)}</s> <span>${PROMO.percent}% festive offer</span>`}</p>
    <label>Your full name<input name="purchaserName" autocomplete="name" required maxlength="80"></label>
    <label>Your email<input name="email" type="email" autocomplete="email" required maxlength="120"></label>
    <label>Your phone<input name="phone" type="tel" autocomplete="tel" inputmode="tel" placeholder="0712 345 678" required></label>
    <label>Recipient's name<input name="recipientName" required maxlength="60"></label>
    <label>Personal message <i>(optional)</i><textarea name="message" rows="3" maxlength="280" placeholder="Leave blank for a standard greeting"></textarea></label>
    <div class="keyterms"><b>Key terms</b><ul>${(cash ? CASH_KEY_TERMS : KEY_TERMS).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>
    <label class="chk"><input type="checkbox" name="acceptTerms" required> <span>I have read and accept the <a href="${cash ? '/gift-cards/cash-terms' : '/gift-cards/terms'}" target="_blank" rel="noopener">${cash ? 'Cash Voucher Terms' : 'Gift Card Terms'}</a></span></label>
    <p class="err" id="coErr" role="alert" hidden></p>
    <button class="buy" type="submit" id="coPay">Pay ${fmtKes(pr.payable)} securely</button>
    <p class="valid">Card or M-Pesa through Paystack. Valid for ${cash ? CASH_EXPIRY_MONTHS : EXPIRY_MONTHS} months from purchase.</p>
  </form>`;
  const form = dlg.querySelector('form'), err = dlg.querySelector('#coErr'), pay = dlg.querySelector('#coPay');
  dlg.querySelector('.x').addEventListener('click', () => dlg.close());
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(form);
    const body = {
      sku: skuOf(p, v), purchaserName: f.get('purchaserName'), email: f.get('email'), phone: f.get('phone'),
      recipientName: f.get('recipientName'), message: f.get('message'),
      acceptTerms: f.get('acceptTerms') === 'on', termsVersion, // no price is ever sent
    };
    const missing = ['purchaserName', 'email', 'phone', 'recipientName'].some(k => !String(body[k] || '').trim());
    if (missing) return fail('Please fill in your details and the recipient\'s name.');
    if (!body.acceptTerms) return fail(cash ? 'Please accept the Cash Voucher Terms to continue.' : 'Please accept the Gift Card Terms to continue.');
    pay.disabled = true; pay.textContent = 'One moment…'; err.hidden = true;
    try {
      const r = await fetch('/api/gc?a=checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.message || 'Something went wrong. Please try again.');
      location.href = j.url; // Paystack hosted checkout
    } catch (ex) { fail(ex.message); pay.disabled = false; pay.textContent = `Pay ${fmtKes(pr.payable)} securely`; }
  });
  function fail(m) { err.textContent = m; err.hidden = false; }
  dlg.showModal();
}

document.getElementById('lost').innerHTML = lostHtml();
const grid = document.getElementById('grid');
products.forEach(p => grid.appendChild(card(p)));
document.getElementById('count').textContent = products.length + ' gifts';
const cashGrid = document.getElementById('cashgrid');
CASH_PRODUCTS.filter(p => variantAvailable(p, p.variants[0])).forEach(p => cashGrid.appendChild(cashCard(p)));
document.getElementById('cashcount').textContent = cashGrid.children.length + ' amounts';

if (deep) {
  const t = document.getElementById(deep.product.code);
  if (t) { t.classList.add('hl'); requestAnimationFrame(() => t.scrollIntoView({ block: 'start' })); }
}
