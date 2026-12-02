# Gift cards: status

Branch `gift-cards`, local only (not pushed, not merged). Stages A, B and C are built, plus plaques, guards and livemode. All items below were checked on disk and by tests.
**Terms wording, the default festive message and the six month expiry are DRAFT, pending Joe. The cash voucher terms (CV-TERMS-2026-12-v1), the twelve month cash voucher expiry and the cash voucher default message are also DRAFT, pending Joe's approval.**

## QR boxes: done with plaques
Every "Scan to book" box (the real QR codes on Signature Spa and Cabin Refresh, the empty boxes on Aero-Clean and Undercarriage) is covered by a plaque reading "Book on WhatsApp" and +254 112 657 174, silver on black with the red frame, 8px larger than the box on every side. `scripts/build-qr-plaques.mjs` writes `artwork-retouched/<slug>.png` from the untouched `artwork-originals/`, and `npm run gc:artwork` bakes it into the web versions and masters. Re-run both if the artwork changes. The number is small on the plaque (about 14px on the 1600px canvas) because the box is small.

## What exists
One function `api/gc.js` (2 of 12 in total). Pages: `/gift-cards`, `/gift-cards/terms`, `/gift-cards/thanks?reference=REF`, `/gift/TOKEN`.
Removed as asked: `/gift-cards/find` and the rate limit table (tables are only `gc_orders`, `gc_cards`). "Lost your gift card?" (email Joe with subject "Lost gift card", or call +254 112 657 174) sits under the product grid and on the thanks page only, not in the main nav.
Festive edition: storefront closes after 31 Dec 2026 23:59:59 EAT ("Festive gift cards have ended. WhatsApp us to enquire"), server refuses new orders (410). Ceramic Coating is on hold in config until Joe confirms prices.

## Card image sizes (1600px canvas, all text 48px or more, code 84px)
Preview on pages and link previews: 1000px wide JPEG, 140 to 163 KB across all designs (limit 250). Download and Joe's attachment: 1600px JPEG quality 88, 329 to 396 KB (PNG was 2.2 MB, so JPEG is used). They are the same bytes (tested). Sizes per design are printed by `npm test`.

## Paystack, test and live
Booking page uses the live public key inline, currency KES, no `channels` list. Gift cards reuse KES and leave `channels` unset so the dashboard's enabled channels apply. Booking payments are untouched (`book.html` and `api/send-booking-email.js` unchanged; regression test passes).
Server side initialise and verify use `PAYSTACK_SECRET_KEY` (env var only; `.env` and `.env.*` are gitignored). Guards in `api/_gc/paystack.js`: `sk_live_` is refused unless Vercel's `VERCEL_ENV` is `production`; `sk_test_` is refused in Production; anything else malformed is refused. Refused means checkout answers 503 "temporarily unavailable" and stores no order; settle and the webhook fail too. Messages and logs never contain a key. Local runs have no `VERCEL_ENV`, so a live key is refused on a laptop. (Needs Vercel's "Automatically expose System Environment Variables" on, which is the default. If it were off, a live key would be refused everywhere, which is the safe failure.)
`livemode` (boolean, default false) is on `gc_orders` and `gc_cards`, set from the key prefix when the order is created and copied to the card. An order made in one mode cannot be settled in the other. Test-mode sales email Joe with subject "[TEST] ..." and a red banner.
`npm run gc:purge-test` lists every test row (and the live rows it keeps), then asks you to type DELETE. `-- --dry-run` lists only. Live rows are never touched.
Webhook URL (backup only, the thanks page callback is the main path): `https://indigocarcare.com/api/gc?a=webhook` (the apex is canonical: www redirects to it, and Paystack does not follow redirects on webhooks). Paystack allows one URL per mode.

## Joe's guide: cash vouchers (add to the steps below)
1. A cash voucher sale arrives as an email with the subject "New cash voucher sale: KES AMOUNT for RECIPIENT" and the voucher attached. The register row has the same 11 columns: Service is "Cash voucher", Vehicle class is "All", Amount paid is the face value. Paste it into the register.
2. The email says the balance is tracked by hand. The database never knows what was spent. Keep a Balance column next to the row: start at the face value.
3. When a guest quotes the code, find the row, check the expiry and the balance, and tell them the balance. Cryogenic services only at Industrial Area.
4. After each visit subtract what was used from the Balance and note the date. A voucher can be used over more than one visit until the balance is zero. No discount applies and it is never refunded or paid out in cash.
5. Recovery, reconciliation and late payment work exactly as in the gift card steps below (cash vouchers have the same IGC references, and the thanks link recovers them too).

## Joe's guide (replaces the earlier steps 5 and 6)
1. A sale arrives as an email: subject "New gift card sale: SERVICE for RECIPIENT", the card attached, all details, a WhatsApp the purchaser link, and a register row. Paste the row into the sheet (11 columns A to K, tab separated).
2. A guest wants to book: they quote the code on WhatsApp. Find it in the register, check service, vehicle class, expiry and that Redeemed date is empty.
3. After the service fill in Redeemed date and Redeemed by.
4. Reconcile weekly (daily in December): Paystack, successful transactions, search "IGC". Every reference must be in the register. A missing one means the email did not arrive.
5. **Recover a card (changed):** open the transaction in Paystack, copy the reference (starts IGC), open `indigocarcare.com/gift-cards/thanks?reference=REFERENCE`. The card appears for download and WhatsApp. There is no find page and no email check; the long reference is the key. Customers can use the same link from their Paystack receipt, or tap "Lost your gift card?".
6. If Paystack says success but that page says it is still confirming after a few minutes, contact the developer.
A late payment (started before the deadline, paid after) is marked in Joe's email.

## Stage C acceptance: differences from the original guide
Step 5 above (thanks link instead of find page). The register row's amount is the amount paid in KES as a plain number. Everything else matches.

## Artwork to SKU and printed wording
| Design | Printed price lines | Variants | Status |
|---|---|---|---|
| signature-spa | SEDAN 22,000 -> 19,800; SUV 24,000 -> 21,600 | SIGNATURE_SPA_SEDAN/_SUV | on sale (QR box, see above) |
| extreme-clean | SEDAN 32,000 -> 28,800; SUV 34,000 -> 30,600 | EXTREME_CLEAN_SEDAN/_SUV | on sale, workshop only |
| cabin-refresh | 12,000 -> 10,800; SUV 14,000 -> 12,600 | CABIN_REFRESH_SEDAN/_SUV | on sale (QR box) |
| aero-clean-engine | 22,000 -> 19,800 | AERO_CLEAN_ENGINE_CRYO_ALL | on sale, workshop only (empty box) |
| undercarriage-deep-blast | 35,000 -> 31,500 | UNDERCARRIAGE_CRYO_ALL | on sale, workshop only (empty box) |
| bumper-to-bumper | 75,000 -> 67,500 | BUMPER_TO_BUMPER_CRYO_ALL | on sale, workshop only |
| sovereign-spa | 145,000 -> 130,500 | SOVEREIGN_SPA_CRYO_ALL | on sale, workshop only |
| ceramic-coating-sedan / -suv | 80,000 -> 72,000 / 90,000 -> 81,000 | CERAMIC_COATING_SEDAN/_SUV | ON HOLD, Joe to confirm fixed prices |
| (no design) | Headlight 5,000; PowerCore 49,900 | | disabled |
All printed prices match. Footer on every design: "10% valid through Dec 31st. Card Expires 6 months from purchase" (offer date plus expiry, no contradiction).

## Cash vouchers (added, not live until Joe approves)
Four designs from Joe, one per amount: `cash-5000` KSh 5,000, `cash-15000` KSh 15,000, `cash-20000` KSh 20,000, `cash-50000` KSh 50,000 (SKU `CASH_VOUCHER_<amount>_ALL`, order and card `type` = `cash`). They sit in a separate "Cash Vouchers" section below the service gift cards. Sold at exactly face value: no vehicle class, no 10% discount, amount paid = face value. They are not subject to the 31 December festive closing (the artwork prints no sale date; it prints "Valid for 12 months from date of purchase"). Expiry is 12 calendar months from purchase, held in one constant, `CASH_EXPIRY_MONTHS` in `gc/config.mjs`. The same artwork steps were used: "Scan to book" boxes covered by the WhatsApp plaque (`scripts/build-qr-plaques.mjs`), then `npm run gc:artwork`. The voucher image shows the amount in the panel. Terms are at `/gift-cards/cash-terms`, version **CV-TERMS-2026-12-v1**, stored on every cash order; the checkout tick box links there.
**Cash voucher wording is DRAFT, pending Joe's approval:** the ten clauses and four key terms in `gc/terms.mjs` (`CASH_TERMS`, `CASH_KEY_TERMS`), the default message on the image (`CASH_DEFAULT_MESSAGE`), and the twelve month expiry.
Artwork notes for Joe: three of the four files are only 826px wide (the 5,000 one is 1536px), so they are enlarged to 1600px on the card and look slightly softer; higher resolution files would fix that. Every design shows a banknote style background with a portrait, "Central Bank of Kenya" text and a "1000" note, which could be read as a KSh 1,000 amount or as imitating a banknote: Joe to decide. The wording "redeemable for any service" is true, but cryogenic services are at the Industrial Area workshop only (stated in the terms).

## For Joe to confirm
Ceramic Coating fixed prices. Terms wording, especially clauses 4, 5 and 6 (and the three service-time clauses reused from terms.html). Default festive message. Six calendar month expiry. Cash voucher terms, twelve month cash voucher expiry and cash voucher default message (see above). Sovereign Spa and cryo services as one price for any vehicle.

## Launch checklist
See the reply that came with this change, or `LAUNCH_CHECKLIST.md`.

### Real Neon concurrency test (`npm run gc:test:live`)
1. In the Neon console open your project, Branches, create a branch named `test` (so no real data is touched). Copy its connection string.
2. Create `.env.local` (gitignored) containing `DATABASE_URL=<that string>` and `PAYSTACK_SECRET_KEY=sk_test_...`.
3. `npm run gc:migrate` then `npm run gc:test:live`. Part A fires 8 orders x 16 simultaneous callbacks and webhooks at the real database and checks exactly one card and one email each, then deletes its own rows. It refuses to run with an `sk_live_` key.
4. Part B, `npm run gc:test:live -- --paystack`, starts a real Paystack TEST payment: open the printed URL, pay with a test card, and it checks 20 parallel verifications give one card. Not run by me.
Not yet proved: Part A and B on real Neon/Paystack. I ran Part A's script logic against the in-memory database only.

## Tests (`npm test`, 36 pass, in-memory Postgres + fake Paystack + fake Resend)
Prices and printed match; deadline boundary; ceramic/headlight/PowerCore disabled; expiry maths; phone and code rules; malformed key; server price and minor units; tampering (amount, currency); failed/cancelled/pending/unknown; duplicate and parallel callbacks and webhooks give one card; paid-late flag and locked price; webhook signature and booking events ignored; no data leaks on gift/thanks; image sizes; text sizes; Joe's email (recipient, subject, attachment identical to Download, details, 11 column row, WhatsApp link, no admin link, failure recorded and retried, no duplicate); callback alone issues and emails; booking email regression. Cash vouchers: no discount at face value, on sale after 31 Dec, 12 month expiry, one voucher per payment, terms version CV-TERMS-2026-12-v1 (and the wrong version refused), image shows the amount at 48px or more, Joe's cash voucher email and register row.
Browser checks (390px and 1280px): no horizontal overflow on storefront, terms, thanks, home, products, careers, blog; deep link highlights its card; full purchase flow works end to end locally.
