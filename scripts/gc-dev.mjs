// Local preview + test harness. NOT deployed (see .vercelignore).
//   node scripts/gc-dev.mjs            http://localhost:3000 with an in-memory Postgres and a FAKE Paystack
// It runs the real api/gc.js handler, the real vercel.json rewrites and the real schema. Nothing leaves your machine.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createHmac } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.json': 'application/json' };
export const TEST_SECRET = 'sk_test_localdevelopmentkey1234567890';

// realDb: use the real Neon database from DATABASE_URL instead of the in-memory one (see scripts/gc-live-test.mjs).
// real: keep the real Paystack TEST key and real Resend from the environment (use: node --env-file=.env.local scripts/gc-dev.mjs --real).
export async function start({ port = 3000, mockPort = 3101, realDb = false, real = false } = {}) {
  let pg = null;
  if (!realDb) {
    const { PGlite } = await import('@electric-sql/pglite');
    pg = new PGlite();
    globalThis.__GC_DB__ = {
      query: async (t, p) => (await pg.query(t, p)).rows,
      tx: async stmts => pg.transaction(async t => { const out = []; for (const [text, p] of stmts) out.push((await t.query(text, p)).rows); return out; }),
    };
  }
  if (!real) {
    process.env.PAYSTACK_SECRET_KEY = realDb ? (process.env.PAYSTACK_SECRET_KEY || TEST_SECRET) : TEST_SECRET;
    process.env.PAYSTACK_API_BASE = `http://localhost:${mockPort}`;
    process.env.RESEND_API_KEY = 're_fake_local_key';
    process.env.RESEND_API_BASE = `http://localhost:${mockPort}`;
    process.env.RESEND_FROM_ADDRESS = 'gifts@example.test';
  }
  const { SCHEMA } = await import('../api/_gc/schema.js');
  const { query: dbq } = await import('../api/_gc/db.js');
  for (const s of SCHEMA) await dbq(s);
  const handler = (await import('../api/gc.js')).default;

  // ── Fake Paystack ──
  const txns = new Map();
  const emails = []; const flags = { failEmails: false };
  const mock = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    const body = await new Promise(r => { let b = ''; req.on('data', c => b += c); req.on('end', () => r(b)); });
    const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
    if (req.method === 'POST' && u.pathname === '/emails') { // fake Resend
      if (!/^Bearer re_/.test(req.headers.authorization || '')) return send(401, { message: 'bad key' });
      if (flags.failEmails) return send(500, { message: 'resend is down' });
      emails.push(JSON.parse(body)); return send(200, { id: 'fake-email-' + emails.length });
    }
    if (!u.pathname.startsWith('/pay/') && req.headers.authorization !== `Bearer ${process.env.PAYSTACK_SECRET_KEY}`) return send(401, { status: false, message: 'Invalid key' });
    if (req.method === 'POST' && u.pathname === '/transaction/initialize') {
      const b = JSON.parse(body);
      txns.set(b.reference, { ...b, status: 'abandoned' });
      return send(200, { status: true, data: { authorization_url: `http://localhost:${mockPort}/pay/${b.reference}`, reference: b.reference } });
    }
    const v = u.pathname.match(/^\/transaction\/verify\/(.+)$/);
    if (v) {
      const t = txns.get(decodeURIComponent(v[1]));
      if (!t) return send(404, { status: false, message: 'Transaction reference not found' });
      return send(200, { status: true, data: { status: t.status, reference: t.reference, amount: t.paidAmount ?? t.amount, currency: t.paidCurrency ?? t.currency, paid_at: t.paid_at || null } });
    }
    const p = u.pathname.match(/^\/pay\/(.+)$/);
    if (p) {
      const ref = decodeURIComponent(p[1]), t = txns.get(ref);
      const outcome = u.searchParams.get('outcome');
      if (outcome && t) {
        if (outcome === 'success') { t.status = 'success'; t.paid_at = new Date().toISOString(); }
        if (outcome === 'failed') t.status = 'failed';
        res.writeHead(302, { location: `${t.callback_url}?reference=${ref}&trxref=${ref}` }); return res.end();
      }
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(`<body style="font-family:sans-serif;background:#fff;padding:2rem"><h2>FAKE Paystack (local test)</h2><p>${ref}: KES ${(t?.amount || 0) / 100}</p>
        <p><a href="?outcome=success">Pay successfully</a> &middot; <a href="?outcome=failed">Fail</a> &middot; <a href="?outcome=cancel">Cancel / close</a></p></body>`);
    }
    send(404, { status: false, message: 'Not found' });
  });
  await new Promise(r => mock.listen(mockPort, r));

  // ── Site: static files + vercel.json rewrites + the real function ──
  const cfg = JSON.parse(await readFile(path.join(ROOT, 'vercel.json'), 'utf8'));
  const site = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    let p = decodeURIComponent(u.pathname);
    let search = u.search;
    for (const r of cfg.rewrites || []) {
      const names = [...r.source.matchAll(/:(\w+)/g)].map(m => m[1]);
      const m = p.match(new RegExp('^' + r.source.replace(/:\w+/g, '([^/]+)') + '$'));
      if (!m) continue;
      let dest = r.destination; names.forEach((n, i) => { dest = dest.replace(':' + n, m[i + 1]); });
      const du = new URL(dest, 'http://x'); p = du.pathname; search = du.search; break;
    }
    if (p === '/api/gc') {
      req.url = '/api/gc' + search;
      res.status = c => { res.statusCode = c; return res; };
      res.json = o => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
      return handler(req, res);
    }
    if (p.endsWith('/')) p += 'index';
    for (const c of [p, p + '.html', p + '/index.html']) {
      try {
        const f = path.join(ROOT, c);
        if (!f.startsWith(ROOT) || /\/(artwork-originals|scripts|tests|node_modules)\/|\/api\//.test(f)) break;
        if ((await stat(f)).isFile()) { res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); return res.end(await readFile(f)); }
      } catch { /* next */ }
    }
    res.writeHead(404); res.end('404');
  });
  await new Promise(r => site.listen(port, r));
  const sign = body => createHmac('sha512', process.env.PAYSTACK_SECRET_KEY).update(body).digest('hex');
  return { port, mockPort, txns, pg, sign, emails, flags, base: `http://localhost:${port}`,
    close: async () => { await new Promise(r => site.close(r)); await new Promise(r => mock.close(r)); } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const real = process.argv.includes('--real');
  if (real) {
    if (!/^sk_test_[A-Za-z0-9]{10,}$/.test(process.env.PAYSTACK_SECRET_KEY || '')) { console.error('--real needs PAYSTACK_SECRET_KEY=sk_test_... in .env.local'); process.exit(2); }
    if (!(process.env.DATABASE_URL || process.env.POSTGRES_URL)) { console.error('--real needs DATABASE_URL in .env.local'); process.exit(2); }
    if (!process.env.RESEND_API_KEY) { console.error('--real needs RESEND_API_KEY in .env.local'); process.exit(2); }
    console.log('Database host:', new URL(process.env.DATABASE_URL || process.env.POSTGRES_URL).host);
  }
  const s = await start({ real, realDb: real });
  console.log(real
    ? `Gift cards (REAL Paystack test mode, real Neon, real Resend): ${s.base}/gift-cards\nJoe's [TEST] email WILL be sent for real to the owner address.`
    : `Gift cards preview: ${s.base}/gift-cards  (fake Paystack on :${s.mockPort}, in-memory database)`);
}
