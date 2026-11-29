// Download wiki map images and convert them to WebP for the site.
// Originals are cached in .cache/images so re-runs stay offline.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { slugify } from './wikitext.mjs';

const API = 'https://ark.wiki.gg/api.php';
const UA = 'ark-reference-importer/0.1 (static site data build)';
const CACHE = join(process.cwd(), '.cache', 'images');

async function imageUrls(files) {
  const urls = new Map();
  for (let i = 0; i < files.length; i += 50) {
    const qs = new URLSearchParams({
      action: 'query', prop: 'imageinfo', iiprop: 'url', format: 'json', formatversion: '2',
      titles: files.slice(i, i + 50).map((f) => `File:${f}`).join('|'),
    });
    const json = await (await fetch(`${API}?${qs}`, { headers: { 'User-Agent': UA } })).json();
    const norm = new Map((json.query?.normalized ?? []).map((n) => [n.to, n.from]));
    for (const p of json.query?.pages ?? []) {
      const url = p.imageinfo?.[0]?.url;
      const requested = (norm.get(p.title) ?? p.title).replace(/^File:/, '');
      if (url) urls.set(requested, url);
    }
  }
  return urls;
}

/**
 * Fetch each image, convert to WebP (max 2048px), write to `outDir`.
 * Returns Map<wiki file name, published file name>.
 */
export async function publishImages(files, outDir) {
  mkdirSync(CACHE, { recursive: true });
  mkdirSync(outDir, { recursive: true });
  const unique = [...new Set(files)];
  const urls = await imageUrls(unique.filter((f) => !existsSync(join(CACHE, slugify(f)))));
  const out = new Map();
  for (const file of unique) {
    const cached = join(CACHE, slugify(file));
    if (!existsSync(cached)) {
      const url = urls.get(file);
      if (!url) { console.warn(`  no image URL for ${file}`); continue; }
      const res = await fetch(url, { headers: { 'User-Agent': UA } });
      if (!res.ok) { console.warn(`  image HTTP ${res.status} for ${file}`); continue; }
      writeFileSync(cached, Buffer.from(await res.arrayBuffer()));
    }
    const name = `${slugify(file.replace(/\.\w+$/, ''))}.webp`;
    await sharp(readFileSync(cached))
      .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(join(outDir, name));
    out.set(file, name);
  }
  return out;
}
