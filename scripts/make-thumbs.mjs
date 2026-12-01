// Make small home-page thumbnails from each map's drawn background.
// Reads public/data/<map>/resources.json, writes public/maps/thumbs/<map>.webp.
// Run after `npm run import:wiki` changes map images: `npm run thumbs`.
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const ROOT = join(process.cwd(), 'public');
const OUT = join(ROOT, 'maps', 'thumbs');
mkdirSync(OUT, { recursive: true });

const index = JSON.parse(readFileSync(join(ROOT, 'data', 'index.json'), 'utf8'));
for (const map of index.maps) {
  const res = JSON.parse(readFileSync(join(ROOT, 'data', map.id, 'resources.json'), 'utf8'));
  const bg = res.areas[0]?.backgrounds?.[0];
  if (!bg) { console.warn(`${map.id}: no background, skipped`); continue; }
  await sharp(join(ROOT, bg.src))
    .resize(480, 360, { fit: 'cover', position: 'centre' })
    .webp({ quality: 72 })
    .toFile(join(OUT, `${map.id}.webp`));
  console.log(`${map.id} <- ${bg.src}`);
}
console.log(`${readdirSync(OUT).length} thumbnails in public/maps/thumbs`);
