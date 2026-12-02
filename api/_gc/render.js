// One renderer for every use of the card: page, download, WhatsApp preview and (later) Joe's email.
// Approved artwork on top, untouched. A black information panel is composed BELOW it on the same image.
// Text is laid out by satori, which turns glyphs into vector paths, so no system fonts are needed on Vercel.
import satori from 'satori';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { findSku, artOf, CLASSES, WORKSHOP_NOTE } from '../../gc/config.mjs';
import { DEFAULT_MESSAGE } from '../../gc/terms.mjs';
import { longDate, clean } from './codes.js';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const W = 1600, PANEL_H = 700;
const SILVER = '#D3D5D8', INK = '#EDEAE4', MUTED = '#8F8F8F', RULE = 'rgba(237,234,228,0.22)';

let fonts;
async function loadFonts() {
  if (!fonts) {
    const f = n => readFile(path.join(DIR, 'fonts', n));
    const [dm4, dm6, c5, c5i] = await Promise.all([
      f('dm-sans-latin-400-normal.woff'), f('dm-sans-latin-600-normal.woff'),
      f('cormorant-garamond-latin-500-normal.woff'), f('cormorant-garamond-latin-500-italic.woff'),
    ]);
    fonts = [
      { name: 'DM Sans', data: dm4, weight: 400, style: 'normal' },
      { name: 'DM Sans', data: dm6, weight: 600, style: 'normal' },
      { name: 'Cormorant', data: c5, weight: 500, style: 'normal' },
      { name: 'Cormorant', data: c5i, weight: 500, style: 'italic' },
    ];
  }
  return fonts;
}

const h = (type, style, ...children) => ({ type, props: { style: { display: 'flex', ...style }, children: children.flat().filter(c => c !== null && c !== undefined && c !== false) } });
const txt = (style, s) => h('div', style, String(s));
const label = s => txt({ fontFamily: 'DM Sans', fontWeight: 600, fontSize: 20, letterSpacing: 5, color: SILVER }, s.toUpperCase());

function tree(card) {
  const hit = findSku(card.sku);
  const cls = card.vehicle_class === 'ALL' ? null : CLASSES[card.vehicle_class];
  const name = clean(card.recipient_name, 60);
  const nameSize = name.length <= 14 ? 104 : name.length <= 24 ? 84 : 64;
  const msg = clean(card.message, 280) || DEFAULT_MESSAGE;
  const msgSize = msg.length > 200 ? 34 : msg.length > 110 ? 40 : 46;
  const row = (l, v, size = 34, extra = {}) => h('div', { flexDirection: 'column', gap: 8, marginBottom: 30 }, label(l), txt({ fontFamily: 'DM Sans', fontSize: size, color: '#fff', lineHeight: 1.2, ...extra }, v));

  return h('div', { boxSizing: 'border-box', width: W, height: PANEL_H, backgroundColor: '#080808', flexDirection: 'column', padding: '48px 72px 0 72px' },
    h('div', { height: 516, flexDirection: 'row', gap: 56 },
      h('div', { flexDirection: 'column', width: 880 },
        label('A gift for'),
        txt({ fontFamily: 'Cormorant', fontWeight: 500, fontSize: nameSize, color: '#fff', lineHeight: 1.05, marginTop: 10 }, name),
        h('div', { marginTop: 18, flexDirection: 'row', gap: 14, alignItems: 'baseline' },
          txt({ fontFamily: 'DM Sans', fontSize: 24, color: MUTED }, 'From'),
          txt({ fontFamily: 'Cormorant', fontSize: 44, color: INK }, clean(card.purchaser_name, 80))),
        h('div', { marginTop: 34, paddingTop: 28, borderTop: `1px solid ${RULE}`, flexDirection: 'column' },
          txt({ fontFamily: 'Cormorant', fontStyle: 'italic', fontSize: msgSize, color: INK, lineHeight: 1.3, maxHeight: 250, overflow: 'hidden' }, msg))),
      h('div', { flexDirection: 'column', flex: 1, borderLeft: `1px solid ${RULE}`, paddingLeft: 48 },
        row('Service', hit.product.name, 36),
        cls ? row('Vehicle', cls) : null,
        row('Redemption code', card.code, 62, { fontWeight: 600, letterSpacing: 6, color: SILVER }),
        row('Valid until', longDate(card.expires_on)),
        card.workshop_only ? h('div', { alignSelf: 'flex-start', border: `1px solid ${SILVER}`, padding: '8px 16px' },
          txt({ fontFamily: 'DM Sans', fontWeight: 600, fontSize: 20, letterSpacing: 4, color: SILVER }, 'WORKSHOP ONLY')) : null,
        card.workshop_only ? txt({ fontFamily: 'DM Sans', fontSize: 20, color: MUTED, marginTop: 10 }, WORKSHOP_NOTE.replace('Workshop only: ', '')) : null)),
    h('div', { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTop: `1px solid ${RULE}`, height: 128, gap: 40 },
      h('div', { flexDirection: 'column', gap: 6, flex: 1 },
        txt({ fontFamily: 'DM Sans', fontSize: 23, color: INK }, 'To redeem: book on WhatsApp +254 112 657 174 and quote your code.'),
        txt({ fontFamily: 'DM Sans', fontSize: 18, color: MUTED }, 'Subject to verification by Indigo at booking. Gift card terms: indigocarcare.com/gift-cards/terms')),
      txt({ fontFamily: 'DM Sans', fontWeight: 600, fontSize: 20, letterSpacing: 3, color: SILVER, flexShrink: 0, width: 300, textAlign: 'right' }, 'INDIGO CAR CARE CLUB')),
  );
}

/** card: row from gc_cards (needs code, sku, vehicle_class, workshop_only, recipient_name, purchaser_name, message, expires_on). */
export async function renderCard(card) {
  const hit = findSku(card.sku);
  const art = artOf(hit.product, hit.variant);
  const master = await readFile(path.join(DIR, 'masters', art + '.webp'));
  const artMeta = await sharp(master).metadata();
  const svg = await satori(tree(card), { width: W, height: PANEL_H, fonts: await loadFonts() });
  const panel = await sharp(Buffer.from(svg)).png().toBuffer();
  const artPng = await sharp(master).resize({ width: W }).png().toBuffer();
  return sharp({ create: { width: W, height: artMeta.height + PANEL_H, channels: 3, background: '#080808' } })
    .composite([{ input: artPng, top: 0, left: 0 }, { input: panel, top: artMeta.height, left: 0 }])
    .png({ compressionLevel: 9 }).toBuffer();
}
