// Deletes every TEST gift card row (livemode = false) from the connected database. Live rows are never touched.
//   npm run gc:purge-test              lists exactly what will be deleted, then asks you to type DELETE
//   npm run gc:purge-test -- --dry-run list only, delete nothing
//   npm run gc:purge-test -- --yes     skip the question (for scripts)
// Uses DATABASE_URL from the environment or .env.local. Prints the database host (never the password).
import { createInterface } from 'node:readline/promises';
try { process.loadEnvFile('.env.local'); } catch { /* optional */ }
const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) { console.error('DATABASE_URL is not set. Run `vercel env pull .env.local --environment=production` first.'); process.exit(2); }
const { planPurge, runPurge } = await import('../api/_gc/purge.js');
console.log('Database host:', new URL(url).host);

let plan;
try { plan = await planPurge(); }
catch (e) { console.error(/livemode/.test(e.message) ? 'The livemode column is missing. Run `npm run gc:migrate` first.' : e.message); process.exit(2); }

const { doomed } = plan;
console.log(`\nWILL BE DELETED: ${doomed.length} test order(s), ${doomed.filter(r => r.card_code).length} card(s)`);
if (doomed.length) console.table(doomed.map(r => ({ reference: r.reference, created: r.created, sku: r.sku, status: r.payment_status, 'amount KES': r.amount_paid ?? r.amount_due, card: r.card_code ?? '(none)' })));
console.log(`WILL BE KEPT (live): ${plan.keptOrders} order(s), ${plan.keptCards} card(s)\n`);

if (!doomed.length) { console.log('Nothing to delete.'); process.exit(0); }
if (process.argv.includes('--dry-run')) { console.log('Dry run: nothing was deleted.'); process.exit(0); }
if (!process.argv.includes('--yes')) {
  if (!process.stdin.isTTY) { console.error('Not an interactive terminal. Re-run with --yes to confirm.'); process.exit(2); }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question('Type DELETE to remove these test rows: ')).trim();
  rl.close();
  if (answer !== 'DELETE') { console.log('Cancelled. Nothing was deleted.'); process.exit(1); }
}
const r = await runPurge();
console.log(`Deleted ${r.orders} test order(s) and ${r.cards} card(s). Live rows were not touched.`);
