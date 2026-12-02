// Compares gift card standard prices with the live service config in book.html. Read only.
import { readFileSync } from 'node:fs';
import { PRODUCTS, skuOf } from '../gc/config.mjs';

const html = readFileSync('book.html', 'utf8');
const book = {};
for (const m of html.matchAll(/'([a-z0-9-]+)':\s*\{[^}]*?price:\s*(\d+)/g)) book[m[1]] = Number(m[2]);
const ceramicSuv = Number((html.match(/'ceramic-coating':[^\n]*?KSh 80,000 \(Sedan\) \/ KSh ([\d,]+) \(SUV\)/) || [])[1]?.replace(/,/g, ''));

// gift SKU -> key(s) in book.html SERVICES
const MAP = {
  SIGNATURE_SPA_SEDAN: book['signature-spa'], SIGNATURE_SPA_SUV: book['signature-spa-suv'],
  EXTREME_CLEAN_SEDAN: book['cryo-extreme-clean'], EXTREME_CLEAN_SUV: book['cryo-extreme-clean-suv'],
  CERAMIC_COATING_SEDAN: book['ceramic-coating'], CERAMIC_COATING_SUV: ceramicSuv,
  AERO_CLEAN_ENGINE_CRYO_ALL: book['cryo-aero-clean-engine'], UNDERCARRIAGE_CRYO_ALL: book['cryo-undercarriage-deep-blast'],
  BUMPER_TO_BUMPER_CRYO_ALL: book['cryo-bumper-to-bumper'], SOVEREIGN_SPA_CRYO_ALL: book['cryo-sovereign-spa'],
  CABIN_REFRESH_SEDAN: book['cabin-refresh'], CABIN_REFRESH_SUV: book['cabin-refresh-suv'],
  HEADLIGHT_RESTORATION_ALL: book['headlight-restoration'], POWERCORE_CRYO_ALL: book['cryo-power-core-combo'],
};
let bad = 0;
for (const p of PRODUCTS) for (const v of p.variants) {
  const sku = skuOf(p, v), site = MAP[sku];
  const ok = site === v.price;
  if (!ok) bad++;
  console.log((ok ? 'OK       ' : 'MISMATCH ') + sku.padEnd(30), 'gift', v.price, 'site', site);
}
process.exit(bad ? 1 : 0);
