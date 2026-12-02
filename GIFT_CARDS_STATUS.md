# Gift cards: status

Branch `gift-cards` (local only, not pushed). Stage A complete, awaiting approval.

## Stack facts
- Static HTML on Vercel, no framework, no database. One existing function: `api/send-booking-email.js` (Resend, `RESEND_API_KEY`, sender `RESEND_FROM_ADDRESS` or `onboarding@resend.dev`, to guest + jkcartage2015@gmail.com). Unchanged.
- Deposit popup: Paystack inline JS in `book.html` with a live public key (`pk_live_...`) hardcoded. Unchanged.
- Prices live in `SERVICES` in `book.html`. `npm run gc:check-prices` compares the gift config against it (all 14 variants match).
- Function budget: 1 used of 12. Plan: gift cards add 1 (`api/gc.js`, routed by action) = 2 total.

## Files (Stage A)
`gift-cards.html`, `gc/{config.mjs,gc.css,shell.js,storefront.mjs,fonts/}`, `images/gift-cards/*.webp`, `api/_gc/masters/*.webp`,
`artwork-originals/` (not deployed, see `.vercelignore`), `scripts/`, `package.json` (sharp), `vercel.json` (4 rewrites),
nav item "Gift Cards & Vouchers" added to `index.html`, `products.html`, `careers.html`, `blog/index.html`.

## Artwork to SKU
| Artwork | SKUs | Site price | Card price | Status |
|---|---|---|---|---|
| signature-spa | SIGNATURE_SPA_SEDAN / _SUV | 22,000 / 24,000 | 19,800 / 21,600 | OK. Has a real QR code in the art |
| extreme-clean | EXTREME_CLEAN_SEDAN / _SUV | 32,000 / 34,000 | 28,800 / 30,600 | OK |
| ceramic-coating-sedan | CERAMIC_COATING_SEDAN | 80,000 | 72,000 | OK. Site calls it "Premium Graphene Ceramic Coating", price marked "confirmed on-site" |
| ceramic-coating-suv | CERAMIC_COATING_SUV | 90,000 | 81,000 | OK, same note |
| aero-clean-engine | AERO_CLEAN_ENGINE_CRYO_ALL | 22,000 | 19,800 | OK. Blank "Scan to book" box in the art |
| undercarriage-deep-blast | UNDERCARRIAGE_CRYO_ALL | 35,000 | 31,500 | OK. Blank "Scan to book" box in the art |
| bumper-to-bumper | BUMPER_TO_BUMPER_CRYO_ALL | 75,000 | 67,500 | OK |
| sovereign-spa | SOVEREIGN_SPA_CRYO_ALL | 145,000 | 130,500 | OK |
| **none** | CABIN_REFRESH_SEDAN / _SUV (12,000 / 14,000) | | | Disabled: no artwork |
| **none** | HEADLIGHT_RESTORATION_ALL (5,000) | | | Disabled: no artwork |
| **none** | POWERCORE_CRYO_ALL (49,900) | | | Disabled: no artwork |

No price mismatches. Cryogenic services (Extreme Clean, Aero-Clean, Undercarriage, Bumper to Bumper, Sovereign Spa, PowerCore) are Workshop only.

## For Joe / you to confirm
- Only **8** JPGs arrived, brief says nine. Which design is missing (Cabin Refresh, Headlight, PowerCore)?
- The artwork has the 10% price and "valid through Dec 31st" printed in it. After 31 Dec the storefront shows standard prices beside art that still says 10% off, and the personalised card will carry the printed discounted price too. New artwork or a hide-after-date rule is needed.
- Two designs show an empty "Scan to book" box and one a real QR. QR codes are out of scope, so these ship as is unless you want them replaced.
- Sovereign Spa and the cryo services have one site price, so they are sold as "all vehicles". Is that right?
- Expiry: six calendar months (brief also says 180 days).
