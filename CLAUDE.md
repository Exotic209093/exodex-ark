# ExoDex Ark

Static fan reference site for ARK: Genesis Part 1 and Part 2: mission rewards by
difficulty, an item finder, resource node maps and creature spawn maps, with an
ASA/ASE version toggle. Public site, so data rules below matter.

## Commands

- `npm run dev` / `npm run build` / `npm run preview`
- `npm run typecheck`
- `npm test` runs the importer parser tests (`scripts/*.test.mjs`, node:test)
- `npm run import:wiki` regenerates `public/data/` from ark.wiki.gg (`-- --refresh` bypasses `.cache/wiki`)
- `npm run report` prints a data-quality summary of `public/data/`

## Verify

Cheapest first: `npm test`, then `npm run typecheck`, then `npm run build`.

## Layout

- `scripts/import-wiki.mjs` importer entry; map list (`MAPS`) says which wiki pages feed each map.
- `scripts/lib/` pure parsers: `wikitext.mjs` (templates), `loot.mjs` (LootTable DSL + ASA summary HTML), `maps.mjs` (DataMaps markers, spawn data), `wiki.mjs` (batched API client with disk cache).
- `public/data/` generated JSON, committed. Per map: `missions.json`, `loot/<id>.json` (loaded on demand), `resources-<v>.json`, `spawns-<v>.json`. Global `items.json` (item finder index, compact rows) and `index.json`.
- `src/data.ts` types and loaders. `src/pages/` one per route. `src/components/MapCanvas.tsx` Leaflet in `CRS.Simple`; wiki lat/lon 0–100 map to `[-lat, lon]`.

## Wiki data facts

- Mission list: `Template:Genesis: Part 1/Missions` and `Missions (Genesis: Part 2)` ({{Mission}} calls). Mission page `<name> (Genesis: Part N)` has {{Infobox mission}}.
- Loot: `Loot tables/Genesis: Part N/Missions/<name>`. `===ASE===` holds a weighted per-difficulty {{LootTable}}; `===ASA===` is a summary with no difficulty split or odds. No heading = ASE only.
- Resources: `Data:Maps/Resources/<map>` (ASE only; no ASA pages exist yet). Gen2 tags `rot0..7` are Space asteroid cycles (labels from `MediaWiki:DataMaps.js`).
- Spawns: `Data:Maps/Creature Spawns/<map>[/ASA]` gives markers plus `custom.creatureSpawnsPage` pointing at the spawn data. Gen1 ASA has a separate Ocean area. Gen2 has no ASA data yet.
- Mission coordinates are ASE; ASA map coordinates differ.
- Loot "Overview" numbers reproduce `Module:LootTable`: chance = item share × entry share × set share × average rolls. With `splitUnique = yes`, items in `unique` sets are special drops; items also in the shared pool are "bumped". Common drops are grouped by the wiki's Cargo `Items.Category` plus the `GroupRemaps` in `Module:LootTable/i18n`. Check: Shadowmane Prowl Alpha special drops are 4.23% each.
- `scripts/dev/` holds inspection helpers (`fetch-raw.mjs` saves page source to `.cache/raw/`, `show-overview.mjs <map> <mission-id> <difficulty>`).

## Rules

- Wiki content is CC BY-NC-SA 4.0: keep attribution visible, no ads or paid features on this data.
- No copyrighted map art or game icons in the repo. Maps draw a grid; viewers may load their own background image (kept in their browser's IndexedDB).
