// Covers each "Scan to book" box (the real QR codes and the empty boxes) with a small branded plaque:
// "Book on WhatsApp" and the number, in the same silver, black and red style as the rest of the artwork.
// Reads artwork-originals/ (never modified). Writes artwork-retouched/<slug>.png, which `npm run gc:artwork`
// then uses for the 640/1200 web versions and the 1600 masters.
//   node scripts/build-qr-plaques.mjs
import sharp from 'sharp';
import satori from 'satori';
import { readFile, mkdir } from 'node:fs/promises';

// Plaque rectangles on the 1600px artwork: the box (with its red frame) plus a margin of about 8px each side.
// A box is [left, top, right, bottom] of the existing frame.
const BOXES = {
  'signature-spa':            [18, 598, 184, 766],
  'cabin-refresh':            [55, 492, 268, 692],
  'aero-clean-engine':        [40, 534, 238, 706],
  'undercarriage-deep-blast': [42, 533, 242, 708],
  // Cash vouchers. These are not 1600px: cash-5000 is 1536px wide, the other three are 826px wide.
  // Boxes are in each file's own pixels, and the plaque is drawn at that size.
  'cash-5000':                [25, 392, 240, 606],
  'cash-15000':               [13, 196, 136, 323],
  'cash-20000':               [13, 196, 136, 323],
  'cash-50000':               [13, 196, 136, 323],
};
const MARGIN = 8;
const NUMBER = '+254 112 657 174';

const fontData = await readFile('api/_gc/fonts/dm-sans-latin-600-normal.woff');
const fonts = [{ name: 'DM Sans', data: fontData, weight: 600, style: 'normal' }];
const el = (style, children) => ({ type: 'div', props: { style: { display: 'flex', ...style }, children } });

async function plaque(w, h) {
  const R = 12, B = 4; // corner radius, red frame width
  const inner = w - 2 * B - 2 * 10;
  const wa = Math.round(inner / 5.3), book = Math.round(wa * 0.78), num = Math.round(inner / 9.2);

  // Text layer (white on transparent). Satori emits glyphs as paths, so no system fonts are needed.
  const tree = el({ width: w, height: h, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#fff', fontFamily: 'DM Sans', fontWeight: 600 }, [
    el({ fontSize: book, letterSpacing: book * 0.12, lineHeight: 1 }, 'BOOK ON'),
    el({ fontSize: wa, letterSpacing: wa * 0.02, lineHeight: 1, marginTop: Math.round(wa * 0.12) }, 'WHATSAPP'),
    el({ width: inner * 0.82, height: 2, backgroundColor: '#fff', marginTop: Math.round(h * 0.07), marginBottom: Math.round(h * 0.07) }, ''),
    el({ fontSize: num, letterSpacing: num * 0.02, lineHeight: 1 }, NUMBER),
  ]);
  const textPng = await sharp(Buffer.from(await satori(tree, { width: w, height: h, fonts }))).png().toBuffer();
  // Silver: a light to mid grey vertical gradient, used through the text as a mask.
  const silver = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#FFFFFF"/><stop offset=".45" stop-color="#C9CCD1"/><stop offset=".6" stop-color="#8E9299"/><stop offset="1" stop-color="#E6E8EB"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#g)"/></svg>`)).png().toBuffer();
  const silverText = await sharp(silver).composite([{ input: textPng, blend: 'dest-in' }]).png().toBuffer();

  // Plate: red frame, near black fill with a faint sheen, thin silver inner line.
  const plate = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs>
    <linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26262a"/><stop offset=".5" stop-color="#0c0c0e"/><stop offset="1" stop-color="#050506"/></linearGradient>
    <linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff2a2a"/><stop offset="1" stop-color="#b30000"/></linearGradient></defs>
    <rect x="0" y="0" width="${w}" height="${h}" rx="${R}" fill="url(#r)"/>
    <rect x="${B}" y="${B}" width="${w - 2 * B}" height="${h - 2 * B}" rx="${R - B + 1}" fill="url(#f)"/>
    <rect x="${B + 3}" y="${B + 3}" width="${w - 2 * B - 6}" height="${h - 2 * B - 6}" rx="${R - B - 1}" fill="none" stroke="#9a9da3" stroke-opacity=".55" stroke-width="1.2"/></svg>`);
  return sharp(plate).composite([{ input: silverText }]).png().toBuffer();
}

await mkdir('artwork-retouched', { recursive: true });
for (const [slug, [l, t, r, b]] of Object.entries(BOXES)) {
  const left = l - MARGIN, top = t - MARGIN, w = r - l + 2 * MARGIN, h = b - t + 2 * MARGIN;
  const out = `artwork-retouched/${slug}.png`;
  await sharp(`artwork-originals/${slug}.jpg`).composite([{ input: await plaque(w, h), left, top }]).png().toFile(out);
  console.log(out, `plaque ${w}x${h} at ${left},${top}`);
}
