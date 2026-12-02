// One renderer for every use of the card: pages (preview), Download and Joe's email (full size JPEG).
// Approved artwork on top, untouched. A black information panel is composed BELOW it on the same image.
// Text is laid out by satori, which turns glyphs into vector paths, so no system fonts are needed on Vercel.
// All panel text is at least 48px on the 1600px canvas and the redemption code is 84px.
import satori from 'satori';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { findSku, artOf, CLASSES, fmtKes } from '../../gc/config.mjs';
import { DEFAULT_MESSAGE, CASH_DEFAULT_MESSAGE } from '../../gc/terms.mjs';
import { longDate, clean } from './codes.js';

const DIR = path.dirname(fileURLToPath(import.meta.url));
export const W = 1600, MIN_TEXT = 48, CODE_SIZE = 84;
const SILVER = '#D3D5D8', INK = '#EDEAE4', MUTED = '#9A9A9A', RULE = 'rgba(237,234,228,0.25)';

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
const label = s => txt({ fontFamily: 'DM Sans', fontWeight: 600, fontSize: MIN_TEXT, letterSpacing: 6, color: SILVER }, s.toUpperCase());

/** Element tree for the panel. Exported so tests can check the text sizes. */
export function tree(card) {
  const hit = findSku(card.sku);
  const cash = hit.product.cash === true;
  const cls = cash || card.vehicle_class === 'ALL' ? null : CLASSES[card.vehicle_class];
  const name = clean(card.recipient_name, 60);
  const nameSize = name.length <= 14 ? 132 : name.length <= 22 ? 108 : name.length <= 34 ? 88 : 72;
  const msg = clean(card.message, 280) || (cash ? CASH_DEFAULT_MESSAGE : DEFAULT_MESSAGE);
  const msgSize = msg.length > 140 ? MIN_TEXT : 56;
  const block = (l, v, size = 58, extra = {}) => h('div', { flexDirection: 'column', gap: 6, marginBottom: 40 }, label(l), txt({ fontFamily: 'DM Sans', fontSize: size, color: '#fff', lineHeight: 1.15, ...extra }, v));

  return h('div', { boxSizing: 'border-box', width: W, backgroundColor: '#080808', flexDirection: 'column', padding: '72px 80px 64px 80px' },
    label(cash ? 'A cash voucher for' : 'A gift for'),
    txt({ fontFamily: 'Cormorant', fontWeight: 500, fontSize: nameSize, color: '#fff', lineHeight: 1.05, marginTop: 8 }, name),
    h('div', { marginTop: 20, flexDirection: 'row', gap: 20, alignItems: 'baseline' },
      txt({ fontFamily: 'DM Sans', fontSize: MIN_TEXT, color: MUTED }, 'From'),
      txt({ fontFamily: 'Cormorant', fontSize: 68, color: INK }, clean(card.purchaser_name, 80))),
    h('div', { marginTop: 44, paddingTop: 40, borderTop: `2px solid ${RULE}`, marginBottom: 44 },
      txt({ fontFamily: 'Cormorant', fontStyle: 'italic', fontSize: msgSize, color: INK, lineHeight: 1.25, maxHeight: 400, overflow: 'hidden' }, msg)),
    h('div', { flexDirection: 'row', gap: 56, borderTop: `2px solid ${RULE}`, paddingTop: 48 },
      h('div', { flexDirection: 'column', width: 660 },
        block('Service', hit.product.name, 58),
        cash ? block('Amount', fmtKes(hit.product.face), 84, { fontWeight: 600, color: SILVER }) : null, // value is the point of a cash voucher
        cls ? block('Vehicle', cls) : null),
      h('div', { flexDirection: 'column', flex: 1 },
        block('Redemption code', card.code, CODE_SIZE, { fontWeight: 600, letterSpacing: 8, color: SILVER }),
        block('Valid until', longDate(card.expires_on)))),
    card.workshop_only ? h('div', { flexDirection: 'column', gap: 14, marginBottom: 40 },
      h('div', { alignSelf: 'flex-start', border: `3px solid ${SILVER}`, padding: '10px 26px' }, txt({ fontFamily: 'DM Sans', fontWeight: 600, fontSize: MIN_TEXT, letterSpacing: 5, color: SILVER }, 'WORKSHOP ONLY')),
      txt({ fontFamily: 'DM Sans', fontSize: MIN_TEXT, color: INK }, 'Industrial Area, Nairobi')) : null,
    h('div', { flexDirection: 'column', gap: 14, borderTop: `2px solid ${RULE}`, paddingTop: 40 },
      txt({ fontFamily: 'DM Sans', fontSize: MIN_TEXT, color: '#fff', lineHeight: 1.25 }, 'To redeem, book on WhatsApp +254 112 657 174 and quote your code.'),
      txt({ fontFamily: 'DM Sans', fontSize: MIN_TEXT, color: MUTED, lineHeight: 1.25 }, 'Subject to verification by Indigo at booking.'),
      txt({ fontFamily: 'DM Sans', fontSize: MIN_TEXT, color: MUTED, lineHeight: 1.25 }, cash ? 'Terms: indigocarcare.com/gift-cards/cash-terms' : 'Terms: indigocarcare.com/gift-cards/terms')),
  );
}

async function composeRaw(card) {
  const hit = findSku(card.sku);
  const art = artOf(hit.product, hit.variant);
  const master = await readFile(path.join(DIR, 'masters', art + '.webp'));
  const svg = await satori(tree(card), { width: W, fonts: await loadFonts() }); // height is measured from the layout
  const panelH = Number(/<svg[^>]*\sheight="([\d.]+)"/.exec(svg)[1]);
  const panel = await sharp(Buffer.from(svg)).png().toBuffer();
  const artPng = await sharp(master).resize({ width: W }).png().toBuffer(); // masters are 1600 wide, but measure the result anyway
  const artH = (await sharp(artPng).metadata()).height;
  return sharp({ create: { width: W, height: artH + Math.ceil(panelH), channels: 3, background: '#080808' } })
    .composite([{ input: artPng, top: 0, left: 0 }, { input: panel, top: artH, left: 0 }])
    .png({ compressionLevel: 1 }).toBuffer(); // lossless intermediate: encode and resize happen after composing
}

/** Preview for pages and link previews: about 1000px wide, well under 250 KB. */
export async function renderPreview(card) {
  return sharp(await composeRaw(card)).resize({ width: 1000 }).jpeg({ quality: 78, mozjpeg: true }).toBuffer();
}

/** Full size 1600px JPEG (quality 88) for Download and Joe's email attachment. */
export async function renderFull(card) {
  return sharp(await composeRaw(card)).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}
