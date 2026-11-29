import type { MarkerLayer } from '../data';

// Fallback colours for layers the wiki gives no colour.
const FALLBACK = ['#e2b04e', '#5fa8e8', '#6dbe8c', '#e0645c', '#b48ce8', '#4fd1c5', '#f08bb4', '#c9d36a', '#f2994a', '#8fa3bf'];

export function colorFor(layer: MarkerLayer, index: number): string {
  return layer.color ?? FALLBACK[index % FALLBACK.length];
}

// Rarity levels and colours from the wiki's MediaWiki:Gadget-CreatureDataMaps.js, rarest first.
export const RARITY = [
  { label: 'Very rare', color: '#ff0000' },
  { label: 'Rare', color: '#ff6600' },
  { label: 'Very uncommon', color: '#ffcc00' },
  { label: 'Uncommon', color: '#ffff00' },
  { label: 'Common', color: '#b2ff00' },
  { label: 'Very common', color: '#00ff00' },
];

/**
 * The wiki's rarity level for one spawn location.
 * amount = creature probability in the spawner × spawn frequency.
 * Rectangles scale by area; single points use a fixed factor.
 */
export function rarityLevel(amount: number, area: number | null): number {
  const x = area == null ? 2 * amount : (50 * amount) / area;
  return Math.max(0, Math.min(5, Math.round(1.5 * Math.log(1 + x))));
}
