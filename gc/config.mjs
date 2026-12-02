// Gift cards: the one central config. Loaded by the storefront (browser) and, from Stage B,
// by the server, which is the only place that calculates what a customer pays.
// Holds no secrets. Prices mirror SERVICES in book.html; run `npm run gc:check-prices` after any change.

// FESTIVE EDITION. The approved artwork prints the festive price and "10% valid through Dec 31st".
// So these cards are sold only while the festive offer is open. After endsAt the storefront closes and
// the server refuses new orders. There is no standard price fallback.
export const PROMO = {
  percent: 10,
  // 31 Dec 2026 23:59:59 East Africa Time (UTC+3)
  endsAt: '2026-12-31T23:59:59+03:00',
  label: '10% festive offer',
};
export const CLOSED_MESSAGE = 'Festive gift cards have ended. WhatsApp us to enquire';

export const EXPIRY_MONTHS = 6; // six calendar months from purchase. Joe to confirm (brief also mentions 180 days).
// CASH VOUCHERS. Sold at exactly face value, no discount, and NOT tied to the festive deadline above.
export const CASH_EXPIRY_MONTHS = 12; // twelve calendar months from purchase. The artwork prints "Valid for 12 months from date of purchase". Joe to confirm.
export const CURRENCY = 'KES';
export const WHATSAPP_NUMBER = '254112657174'; // existing concierge number, +254 112 657 174
export const WORKSHOP_NOTE = 'Workshop only: Industrial Area, Nairobi';


// Artwork pixel sizes (master width x height) so the storefront reserves space and nothing jumps.
export const ART_SIZE = {
  'signature-spa': [1600, 900], 'extreme-clean': [1600, 846], 'ceramic-coating-sedan': [1600, 900],
  'ceramic-coating-suv': [1600, 900], 'aero-clean-engine': [1600, 846], 'undercarriage-deep-blast': [1600, 846],
  'bumper-to-bumper': [1600, 900], 'sovereign-spa': [1600, 846], 'cabin-refresh': [1600, 845],
  'cash-5000': [1536, 1024], 'cash-15000': [826, 460], 'cash-20000': [826, 461], 'cash-50000': [826, 461], // the files as supplied
};

export const CLASSES = {
  SEDAN: 'Sedan',
  SUV: 'SUV',
  ALL: 'All vehicles',
};

const HOLD_CERAMIC = 'Disabled until Joe confirms the fixed gift card price (booking page says final price is confirmed on-site).';

// SKU = <SERVICE_CODE>_<CLASS>, e.g. BUMPER_TO_BUMPER_CRYO_ALL, EXTREME_CLEAN_SUV.
// A deep link may omit the class (?sku=EXTREME_CLEAN) and the page preselects the first class.
// price = standard KES price from the existing service config (book.html). null = not confirmed.
// printed = [standard, festive] exactly as printed on the approved artwork. A variant is sold only if
//   price matches printed[0] and the 10% festive price matches printed[1]; otherwise it is disabled.
// hold = reason string. Any hold disables the variant until Joe confirms.
// workshopOnly = every cryogenic / dry ice blasting service.
// art = slug in images/gift-cards/ (null = no approved artwork yet, product disabled). A variant may carry its own art.
export const PRODUCTS = [
  {
    code: 'SIGNATURE_SPA',
    name: 'Indigo Signature Spa',
    blurb: 'Cabin refresh plus single-stage paint correction.',
    art: 'signature-spa',
    workshopOnly: false,
    variants: [
      { cls: 'SEDAN', price: 22000, printed: [22000, 19800] },
      { cls: 'SUV', price: 24000, printed: [24000, 21600] },
    ],
  },
  {
    code: 'EXTREME_CLEAN',
    name: 'Indigo Extreme Clean',
    blurb: 'Cabin refresh plus cryogenic engine detailing, waterless.',
    art: 'extreme-clean',
    workshopOnly: true,
    variants: [
      { cls: 'SEDAN', price: 32000, printed: [32000, 28800] },
      { cls: 'SUV', price: 34000, printed: [34000, 30600] },
    ],
  },
  {
    code: 'CERAMIC_COATING',
    name: 'Indigo Ceramic Coating',
    blurb: 'Premium graphene ceramic coating for lasting gloss and protection.',
    art: null, // each class has its own approved design, set per variant
    workshopOnly: false,
    variants: [
      { cls: 'SEDAN', price: 80000, printed: [80000, 72000], art: 'ceramic-coating-sedan', hold: HOLD_CERAMIC },
      { cls: 'SUV', price: 90000, printed: [90000, 81000], art: 'ceramic-coating-suv', hold: HOLD_CERAMIC },
    ],
  },
  {
    code: 'AERO_CLEAN_ENGINE_CRYO',
    name: 'Aero-Clean Engine Restoration',
    blurb: '100% waterless dry ice treatment for the engine bay.',
    art: 'aero-clean-engine',
    workshopOnly: true,
    variants: [{ cls: 'ALL', price: 22000, printed: [22000, 19800] }],
  },
  {
    code: 'UNDERCARRIAGE_CRYO',
    name: 'Undercarriage Deep Blast',
    blurb: 'Deep mud and grime stripping, plus protective sealant.',
    art: 'undercarriage-deep-blast',
    workshopOnly: true,
    variants: [{ cls: 'ALL', price: 35000, printed: [35000, 31500] }],
  },
  {
    code: 'BUMPER_TO_BUMPER_CRYO',
    name: 'Bumper to Bumper Restoration',
    blurb: 'Complete engine, undercarriage, wheels and calipers.',
    art: 'bumper-to-bumper',
    workshopOnly: true,
    variants: [{ cls: 'ALL', price: 75000, printed: [75000, 67500] }],
  },
  {
    code: 'SOVEREIGN_SPA_CRYO',
    name: 'Indigo Sovereign Spa',
    blurb: 'Bumper-to-bumper cryogenic rebirth plus ceramic coating.',
    art: 'sovereign-spa',
    workshopOnly: true,
    variants: [{ cls: 'ALL', price: 145000, printed: [145000, 130500] }],
  },
  // ── Proposed services with no approved artwork yet: listed but disabled. ──
  {
    code: 'CABIN_REFRESH',
    name: 'Indigo Cabin Refresh',
    blurb: 'Stains and odours eliminated, full interior deep clean.',
    art: 'cabin-refresh',
    workshopOnly: false,
    variants: [
      { cls: 'SEDAN', price: 12000, printed: [12000, 10800] },
      { cls: 'SUV', price: 14000, printed: [14000, 12600] },
    ],
  },
  {
    code: 'HEADLIGHT_RESTORATION',
    name: 'Headlight Restoration',
    blurb: 'Crystal clarity restored, per set.',
    art: null,
    workshopOnly: false,
    variants: [{ cls: 'ALL', price: 5000, printed: null }],
  },
  {
    code: 'POWERCORE_CRYO',
    name: 'The Power Core (Engine + Undercarriage)',
    blurb: 'Full engine and undercarriage decontamination.',
    art: null,
    workshopOnly: true,
    variants: [{ cls: 'ALL', price: 49900, printed: null }],
  },
];

// Cash vouchers: the same shape as a product with one variant, so ordering, issuing and rendering reuse the same code.
// The SKU is <code>_ALL, e.g. CASH_VOUCHER_15000_ALL. Face value = price. Kept out of PRODUCTS and allSkus() because
// nothing about them is discounted or festive.
export const CASH_NAME = 'Cash voucher';
export const CASH_FACES = [5000, 15000, 20000, 50000]; // the amount printed on each approved design
export const CASH_PRODUCTS = CASH_FACES.map(face => ({
  code: `CASH_VOUCHER_${face}`, name: CASH_NAME, cash: true, face, art: `cash-${face}`, workshopOnly: false,
  blurb: 'Redeemable for any service at Indigo Car Care Club. Use it across more than one visit until the balance is used up.',
  variants: [{ cls: 'ALL', price: face }],
}));

// ── Helpers shared by browser and server ─────────────────────────────────────

export const skuOf = (p, v) => `${p.code}_${v.cls}`;

/** A variant can be sold only with a confirmed price and approved artwork. */
export const artOf = (p, v) => v.art || p.art || null;

export function variantAvailable(p, v) {
  if (p.cash) return artOf(p, v) !== null && v.price === p.face; // no printed price pair, no discount
  return artOf(p, v) !== null && !v.hold && Number.isInteger(v.price) && v.price > 0 &&
    Array.isArray(v.printed) && v.printed[0] === v.price && v.printed[1] === festivePrice(v.price);
}

export function allSkus() {
  const out = [];
  for (const p of PRODUCTS) for (const v of p.variants) out.push({ sku: skuOf(p, v), product: p, variant: v, available: variantAvailable(p, v) });
  return out;
}

export function findSku(sku) {
  const s = String(sku || '').toUpperCase();
  const hit = allSkus().find(x => x.sku === s);
  if (hit) return hit;
  const c = CASH_PRODUCTS.find(p => skuOf(p, p.variants[0]) === s);
  return c ? { sku: s, product: c, variant: c.variants[0], available: variantAvailable(c, c.variants[0]) } : null;
}

/** Resolve a deep link: exact SKU, or a product code without a class. */
export function resolveDeepLink(q) {
  const s = String(q || '').toUpperCase();
  const exact = findSku(s);
  if (exact) return { product: exact.product, cls: exact.variant.cls };
  const p = PRODUCTS.find(x => x.code === s) || CASH_PRODUCTS.find(x => x.code === s);
  return p ? { product: p, cls: p.variants[0].cls } : null;
}

/** True while the festive edition is on sale. Server time decides; the browser only displays. */
export function festiveOpen(now = new Date()) {
  return now.getTime() <= new Date(PROMO.endsAt).getTime();
}

export const festivePrice = standardKes => standardKes - Math.round((standardKes * PROMO.percent) / 100);

/** Price lock for a new order. Returns null once the festive edition has closed (no standard price exists). */
export function priceFor(standardKes, now = new Date()) {
  if (!festiveOpen(now)) return null;
  const payable = festivePrice(standardKes);
  return { original: standardKes, discount: standardKes - payable, payable };
}

export const fmtKes = n => 'KSh ' + Number(n).toLocaleString('en-KE');

export function fmtPromoEnd(locale = 'en-GB') {
  return new Date(PROMO.endsAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Nairobi' });
}
