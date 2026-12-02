// Removes TEST rows (livemode = false) from gc_orders and gc_cards. Live rows are never touched.
import { query, tx } from './db.js';

/** What a purge would delete, and what it would keep. Changes nothing. */
export async function planPurge() {
  const doomed = await query(
    `SELECT o.reference, o.sku, o.payment_status, o.amount_due, o.amount_paid, to_char(o.created_at,'YYYY-MM-DD HH24:MI') AS created,
            c.code AS card_code
       FROM gc_orders o LEFT JOIN gc_cards c ON c.order_id = o.id
      WHERE o.livemode = false OR c.livemode = false
      ORDER BY o.created_at`);
  const kept = await query(
    `SELECT (SELECT count(*) FROM gc_orders WHERE livemode = true)::int AS orders, (SELECT count(*) FROM gc_cards WHERE livemode = true)::int AS cards`);
  return { doomed, keptOrders: kept[0].orders, keptCards: kept[0].cards };
}

/** Deletes every test row in one transaction. Cards first (they reference orders). Returns the counts. */
export async function runPurge() {
  const [cards, orders] = await tx([
    [`DELETE FROM gc_cards WHERE livemode = false OR order_id IN (SELECT id FROM gc_orders WHERE livemode = false) RETURNING id`, []],
    [`DELETE FROM gc_orders WHERE livemode = false RETURNING id`, []],
  ]);
  return { cards: cards.length, orders: orders.length };
}
