// Dev helper: print a mission's Overview for one difficulty.
// Usage: node scripts/dev/show-overview.mjs gen2 shadowmane-prowl alpha
import { readFileSync } from 'node:fs';
const [map, id, diff = 'alpha'] = process.argv.slice(2);
const loot = JSON.parse(readFileSync(`public/data/${map}/loot/${id}.json`, 'utf8'));
const s = loot.ase.find((x) => x.difficulty.toLowerCase() === diff);
const pct = (c) => (c * 100).toFixed(2) + '%';
const o = s.overview;
console.log(`${id} ${diff}: items per clear ${o.itemsPerClear}`);
console.log(`special ${o.special.length}:`, o.special.slice(0, 6).map((i) => `${pct(i.chance)} ${i.name}`).join(' | '));
console.log(`bumped ${o.bumped.length}:`, o.bumped.slice(0, 8).map((i) => `${pct(i.chance)} ${i.name}`).join(' | '));
for (const g of o.common) console.log(`common ${g.label}: ${pct(g.chance)} overall, ${g.items.length} items, top ${g.items[0] && pct(g.items[0].chance)} ${g.items[0]?.name}`);
