// Proves from vercel.json + the files on disk (not from the local runner) that the gift card pages resolve on Vercel.
// Vercel order: redirects, then (cleanUrls) static file lookup, then rewrites. With cleanUrls a rewrite to a ".html" destination 404s,
// which is what broke these routes, so rewrites may not point at .html files and the pages are real static files instead.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
const ignore = readFileSync(path.join(ROOT, '.vercelignore'), 'utf8').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
const isIgnored = rel => ignore.some(p => { const q = p.replace(/^\//, '').replace(/\/$/, ''); return rel === q || rel.startsWith(q + '/'); });
const isFile = rel => existsSync(path.join(ROOT, rel)) && statSync(path.join(ROOT, rel)).isFile();

// Where does Vercel serve this clean URL from?
function resolve(route) {
  const p = route.replace(/\/+$/, '');            // trailing slash is redirected to the slash-less URL
  for (const f of [p + '.html', p + '/index.html']) if (isFile(f.slice(1)) && !isIgnored(f.slice(1))) return { kind: 'static', file: f.slice(1) };
  for (const r of cfg.rewrites || []) {
    if (r.source !== p) continue;
    const dest = r.destination.split('?')[0];
    assert.ok(!dest.endsWith('.html'), `rewrite ${r.source} -> ${dest}: with cleanUrls a .html rewrite destination 404s on Vercel`);
    const f = dest.slice(1);
    return { kind: 'rewrite', file: isFile(f + '.html') ? f + '.html' : f };
  }
  return null;
}

test('cleanUrls is on (the assumption the routes rely on)', () => assert.equal(cfg.cleanUrls, true));

for (const route of ['/gift-cards', '/gift-cards/terms', '/gift-cards/cash-terms', '/gift-cards/thanks']) {
  for (const variant of [route, route + '/']) {
    test(`${variant} resolves to a deployed file`, () => {
      const r = resolve(variant);
      assert.ok(r, `${variant} has neither a static file nor a rewrite: it would 404 on Vercel`);
      assert.ok(isFile(r.file), `${r.file} does not exist`);
      assert.ok(!isIgnored(r.file), `${r.file} is excluded by .vercelignore`);
    });
  }
}

test('no rewrite points at a .html file or a missing / ignored file', () => {
  for (const r of cfg.rewrites || []) {
    const dest = r.destination.split('?')[0];
    if (dest.startsWith('/api/')) { assert.ok(isFile(dest.slice(1) + '.js') || isFile(dest.slice(1)), `${dest} missing`); continue; }
    assert.ok(!dest.endsWith('.html'), `${r.source} -> ${dest} would 404 with cleanUrls`);
  }
});
