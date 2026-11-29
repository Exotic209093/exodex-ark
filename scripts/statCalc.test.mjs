// Stat maths checks. Node strips the TypeScript types when importing the .ts file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { statValue, solveWild, parseStat, formatStat, OFFICIAL, SINGLEPLAYER, DEFAULT_IMPRINT, STAT } from '../src/statCalc.ts';

// Rex values from ASB (ASE), stats 0..11.
const rex = {
  stats: [[1100, 0.2, 0.27, 0.5, 0], [420, 0.1, 0.1, 0, 0], [1550, 0.06, 0, 0.5, 0], [150, 0.1, 0.1, 0, 0], [3000, 0.1, 0.1, 0, 0],
    null, null, [500, 0.02, 0.04, 0, 0], [1, 0.05, 0.1, 0.5, 0.4], [1, 0, 0.01, 0, 0], null, null],
  tbhm: 1, imprint: DEFAULT_IMPRINT, flyer: false,
};
const tamed82 = { origin: 'tamed', te: 0.82, imprint: 0 };

test('matches the ARK Wiki worked example (Rex, 5 wild, 12 tamed, 82% TE)', () => {
  assert.equal(statValue(rex, STAT.health, 5, 12, tamed82, OFFICIAL), 3625.7);
  assert.equal(statValue(rex, STAT.melee, 5, 12, tamed82, OFFICIAL), 1.819);
  assert.equal(formatStat(STAT.melee, 1.819), '181.9%');
});

test('wild values skip taming bonuses and level-ups', () => {
  assert.equal(statValue(rex, STAT.health, 10, 50, { origin: 'wild', te: 0, imprint: 0 }, OFFICIAL), 3300);
  assert.equal(statValue(rex, STAT.melee, 0, 0, { origin: 'wild', te: 0, imprint: 0 }, OFFICIAL), 1);
});

test('solveWild inverts statValue, including imprinting and TBHM', () => {
  const bronto = { ...rex, stats: [[2070, 0.2, 0.1254, 0.5, 0], ...rex.stats.slice(1)], tbhm: 0.9 };
  const bred = { origin: 'bred', te: 0, imprint: 0.84 };
  for (const [sp, s, c] of [[rex, STAT.health, tamed82], [rex, STAT.melee, tamed82], [bronto, STAT.health, bred], [rex, STAT.weight, bred]]) {
    for (const lw of [0, 7, 33]) {
      const v = statValue(sp, s, lw, 9, c, OFFICIAL);
      assert.deepEqual(solveWild(sp, s, v, 9, c, OFFICIAL), { points: lw, exact: true }, `stat ${s} lw ${lw}`);
    }
  }
  // A value no point count can produce is flagged.
  assert.equal(solveWild(rex, STAT.health, 3700, 12, tamed82, OFFICIAL).exact, false);
});

test('negative taming bonus is not scaled, Aberrant malus ignores TE', () => {
  const giga = { ...rex, stats: [[80000, 0.2, 0.135, -63000, 0], ...rex.stats.slice(1)] };
  assert.equal(statValue(giga, STAT.health, 0, 0, { origin: 'tamed', te: 1, imprint: 0 }, OFFICIAL), 17000);
  const aberrant = { ...rex, stats: [[1000, 0.2, 0.27, 0.5, -0.04], ...rex.stats.slice(1)] };
  const lowTe = statValue(aberrant, STAT.health, 0, 0, { origin: 'tamed', te: 0.1, imprint: 0 }, OFFICIAL);
  const highTe = statValue(aberrant, STAT.health, 0, 0, { origin: 'tamed', te: 1, imprint: 0 }, OFFICIAL);
  assert.equal(lowTe, highTe);
});

test('flyers cannot level speed on official settings', () => {
  const quetz = { ...rex, flyer: true };
  assert.equal(statValue(quetz, STAT.speed, 0, 30, tamed82, OFFICIAL), statValue(quetz, STAT.speed, 0, 0, tamed82, OFFICIAL));
  assert.equal(statValue(rex, STAT.speed, 0, 30, tamed82, OFFICIAL), 1.3);
});

test('singleplayer settings raise tamed health per level', () => {
  assert.ok(statValue(rex, STAT.health, 0, 10, tamed82, SINGLEPLAYER) > statValue(rex, STAT.health, 0, 10, tamed82, OFFICIAL));
});

test('parseStat reads typed values', () => {
  assert.equal(parseStat(STAT.health, '2,350.4'), 2350.4);
  assert.equal(parseStat(STAT.melee, '245.3%'), 2.453);
  assert.equal(parseStat(STAT.health, ''), null);
});
