import test from 'node:test';
import assert from 'node:assert/strict';
import { findTemplates, toPlainText, toNumber, itemListNames } from './lib/wikitext.mjs';
import { parseLootPage, blueprintMode } from './lib/loot.mjs';
import { normaliseMarkers, normaliseSpawns } from './lib/maps.mjs';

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

test('normaliseSpawns sums entry shares per creature', () => {
  const out = normaliseSpawns([{
    n: 'S1',
    e: [
      { n: 'A', c: 3, s: [{ n: 'Dodo', c: 1 }, { n: 'Dodo', c: 0.5 }] },
      { n: 'B', c: 1, s: [{ n: 'Raptor', c: 1 }, { n: 'Dodo', c: 1 }] },
    ],
    s: [{ f: 5, l: [[1, 2, 3, 4]], u: 1 }],
  }]);
  assert.deepEqual(out.creatures, ['Dodo', 'Raptor']);
  assert.deepEqual(out.spawners[0].creatures, [[0, 1], [1, 0.25]]);
  assert.equal(out.spawners[0].areas[0].untameable, true);
});
