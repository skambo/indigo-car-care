// Creates or updates the gift card tables in the connected Neon database. Safe to run again.
//   node --env-file=.env.production.local scripts/gc-migrate.mjs     (after `vercel env pull .env.production.local --environment=production`)
//   npm run gc:migrate                                                (uses DATABASE_URL from the environment or .env.local)
import { SCHEMA } from '../api/_gc/schema.js';
import { query } from '../api/_gc/db.js';
try { process.loadEnvFile('.env.local'); } catch { /* optional */ }
const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) { console.error('DATABASE_URL is not set.'); process.exit(2); }
console.log('Migrating database host:', new URL(url).host); // host only, never the password
for (const stmt of SCHEMA) await query(stmt);
const cols = await query(`SELECT table_name FROM information_schema.columns WHERE column_name = 'livemode' AND table_name IN ('gc_orders','gc_cards') ORDER BY 1`);
console.log('Gift card tables are ready. livemode column present on:', cols.map(c => c.table_name).join(', '));
