import type { MarkerLayer } from '../data';

// Fallback colours for layers the wiki gives no colour. Chosen to stay distinct on the dark grid.
const FALLBACK = ['#e2b04e', '#5fa8e8', '#6dbe8c', '#e0645c', '#b48ce8', '#4fd1c5', '#f08bb4', '#c9d36a', '#f2994a', '#8fa3bf'];

export function colorFor(layer: MarkerLayer, index: number): string {
  return layer.color ? liftDark(layer.color) : FALLBACK[index % FALLBACK.length];
}

/** Wiki colours were picked for a painted map; lighten the very dark ones so they show on the grid. */
function liftDark(hex: string): string {
  const m = hex.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return hex;
  const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  if (lum >= 0.3) return '#' + h;
  const t = 0.3 - lum + 0.25;
  return '#' + rgb.map((c) => Math.round(c + (255 - c) * t).toString(16).padStart(2, '0')).join('');
}

// Spawn share buckets, lowest to highest.
export const SPAWN_BUCKETS = [
  { max: 0.02, label: 'Very rare, under 2%', color: '#4a6fa5' },
  { max: 0.05, label: 'Rare, 2–5%', color: '#5fa8e8' },
  { max: 0.15, label: 'Uncommon, 5–15%', color: '#6dbe8c' },
  { max: 0.4, label: 'Common, 15–40%', color: '#e2b04e' },
  { max: Infinity, label: 'Very common, over 40%', color: '#e0645c' },
];

export const bucketFor = (share: number) => SPAWN_BUCKETS.find((b) => share < b.max) ?? SPAWN_BUCKETS[SPAWN_BUCKETS.length - 1];
