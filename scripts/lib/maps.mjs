// Normalise DataMaps resource pages and creature spawn data for the site.
import { toPlainText, slugify } from './wikitext.mjs';

/**
 * Resolve a DataMaps page and its "include" fragments into one object.
 * `load(title)` returns parsed JSON or null. Included groups and markers are
 * merged; the page's own backgrounds win over included ones.
 */
export async function resolveDataMap(title, load, seen = new Set()) {
  if (seen.has(title)) return null;
  seen.add(title);
  const page = await load(title);
  if (!page) return null;
  const out = { groups: {}, markers: {}, backgrounds: null, custom: page.custom ?? {} };
  for (const inc of page.include ?? []) {
    const part = await resolveDataMap(inc, load, seen);
    if (!part) continue;
    Object.assign(out.groups, part.groups);
    mergeMarkers(out.markers, part.markers);
    if (part.backgrounds) out.backgrounds = part.backgrounds;
  }
  for (const [k, v] of Object.entries(page.groups ?? {})) out.groups[k] = { ...(out.groups[k] ?? {}), ...v };
  mergeMarkers(out.markers, page.markers ?? {});
  const own = page.backgrounds ?? (page.background ? [{ name: 'Drawn', image: page.background }] : null);
  if (own?.length) out.backgrounds = own;
  return out;
}

function mergeMarkers(into, from) {
  for (const [k, list] of Object.entries(from)) into[k] = [...(into[k] ?? []), ...list];
}

/**
 * DataMaps backgrounds -> [{ id, label, image, bounds: [[lat1, lon1], [lat2, lon2]] }].
 * Ascended-only images are dropped. Images without "at" cover the 0–100 space.
 */
export function normaliseBackgrounds(backgrounds) {
  return (backgrounds ?? [])
    .filter((b) => b.image && !/ascended|\basa\b/i.test(`${b.name ?? ''} ${b.image}`))
    .map((b) => ({
      id: slugify(b.name ?? 'map'),
      label: b.name ?? 'Map',
      image: b.image,
      bounds: b.at ?? [[0, 0], [100, 100]],
    }))
    // Drawn first: it reads most like the in-game map.
    .sort((a, b) => (b.id === 'drawn') - (a.id === 'drawn'));
}

function prettyId(id) {
  return id.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

// Genesis: Part 2 space asteroid cycles, as labelled by the wiki's MediaWiki:DataMaps.js.
export const ASTEROID_CYCLES = ['Ambergris', 'Crystal', 'Sulfur', 'Element Shards', 'Obsidian', 'Oil', 'Element Dust', 'Black Pearls'];

function tagLabel(tag) {
  if (tag === 'cave') return 'In caves';
  const rot = tag.match(/^rot(\d+)$/);
  if (rot) return `${ASTEROID_CYCLES[Number(rot[1])] ?? `Cycle ${rot[1]}`} asteroid cycle`;
  return prettyId(tag);
}

/** Tooltip text for a named marker, e.g. "Central Cave: Holds Artifact of the Clever". */
function markerLabel(p) {
  const name = p.name ? toPlainText(String(p.name)) : '';
  const desc = p.description ? toPlainText(String(p.description)).replace(/\n\s*\*?\s*/g, ' ').replace(/:\s+/g, ': ').trim() : '';
  return [name, desc].filter(Boolean).join(': ') || null;
}

/**
 * markers: { "metal-rich cave": [{lat, lon, name?, description?}], ... }
 * -> layers: [{ id, name, color, total, parts: [{ tag, label, points: [[lat, lon, label?]] }] }]
 */
export function normaliseMarkers(markers, groups) {
  const layers = new Map();
  for (const [key, list] of Object.entries(markers ?? {})) {
    const [id, ...tags] = key.split(/\s+/);
    const g = groups[id] ?? {};
    if (!layers.has(id)) {
      layers.set(id, {
        id,
        name: (g.name ?? prettyId(id)).trim() || prettyId(id),
        color: g.fillColor ?? null,
        total: 0,
        parts: [],
      });
    }
    const layer = layers.get(id);
    const tag = tags.join(' ') || null;
    const points = list
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
      .map((p) => {
        const label = markerLabel(p);
        return label ? [round2(p.lat), round2(p.lon), label] : [round2(p.lat), round2(p.lon)];
      });
    if (!points.length) continue;
    layer.parts.push({ tag, label: tag ? tagLabel(tag) : null, points });
    layer.total += points.length;
  }
  return [...layers.values()].filter((l) => l.total > 0).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Spawn data: [{ n, e: [{ n, c, s: [{ n, c }] }], s: [{ f, l: [[x1, y1, x2, y2] | [x, y]], u }] }]
 * where x is longitude and y latitude (as read by the wiki's MediaWiki:Gadget-CreatureDataMaps.js).
 * -> { creatures: [name], spawners: [{ id, areas, creatures: [[idx, probability]] }] }
 * Areas use lat-first order: rects [lat1, lon1, lat2, lon2], points [lat, lon].
 * probability = sum of group chance × member chance over every slot the creature fills (wiki formula).
 */
export function normaliseSpawns(raw) {
  const names = new Set();
  const spawners = [];
  for (const sp of raw ?? []) {
    const probs = new Map();
    for (const group of sp.e ?? []) {
      for (const npc of group.s ?? []) probs.set(npc.n, (probs.get(npc.n) ?? 0) + (group.c ?? 0) * (npc.c ?? 0));
    }
    const areas = (sp.s ?? []).map((a) => {
      const locs = a.l ?? [];
      return {
        frequency: a.f ?? 0,
        untameable: Boolean(a.u),
        rects: locs.filter((l) => l.length === 4).map(([x1, y1, x2, y2]) => [y1, x1, y2, x2].map(round2)),
        points: locs.filter((l) => l.length === 2).map(([x, y]) => [round2(y), round2(x)]),
      };
    }).filter((a) => a.rects.length || a.points.length);
    for (const [n, p] of probs) if (p <= 0) probs.delete(n);
    if (!areas.length || !probs.size) continue;
    for (const name of probs.keys()) names.add(name);
    spawners.push({ id: sp.n, areas, probs });
  }
  const creatures = [...names].sort((a, b) => a.localeCompare(b));
  const idx = new Map(creatures.map((n, i) => [n, i]));
  return {
    creatures,
    spawners: spawners.map((s) => ({
      id: s.id,
      areas: s.areas,
      creatures: [...s.probs].map(([n, p]) => [idx.get(n), Math.round(p * 10000) / 10000]),
    })),
  };
}

const round2 = (x) => Math.round(x * 100) / 100;
