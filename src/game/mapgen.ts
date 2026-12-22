import { MAPS, MAYOR, MAYORS, type Level, type MapType, type Mayor } from './content';
import { around, claim, distance, type Feature, type Ground, type State, type Tile } from './rules';
import { noise, seeded, type Random } from './random';

/** Board size for a number of rivals. */
export const SIZES = [12, 12, 14, 16];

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
  river: { water: 0.1, mountain: 0.09, forest: 0.22, soil: 0.16, ore: 0.5, fish: 0.22, ruins: 36 },
  islands: { water: 0.42, mountain: 0.05, forest: 0.24, soil: 0.14, ore: 0.7, fish: 0.17, ruins: 40 },
  highlands: { water: 0.06, mountain: 0.24, forest: 0.34, soil: 0.1, ore: 0.36, fish: 0.25, ruins: 36 },
  desert: { water: 0.07, mountain: 0.12, forest: 0.1, soil: 0.13, ore: 0.55, fish: 0.3, ruins: 20 },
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
  const tiles: Tile[] = Array.from({ length: n }, () => ({ ground: 'grass', feature: null, owner: -1, kind: null, level: 0 }));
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

/** Starting spots that are far apart, on land, with room to build. */
function spots(tiles: Tile[], size: number, count: number, random: Random): number[] | null {
  const room = (i: number) => around(size, i, 2).filter((j) => isLand(tiles[j])).length;
  const good = tiles.flatMap((t, i) => {
    const edge = Math.min(i % size, (i / size) | 0, size - 1 - (i % size), size - 1 - ((i / size) | 0));
    return isLand(t) && edge >= 2 && room(i) >= 13 ? [i] : [];
  });
  let best: number[] | null = null;
  let bestGap = Math.max(4, Math.floor(size * (count === 2 ? 0.55 : count === 3 ? 0.5 : 0.44)));
  for (let t = 0; t < 300 && good.length >= count; t++) {
    const pick = Array.from({ length: count }, () => good[Math.floor(random() * good.length)]);
    let gap = Infinity;
    for (let a = 0; a < count; a++) for (let b = 0; b < a; b++) gap = Math.min(gap, distance(size, pick[a], pick[b]));
    if (gap >= bestGap && (gap > bestGap || !best)) {
      best = pick;
      bestGap = gap;
    }
  }
  return best;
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

export interface Setup {
  mayor: Mayor;
  rivals: number;
  level: Level;
  map: MapType;
  seed: number;
  /** For simulations: who plays, in order, all run by the computer. */
  mayors?: Mayor[];
}

export function newGame({ mayor, rivals, level, map, seed, mayors }: Setup): State {
  const random = seeded(seed);
  const size = SIZES[mayors ? mayors.length - 1 : rivals];
  const others = MAYORS.filter((m) => m !== mayor).sort(() => random() - 0.5);
  const cast = mayors ?? [mayor, ...others.slice(0, rivals)];
  let tiles: Tile[];
  let starts: number[] | null;
  do {
    tiles = terrain(map, size, random);
    starts = spots(tiles, size, cast.length, random);
  } while (!starts);
  for (const i of starts) furnish(tiles, size, i, random);

  // Ruins and natural wonders lie away from every start
  const far = (gap: number) => tiles.flatMap((t, i) => (isLand(t) && t.feature !== 'soil' && starts!.every((p) => distance(size, i, p) >= gap) ? [i] : []));
  const scatter = (feature: Feature, amount: number, gap: number, apart: number) => {
    const placed: number[] = [];
    for (const i of far(gap).sort(() => random() - 0.5)) {
      if (placed.length >= amount) break;
      if (placed.every((j) => distance(size, i, j) >= apart) && tiles[i].feature !== 'wonder') {
        tiles[i].feature = feature;
        placed.push(i);
      }
    }
  };
  scatter('wonder', cast.length, 4, 4);
  scatter('ruin', Math.round((size * size) / RECIPE[map].ruins), 3, 3);

  const s: State = {
    seed, map, level, size, tiles, turn: 1, done: false,
    players: cast.map((m, p) => ({
      mayor: m, human: !mayors && p === 0, coins: 14 + p * 2, ideas: [MAYOR[m].idea], seen: '0'.repeat(size * size), history: [],
    })),
  };
  starts.forEach((i, p) => {
    s.tiles[i].kind = 'hall';
    s.tiles[i].owner = p;
    s.tiles[i].feature = null;
    claim(s, p, i, 1);
  });
  return s;
}

export const randomMap = (random: Random) => MAPS[Math.floor(random() * MAPS.length)];
