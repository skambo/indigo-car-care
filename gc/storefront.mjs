import {
  PRODUCTS, CLASSES, PROMO, EXPIRY_MONTHS, WORKSHOP_NOTE, ART_SIZE, CHECKOUT_ENABLED,
  artOf, skuOf, variantAvailable, resolveDeepLink, priceFor, promoActive, fmtKes, fmtPromoEnd,
} from './config.mjs';

// Display only. The server recalculates the real price at checkout and ignores anything sent from here.
const now = new Date();
const live = promoActive(now);
const endText = fmtPromoEnd();

document.getElementById('offer').innerHTML = live
  ? `<strong><span class="dot">&#9679;</span> ${PROMO.percent}% festive offer</strong><span>On every gift card until 31 December 2026</span>`
  : `<strong>Festive offer ended</strong><span>The ${PROMO.percent}% festive offer closed on ${endText}. Standard prices apply.</span>`;
if (!live) document.getElementById('offer').classList.add('ended');

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const products = PRODUCTS.filter(p => p.variants.some(v => variantAvailable(p, v)));
const deep = resolveDeepLink(new URLSearchParams(location.search).get('sku'));
const state = {}; // product code -> selected class

function card(p) {
  const variants = p.variants.filter(v => variantAvailable(p, v));
  state[p.code] = deep && deep.product.code === p.code && variants.some(v => v.cls === deep.cls) ? deep.cls : variants[0].cls;
  const el = document.createElement('article');
  el.className = 'pcard'; el.id = p.code; el.dataset.code = p.code;
  el.innerHTML = '<div class="art"></div><div class="pbody"></div>';
  paint(el, p, variants);
  return el;
}

function paint(el, p, variants) {
  const v = variants.find(x => x.cls === state[p.code]);
  const art = artOf(p, v);
  const [w, h] = ART_SIZE[art];
  const pr = priceFor(v.price, now);
  const sku = skuOf(p, v);
  el.querySelector('.art').innerHTML =
    `<img src="/images/gift-cards/${art}-640.webp" srcset="/images/gift-cards/${art}-640.webp 640w, /images/gift-cards/${art}-1200.webp 1200w" ` +
    `sizes="(min-width:1040px) 360px, (min-width:720px) 48vw, 92vw" width="${w}" height="${h}" loading="lazy" decoding="async" ` +
    `alt="${esc(p.name)} gift card${v.cls !== 'ALL' ? ', ' + CLASSES[v.cls] : ''}">`;
  const picker = variants.length > 1
    ? `<div class="classes" role="group" aria-label="Vehicle type">${variants.map(x =>
        `<button type="button" data-cls="${x.cls}" aria-pressed="${x.cls === v.cls}">${CLASSES[x.cls]}</button>`).join('')}</div>` : '';
  el.querySelector('.pbody').innerHTML =
    `<h3>${esc(p.name)}</h3>` +
    (p.workshopOnly ? `<span class="tag">Workshop only</span>` : '') +
    `<p class="blurb">${esc(p.blurb)}${p.workshopOnly ? ' Done at our Industrial Area workshop.' : ''}</p>` +
    picker +
    `<div class="price"><span class="now">${fmtKes(pr.payable)}</span>` +
      (pr.promo ? `<span class="was">${fmtKes(pr.original)}</span><span class="save">${PROMO.percent}% off</span>` : '') + `</div>` +
    `<button class="buy" type="button" data-sku="${sku}">Buy Gift Card</button>` +
    `<p class="note" hidden></p>` +
    `<p class="valid">Valid for ${EXPIRY_MONTHS} months from purchase</p>`;
  el.querySelectorAll('.classes button').forEach(b => b.addEventListener('click', () => {
    state[p.code] = b.dataset.cls;
    paint(el, p, variants);
    history.replaceState(null, '', '?sku=' + skuOf(p, variants.find(x => x.cls === b.dataset.cls)));
  }));
  el.querySelector('.buy').addEventListener('click', () => {
    if (CHECKOUT_ENABLED) { location.href = '/gift-cards/buy?sku=' + sku; return; }
    const n = el.querySelector('.note');
    n.textContent = 'Online checkout opens very soon. Message us on WhatsApp and we will arrange your gift card now.';
    n.hidden = false;
  });
}

const grid = document.getElementById('grid');
products.forEach(p => grid.appendChild(card(p)));
document.getElementById('count').textContent = products.length + ' gifts';

if (deep) {
  const t = document.getElementById(deep.product.code);
  if (t) { t.classList.add('hl'); requestAnimationFrame(() => t.scrollIntoView({ block: 'start' })); }
}
