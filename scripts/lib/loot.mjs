// Parse the wiki's mission loot table pages.
//
// ASE uses the {{LootTable}} DSL:
//   | section, Gamma, rolls:2, quality:1.25..2.5
//   | set, Mission Loot Set, weight:1, entryRolls:1..2, unique
//   	| entry, Missions - never BP - with quality, weight:1, quality:1.25
//   		| 1, Plesiosaur Platform Saddle
// ASA pages are a hand-written HTML summary with no per-difficulty split.
import { itemListNames, matchBraces, toNumber } from './wikitext.mjs';

/** Split a loot page into { ase, asa } text. Pages without headings are ASE-only. */
export function splitVersions(text) {
  const parts = { ase: null, asa: null };
  const re = /^===\s*(ASE|ASA)\s*===\s*$/gm;
  const marks = [...text.matchAll(re)];
  if (marks.length === 0) return { ase: text, asa: null };
  marks.forEach((m, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].index : text.length;
    parts[m[1].toLowerCase()] = text.slice(m.index + m[0].length, end);
  });
  return parts;
}

function parseAttrs(tokens) {
  const attrs = {};
  const words = [];
  for (const tok of tokens) {
    const m = tok.match(/^([A-Za-z]+):(.*)$/);
    if (m) attrs[m[1]] = m[2].trim();
    else words.push(tok);
  }
  return { attrs, words };
}

function range(s) {
  if (s == null) return null;
  const [a, b] = String(s).split('..').map(Number);
  return { min: a, max: Number.isFinite(b) ? b : a };
}

/** How an entry's items come: always the item, always a blueprint, or either. */
export function blueprintMode(entryName) {
  const n = entryName.toLowerCase();
  if (/never bp|no bp/.test(n)) return 'item';
  if (/(only|always) bp|bp only|blueprint/.test(n)) return 'blueprint';
  if (/with bp/.test(n)) return 'either';
  return 'item';
}

/** Parse an ASE {{LootTable}} body into difficulty sections with item shares. */
export function parseAseLoot(text) {
  const start = text.indexOf('{{LootTable');
  if (start < 0) return [];
  const end = matchBraces(text, start);
  const body = text.slice(start, end > 0 ? end - 2 : text.length);
  const sections = [];
  let section = null;
  let set = null;
  let entry = null;
  for (const rawLine of body.split('\n')) {
    const line = rawLine.trim();
    if (!line.startsWith('|')) continue;
    const content = line.slice(1).trim();
    if (/^[\w-]+\s*=/.test(content)) continue; // template config like "icon = X"
    const tokens = content.split(',').map((t) => t.trim()).filter(Boolean);
    if (tokens.length === 0) continue;
    const head = tokens[0];
    if (head === 'section') {
      const { attrs } = parseAttrs(tokens.slice(2));
      section = {
        difficulty: tokens[1],
        rolls: range(attrs.rolls) ?? { min: 1, max: 1 },
        quality: range(attrs.quality),
        sets: [],
      };
      sections.push(section);
      set = entry = null;
    } else if (head === 'set') {
      if (!section) continue;
      const { attrs, words } = parseAttrs(tokens.slice(2));
      set = {
        name: tokens[1],
        weight: toNumber(attrs.weight) ?? 1,
        entryRolls: range(attrs.entryRolls) ?? { min: 1, max: 1 },
        unique: words.includes('unique'),
        entries: [],
      };
      section.sets.push(set);
      entry = null;
    } else if (head === 'entry') {
      if (!set) continue;
      const { attrs } = parseAttrs(tokens.slice(2));
      entry = {
        name: tokens[1],
        weight: toNumber(attrs.weight) ?? 1,
        blueprint: blueprintMode(tokens[1]),
        quality: toNumber(attrs.quality),
        quantity: range(attrs.quantity),
        items: [],
      };
      set.entries.push(entry);
    } else if (toNumber(head) != null) {
      if (!entry) continue;
      const { words } = parseAttrs(tokens.slice(1));
      const name = words.join(', ');
      if (name) entry.items.push({ name, weight: toNumber(head) });
    }
  }
  return sections.map(finaliseSection);
}

/**
 * Turn raw weights into shares so the UI can show "≈ x% per roll":
 * share(set within section) × share(entry within set) × share(item within entry).
 * Duplicate item lines within an entry are merged.
 */
function finaliseSection(section) {
  const setTotal = sum(section.sets.map((s) => s.weight));
  return {
    difficulty: section.difficulty,
    rolls: section.rolls,
    quality: section.quality,
    sets: section.sets.map((s) => {
      const entryTotal = sum(s.entries.map((e) => e.weight));
      return {
        name: s.name,
        share: round(s.weight / setTotal),
        entryRolls: s.entryRolls,
        unique: s.unique,
        entries: s.entries.map((e) => {
          const merged = new Map();
          for (const it of e.items) merged.set(it.name, (merged.get(it.name) ?? 0) + it.weight);
          const itemTotal = sum([...merged.values()]);
          return {
            name: e.name,
            share: round(e.weight / entryTotal),
            blueprint: e.blueprint,
            quality: e.quality,
            quantity: e.quantity,
            items: [...merged].map(([name, w]) => ({ name, share: round(w / itemTotal) }))
              .sort((a, b) => b.share - a.share || a.name.localeCompare(b.name)),
          };
        }),
      };
    }),
  };
}

/**
 * Parse the ASA summary block. Buckets:
 *  - signature: "Drops more often here" lists (and their category drawers)
 *  - alwaysBlueprint: "Always a blueprint" list
 *  - common: "Commonly found elsewhere" category drawers
 */
export function parseAsaLoot(text) {
  if (!text) return null;
  const result = { signature: [], alwaysBlueprint: [], common: [] };
  const tokenRe = /(Drops more often here|Always a blueprint|Commonly found elsewhere|<summary[^>]*>([^<]+)<\/summary>|\{\{ItemList)/g;
  let zone = 'signature';
  let label = 'Featured';
  let m;
  while ((m = tokenRe.exec(text))) {
    const tok = m[1];
    if (tok === 'Drops more often here') { zone = 'signature'; label = 'Featured'; }
    else if (tok === 'Always a blueprint') { zone = 'alwaysBlueprint'; }
    else if (tok === 'Commonly found elsewhere') { zone = 'common'; label = 'Other'; }
    else if (m[2]) { label = m[2].trim(); if (zone === 'alwaysBlueprint') zone = 'signature'; }
    else {
      const end = matchBraces(text, m.index);
      const items = itemListNames(text.slice(m.index, end));
      tokenRe.lastIndex = end;
      if (zone === 'alwaysBlueprint') { result.alwaysBlueprint.push(...items); zone = 'signature'; continue; }
      const bucket = result[zone];
      const existing = bucket.find((b) => b.label === label);
      if (existing) existing.items.push(...items);
      else bucket.push({ label, items });
    }
  }
  const empty = !result.signature.length && !result.common.length && !result.alwaysBlueprint.length;
  return empty ? null : result;
}

export function parseLootPage(text) {
  const { ase, asa } = splitVersions(text);
  const aseSections = ase ? parseAseLoot(ase) : [];
  return { ase: aseSections.length ? aseSections : null, asa: parseAsaLoot(asa) };
}

const sum = (xs) => xs.reduce((a, b) => a + b, 0) || 1;
const round = (x) => Math.round(x * 10000) / 10000;
