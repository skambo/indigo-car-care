// Creates the gift card tables in the connected Neon database. Safe to run again.
import { SCHEMA } from '../api/_gc/schema.js';
import { query } from '../api/_gc/db.js';
for (const stmt of SCHEMA) await query(stmt);
console.log('Gift card tables are ready.');
