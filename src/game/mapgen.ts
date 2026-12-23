import { CLOCK, MAYOR, NAMES, type Level, type MapType, type Mayor } from './content';
import { STEPS, around, distance, firstTarget, reveal, roadToTown, walks, type Feature, type Ground, type State, type Tile } from './rules';
import { noise, seeded, type Random } from './random';

export const SIZE = 13;
/** Villages on the map, the capital included. */
export const VILLAGES = 8;

interface Recipe {
  water: number;
  mountain: number;
  forest: number;
  soil: number;
  /** Chance that a mountain holds ore. */
  ore: number;
  fish: number;
  /** One ruin for this many tiles. */
  ruins: number;
}

const RECIPE: Record<MapType, Recipe> = {
  river: { water: 0.1, mountain: 0.09, forest: 0.22, soil: 0.16, ore: 0.5, fish: 0.22, ruins: 24 },
  islands: { water: 0.3, mountain: 0.05, forest: 0.24, soil: 0.14, ore: 0.7, fish: 0.17, ruins: 28 },
  highlands: { water: 0.06, mountain: 0.24, forest: 0.34, soil: 0.1, ore: 0.36, fish: 0.25, ruins: 24 },
  desert: { water: 0.07, mountain: 0.12, forest: 0.1, soil: 0.13, ore: 0.55, fish: 0.3, ruins: 13 },
};

const isLand = (t: Tile) => t.ground === 'grass' || t.ground === 'sand';

function terrain(map: MapType, size: number, random: Random): Tile[] {
  const r = RECIPE[map];
  const n = size * size;
  const height = noise(random, size, map === 'islands' ? 3.2 : 4.5);
  const rough = noise(random, size, 2);
  const wood = noise(random, size, 2.4);
  const rich = noise(random, size, 2.8);
  const xy = (i: number) => [i % size, (i / size) | 0] as const;
  const tiles: Tile[] = Array.from({ length: n }, () => ({ ground: 'grass', feature: null, town: -1, kind: null, level: 0 }));
  /** Picks the given share of tiles that score highest. */
  const top = (from: number[], share: number, value: (i: number) => number) =>
    [...from].sort((a, b) => value(b) - value(a)).slice(0, Math.round(n * share));
  const all = tiles.map((_, i) => i);

  // Water: a winding river, or the lowest ground
  let wet: number[];
  if (map === 'river') {
    const bend = 0.7 + random() * 0.8;
    const phase = random() * 6.3;
    const lean = (random() - 0.5) * 0.7;
    const flip = random() < 0.5;
    const river = (i: number) => {
      const [a, b] = flip ? [xy(i)[1], xy(i)[0]] : xy(i);
      const middle = size / 2 + Math.sin((b / size) * 6.3 * bend + phase) * size * 0.2 + (b - size / 2) * lean;
      return -Math.abs(a - middle);
    };
    wet = all.filter((i) => river(i) > -0.62);
  } else wet = top(all, r.water, (i) => -height(...xy(i)) - rough(...xy(i)) * 0.25);
  for (const i of wet) tiles[i].ground = 'water';

  const dry = all.filter((i) => isLand(tiles[i]));
  for (const i of top(dry, r.mountain, (i) => height(...xy(i)) * 0.5 + rough(...xy(i)) + random() * 0.35)) tiles[i].ground = 'mountain';
  const beside = (i: number, ground: Ground) => around(size, i).some((j) => tiles[j].ground === ground);

  if (map === 'desert') for (const i of all) if (isLand(tiles[i]) && !beside(i, 'water')) tiles[i].ground = 'sand';
  const open = () => all.filter((i) => isLand(tiles[i]) && !tiles[i].feature);
  for (const i of top(open(), r.soil, (i) => rich(...xy(i)) + (beside(i, 'water') ? 0.35 : 0) + random() * 0.5)) tiles[i].feature = 'soil';
  for (const i of top(open(), r.forest, (i) => wood(...xy(i)) + random() * 0.3 + (tiles[i].ground === 'sand' ? -1 : 0))) tiles[i].feature = 'forest';
  for (const i of all) {
    if (tiles[i].ground === 'mountain' && random() < r.ore) tiles[i].feature = 'ore';
    if (tiles[i].ground === 'water' && random() < r.fish) tiles[i].feature = 'fish';
  }
  return tiles;
}

/** Village sites: at least 4 apart, on land, with room for a town. The first is the capital. */
function sites(tiles: Tile[], size: number, count: number, random: Random): number[] | null {
  const land = (i: number, reach: number) => around(size, i, reach).filter((j) => isLand(tiles[j])).length;
  const good = tiles.flatMap((t, i) => {
    const edge = Math.min(i % size, (i / size) | 0, size - 1 - (i % size), size - 1 - ((i / size) | 0));
    return isLand(t) && edge >= 1 && land(i, 1) >= 5 ? [i] : [];
  });
  const edge = (i: number) => Math.min(i % size, (i / size) | 0, size - 1 - (i % size), size - 1 - ((i / size) | 0));
  for (let t = 0; t < 60; t++) {
    const picked: number[] = [];
    for (const i of [...good].sort(() => random() - 0.5)) {
      if (!picked.length && (edge(i) < 3 || land(i, 1) < 6 || land(i, 2) < 15)) continue;
      if (picked.every((j) => distance(size, i, j) >= 4)) picked.push(i);
      if (picked.length === count) return picked;
    }
  }
  return null;
}

/** Makes sure nobody starts without the basics. */
function furnish(tiles: Tile[], size: number, spot: number, random: Random) {
  const near = around(size, spot, 2);
  const ring = near.filter((j) => distance(size, j, spot) === 2);
  Object.assign(tiles[spot], { feature: null, ground: tiles[spot].ground });
  const want: [Feature, number, Ground | null][] = [['ore', 2, 'mountain'], ['fish', 1, 'water'], ['forest', 3, null], ['soil', 3, null]];
  const count = (f: Feature) => near.filter((j) => tiles[j].feature === f).length;
  for (const [feature, amount, ground] of want)
    while (count(feature) < amount) {
      // Empty land first, then woods and fields that can be spared
      const cost = (j: number) => {
        const f = tiles[j].feature;
        const least = want.find((w) => w[0] === f)?.[1] ?? 0;
        return (f ? (ground || count(f) > least ? 1 : 9) : 0) + random() * 0.5;
      };
      const pool = (ground ? ring : near).filter((j) => isLand(tiles[j]) && tiles[j].feature !== feature).map((j) => [cost(j), j]).sort((a, b) => a[0] - b[0]);
      if (!pool.length || pool[0][0] >= 9) break;
      const j = pool[0][1];
      if (ground) tiles[j].ground = ground;
      tiles[j].feature = feature;
    }
}

/** Gives a village room for one strong pairing in its first 8 tiles: a flat tile that touches two sites for the same kind of trade. */
function pairUp(tiles: Tile[], size: number, spot: number, random: Random) {
  const ring = around(size, spot).filter((j) => tiles[j].feature !== 'wonder');
  const food = (j: number) => tiles[j].feature === 'soil' || (tiles[j].ground === 'water' && tiles[j].feature !== 'fish');
  const work = (j: number) => tiles[j].feature === 'ore' || tiles[j].feature === 'forest';
  const flat = ring.filter((j) => isLand(tiles[j]));
  const beside = (i: number, ok: (j: number) => boolean) => around(size, i).filter((j) => ring.includes(j) && ok(j));
  if (flat.some((i) => beside(i, food).length >= 2 || beside(i, work).length >= 2)) return;
  // Otherwise add what is missing where it takes the least
  const options = flat.flatMap((i) => ([[food, 'soil'], [work, 'forest']] as const).map(([ok, feature]) => {
    const have = beside(i, ok).length;
    const spare = beside(i, (j) => isLand(tiles[j]) && !tiles[j].feature);
    return { feature, spare, missing: 2 - have, order: 2 - have + random() * 0.9 };
  })).filter((o) => o.spare.length >= o.missing).sort((a, b) => a.order - b.order);
  const best = options[0];
  if (best) for (const j of best.spare.slice(0, best.missing)) tiles[j].feature = best.feature;
}

export interface Setup { mayor: Mayor; level: Level; map: MapType; seed: number }

export function newGame({ mayor, level, map, seed }: Setup): State {
  const random = seeded(seed);
  const size = SIZE;
  for (;;) {
    const tiles = terrain(map, size, random);
    const spots = sites(tiles, size, VILLAGES, random);
    if (!spots) continue;
    furnish(tiles, size, spots[0], random);
    for (const spot of spots) pairUp(tiles, size, spot, random);

    // Ruins and natural wonders lie between the villages
    const gap = (i: number) => Math.min(...spots.map((p) => distance(size, i, p)));
    const scatter = (feature: Feature, amount: number, near: number, apart: number) => {
      const placed: number[] = [];
      const free = tiles.flatMap((t, i) => (isLand(t) && t.feature !== 'soil' && t.feature !== 'wonder' && gap(i) >= near ? [i] : []));
      for (const i of free.sort(() => random() - 0.5)) {
        if (placed.length >= amount) break;
        if (placed.every((j) => distance(size, i, j) >= apart)) { tiles[i].feature = feature; placed.push(i); }
      }
    };
    scatter('wonder', 3, 2, 4);
    scatter('ruin', Math.round((size * size) / RECIPE[map].ruins), 2, 2);

    const names = [...NAMES].sort(() => random() - 0.5);
    const s: State = {
      seed, map, level, mayor, size, tiles, turn: 1, clock: CLOCK, done: false, coins: 44, roads: [], scouts: [{ at: spots[0], to: null, steps: STEPS }], ideas: [MAYOR[mayor].idea], gifts: 0, seen: '0'.repeat(size * size),
      target: firstTarget(level), offer: null, picks: [], met: [],
      towns: spots.map((at, n) => ({ at, name: n ? names[n] : MAYOR[mayor].city, joined: !n, linked: !n, level: 1, room: 0, perks: [] })),
    };
    spots.forEach((at, n) => {
      Object.assign(tiles[at], { kind: 'hall', feature: null, town: n });
      for (const j of around(size, at)) { tiles[j].town = n; if (tiles[j].feature === 'ruin') tiles[j].feature = null; }
    });
    // Everyone needs a first step: a village a short walk away, and three that a plain road can reach
    s.seen = '1'.repeat(size * size);
    const { cost } = walks(s, spots[0]);
    const near = s.towns.filter((t, n) => n && Math.min(...around(size, t.at).map((j) => cost[j])) <= STEPS + 1).length;
    const roads = s.towns.filter((_, n) => n && roadToTown(s, n)).length;
    s.seen = '0'.repeat(size * size);
    if (near < 1 || roads < 3) continue;
    reveal(s, [spots[0]], 3);
    return s;
  }
}

