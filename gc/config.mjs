// Gift cards: the one central config. Loaded by the storefront (browser) and, from Stage B,
// by the server, which is the only place that calculates what a customer pays.
// Holds no secrets. Prices mirror SERVICES in book.html; run `npm run gc:check-prices` after any change.

export const PROMO = {
  percent: 10,
  // 31 Dec 2026 23:59:59 East Africa Time (UTC+3)
  endsAt: '2026-12-31T23:59:59+03:00',
  label: '10% festive offer',
};

export const EXPIRY_MONTHS = 6; // six calendar months from purchase. Joe to confirm (brief also mentions 180 days).
export const CURRENCY = 'KES';
export const WHATSAPP_NUMBER = '254112657174'; // existing concierge number, +254 112 657 174
export const WORKSHOP_NOTE = 'Workshop only: Industrial Area, Nairobi';

export const CHECKOUT_ENABLED = false; // Stage A: storefront only. Switched on when checkout ships.

// Artwork pixel sizes (master width x height) so the storefront reserves space and nothing jumps.
export const ART_SIZE = {
  'signature-spa': [1600, 900], 'extreme-clean': [1600, 846], 'ceramic-coating-sedan': [1600, 900],
  'ceramic-coating-suv': [1600, 900], 'aero-clean-engine': [1600, 846], 'undercarriage-deep-blast': [1600, 846],
  'bumper-to-bumper': [1600, 900], 'sovereign-spa': [1600, 846],
};

export const CLASSES = {
  SEDAN: 'Sedan',
  SUV: 'SUV',
  ALL: 'All vehicles',
};

// SKU = <SERVICE_CODE>_<CLASS>, e.g. BUMPER_TO_BUMPER_CRYO_ALL, EXTREME_CLEAN_SUV.
// A deep link may omit the class (?sku=EXTREME_CLEAN) and the page preselects the first class.
// price = standard KES price, from the existing service config. null = not confirmed, variant disabled.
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
      { cls: 'SEDAN', price: 22000 },
      { cls: 'SUV', price: 24000 },
    ],
  },
  {
    code: 'EXTREME_CLEAN',
    name: 'Indigo Extreme Clean',
    blurb: 'Cabin refresh plus cryogenic engine detailing, waterless.',
    art: 'extreme-clean',
    workshopOnly: true,
    variants: [
      { cls: 'SEDAN', price: 32000 },
      { cls: 'SUV', price: 34000 },
    ],
  },
  {
    code: 'CERAMIC_COATING',
    name: 'Indigo Ceramic Coating',
    blurb: 'Premium graphene ceramic coating for lasting gloss and protection.',
    art: null, // each class has its own approved design, set per variant
    workshopOnly: false,
    variants: [
      { cls: 'SEDAN', price: 80000, art: 'ceramic-coating-sedan' },
      { cls: 'SUV', price: 90000, art: 'ceramic-coating-suv' },
    ],
  },
  {
    code: 'AERO_CLEAN_ENGINE_CRYO',
    name: 'Aero-Clean Engine Restoration',
    blurb: '100% waterless dry ice treatment for the engine bay.',
    art: 'aero-clean-engine',
    workshopOnly: true,
    variants: [{ cls: 'ALL', price: 22000 }],
  },
  {
    code: 'UNDERCARRIAGE_CRYO',
    name: 'Undercarriage Deep Blast',
    blurb: 'Deep mud and grime stripping, plus protective sealant.',
    art: 'undercarriage-deep-blast',
    workshopOnly: true,
    variants: [{ cls: 'ALL', price: 35000 }],
  },
  {
    code: 'BUMPER_TO_BUMPER_CRYO',
    name: 'Bumper to Bumper Restoration',
    blurb: 'Complete engine, undercarriage, wheels and calipers.',
    art: 'bumper-to-bumper',
    workshopOnly: true,
    variants: [{ cls: 'ALL', price: 75000 }],
  },
  {
    code: 'SOVEREIGN_SPA_CRYO',
    name: 'Indigo Sovereign Spa',
    blurb: 'Bumper-to-bumper cryogenic rebirth plus ceramic coating.',
    art: 'sovereign-spa',
    workshopOnly: true,
    variants: [{ cls: 'ALL', price: 145000 }],
  },
  // ── Proposed services with no approved artwork yet: listed but disabled. ──
  {
    code: 'CABIN_REFRESH',
    name: 'Indigo Cabin Refresh',
    blurb: 'Stains and odours eliminated, full interior deep clean.',
    art: null,
    workshopOnly: false,
    variants: [
      { cls: 'SEDAN', price: 12000 },
      { cls: 'SUV', price: 14000 },
    ],
  },
  {
    code: 'HEADLIGHT_RESTORATION',
    name: 'Headlight Restoration',
    blurb: 'Crystal clarity restored, per set.',
    art: null,
    workshopOnly: false,
    variants: [{ cls: 'ALL', price: 5000 }],
  },
  {
    code: 'POWERCORE_CRYO',
    name: 'The Power Core (Engine + Undercarriage)',
    blurb: 'Full engine and undercarriage decontamination.',
    art: null,
    workshopOnly: true,
    variants: [{ cls: 'ALL', price: 49900 }],
  },
];

// ── Helpers shared by browser and server ─────────────────────────────────────

export const skuOf = (p, v) => `${p.code}_${v.cls}`;

/** A variant can be sold only with a confirmed price and approved artwork. */
export const artOf = (p, v) => v.art || p.art || null;

export function variantAvailable(p, v) {
  return artOf(p, v) !== null && Number.isInteger(v.price) && v.price > 0;
}

export function allSkus() {
  const out = [];
  for (const p of PRODUCTS) for (const v of p.variants) out.push({ sku: skuOf(p, v), product: p, variant: v, available: variantAvailable(p, v) });
  return out;
}

export function findSku(sku) {
  const s = String(sku || '').toUpperCase();
  return allSkus().find(x => x.sku === s) || null;
}

/** Resolve a deep link: exact SKU, or a product code without a class. */
export function resolveDeepLink(q) {
  const s = String(q || '').toUpperCase();
  const exact = findSku(s);
  if (exact) return { product: exact.product, cls: exact.variant.cls };
  const p = PRODUCTS.find(x => x.code === s);
  return p ? { product: p, cls: p.variants[0].cls } : null;
}

export function promoActive(now = new Date()) {
  return now.getTime() <= new Date(PROMO.endsAt).getTime();
}

/** Price calculation. Server uses this at order creation with server time; the browser only displays. */
export function priceFor(standardKes, now = new Date()) {
  const active = promoActive(now);
  const discount = active ? Math.round((standardKes * PROMO.percent) / 100) : 0;
  return { original: standardKes, discount, payable: standardKes - discount, promo: active };
}

export const fmtKes = n => 'KSh ' + Number(n).toLocaleString('en-KE');

export function fmtPromoEnd(locale = 'en-GB') {
  return new Date(PROMO.endsAt).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Nairobi' });
}
