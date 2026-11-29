import test from 'node:test';
import assert from 'node:assert/strict';
import { findTemplates, toPlainText, toNumber, itemListNames } from './lib/wikitext.mjs';
import { parseLootPage, blueprintMode, groupByCategory, parseGroupRemaps } from './lib/loot.mjs';
import { normaliseMarkers, normaliseSpawns, resolveDataMap, normaliseBackgrounds } from './lib/maps.mjs';

test('resolveDataMap merges includes; own backgrounds win', async () => {
  const pages = {
    'Map': { include: ['Frag', 'Std'], backgrounds: [{ name: 'Drawn', image: 'own.jpg' }], markers: { 'metal': [{ lat: 1, lon: 1 }] } },
    'Frag': { backgrounds: [{ name: 'Drawn', image: 'frag.jpg' }], markers: { 'metal': [{ lat: 2, lon: 2 }], 'cave-entrance': [{ lat: 3, lon: 3, name: 'Central Cave', description: 'Holds:\n* {{ItemLink|Artifact of the Clever}}' }] } },
    'Std': { groups: { metal: { name: 'Metal' } } },
  };
  const out = await resolveDataMap('Map', async (t) => pages[t] ?? null);
  assert.equal(out.backgrounds[0].image, 'own.jpg');
  assert.equal(out.markers.metal.length, 2);
  assert.equal(out.groups.metal.name, 'Metal');
  const cave = normaliseMarkers(out.markers, out.groups).find((l) => l.id === 'cave-entrance');
  assert.deepEqual(cave.parts[0].points[0], [3, 3, 'Central Cave: Holds: Artifact of the Clever']);
});

test('normaliseBackgrounds drops Ascended images, puts Drawn first, defaults bounds', () => {
  const bgs = normaliseBackgrounds([
    { name: 'Topographic', image: 'topo.jpg', at: [[7.2, 7.2], [92.8, 92.8]] },
    { name: 'Drawn', image: 'drawn.jpg' },
    { name: 'Ascended', image: 'Aberration map ASA.jpg' },
  ]);
  assert.deepEqual(bgs.map((b) => b.id), ['drawn', 'topographic']);
  assert.deepEqual(bgs[0].bounds, [[0, 0], [100, 100]]);
});

test('findTemplates reads nested params and ignores longer template names', () => {
  const text = `{{Missions header}}
{{Mission
|name = "King of Swing" Grand Prix
|description = Ride a {{ItemLink|Bloodstalker}} [[here|there]].
|hexagons1 = 1,980
}}`;
  const [m] = findTemplates(text, 'Mission');
  assert.equal(m.params.name, '"King of Swing" Grand Prix');
  assert.equal(toPlainText(m.params.description), 'Ride a Bloodstalker there.');
  assert.equal(toNumber(m.params.hexagons1), 1980);
  assert.equal(findTemplates(text, 'Mission').length, 1);
});

test('itemListNames strips options and qualifiers', () => {
  assert.deepEqual(
    itemListNames('{{ItemList|columnWidth=15em|Metal Shield| Riot Shield|Mutagen Bulb (Genesis: Part 2)}}'),
    ['Metal Shield', 'Riot Shield', 'Mutagen Bulb'],
  );
});

const LOOT = `===ASE===
{{LootTable
| icon = Retrieval.png
| section, Gamma, rolls:2, quality:1.25..2.5
| set, Mission Loot Set, weight:1, entryRolls:1..2, unique
	| entry, Missions - never BP - with quality, weight:3, quality:1.25
		| 1, Electric Prod
		| 1, Phiomia Saddle
	| entry, Missions - with BP - with quality, weight:1, quality:1
		| 1, Metal Ocean Platform
| set, Mission Loot Set, weight:1
	| entry, Missions - With Quantity, weight:1, quantity:1..3
		| 2, Glow Stick
		| 1, Glow Stick
		| 1, Medical Brew
}}
===ASA===
<div>Drops more often here</div>
<div>{{ItemList|listtype=none|Acro Saddle| Electric Prod}}</div>
<div>Always a blueprint</div>
<div>{{ItemList|listtype=none|Metal Ocean Platform}}</div>
<summary style="x">Consumables</summary>
{{ItemList|listtype=none|Glow Stick}}
<div>Commonly found elsewhere</div>
<summary style="y">Armor</summary>
{{ItemList|listtype=none|Cloth Boots| Hide Hat}}`;

test('parseLootPage reads ASE weights and ASA buckets', () => {
  const { ase, asa } = parseLootPage(LOOT);
  assert.equal(ase.length, 1);
  const [gamma] = ase;
  assert.equal(gamma.difficulty, 'Gamma');
  assert.deepEqual(gamma.rolls, { min: 2, max: 2 });
  assert.deepEqual(gamma.quality, { min: 1.25, max: 2.5 });
  const [featured, consumables] = gamma.sets;
  assert.equal(featured.share, 0.5);
  assert.equal(featured.unique, true);
  assert.deepEqual(featured.entryRolls, { min: 1, max: 2 });
  assert.equal(featured.entries[0].share, 0.75);
  assert.equal(featured.entries[0].blueprint, 'item');
  assert.equal(featured.entries[1].blueprint, 'either');
  // Duplicate "Glow Stick" lines merge: (2 + 1) / 4.
  assert.deepEqual(consumables.entries[0].items[0], { name: 'Glow Stick', share: 0.75 });
  assert.deepEqual(consumables.entries[0].quantity, { min: 1, max: 3 });

  assert.deepEqual(asa.alwaysBlueprint, ['Metal Ocean Platform']);
  assert.deepEqual(asa.signature, [
    { label: 'Featured', items: ['Acro Saddle', 'Electric Prod'] },
    { label: 'Consumables', items: ['Glow Stick'] },
  ]);
  assert.deepEqual(asa.common, [{ label: 'Armor', items: ['Cloth Boots', 'Hide Hat'] }]);
});

test('pages without version headings are ASE only', () => {
  const { ase, asa } = parseLootPage(LOOT.split('===ASA===')[0].replace('===ASE===', ''));
  assert.equal(ase.length, 1);
  assert.equal(asa, null);
});

test('overview splits special, bumped and common drops like Module:LootTable', () => {
  const page = `{{LootTable
| splitUnique = yes
| section, Alpha, rolls:2, quality:5..7
| set, Mission Loot Set, weight:1, unique
	| entry, Special, weight:1
		| 1, Tek Bow
		| 1, Rex Saddle
| set, Mission Loot Set, weight:3
	| entry, Common, weight:1
		| 1, Rex Saddle
		| 3, Cloth Hat
}}`;
  const [alpha] = parseLootPage(page).ase;
  const o = alpha.overview;
  assert.equal(o.itemsPerClear, 2);
  // Tek Bow: 1/2 item × 1 entry × 1/4 set × 2 rolls = 0.25
  assert.deepEqual(o.special, [{ name: 'Tek Bow', chance: 0.25 }]);
  // Rex Saddle: 0.25 (unique set) + 1/4 × 3/4 × 2 = 0.375 -> 0.625
  assert.deepEqual(o.bumped, [{ name: 'Rex Saddle', chance: 0.625 }]);
  assert.deepEqual(o.common, [{ name: 'Cloth Hat', chance: 1.125 }]);
});

test('overview without splitUnique keeps everything common', () => {
  const [gamma] = parseLootPage(LOOT).ase;
  assert.equal(gamma.overview.special.length, 0);
  assert.equal(gamma.overview.bumped.length, 0);
  assert.ok(gamma.overview.common.some((c) => c.name === 'Electric Prod'));
});

test('groupByCategory groups 12+ items, Miscellaneous last', () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ name: `Item ${i}`, chance: 0.01 }));
  const groups = groupByCategory(items, (n) => (n === 'Item 0' ? null : Number(n.split(' ')[1]) % 2 ? 'Weapons' : 'Armor'));
  assert.deepEqual(groups.map((g) => [g.label, g.items.length]), [['Armor', 5], ['Weapons', 6], ['Miscellaneous', 1]]);
  assert.equal(groups[1].chance, 0.06);
  assert.equal(groupByCategory(items.slice(0, 3), () => 'Armor')[0].label, null);
});

test('parseGroupRemaps reads the i18n Lua table', () => {
  const lua = `local ItemCategory = {
    Armor = 'Armor',
    Weapons = 'Weapons',
}
return { GroupRemaps = { ["Flak armor"] = ItemCategory.Armor, ["Guns"] = ItemCategory.Weapons } }`;
  assert.deepEqual(parseGroupRemaps(lua), { 'Flak armor': 'Armor', Guns: 'Weapons' });
});

test('blueprintMode', () => {
  assert.equal(blueprintMode('Missions - never BP - with quality'), 'item');
  assert.equal(blueprintMode('Missions - with BP - with quality'), 'either');
  assert.equal(blueprintMode('Missions - BP only'), 'blueprint');
});

test('normaliseMarkers groups tags under one layer', () => {
  const layers = normaliseMarkers(
    { 'metal-rich': [{ lat: 1, lon: 2 }], 'metal-rich cave': [{ lat: 3, lon: 4 }], 'obsidian rot4': [{ lat: 5, lon: 6 }] },
    { 'metal-rich': { name: 'Rich Metal', fillColor: '#fff' } },
  );
  const metal = layers.find((l) => l.id === 'metal-rich');
  assert.equal(metal.name, 'Rich Metal');
  assert.equal(metal.total, 2);
  assert.deepEqual(metal.parts.map((p) => p.label), [null, 'In caves']);
  assert.equal(layers.find((l) => l.id === 'obsidian').parts[0].label, 'Obsidian asteroid cycle');
});

test('normaliseSpawns uses the wiki probability and x/y (lon/lat) order', () => {
  const out = normaliseSpawns([{
    n: 'S1',
    e: [
      { n: 'A', c: 0.75, s: [{ n: 'Dodo', c: 1 }, { n: 'Dodo', c: 0.5 }] },
      { n: 'B', c: 0.25, s: [{ n: 'Raptor', c: 1 }, { n: 'Dodo', c: 1 }] },
    ],
    // Rect is [x1, y1, x2, y2] = [lon1, lat1, lon2, lat2]; point is [x, y].
    s: [{ f: 5, l: [[10, 20, 30, 40], [55, 66]], u: 1 }],
  }]);
  assert.deepEqual(out.creatures, ['Dodo', 'Raptor']);
  // Dodo: 0.75×1 + 0.75×0.5 + 0.25×1 = 1.375; Raptor: 0.25×1
  assert.deepEqual(out.spawners[0].creatures, [[0, 1.375], [1, 0.25]]);
  const area = out.spawners[0].areas[0];
  assert.deepEqual(area.rects, [[20, 10, 40, 30]]);
  assert.deepEqual(area.points, [[66, 55]]);
  assert.equal(area.untameable, true);
  assert.equal(area.frequency, 5);
});
