// Builds web and master versions of the approved gift card artwork.
// Originals in artwork-originals/ are read only and never modified.
//   images/gift-cards/<slug>-640.webp, <slug>-1200.webp   (public, storefront)
//   api/_gc/masters/<slug>.webp                           (1600 wide, used by the card renderer)
import sharp from 'sharp';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const SRC = 'artwork-originals';
const WEB = 'images/gift-cards';
const MASTER = 'api/_gc/masters';

for (const file of (await readdir(SRC)).filter(f => f.endsWith('.jpg')).sort()) {
  const slug = path.basename(file, '.jpg');
  const input = path.join(SRC, file);
  for (const w of [640, 1200]) {
    const out = path.join(WEB, `${slug}-${w}.webp`);
    await sharp(input).resize({ width: w, withoutEnlargement: true }).webp({ quality: 80, effort: 6 }).toFile(out);
    console.log(out, Math.round((await stat(out)).size / 1024) + ' KB');
  }
  const m = path.join(MASTER, `${slug}.webp`);
  const info = await sharp(input).resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 92, effort: 6 }).toFile(m);
  console.log(m, `${info.width}x${info.height}`, Math.round((await stat(m)).size / 1024) + ' KB');
}
