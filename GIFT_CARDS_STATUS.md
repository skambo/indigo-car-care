# Gift cards: status

Branch `gift-cards`, local only (not pushed, not merged). Stages A, B and C are built. All items below were checked on disk and by tests.
**Terms wording, the default festive message and the six month expiry are DRAFT, pending Joe.**

## Open: QR box retouch (needs your decision)
I could not remove the "Scan to book" boxes naturally. Four automatic methods were tried (Telea, texture shift-map, row and column interpolation, grain matching). Every result shows a visible patch: a flat rectangle on the dark seat (Cabin Refresh) and shirt (Undercarriage), smear on the chrome grille (Aero-Clean), and a wrong-colour block on the tiled floor (Signature Spa). Before/after crops of the best attempt per design are in
`/private/tmp/claude-501/-Users-sandrak-Documents-Projects-indigo-car-care/6523d721-5f50-40ea-b229-6317ce8685d0/scratchpad/rt/` (`*-ba.png`, left = original, right = attempt).
Nothing was changed: the originals are untouched and the live artwork for these four designs still shows the boxes.
Options: (1) get clean versions from whoever made the art, drop them in `artwork-retouched/<slug>.png`, run `npm run gc:artwork` (already supported); (2) retouch with a generative fill tool (Photoshop or similar) and do the same; (3) sell only Extreme Clean, Bumper to Bumper and Sovereign Spa until clean art arrives (I can disable the four designs); (4) ship as is. The Signature Spa and Cabin Refresh QR codes did not decode with two decoders, so they likely do not scan.

## What exists
One function `api/gc.js` (2 of 12 in total). Pages: `/gift-cards`, `/gift-cards/terms`, `/gift-cards/thanks?reference=REF`, `/gift/TOKEN`.
Removed as asked: `/gift-cards/find` and the rate limit table (tables are only `gc_orders`, `gc_cards`). "Lost your gift card?" (email Joe with subject "Lost gift card", or call +254 112 657 174) sits under the product grid and on the thanks page only, not in the main nav.
Festive edition: storefront closes after 31 Dec 2026 23:59:59 EAT ("Festive gift cards have ended. WhatsApp us to enquire"), server refuses new orders (410). Ceramic Coating is on hold in config until Joe confirms prices.

## Card image sizes (1600px canvas, all text 48px or more, code 84px)
Preview on pages and link previews: 1000px wide JPEG, 140 to 163 KB across all designs (limit 250). Download and Joe's attachment: 1600px JPEG quality 88, 329 to 396 KB (PNG was 2.2 MB, so JPEG is used). They are the same bytes (tested). Sizes per design are printed by `npm test`.

## Paystack
Booking page uses the live public key inline, currency KES, no `channels` list, `custom_fields` metadata. Gift cards reuse KES and the metadata style, and also leave `channels` unset so the dashboard's enabled channels (card, M-Pesa) apply, exactly as booking does. Check M-Pesa is enabled in the Paystack dashboard.
Server side initialise and verify use `PAYSTACK_SECRET_KEY` (env var only; `.env` and `.env.*` are gitignored, `.env.example` lists names only). The key must start `sk_test_` or `sk_live_`; the check logs at start up and the payment endpoints refuse to run otherwise. No secret is logged.
Booking payments are untouched (`book.html` and `api/send-booking-email.js` unchanged; regression test passes).
**Deployment Protection:** if Vercel Authentication is on for Preview (the default on current plans, to my knowledge; I cannot see your project settings), Paystack's server calls to a preview URL get Vercel's login page, so the webhook will not reach it. The customer's browser redirect works because you are logged in. This is why the callback path (the thanks page) alone verifies, issues the card and sends Joe's email; the webhook is only a backup. Test mode webhooks to Production would fail the signature check (different key), so in test mode rely on the callback.
Webhook URL (when you want the backup): `https://indigocarcare.com/api/gc?a=webhook`. Paystack allows one per mode; non gift events are acknowledged and ignored.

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

## For Joe to confirm
Ceramic Coating fixed prices. Terms wording, especially clauses 4, 5 and 6 (and the three service-time clauses reused from terms.html). Default festive message. Six calendar month expiry. Sovereign Spa and cryo services as one price for any vehicle.

## Setup checklist (you)
1. **Neon:** Vercel project, Storage, Marketplace, Neon, create. It adds `DATABASE_URL` automatically. Then run once: `vercel env pull .env.local` and `npm run gc:migrate`.
2. **Paystack keys:** Vercel, Settings, Environment Variables: `PAYSTACK_SECRET_KEY` = test key for Preview (and local `.env.local`), live key for Production later. Resend: confirm `RESEND_API_KEY` and `RESEND_FROM_ADDRESS` are set for Preview and Production.
3. **Real database concurrency test** (see below).
4. **Joe's email:** `npm run gc:test-email -- jkcartage2015@gmail.com` sends one marked [TEST] email through your real Resend setup. Check inbox and spam. If `RESEND_FROM_ADDRESS` is unset, the sender is `onboarding@resend.dev`, which Resend only lets deliver to the Resend account owner's own address. If Joe is not that address, verify a domain in Resend first (not done here, as instructed).
5. **Webhook (optional backup):** paste the URL above into Paystack, test and later live.
6. Push the branch yourself and open the preview: buy with a Paystack test card, open the card image and download, confirm the card fonts render (not tested on Vercel from here).

### Real Neon concurrency test (`npm run gc:test:live`)
1. In the Neon console open your project, Branches, create a branch named `test` (so no real data is touched). Copy its connection string.
2. Create `.env.local` (gitignored) containing `DATABASE_URL=<that string>` and `PAYSTACK_SECRET_KEY=sk_test_...`.
3. `npm run gc:migrate` then `npm run gc:test:live`. Part A fires 8 orders x 16 simultaneous callbacks and webhooks at the real database and checks exactly one card and one email each, then deletes its own rows. It refuses to run with an `sk_live_` key.
4. Part B, `npm run gc:test:live -- --paystack`, starts a real Paystack TEST payment: open the printed URL, pay with a test card, and it checks 20 parallel verifications give one card. Not run by me.
Not yet proved: Part A and B on real Neon/Paystack. I ran Part A's script logic against the in-memory database only.

## Tests (`npm test`, 26 pass, in-memory Postgres + fake Paystack + fake Resend)
Prices and printed match; deadline boundary; ceramic/headlight/PowerCore disabled; expiry maths; phone and code rules; malformed key; server price and minor units; tampering (amount, currency); failed/cancelled/pending/unknown; duplicate and parallel callbacks and webhooks give one card; paid-late flag and locked price; webhook signature and booking events ignored; no data leaks on gift/thanks; image sizes; text sizes; Joe's email (recipient, subject, attachment identical to Download, details, 11 column row, WhatsApp link, no admin link, failure recorded and retried, no duplicate); callback alone issues and emails; booking email regression.
Browser checks (390px and 1280px): no horizontal overflow on storefront, terms, thanks, home, products, careers, blog; deep link highlights its card; full purchase flow works end to end locally.
