// Dev probe: find each ASE map's resource + spawn DataMap pages, their coordinate
// spaces and background images (with pixel sizes and file sizes).
import { getPages } from '../lib/wiki.mjs';

const MAPS = ['The Island', 'The Center', 'Scorched Earth', 'Ragnarok', 'Aberration', 'Extinction', 'Valguero',
  'Genesis: Part 1', 'Genesis: Part 2', 'Crystal Isles', 'Lost Island', 'Fjordur',
  'Fjordur (Asgard)', 'Fjordur (Jotunheim)', 'Fjordur (Vanaheim)'];

const candidates = MAPS.flatMap((m) => [
  `Data:Maps/Resources/${m}`, `Data:Maps/Creature Spawns/${m}/ASE`, `Data:Maps/Creature Spawns/${m}`,
]);
const pages = await getPages(candidates);
const images = new Set();
for (const t of candidates) {
  const p = pages.get(t);
  if (!p) continue;
  const j = JSON.parse(p.content);
  const bgs = j.backgrounds ?? (j.background ? [{ name: 'default', image: j.background }] : []);
  for (const b of bgs) if (b.image) images.add(b.image);
  console.log(t);
  console.log('   crs', JSON.stringify(j.crs ?? null), '| bgs', bgs.map((b) => `${b.name}=${b.image}${b.at ? JSON.stringify(b.at) : ''}`).join(' ; '));
  console.log('   markers', Object.keys(j.markers ?? {}).length, '| spawns', j.custom?.creatureSpawnsPage ?? '-', '| include', JSON.stringify(j.include ?? []));
}

const UA = 'ark-reference-importer/0.1 (static site data build)';
const titles = [...images].map((i) => 'File:' + i);
for (let i = 0; i < titles.length; i += 50) {
  const qs = new URLSearchParams({ action: 'query', prop: 'imageinfo', iiprop: 'url|size', titles: titles.slice(i, i + 50).join('|'), format: 'json', formatversion: '2' });
  const j = await (await fetch('https://ark.wiki.gg/api.php?' + qs, { headers: { 'User-Agent': UA } })).json();
  for (const p of j.query.pages) {
    const ii = p.imageinfo?.[0];
    console.log(p.title, ii ? `${ii.width}x${ii.height} ${(ii.size / 1e6).toFixed(1)}MB` : 'MISSING');
  }
}
