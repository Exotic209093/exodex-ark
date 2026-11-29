// Normalise DataMaps resource pages and creature spawn data for the site.

/** Merge standard group definitions with a map's own groups. */
export function mergeGroups(standard, map) {
  const out = { ...(standard?.groups ?? {}) };
  for (const [k, v] of Object.entries(map?.groups ?? {})) out[k] = { ...(out[k] ?? {}), ...v };
  return out;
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

/**
 * markers: { "metal-rich cave": [{lat, lon}], "metal-rich": [...] }
 * -> layers: [{ id, name, color, total, parts: [{ tag, label, points: [[lat, lon]] }] }]
 */
export function normaliseMarkers(markers, groups) {
  const layers = new Map();
  for (const [key, list] of Object.entries(markers ?? {})) {
    const [id, ...tags] = key.split(/\s+/);
    const g = groups[id] ?? {};
    if (!layers.has(id)) {
      layers.set(id, {
        id,
        name: (g.name ?? prettyId(id)).trim(),
        color: g.fillColor ?? null,
        total: 0,
        parts: [],
      });
    }
    const layer = layers.get(id);
    const tag = tags.join(' ') || null;
    const points = list
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
      .map((p) => [round2(p.lat), round2(p.lon)]);
    layer.parts.push({ tag, label: tag ? tagLabel(tag) : null, points });
    layer.total += points.length;
  }
  return [...layers.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Spawn data: [{ n, e: [{ n, c, s: [{ n, c }] }], s: [{ f, l: [[lat1, lon1, lat2, lon2]], u }] }]
 * -> { creatures: [name], spawners: [{ id, areas, creatures: [[idx, share]] }] }
 * share = sum of entry weights (within this spawner) for entries the creature appears in.
 */
export function normaliseSpawns(raw) {
  const names = new Set();
  const spawners = [];
  for (const sp of raw ?? []) {
    const total = (sp.e ?? []).reduce((a, e) => a + (e.c ?? 0), 0) || 1;
    const shares = new Map();
    for (const entry of sp.e ?? []) {
      const members = new Set((entry.s ?? []).map((x) => x.n));
      for (const name of members) shares.set(name, (shares.get(name) ?? 0) + (entry.c ?? 0) / total);
    }
    const areas = (sp.s ?? []).map((a) => ({
      frequency: a.f ?? null,
      untameable: Boolean(a.u),
      rects: (a.l ?? []).filter((r) => r.length === 4).map((r) => r.map(round2)),
    })).filter((a) => a.rects.length);
    if (!areas.length || !shares.size) continue;
    for (const name of shares.keys()) names.add(name);
    spawners.push({ id: sp.n, areas, shares });
  }
  const creatures = [...names].sort((a, b) => a.localeCompare(b));
  const idx = new Map(creatures.map((n, i) => [n, i]));
  return {
    creatures,
    spawners: spawners.map((s) => ({
      id: s.id,
      areas: s.areas,
      creatures: [...s.shares].map(([n, share]) => [idx.get(n), Math.round(share * 1000) / 1000]),
    })),
  };
}

const round2 = (x) => Math.round(x * 100) / 100;
