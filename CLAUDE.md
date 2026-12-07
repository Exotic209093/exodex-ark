# ExoDex Ark

Static fan reference site for ARK: Survival Evolved (ASE only; ASA dropped on
James's request, Nov 2026): Genesis Part 1 and Part 2 mission rewards by
difficulty, an item finder, resource + creature spawn maps for every ASE map
on the real wiki map images, and a dino stat calculator (`/calculator`). Live at https://exodex-ark.vercel.app (Vercel,
auto-deploys `main`; PRs get protected previews).

## Commands

- `npm run dev` / `npm run build` / `npm run preview`
- `npm run typecheck`
- `npm test` runs the importer parser tests (`scripts/*.test.mjs`, node:test)
- `npm run import:wiki` regenerates `public/data/` and `public/maps/` from ark.wiki.gg (`-- --refresh` bypasses `.cache/wiki`; images cache in `.cache/images`)
- `npm run import:creatures` regenerates `public/data/creatures.json` from ARK Smart Breeding's ASE `values.json` (`-- --refresh` re-downloads `.cache/asb-values.json`)
- `npm run report` prints a data-quality summary per map
- `npm run thumbs` rebuilds the home-page map thumbnails `public/maps/thumbs/<map>.webp` from each map's drawn background (run after map images change)

## Verify

Cheapest first: `npm test`, then `npm run typecheck`, then `npm run build`.

## Layout

- `scripts/import-wiki.mjs` importer entry; `MAPS` lists every map and its areas (Fjordur realms are areas) and which wiki pages feed them.
- `scripts/lib/` pure parsers: `wikitext.mjs` (templates), `loot.mjs` (LootTable DSL, Overview math), `maps.mjs` (DataMaps include resolution, backgrounds, markers, spawn data), `wiki.mjs` (batched API client with disk cache), `images.mjs` (download + WebP via sharp).
- `public/data/` generated JSON, committed: `index.json`, `items.json`, and per map `resources.json` / `spawns.json` (each `{ areas: [...] }`), plus `missions.json` and `loot/<id>.json` for gen1/gen2. `public/maps/*.webp` map images.
- `src/data.ts` types and loaders. `src/pages/` one per route (`/missions/:map`, `/resources/:map`, `/spawns/:map`). `src/components/MapCanvas.tsx` Leaflet in `CRS.Simple`; wiki lat/lon 0–100 map to `[-lat, lon]`; backgrounds placed by their wiki `at` bounds.

## Design

- Look: the shared "ARK menu" theme (ARK:SE inventory screen). `src/ark-menu.css` is a verbatim copy of `ark-hub/design/ark-menu.css` (under `E:/My projects/`) (keep values identical; rules in `ark-hub/design/ARK-MENU.md`). `src/styles.css` maps the site onto its `--am-*` tokens: navy backdrop, square corners, thin light-blue outlines, corner brackets on main panels, tool/map cards as item slots, buttons/tabs/cards fill or light up light blue on hover. Dark only, no theme toggle.
- Type: Barlow Condensed (headings, labels, tabs, buttons, uppercase) and Barlow (body), from `@fontsource/barlow(-condensed)` latin, imported in `src/main.tsx`. No Google Fonts.
- Colour carries meaning: Gamma/Beta/Alpha = `--am-good`/`--am-accent`/`--am-bad`; amber (`--am-warn`) marks hexagon amounts, hexagon pins and special drops. Light blue is the only accent. Leaflet controls, tooltips and popups are restyled in `styles.css`; map images are untouched.
- Home's map atlas uses the drawn map thumbnails inside slot cards; the tool list and rail share the line icons in `ToolGlyph` (`src/components/Glyphs.tsx`).

## Wiki data facts

- Mission list: `Template:Genesis: Part 1/Missions` and `Missions (Genesis: Part 2)` ({{Mission}} calls). Mission page `<name> (Genesis: Part N)` has {{Infobox mission}}. ASA-only missions (outposts) are skipped.
- Loot: `Loot tables/Genesis: Part N/Missions/<name>`; only the `===ASE===` {{LootTable}} is used.
- Loot "Overview" numbers reproduce `Module:LootTable`: chance = item share × entry share × set share × average rolls. With `splitUnique = yes`, items in `unique` sets are special drops; items also in the shared pool are "bumped". Common drops are grouped by the wiki's Cargo `Items.Category` plus the `GroupRemaps` in `Module:LootTable/i18n`. Check: Shadowmane Prowl Alpha special drops are 4.23% each.
- Resources: `Data:Maps/Resources/<map>`. Spawns: `Data:Maps/Creature Spawns/<map>` (older maps: `<map>/ASE`), whose `custom.creatureSpawnsPage` points at the spawn data. DataMaps pages `include` fragments (obelisks, caves, Fjordur realm presets) that carry markers and backgrounds; `resolveDataMap` merges them.
- Spawn locations are `[x, y, x2, y2]` / `[x, y]` = lon first (see `MediaWiki:Gadget-CreatureDataMaps.js`); the importer stores lat first. Rarity = min(5, round(1.5·ln(1 + 50·p·f/area))) (points: 2·p·f), p = Σ group.c × member.c. Always-untameable list: `Data:Spawn Map/Shared` → `GeneralUntamability`.
- Gen2 resource tags `rot0..7` are Space asteroid cycles (labels from `MediaWiki:DataMaps.js`).
- Dino calculator: stat maths in `src/statCalc.ts` (no imports; `scripts/statCalc.test.mjs` imports it directly and checks the wiki's "Creature stats calculation" Rex example: 3625.7 HP, 181.9% melee). Rules follow ASB `Stats.CalculateValue` / `Values.cs`: negative Ta/Tm are not scaled by server multipliers, a negative Tm ignores TE, TBHM only on health, flyers can't level speed on ASE. Creature data comes from ASB, not the wiki, because the wiki's `Module:Dv/data` lacks TamedBaseHealthMultiplier for many species (e.g. Brontosaurus 0.9). `scripts/lib/creatures.mjs` drops mission/boss/summoned variants and untameables.
- `scripts/dev/` holds inspection helpers (`fetch-raw.mjs` saves page source to `.cache/raw/`, `show-overview.mjs`, `probe-maps.mjs`).

## Rules

- Wiki content is CC BY-NC-SA 4.0: keep attribution visible, no ads or paid features.
- Creature stat values are from ARK Smart Breeding (MIT, Copyright (c) 2015 cadon); keep the credit and licence line on the calculator page.
- Shipping: James's standing order is to verify, branch, commit, open a PR and merge after the Vercel check passes, without asking.
- Map images are © Studio Wildcard (wiki tags them `{{Copyright Game}}`, used as fair use). James chose to use them, Nov 2026; keep the site non-commercial with the credit in the sidebar, and remove them if Studio Wildcard asks.
