// Builds web and master versions of the approved gift card artwork.
// Originals in artwork-originals/ are read only and never modified.
//   images/gift-cards/<slug>-640.webp, <slug>-1200.webp   (public, storefront)
//   api/_gc/masters/<slug>.webp
// Optional: artwork-retouched/<slug>.png replaces the original as the source (originals are never modified).
//   api/_gc/masters/<slug>.webp                           (always 1600 wide, used by the card renderer; the 826px cash voucher files are scaled up)
import sharp from 'sharp';
import { readdir, stat, access } from 'node:fs/promises';
import path from 'node:path';

const SRC = 'artwork-originals';
const WEB = 'images/gift-cards';
const MASTER = 'api/_gc/masters';

for (const file of (await readdir(SRC)).filter(f => f.endsWith('.jpg')).sort()) {
  const slug = path.basename(file, '.jpg');
  // A clean (QR-free) version dropped into artwork-retouched/<slug>.png or .jpg is used instead of the original.
  let input = path.join(SRC, file);
  for (const ext of ['png', 'jpg']) {
    const alt = path.join('artwork-retouched', `${slug}.${ext}`);
    if (await access(alt).then(() => true, () => false)) { input = alt; console.log('using retouched', alt); break; }
  }
  for (const w of [640, 1200]) {
    const out = path.join(WEB, `${slug}-${w}.webp`);
    await sharp(input).resize({ width: w, withoutEnlargement: true }).webp({ quality: 80, effort: 6 }).toFile(out);
    console.log(out, Math.round((await stat(out)).size / 1024) + ' KB');
  }
  const m = path.join(MASTER, `${slug}.webp`);
  const info = await sharp(input).resize({ width: 1600 }).webp({ quality: 92, effort: 6 }).toFile(m);
  console.log(m, `${info.width}x${info.height}`, Math.round((await stat(m)).size / 1024) + ' KB');
}
