# Gift cards: launch checklist (in order)

Run from the repo root. Keys are never typed on a command line.

**0. Link the repo once:** `vercel link` (creates `.vercel/`, gitignored).

**1. Migrate the production database** (adds the `livemode` columns, safe to repeat)
```
vercel env pull .env.production.local --environment=production
node --env-file=.env.production.local scripts/gc-migrate.mjs
```
It prints the database host and `livemode column present on: gc_cards, gc_orders`. If Preview uses a different Neon database, repeat with `--environment=preview`. Existing rows become `livemode = false`.

**2. Clear test rows** (only when you are ready to launch; shows the list first, you type DELETE)
```
node --env-file=.env.production.local scripts/gc-purge-test.mjs
```
Add `--dry-run` to only look. Then `rm .env.production.local`.

**3. Add the live key to Production only**
```
vercel env add PAYSTACK_SECRET_KEY production
vercel env ls
```
Paste the `sk_live_` key at the prompt. `vercel env ls` shows names and environments only: Preview must hold an `sk_test_` key (a live key there is refused). Until this is set, Production checkout answers "temporarily unavailable" and stores nothing.

**4. Deploy the page without the nav link.** The last commit on the branch only adds the nav link, so merge everything before it:
```
git checkout main && git merge gift-cards~1
```
Push, wait for the Production deploy. The page is live at `/gift-cards` but not linked.

**5. Webhook (optional backup).** In Paystack, switch to Live mode, Settings, API Keys & Webhooks, Live Webhook URL. If it is empty set `https://indigocarcare.com/api/gc?a=webhook`. If something else is already there, leave it: only one URL is allowed per mode, and the thanks-page callback alone issues the card and emails Joe.

**6. First real purchase** (cheapest: Cabin Refresh Sedan, KES 10,800; pay with a real card or M-Pesa)
- You land on the thanks page and the card shows with the plaque, not a QR box.
- Joe's email arrives, subject **without** "[TEST]", with the card attached.
- In the Neon SQL editor: `SELECT reference, livemode, payment_status, amount_paid FROM gc_orders ORDER BY created_at DESC LIMIT 3;` shows `livemode = true`, `paid`, `10800`.
- Paystack (Live mode): transaction succeeded, reference starts `IGC`.
- Reload the thanks page: the same card, no second email.

**7. Enable the nav link** (the final commit): `git checkout main && git merge gift-cards`, push.

**Remove or refund the test purchase**
1. Paystack, Transactions, open it, Refund (card and M-Pesa refund timing and fee treatment are Paystack's: check before you rely on it).
2. Tell Joe to mark the register row VOID and never honour that code.
3. Optional, to also drop the record (loses the audit trail, so keeping it is usually better), in the Neon SQL editor:
```
DELETE FROM gc_cards  WHERE paystack_reference = 'IGC...';
DELETE FROM gc_orders WHERE reference          = 'IGC...';
```

**Close sales fast if something goes wrong**
- Fastest, no build, seconds: Vercel, Deployments, pick the last deployment from before the gift card merge, Instant Rollback (or `vercel rollback <deployment-url>`). The page, API and nav all disappear. Customers who already paid can be recovered later with `/gift-cards/thanks?reference=IGC...` once restored.
- Keep the page up but stop payments: `vercel env rm PAYSTACK_SECRET_KEY production` and redeploy (about a minute). Checkout then answers "temporarily unavailable". Cards already paid cannot be settled until the key is back.
