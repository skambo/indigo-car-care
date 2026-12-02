# Gift cards: status

Branch `gift-cards` (local only, not pushed). Stage A approved. Stage B built, awaiting approval.

## Stack facts
- Static HTML on Vercel, no framework, no database. One existing function: `api/send-booking-email.js` (Resend, `RESEND_API_KEY`, sender `RESEND_FROM_ADDRESS` or `onboarding@resend.dev`, to guest + jkcartage2015@gmail.com). Unchanged.
- Deposit popup: Paystack inline JS in `book.html` with a live public key (`pk_live_...`) hardcoded. Unchanged.
- Prices live in `SERVICES` in `book.html`. `npm run gc:check-prices` compares the gift config against it (all 14 variants match).
- Function budget: 1 used of 12. Plan: gift cards add 1 (`api/gc.js`, routed by action) = 2 total.

## Files (Stage A)
`gift-cards.html`, `gc/{config.mjs,gc.css,shell.js,storefront.mjs,fonts/}`, `images/gift-cards/*.webp`, `api/_gc/masters/*.webp`,
`artwork-originals/` (not deployed, see `.vercelignore`), `scripts/`, `package.json` (sharp), `vercel.json` (4 rewrites),
nav item "Gift Cards & Vouchers" added to `index.html`, `products.html`, `careers.html`, `blog/index.html`.

## Stage B: what was built
One function `api/gc.js` (total 2 of 12). Actions: `checkout`, `settle` (thanks page callback), `webhook`, `card`, `img`, `page`.
- `gc/config.mjs` central config. `gc/terms.mjs` terms version `GC-TERMS-2026-12-v1` (DRAFT, pending Joe).
- `api/_gc/`: `db.js` (Neon), `schema.js` (tables `gc_orders`, `gc_cards`), `paystack.js`, `service.js` (pricing lock, verify, issue once), `render.js` (card PNG), `codes.js`.
- Pages: checkout dialog on `/gift-cards`, `/gift-cards/thanks`, `/gift/TOKEN` (server rendered, no personal data beyond the card).
- `scripts/gc-migrate.mjs` (`npm run gc:migrate`), `scripts/gc-dev.mjs` (local preview with in-memory Postgres and a FAKE Paystack), `tests/`.
- Not built yet (Stage C): Joe's email, retrieval page, terms page, rate limit table.

## Festive edition rules (decided)
Cards are festive edition. After 31 Dec 2026 23:59:59 EAT the storefront hides prices and Buy buttons and shows "Festive gift cards have ended. WhatsApp us to enquire", and the server refuses new orders (HTTP 410). No standard price exists anywhere. A payment started before the deadline and paid after it keeps its locked price and sets `paid_after_promo_deadline`.
The printed date line reads "10% valid through Dec 31st. Card Expires 6 months from purchase." The first sentence is the offer date and the second matches the panel's six month expiry, so they do not contradict. (It prints no year, and "Dec 31st" is the last day to buy, not an expiry.)

## Artwork to SKU (printed wording vs mapped variants)
Printed on every design: footer "10% valid through Dec 31st. Card Expires 6 months from purchase" (full stop on some, not on others) and a "10% OFF" or "10% FESTIVE OFFER" seal.
| Design | Printed price lines | Mapped variants | Match | Status |
|---|---|---|---|---|
| signature-spa | SEDAN KSh 22,000 -> 19,800; SUV KSh 24,000 -> 21,600 | SIGNATURE_SPA_SEDAN, _SUV | yes | on sale |
| extreme-clean | SEDAN KSh 32,000 -> 28,800; SUV KSh 34,000 -> 30,600 | EXTREME_CLEAN_SEDAN, _SUV | yes | on sale, workshop only |
| cabin-refresh | KSh 12,000 -> 10,800; SUV: KSh 14,000 -> 12,600 | CABIN_REFRESH_SEDAN, _SUV | yes | on sale. Title reads "INDIGO CABIN REFRESH" |
| aero-clean-engine | KSh 22,000 -> 19,800 | AERO_CLEAN_ENGINE_CRYO_ALL | yes | on sale, workshop only |
| undercarriage-deep-blast | KSh 35,000 -> 31,500 | UNDERCARRIAGE_CRYO_ALL | yes | on sale, workshop only |
| bumper-to-bumper | KSh 75,000 -> 67,500 | BUMPER_TO_BUMPER_CRYO_ALL | yes | on sale, workshop only |
| sovereign-spa | KSh 145,000 -> 130,500 | SOVEREIGN_SPA_CRYO_ALL | yes | on sale, workshop only |
| ceramic-coating-sedan | KSh 80,000 -> 72,000 | CERAMIC_COATING_SEDAN | yes | **ON HOLD** until Joe confirms fixed price |
| ceramic-coating-suv | KSh 90,000 -> 81,000 | CERAMIC_COATING_SUV | yes | **ON HOLD**, same |
| (no design) | HEADLIGHT_RESTORATION_ALL 5,000; POWERCORE_CRYO_ALL 49,900 | | | Disabled: no artwork |

No price mismatches. The config enforces it: a variant is sold only if price and 10% price equal the printed values.
Homepage check: only Cabin Refresh, Signature Spa and Extreme Clean have Sedan/SUV toggles. Aero-Clean, Undercarriage, Power Core, Bumper to Bumper and Sovereign Spa have one price on the homepage, so "all vehicles" stands and no class variants were added.
QR codes: both the Signature Spa and Cabin Refresh QR images could not be decoded with two decoders (jsQR, zxing). The codes look smudged or redrawn, so they probably do not scan. Test with a phone before relying on them. Aero-Clean and Undercarriage have an empty "Scan to book" box.

## For Joe to confirm
Ceramic Coating fixed prices (80,000 / 90,000). Terms wording, especially clauses 4, 5, 6. Default festive message. Six month expiry. Sovereign Spa and cryo services sold as one price for any vehicle.
