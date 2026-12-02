// Neon Postgres over HTTP. The connection string arrives from the Vercel Marketplace integration.
// Tests inject an in-memory Postgres through globalThis.__GC_DB__.
import { neon } from '@neondatabase/serverless';

let sql;
function conn() {
  if (!sql) {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!url) throw new Error('DATABASE_URL is not set. Connect the Neon store in Vercel.');
    sql = neon(url);
  }
  return sql;
}

/** query(text, params) -> rows */
export async function query(text, params = []) {
  if (globalThis.__GC_DB__) return globalThis.__GC_DB__.query(text, params);
  return conn().query(text, params);
}

/** tx([[text, params], ...]) -> array of row arrays, all in ONE transaction */
export async function tx(statements) {
  if (globalThis.__GC_DB__) return globalThis.__GC_DB__.tx(statements);
  return conn().transaction(t => statements.map(([text, params]) => t.query(text, params)));
}
