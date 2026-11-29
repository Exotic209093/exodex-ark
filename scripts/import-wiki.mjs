// Import ARK: Survival Evolved data from ark.wiki.gg into public/data/ and the
// map images into public/maps/. Text and data from the wiki are licensed
// CC BY-NC-SA 4.0; map images are © Studio Wildcard (used for this
// non-commercial fan reference, as the wiki does).
//
// Usage: node scripts/import-wiki.mjs [--refresh]
//   --refresh  ignore the local response cache in .cache/wiki
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { getPages, getPage, getJsonPage, setCache, cargoQueryAll } from './lib/wiki.mjs';
import { findTemplates, toPlainText, toNumber, slugify, itemListNames, stripQualifier } from './lib/wikitext.mjs';
import { parseLootPage, groupByCategory, parseGroupRemaps } from './lib/loot.mjs';
import { resolveDataMap, normaliseBackgrounds, normaliseMarkers, normaliseSpawns } from './lib/maps.mjs';
import { publishImages } from './lib/images.mjs';

if (process.argv.includes('--refresh')) setCache(false);

const OUT = join(process.cwd(), 'public', 'data');
const IMAGES_OUT = join(process.cwd(), 'public', 'maps');
const WIKI = 'https://ark.wiki.gg/wiki/';

// One entry per map. `wiki` names the Resource/Creature Spawns DataMap pages;
// `spawns` is the creature-spawn page suffix (older maps keep theirs under /ASE).
const area = (id, label, wiki, spawns = wiki) => ({ id, label, wiki, spawns });
const MAPS = [
  { id: 'the-island', name: 'The Island', areas: [area('main', 'The Island', 'The Island', 'The Island/ASE')] },
  { id: 'the-center', name: 'The Center', areas: [area('main', 'The Center', 'The Center', 'The Center/ASE')] },
  { id: 'scorched-earth', name: 'Scorched Earth', areas: [area('main', 'Scorched Earth', 'Scorched Earth', 'Scorched Earth/ASE')] },
  { id: 'ragnarok', name: 'Ragnarok', areas: [area('main', 'Ragnarok', 'Ragnarok', 'Ragnarok/ASE')] },
  { id: 'aberration', name: 'Aberration', areas: [area('main', 'Aberration', 'Aberration', 'Aberration/ASE')] },
  { id: 'extinction', name: 'Extinction', areas: [area('main', 'Extinction', 'Extinction', 'Extinction/ASE')] },
  { id: 'valguero', name: 'Valguero', areas: [area('main', 'Valguero', 'Valguero', 'Valguero/ASE')] },
  {
    id: 'gen1', name: 'Genesis: Part 1', missionListPage: 'Template:Genesis: Part 1/Missions',
    areas: [area('main', 'Genesis: Part 1', 'Genesis: Part 1')],
  },
  { id: 'crystal-isles', name: 'Crystal Isles', areas: [area('main', 'Crystal Isles', 'Crystal Isles')] },
  {
    id: 'gen2', name: 'Genesis: Part 2', missionListPage: 'Missions (Genesis: Part 2)',
    areas: [area('main', 'Genesis: Part 2', 'Genesis: Part 2')],
  },
  { id: 'lost-island', name: 'Lost Island', areas: [area('main', 'Lost Island', 'Lost Island')] },
  {
    id: 'fjordur', name: 'Fjordur',
    areas: [
      area('main', 'Midgard', 'Fjordur'),
      area('asgard', 'Asgard', 'Fjordur (Asgard)'),
      area('jotunheim', 'Jotunheim', 'Fjordur (Jotunheim)'),
      area('vanaheim', 'Vanaheim', 'Fjordur (Vanaheim)'),
    ],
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
  const listPage = await getPage(map.missionListPage);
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
    const description = toPlainText(p.description || '');
    const lootPage = lootPages.get(lootTitleFor.get(p.name));
    const parsed = lootPage ? parseLootPage(lootPage.content) : { ase: null, asa: null };
    // Survival Ascended-only missions (the outposts) are left out.
    if (/-\s*ASA\s*$/.test(description) || (!parsed.ase && parsed.asa)) continue;

    let id = slugify(name);
    while (seen.has(id)) id += '-2';
    seen.add(id);
    const page = pages.get(pageTitle(p.name));
    const info = page ? findTemplates(page.content, 'Infobox mission')[0]?.params ?? {} : {};
    const hostilesLine = page?.content.match(/Hostiles:\s*(\{\{ItemList[\s\S]*?\}\})/);
    const targetLine = page?.content.match(/^Target:\s*(.+)$/m);
    const loot = parsed.ase;
    for (const section of loot ?? []) {
      section.overview.common = groupByCategory(section.overview.common, categoryOf);
    }

    missions.push({
      id,
      name,
      biome: toPlainText(p.biome || info.biome || '') || null,
      type: normaliseType(p.type || info.type, name),
      description: description || toPlainText(info.description || '') || null,
      maxPlayers: toNumber(p.maxplayer ?? info.maxplayer),
      lat: toNumber(p.lat ?? info.lat),
      lon: toNumber(p.lon ?? info.lon),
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
      hasLoot: !!loot,
      lootNote: loot ? null : lootNote(page?.content),
    });
    lootById.set(`${map.id}/${id}`, loot);
    write(`${map.id}/loot/${id}.json`, { mission: id, source: lootPage ? wikiUrl(lootPage.title) : null, sections: loot });
  }
  return missions;
}

/** Resource layers and creature spawns for every area of a map. */
async function importMapAreas(map, images, alwaysUntameable) {
  const resources = [];
  const spawns = [];
  for (const a of map.areas) {
    const res = await resolveDataMap(`Data:Maps/Resources/${a.wiki}`, getJsonPage);
    if (res) {
      const backgrounds = normaliseBackgrounds(res.backgrounds);
      backgrounds.forEach((b) => images.add(b.image));
      resources.push({ id: a.id, label: a.label, backgrounds, layers: normaliseMarkers(res.markers, res.groups) });
    } else console.warn(`  no resource map for ${a.wiki}`);

    const sp = await resolveDataMap(`Data:Maps/Creature Spawns/${a.spawns}`, getJsonPage);
    const spawnTitle = sp?.custom?.creatureSpawnsPage?.replace(/^en:/, '');
    const raw = spawnTitle ? await getJsonPage(spawnTitle) : null;
    if (sp && raw) {
      const backgrounds = normaliseBackgrounds(sp.backgrounds);
      backgrounds.forEach((b) => images.add(b.image));
      const data = normaliseSpawns(raw);
      spawns.push({
        id: a.id, label: a.label, backgrounds, ...data,
        untameable: data.creatures.filter((c) => alwaysUntameable.has(c)),
        markers: normaliseMarkers(sp.markers, sp.groups),
      });
    } else console.warn(`  no creature spawns for ${a.spawns}`);
  }
  return { resources, spawns };
}

/**
 * Reverse index: item -> missions that can drop it.
 * Each row is compact: [missionIdx, gamma, beta, alpha, flags]
 * where gamma/beta/alpha are the wiki's per-clear chance in basis points
 * and flags: 1 = can be a blueprint, 2 = special drop for that mission.
 */
function buildItemIndex(allMissions, lootById) {
  const missions = [];
  const items = new Map();
  const rowFor = (name, mIdx) => {
    const clean = stripQualifier(name);
    if (!items.has(clean)) items.set(clean, new Map());
    const rows = items.get(clean);
    if (!rows.has(mIdx)) rows.set(mIdx, { m: mIdx });
    return rows.get(mIdx);
  };
  for (const { map, mission } of allMissions) {
    const mIdx = missions.push({ map, id: mission.id, name: mission.name }) - 1;
    for (const section of lootById.get(`${map}/${mission.id}`) ?? []) {
      const d = section.difficulty.toLowerCase();
      const { special, bumped, common } = section.overview;
      for (const it of [...special, ...bumped]) Object.assign(rowFor(it.name, mIdx), { [d]: it.chance, featured: true });
      for (const g of common) for (const it of g.items) rowFor(it.name, mIdx)[d] = it.chance;
      for (const set of section.sets) for (const entry of set.entries) {
        if (entry.blueprint === 'item') continue;
        for (const it of entry.items) rowFor(it.name, mIdx).bp = true;
      }
    }
  }
  const bp = (x) => (x == null ? 0 : Math.max(1, Math.round(x * 10000)));
  const out = {};
  for (const [name, rows] of [...items].sort((a, b) => a[0].localeCompare(b[0]))) {
    out[name] = [...rows.values()].map((r) => [r.m, bp(r.gamma), bp(r.beta), bp(r.alpha), (r.bp ? 1 : 0) | (r.featured ? 2 : 0)]);
  }
  return { missions, items: out };
}

/** Swap wiki image names for the published WebP paths. */
function attachImages(areas, published) {
  for (const a of areas) {
    a.backgrounds = a.backgrounds
      .filter((b) => published.has(b.image))
      .map(({ image, ...b }) => ({ ...b, src: `maps/${published.get(image)}` }));
  }
}

async function main() {
  rmSync(OUT, { recursive: true, force: true });
  rmSync(IMAGES_OUT, { recursive: true, force: true });
  const index = {
    generatedAt: new Date().toISOString(),
    source: { name: 'ARK Wiki (ark.wiki.gg)', url: 'https://ark.wiki.gg/' },
    license: { name: 'CC BY-NC-SA 4.0', url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/' },
    maps: [],
  };
  const allMissions = [];
  const lootById = new Map();
  const categoryOf = await loadItemCategories();
  const images = new Set();
  const mapData = [];
  // Creatures the wiki marks untameable everywhere (Data:Spawn Map/Shared).
  const shared = await getJsonPage('Data:Spawn Map/Shared');
  const alwaysUntameable = new Set(Object.entries(shared?.GeneralUntamability ?? {}).filter(([, v]) => v).map(([k]) => k));
  console.log(`always-untameable creatures: ${alwaysUntameable.size}`);

  for (const map of MAPS) {
    let missions = [];
    if (map.missionListPage) {
      missions = await importMissions(map, lootById, categoryOf);
      for (const m of missions) allMissions.push({ map: map.id, mission: m });
      write(`${map.id}/missions.json`, { map: map.id, source: wikiUrl(`Missions (${map.name})`), missions });
    }
    const { resources, spawns } = await importMapAreas(map, images, alwaysUntameable);
    mapData.push({ map, resources, spawns });
    index.maps.push({
      id: map.id,
      name: map.name,
      missions: missions.length,
      resources: resources.map((a) => ({ id: a.id, label: a.label })),
      spawns: spawns.map((a) => ({ id: a.id, label: a.label })),
    });
    console.log(`${map.name}: ${missions.length} missions; resource areas ${resources.length}; spawn areas ${spawns.length}`);
  }

  console.log(`map images: ${images.size}`);
  const published = await publishImages([...images], IMAGES_OUT);
  for (const { map, resources, spawns } of mapData) {
    attachImages(resources, published);
    attachImages(spawns, published);
    if (resources.length) write(`${map.id}/resources.json`, { source: wikiUrl(`Resource Map/${map.name}`), areas: resources });
    if (spawns.length) write(`${map.id}/spawns.json`, { source: wikiUrl(`Spawn Map/${map.name}`), areas: spawns });
  }

  const itemIndex = buildItemIndex(allMissions, lootById);
  write('items.json', itemIndex);
  write('index.json', index);
  console.log(`items indexed: ${Object.keys(itemIndex.items).length}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
