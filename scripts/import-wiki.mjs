// Import Genesis mission, loot, resource and creature spawn data from
// ark.wiki.gg into public/data/. Text and data from the wiki are licensed
// CC BY-NC-SA 4.0; the generated files carry that licence too.
//
// Usage: node scripts/import-wiki.mjs [--refresh]
//   --refresh  ignore the local response cache in .cache/wiki
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { getPages, getPage, getJsonPage, setCache, cargoQueryAll } from './lib/wiki.mjs';
import { findTemplates, toPlainText, toNumber, slugify, itemListNames, stripQualifier } from './lib/wikitext.mjs';
import { parseLootPage, groupByCategory, parseGroupRemaps } from './lib/loot.mjs';
import { mergeGroups, normaliseMarkers, normaliseSpawns } from './lib/maps.mjs';

if (process.argv.includes('--refresh')) setCache(false);

const OUT = join(process.cwd(), 'public', 'data');
const WIKI = 'https://ark.wiki.gg/wiki/';

const MAPS = [
  {
    id: 'gen1',
    name: 'Genesis: Part 1',
    missionListPage: 'Template:Genesis: Part 1/Missions',
    resources: { ase: 'Data:Maps/Resources/Genesis: Part 1' },
    spawnAreas: {
      ase: [{ id: 'main', label: 'Genesis', markers: 'Data:Maps/Creature Spawns/Genesis: Part 1' }],
      asa: [
        { id: 'main', label: 'Genesis', markers: 'Data:Maps/Creature Spawns/Genesis: Part 1/ASA' },
        { id: 'ocean', label: 'Ocean', markers: 'Data:Maps/Creature Spawns/Genesis: Part 1 Ocean/ASA' },
      ],
    },
  },
  {
    id: 'gen2',
    name: 'Genesis: Part 2',
    missionListPage: 'Missions (Genesis: Part 2)',
    resources: { ase: 'Data:Maps/Resources/Genesis: Part 2' },
    spawnAreas: {
      ase: [{ id: 'main', label: 'Genesis', markers: 'Data:Maps/Creature Spawns/Genesis: Part 2' }],
    },
  },
];

const DIFFS = ['gamma', 'beta', 'alpha'];
const wikiUrl = (title) => WIKI + encodeURIComponent(title.replace(/ /g, '_')).replace(/%2F/g, '/').replace(/%3A/g, ':');

function write(rel, data) {
  const file = join(OUT, rel);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, JSON.stringify(data));
  return file;
}

function normaliseType(t, name) {
  const s = (t ?? '').trim().toLowerCase();
  if (!s) return /^repair the .* glitches/i.test(name) ? 'glitch' : null;
  if (s.startsWith('retriev')) return 'retrieve';
  if (s.startsWith('experiment')) return 'experiment';
  return s;
}

/** Plain text of a page's ==Loot== section when it is prose rather than a table. */
function lootNote(content) {
  const m = content?.match(/==\s*Loot\s*==\s*\n([\s\S]*?)(?=\n==|\n\{\{Nav|$)/);
  if (!m || /\{\{:Loot tables/.test(m[1])) return null;
  return toPlainText(m[1]) || null;
}

/**
 * Item -> display category, from the wiki's Cargo "Items" table with the
 * merges in Module:LootTable/i18n (the same data the wiki's loot tables use).
 */
async function loadItemCategories() {
  const i18n = await getPage('Module:LootTable/i18n');
  const remaps = i18n ? parseGroupRemaps(i18n.content) : {};
  const rows = await cargoQueryAll({ tables: 'Items', fields: '_pageName=page,Category=category', where: 'Category IS NOT NULL' });
  const byName = new Map();
  for (const r of rows) byName.set(r.page.toUpperCase(), remaps[r.category] ?? r.category);
  console.log(`item categories: ${byName.size} items, ${Object.keys(remaps).length} remaps`);
  return (name) => byName.get(name.toUpperCase()) ?? null;
}

async function importMissions(map, lootById, categoryOf) {
  const listPage = (await getPages([map.missionListPage])).get(map.missionListPage);
  if (!listPage) throw new Error(`Missing mission list page ${map.missionListPage}`);
  const listed = findTemplates(listPage.content, 'Mission').map((t) => t.params).filter((p) => p.name);

  const pageTitle = (name) => `${toPlainText(name)} (${map.name})`;
  const pages = await getPages(listed.map((p) => pageTitle(p.name)));

  // Loot page title comes from the transclusion on the mission page when present.
  const lootTitleFor = new Map();
  for (const p of listed) {
    const page = pages.get(pageTitle(p.name));
    const m = page?.content.match(/\{\{:(Loot tables\/[^}|]+)\}\}/);
    lootTitleFor.set(p.name, m ? m[1].trim() : `Loot tables/${map.name}/Missions/${toPlainText(p.name)}`);
  }
  const lootPages = await getPages([...lootTitleFor.values()]);

  const missions = [];
  const seen = new Set();
  for (const p of listed) {
    const name = toPlainText(p.name);
    let id = slugify(name);
    while (seen.has(id)) id += '-2';
    seen.add(id);
    const page = pages.get(pageTitle(p.name));
    const info = page ? findTemplates(page.content, 'Infobox mission')[0]?.params ?? {} : {};
    const hostilesLine = page?.content.match(/Hostiles:\s*(\{\{ItemList[\s\S]*?\}\})/);
    const targetLine = page?.content.match(/^Target:\s*(.+)$/m);
    const lootPage = lootPages.get(lootTitleFor.get(p.name));
    const loot = lootPage ? parseLootPage(lootPage.content) : { ase: null, asa: null };
    for (const section of loot.ase ?? []) {
      section.overview.common = groupByCategory(section.overview.common, categoryOf);
    }
    const description = toPlainText(p.description || info.description || '');
    const lat = toNumber(p.lat ?? info.lat);
    const lon = toNumber(p.lon ?? info.lon);

    const mission = {
      id,
      name,
      biome: toPlainText(p.biome || info.biome || '') || null,
      type: normaliseType(p.type || info.type, name),
      description: description.replace(/\s*-\s*ASA\s*$/, '') || null,
      asaOnly: /-\s*ASA\s*$/.test(description) || (!loot.ase && !!loot.asa),
      maxPlayers: toNumber(p.maxplayer ?? info.maxplayer),
      lat, lon,
      spi: p.spi?.trim() || null,
      hexagons: Object.fromEntries(DIFFS.map((d, i) => [d, toNumber(p[`hexagons${i + 1}`] ?? info[`${d}hexagons`])])),
      firstBonus: Object.fromEntries(DIFFS.map((d) => [d, toNumber(info[`${d}firstbonushexagons`])])),
      timeLimit: {
        gamma: toNumber(info.timelimit),
        beta: toNumber(info.betatimelimit) ?? toNumber(info.timelimit),
        alpha: toNumber(info.alphatimelimit) ?? toNumber(info.timelimit),
      },
      worldBuff: toPlainText(info.worldbuff || '') || null,
      target: targetLine ? toPlainText(targetLine[1]) : null,
      hostiles: hostilesLine ? itemListNames(hostilesLine[1]) : [],
      wikiUrl: wikiUrl(page?.title ?? pageTitle(p.name)),
      hasLoot: { ase: !!loot.ase, asa: !!loot.asa },
      lootNote: loot.ase || loot.asa ? null : lootNote(page?.content),
    };
    missions.push(mission);
    lootById.set(`${map.id}/${id}`, loot);
    write(`${map.id}/loot/${id}.json`, { mission: id, source: lootPage ? wikiUrl(lootPage.title) : null, ...loot });
  }
  return missions;
}

async function importResources(map, standardGroups) {
  const out = {};
  for (const [version, title] of Object.entries(map.resources)) {
    const data = await getJsonPage(title);
    if (!data) { console.warn(`  no resource map ${title}`); continue; }
    const groups = mergeGroups(standardGroups, data);
    out[version] = {
      source: wikiUrl(title.replace(/^Data:Maps\/Resources\/(.+)$/, 'Resource Map/$1')),
      layers: normaliseMarkers(data.markers, groups),
    };
  }
  return out;
}

async function importSpawns(map, standardGroups) {
  const out = {};
  for (const [version, areas] of Object.entries(map.spawnAreas)) {
    const list = [];
    for (const area of areas) {
      const markerPage = await getJsonPage(area.markers);
      if (!markerPage) { console.warn(`  no spawn marker page ${area.markers}`); continue; }
      const spawnTitle = markerPage.custom?.creatureSpawnsPage?.replace(/^en:/, '');
      const raw = spawnTitle ? await getJsonPage(spawnTitle) : null;
      if (!raw) { console.warn(`  no spawn data for ${area.markers}`); continue; }
      const groups = mergeGroups(standardGroups, markerPage);
      list.push({
        id: area.id,
        label: area.label,
        ...normaliseSpawns(raw),
        markers: normaliseMarkers(markerPage.markers, groups),
      });
    }
    if (list.length) out[version] = { source: wikiUrl(`Spawn Map/${map.name}`), areas: list };
  }
  return out;
}

/**
 * Reverse index: item -> missions that can drop it.
 * Each row is compact: [missionIdx, version (0 = ASE, 1 = ASA), gamma, beta, alpha, flags]
 * where gamma/beta/alpha are the wiki's per-clear chance in basis points (ASE only)
 * and flags: 1 = can be a blueprint, 2 = special drop for that mission.
 */
function buildItemIndex(allMissions, lootById) {
  const missions = [];
  const items = new Map();
  for (const { map, mission } of allMissions) {
    const mIdx = missions.push({ map, id: mission.id, name: mission.name }) - 1;
    const loot = lootById.get(`${map}/${mission.id}`);
    if (loot.ase) {
      for (const section of loot.ase) {
        const d = section.difficulty.toLowerCase();
        const { special, bumped, common } = section.overview;
        for (const it of [...special, ...bumped]) Object.assign(rowFor(items, it.name, mIdx, 'ase'), { [d]: it.chance, featured: true });
        for (const g of common) for (const it of g.items) rowFor(items, it.name, mIdx, 'ase')[d] = it.chance;
        for (const set of section.sets) for (const entry of set.entries) {
          if (entry.blueprint === 'item') continue;
          for (const it of entry.items) rowFor(items, it.name, mIdx, 'ase').bp = true;
        }
      }
    }
    if (loot.asa) {
      for (const b of loot.asa.signature) for (const name of b.items) rowFor(items, name, mIdx, 'asa').featured = true;
      for (const name of loot.asa.alwaysBlueprint) Object.assign(rowFor(items, name, mIdx, 'asa'), { featured: true, bp: true });
      for (const b of loot.asa.common) for (const name of b.items) rowFor(items, name, mIdx, 'asa');
    }
  }
  const out = {};
  const bp = (x) => (x == null ? 0 : Math.max(1, Math.round(x * 10000)));
  for (const [name, rows] of [...items].sort((a, b) => a[0].localeCompare(b[0]))) {
    out[name] = [...rows.values()].map((r) => [
      r.m, r.v === 'asa' ? 1 : 0, bp(r.gamma), bp(r.beta), bp(r.alpha), (r.bp ? 1 : 0) | (r.featured ? 2 : 0),
    ]);
  }
  return { missions, items: out };
}

function rowFor(items, name, mIdx, version) {
  const clean = stripQualifier(name);
  if (!items.has(clean)) items.set(clean, new Map());
  const rows = items.get(clean);
  const key = `${mIdx}:${version}`;
  if (!rows.has(key)) rows.set(key, { m: mIdx, v: version });
  return rows.get(key);
}

async function main() {
  rmSync(OUT, { recursive: true, force: true });
  const standardGroups = await getJsonPage('Data:Maps/Standard group definitions');
  const index = {
    generatedAt: new Date().toISOString(),
    source: { name: 'ARK Wiki (ark.wiki.gg)', url: 'https://ark.wiki.gg/' },
    license: { name: 'CC BY-NC-SA 4.0', url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/' },
    maps: [],
  };
  const allMissions = [];
  const lootById = new Map();
  const categoryOf = await loadItemCategories();

  for (const map of MAPS) {
    console.log(`${map.name}: missions`);
    const missions = await importMissions(map, lootById, categoryOf);
    for (const m of missions) allMissions.push({ map: map.id, mission: m });
    write(`${map.id}/missions.json`, { map: map.id, source: wikiUrl(`Missions (${map.name})`), missions });

    console.log(`${map.name}: resources`);
    const resources = await importResources(map, standardGroups);
    for (const [v, data] of Object.entries(resources)) write(`${map.id}/resources-${v}.json`, data);

    console.log(`${map.name}: creature spawns`);
    const spawns = await importSpawns(map, standardGroups);
    for (const [v, data] of Object.entries(spawns)) write(`${map.id}/spawns-${v}.json`, data);

    const withLoot = (v) => missions.filter((m) => m.hasLoot[v]).length;
    index.maps.push({
      id: map.id,
      name: map.name,
      missions: missions.length,
      missionLoot: { ase: withLoot('ase'), asa: withLoot('asa') },
      resources: Object.keys(resources),
      spawns: Object.keys(spawns),
    });
    console.log(`  ${missions.length} missions (loot ASE ${withLoot('ase')}, ASA ${withLoot('asa')}); resources [${Object.keys(resources)}]; spawns [${Object.keys(spawns)}]`);
  }

  const itemIndex = buildItemIndex(allMissions, lootById);
  write('items.json', itemIndex);
  write('index.json', index);
  console.log(`items indexed: ${Object.keys(itemIndex.items).length}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
