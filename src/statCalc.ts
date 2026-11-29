// ARK: Survival Evolved creature stat maths. No imports, so node:test can load
// this file directly (Node strips the types).
//
// V = (B × (1 + Lw·Iw·IwM) × TBHM × (1 + IB·IM·IBM) + Ta·TaM) × (1 + TE·Tm·TmM) × (1 + Ld·Id·IdM)
// Rules follow ARK Smart Breeding (Stats.CalculateValue / Values.cs):
//  - Ta and Tm only scale by the server multiplier when they are positive.
//  - Tm only scales with TE when it is positive (an Aberrant malus stays whole).
//  - TBHM only applies to health; imprinting only to stats with an imprint multiplier.
//  - Flyers cannot level speed on ASE servers by default.
//  - In-game display precision: 1 decimal, percentages (melee, speed) 3 decimals of the fraction.

/** Stat indices as used by the game and ASB. */
export const STAT = { health: 0, stamina: 1, torpidity: 2, oxygen: 3, food: 4, weight: 7, melee: 8, speed: 9 } as const;

/** [B, Iw, Id, Ta, Tm] per stat index; null when the species lacks the stat. */
export type RawStats = ([number, number, number, number, number] | null)[];

export interface CalcSpecies {
  stats: RawStats;
  tbhm: number;
  imprint: number[];
  flyer: boolean;
}

/** Per stat: [TaM, TmM, IdM, IwM]. Missing stats use 1 for every multiplier. */
export type StatMultipliers = Record<number, [number, number, number, number]>;

export interface Server {
  multipliers: StatMultipliers;
  imprintScale: number;
  flyerSpeedLeveling: boolean;
}

export const OFFICIAL: Server = {
  multipliers: { 0: [0.14, 0.44, 0.2, 1], 8: [0.14, 0.44, 0.17, 1] },
  imprintScale: 1,
  flyerSpeedLeveling: false,
};

// ASB's "singleplayer" preset multiplies the server values when the in-game
// "Singleplayer Settings" option is on.
const SP_EXTRA: StatMultipliers = { 0: [3.57142857, 2.27272727, 2.125, 1], 8: [3.57142857, 2.27272727, 2.35294118, 1] };
export const SINGLEPLAYER: Server = {
  ...OFFICIAL,
  multipliers: Object.fromEntries(
    Object.entries(OFFICIAL.multipliers).map(([s, m]) => [s, m.map((v, i) => v * SP_EXTRA[Number(s)][i]) as [number, number, number, number]]),
  ),
};

export const DEFAULT_IMPRINT = [0.2, 0, 0.2, 0, 0.2, 0.2, 0, 0.2, 0.2, 0.2, 0, 0];

export type Origin = 'wild' | 'tamed' | 'bred';

export interface Creature {
  origin: Origin;
  /** Taming effectiveness 0–1 (ignored for wild; bred counts as 1). */
  te: number;
  /** Imprinting 0–1 (bred only). */
  imprint: number;
}

export const isPercentStat = (s: number) => s === STAT.melee || s === STAT.speed;

/** Effective per-stat factors after server multipliers. */
export function factors(species: CalcSpecies, s: number, server: Server) {
  const raw = species.stats[s];
  if (!raw) return null;
  const [b, iw, id, ta, tm] = raw;
  const [taM, tmM, idM, iwM] = server.multipliers[s] ?? [1, 1, 1, 1];
  const canLevel = !(s === STAT.speed && species.flyer && !server.flyerSpeedLeveling) && s !== STAT.torpidity;
  return {
    base: b,
    perWild: iw * iwM,
    perDom: canLevel ? id * idM : 0,
    add: ta * (ta > 0 ? taM : 1),
    mult: tm * (tm > 0 ? tmM : 1),
  };
}

function round(value: number, s: number) {
  const p = isPercentStat(s) ? 1000 : 10;
  return Math.round(value * p + Number.EPSILON) / p;
}

/** Stat value as the game shows it (percent stats as a fraction, 1.5 = 150%). */
export function statValue(species: CalcSpecies, s: number, wild: number, dom: number, c: Creature, server: Server): number | null {
  const f = factors(species, s, server);
  if (!f) return null;
  const tamed = c.origin !== 'wild';
  const te = c.origin === 'bred' ? 1 : c.te;
  let imprintM = 1;
  if (c.origin === 'bred' && c.imprint > 0) {
    const im = species.imprint[s] ?? 0;
    if (im) imprintM = 1 + im * c.imprint * server.imprintScale;
  }
  const tbhm = tamed && s === STAT.health ? species.tbhm : 1;
  const add = tamed ? f.add : 0;
  const multAffinity = tamed ? (f.mult >= 0 ? f.mult * te : f.mult) : 0;
  const domLevels = tamed ? dom : 0;
  const v = (f.base * (1 + wild * f.perWild) * tbhm * imprintM + add) * (1 + multAffinity) * (1 + domLevels * f.perDom);
  return v <= 0 ? 0 : round(v, s);
}

export interface WildSolve {
  /** Best whole number of wild points, or null when the stat has no wild levels. */
  points: number | null;
  /** True when that point count reproduces the entered value at display precision. */
  exact: boolean;
}

/** Work out wild points from a displayed value, given level-ups spent and the creature's origin. */
export function solveWild(species: CalcSpecies, s: number, value: number, dom: number, c: Creature, server: Server): WildSolve {
  const f = factors(species, s, server);
  if (!f) return { points: null, exact: false };
  if (f.perWild === 0) {
    const v0 = statValue(species, s, 0, dom, c, server);
    return { points: 0, exact: v0 != null && Math.abs(v0 - value) <= tolerance(s, value) };
  }
  // Invert the formula, then check neighbours because of display rounding.
  const tamed = c.origin !== 'wild';
  const te = c.origin === 'bred' ? 1 : c.te;
  const domFactor = 1 + (tamed ? dom : 0) * f.perDom;
  const multAffinity = tamed ? (f.mult >= 0 ? f.mult * te : f.mult) : 0;
  const imprintM = c.origin === 'bred' && c.imprint > 0 && species.imprint[s] ? 1 + species.imprint[s] * c.imprint * server.imprintScale : 1;
  const tbhm = tamed && s === STAT.health ? species.tbhm : 1;
  const preTame = value / domFactor / (1 + multAffinity) - (tamed ? f.add : 0);
  const estimate = (preTame / (f.base * tbhm * imprintM) - 1) / f.perWild;
  let best = Math.max(0, Math.round(estimate));
  let bestErr = Infinity;
  for (let lw = Math.max(0, best - 2); lw <= best + 2; lw++) {
    const v = statValue(species, s, lw, dom, c, server) ?? 0;
    const err = Math.abs(v - value);
    if (err < bestErr) { bestErr = err; best = lw; }
  }
  return { points: best, exact: bestErr <= tolerance(s, value) };
}

/** Allowed difference between an entered value and the calculated one (ARK float error + display rounding). */
function tolerance(s: number, value: number) {
  return isPercentStat(s) ? 0.0006 : Math.max(0.06, Math.abs(value) * 1e-6);
}

/** Format a stat value the way the game shows it. */
export function formatStat(s: number, value: number | null): string {
  if (value == null) return '–';
  if (isPercentStat(s)) return `${(value * 100).toFixed(1)}%`;
  return value.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** Parse what a player types: "2,350.4", "245.3%", "245.3". Percent stats are returned as a fraction. */
export function parseStat(s: number, text: string): number | null {
  const t = text.replace(/[,\s%]/g, '');
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n)) return null;
  return isPercentStat(s) ? Math.round(n * 1e4) / 1e6 : n;
}
