// Print a data-quality report for the generated public/data files.
import { readFileSync } from 'node:fs';
const read = (p) => JSON.parse(readFileSync(new URL('../public/data/' + p, import.meta.url), 'utf8'));
for (const map of ['gen1', 'gen2']) {
  const { missions } = read(`${map}/missions.json`);
  console.log(`\n== ${map}: ${missions.length} missions`);
  const byType = {};
  for (const m of missions) byType[m.type] = (byType[m.type] ?? 0) + 1;
  console.log('types', byType);
  console.log('biomes', [...new Set(missions.map((m) => m.biome))]);
  console.log('no coords', missions.filter((m) => m.lat == null).length, 'asaOnly', missions.filter((m) => m.asaOnly).map((m) => m.name));
  for (const m of missions.filter((m) => !m.hasLoot.ase || !m.hasLoot.asa)) {
    console.log('  loot gap', m.name, JSON.stringify(m.hasLoot));
  }
  const sample = missions.find((m) => m.hasLoot.ase);
  const loot = read(`${map}/loot/${sample.id}.json`);
  console.log('sample', sample.name, JSON.stringify(sample).slice(0, 500));
  for (const s of loot.ase) {
    console.log(' ', s.difficulty, 'rolls', JSON.stringify(s.rolls), 'q', JSON.stringify(s.quality), 'sets', s.sets.map((x) => `${x.name}(${x.share}) entries=${x.entries.length} items=${x.entries.reduce((a, e) => a + e.items.length, 0)}`).join(' | '));
  }
  if (loot.asa) console.log('  asa', JSON.stringify(loot.asa).slice(0, 400));
}
