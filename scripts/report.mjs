// Print a data-quality report for the generated public/data files.
import { readFileSync, existsSync } from 'node:fs';
const path = (p) => new URL('../public/data/' + p, import.meta.url);
const read = (p) => JSON.parse(readFileSync(path(p), 'utf8'));
const { maps } = read('index.json');
for (const m of maps) {
  const res = existsSync(path(`${m.id}/resources.json`)) ? read(`${m.id}/resources.json`).areas : [];
  const sp = existsSync(path(`${m.id}/spawns.json`)) ? read(`${m.id}/spawns.json`).areas : [];
  const r = res.map((a) => `${a.label}: ${a.layers.length} layers, ${a.layers.reduce((n, l) => n + l.total, 0)} nodes, bg [${a.backgrounds.map((b) => b.label)}]`);
  const s = sp.map((a) => `${a.label}: ${a.creatures.length} creatures, ${a.spawners.length} spawners, bg [${a.backgrounds.map((b) => b.label)}]`);
  console.log(`\n== ${m.name}${m.missions ? ` (${m.missions} missions)` : ''}`);
  for (const line of r) console.log('  resources', line);
  for (const line of s) console.log('  spawns   ', line);
  if (m.missions) {
    const { missions } = read(`${m.id}/missions.json`);
    const gaps = missions.filter((x) => !x.hasLoot).map((x) => x.name);
    if (gaps.length) console.log('  missions without loot:', gaps.join(', '));
  }
}
