// Import ASE creature stat values for the dino calculator from ARK Smart Breeding
// (github.com/cadon/ARKStatsExtractor, MIT licence, Copyright (c) 2015 cadon).
//
// Usage: node scripts/import-creatures.mjs [--refresh]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { selectCreatures } from './lib/creatures.mjs';

const SOURCE = 'https://raw.githubusercontent.com/cadon/ARKStatsExtractor/dev/ARKBreedingStats/json/values/values.json';
const CACHE = join(process.cwd(), '.cache', 'asb-values.json');
const OUT = join(process.cwd(), 'public', 'data', 'creatures.json');

if (process.argv.includes('--refresh') || !existsSync(CACHE)) {
  mkdirSync(join(CACHE, '..'), { recursive: true });
  const res = await fetch(SOURCE, { headers: { 'User-Agent': 'ark-reference-importer/0.1 (static site data build)' } });
  if (!res.ok) throw new Error(`ASB values HTTP ${res.status}`);
  writeFileSync(CACHE, await res.text());
}
const values = JSON.parse(readFileSync(CACHE, 'utf8'));
const creatures = selectCreatures(values.species);
writeFileSync(OUT, JSON.stringify({
  version: values.version,
  source: { name: 'ARK Smart Breeding', url: 'https://github.com/cadon/ARKStatsExtractor' },
  license: 'MIT License, Copyright (c) 2015 cadon',
  creatures,
}));
console.log(`creatures: ${creatures.length} (ASB values ${values.version})`);
