// Pick the creatures a player can own from ARK Smart Breeding's ASE values.json
// and trim them to what the stat calculator needs.

// Variants that are mission copies, bosses, summons or otherwise not ownable.
const EXCLUDED_TAGS = new Set([
  'Mission', 'Boss', 'Summoned', 'Gauntlet', 'Gauntlet2', 'Minion', 'Mega', 'Alpha', 'Beta', 'Gamma', 'Ghost',
  'Skeletal', 'VR', 'Corrupted', 'FinalBattle', 'Unused', 'Mashup', 'Maze', 'LifeSupport', 'Shmup', 'Hunt',
  'Retrieve', 'Escort', 'Race', 'Race2', 'LifeLabyrinth', 'IceFishing', 'BreakNet', 'Sport', 'Cave', 'TekCave',
]);

// Wild-only creatures that still gain health per tamed level in the data.
const UNTAMEABLE = new Set([
  'Ammonite', 'Chalk Golem', 'Cnidaria', 'Aberrant Cnidaria', 'Coelacanth', 'Aberrant Coelacanth', 'Corrupted Avatar',
  'Deathworm', 'Defense Unit', 'Diseased Leech', 'Eurypterid', 'Ice Golem', 'Insect Swarm', 'Leech', 'Macrophage',
  'Nameless', 'Parakeet Fish School', 'Piranha', 'Aberrant Piranha', 'Rubble Golem', 'Aberrant Salmon',
  'Sabertooth Salmon', 'X-Sabertooth Salmon', 'Seeker', 'Summoner', 'Titanomyrma Drone', 'Titanomyrma Soldier',
  'Trilobite', 'Aberrant Trilobite', 'Yeti', 'Zombie Fire Wyvern', 'Zombie Lightning Wyvern', 'Zombie Poison Wyvern',
  'Zomdodo', 'Giant Bee',
]);

const DEFAULT_IMPRINT =[0.2, 0, 0.2, 0, 0.2, 0.2, 0, 0.2, 0.2, 0.2, 0, 0];
const DISPLAY_ORDER = [0, 1, 3, 4, 7, 8, 9, 2];

/** Stat indices the game shows for this species, in display order. */
export function shownStats(bitmask, stats) {
  return DISPLAY_ORDER.filter((s) => (bitmask & (1 << s)) && stats[s]);
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * species: ASB species entries -> [{ id, name, stats, tbhm, imprint?, flyer, shown }]
 * Keeps one entry per name, preferring the plain (no-variant) blueprint.
 */
export function selectCreatures(species) {
  const candidates = species.filter((s) => {
    const tags = s.variants ?? [];
    if (tags.some((t) => EXCLUDED_TAGS.has(t))) return false;
    if (/brute|malfunctioned|enraged|dodorex/i.test(s.name) || UNTAMEABLE.has(s.name)) return false;
    // Tameable creatures gain health from level-ups.
    return (s.fullStatsRaw?.[0]?.[2] ?? 0) > 0;
  });
  const byName = new Map();
  for (const s of candidates) {
    const prev = byName.get(s.name);
    const score = (x) => (x.variants?.length ?? 0) + (/PrimalEarth/.test(x.blueprintPath) ? 0 : 0.5);
    if (!prev || score(s) < score(prev)) byName.set(s.name, s);
  }
  return [...byName.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((s) => {
      const imprint = s.statImprintMult ?? DEFAULT_IMPRINT;
      const out = {
        id: slug(s.name),
        name: s.name,
        stats: s.fullStatsRaw.map((r) => (r ? r.map((n) => Number(n)) : null)),
        tbhm: s.TamedBaseHealthMultiplier ?? 1,
        flyer: Boolean(s.isFlyer),
        shown: shownStats(s.displayedStats ?? 927, s.fullStatsRaw),
      };
      if (imprint.some((v, i) => v !== DEFAULT_IMPRINT[i])) out.imprint = imprint;
      return out;
    });
}
