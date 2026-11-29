// Dev probe: inspect ASB's ASE values.json (cached in .cache/asb-values.json).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const URL_ = 'https://raw.githubusercontent.com/cadon/ARKStatsExtractor/dev/ARKBreedingStats/json/values/values.json';
const file = '.cache/asb-values.json';
mkdirSync('.cache', { recursive: true });
if (!existsSync(file)) writeFileSync(file, await (await fetch(URL_)).text());
const v = JSON.parse(readFileSync(file, 'utf8'));
const show = (s) => `${s.name} | [${(s.variants ?? []).join(',')}] | ${s.blueprintPath.split('/').slice(2, -1).join('/')} | TBHM ${s.TamedBaseHealthMultiplier} | hp ${JSON.stringify(s.fullStatsRaw[0])} spd ${JSON.stringify(s.fullStatsRaw[9])}${s.statImprintMult ? ' imp ' + JSON.stringify(s.statImprintMult) : ''}`;
for (const q of process.argv.slice(2)) {
  console.log(`\n== ${q}`);
  for (const s of v.species.filter((x) => x.name.toLowerCase().includes(q.toLowerCase()))) console.log(' ', show(s));
}
const tags = new Map();
for (const s of v.species) for (const t of s.variants ?? []) tags.set(t, (tags.get(t) ?? 0) + 1);
console.log('\nvariant tags', [...tags].sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t}:${n}`).join(' '));
console.log('no-variant species', v.species.filter((s) => !s.variants?.length).length);
