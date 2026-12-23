/** The game itself: no rendering, no storage. People and the test player play by exactly these rules. */
import { GOALS, HAPPY, HOMES, IDEA, IDEAS, IDEA_COST, INFO, KINDS, SMALL_COINS, isMilestone, needFor, perksFor, type Goal, type Idea, type Kind, type Level, type MapType, type Mayor, type Perk } from './content';
import { seeded } from './random';

export type Ground = 'grass' | 'sand' | 'water' | 'mountain';
export type Feature = 'forest' | 'soil' | 'ore' | 'fish' | 'ruin' | 'wonder';

export interface Tile {
  ground: Ground;
  feature: Feature | null;
  /** Index of the town whose land this is, or -1 in the wild. */
  town: number;
  kind: Kind | null;
  /** Homes only: 1 to 4. */
  level: number;
}

export interface Town {
  at: number;
  name: string;
  /** A scout has been here, so it is yours. */
  joined: boolean;
  /** Connected to the capital by road, so it pays. */
  linked: boolean;
  level: number;
  /** Rows of land it may still claim. */
  room: number;
  perks: Perk[];
}

/** A scout walks on tiles. `to` is where it is going, `steps` what it has left this turn. */
export interface Scout { at: number; to: number | null; steps: number }

export interface Target { goal: Goal; amount: number; stars: 1 | 2 | 3; turns: number; coins?: number; idea?: true; scout?: true }

export interface State {
  seed: number;
  map: MapType;
  level: Level;
  mayor: Mayor;
  size: number;
  tiles: Tile[];
  /** The first one is the capital. */
  towns: Town[];
  scouts: Scout[];
  /** Pieces of road, each on the line between two tiles. See `piece`. */
  roads: number[];
  coins: number;
  ideas: Idea[];
  /** Ideas that can be learned for free. */
  gifts: number;
  /** One character per tile: '1' once it has been explored. */
  seen: string;
  turn: number;
  /** Turns left, this one included. */
  clock: number;
  target: Target;
  /** Goals to choose from, right after one was met. */
  offer: Target[] | null;
  /** Towns that reached a level and still wait for their reward. */
  picks: { town: number; level: number }[];
  met: Target[];
  done: boolean;
}

export const RUIN_COINS = 15;
export const FILL_COST = 10;
export const CLEAR_COST = 5;
export const SCOUT_COST = 24;
export const CAPITAL_COINS = 4;
/** Coins for a piece of road, one tile long. Bridges and mountain roads cost BRIDGE times as much. */
export const ROAD_COST = 2;
export const BRIDGE = 2;
export const STEPS = 3;
/** How far a scout sees. */
export const SIGHT = 2;

// --- Neighbors --------------------------------------------------------------

const rings: number[][][] = [];

/** All tiles within `reach` steps, diagonals included, without the tile itself. */
export function around(size: number, i: number, reach = 1): number[] {
  const key = size * 10 + reach;
  const table = (rings[key] ??= Array.from({ length: size * size }, (_, t) => {
    const x = t % size;
    const y = (t / size) | 0;
    const out: number[] = [];
    for (let b = Math.max(0, y - reach); b <= Math.min(size - 1, y + reach); b++)
      for (let a = Math.max(0, x - reach); a <= Math.min(size - 1, x + reach); a++) if (a !== x || b !== y) out.push(b * size + a);
    return out;
  }));
  return table[i];
}

export const distance = (size: number, a: number, b: number) =>
  Math.max(Math.abs((a % size) - (b % size)), Math.abs(((a / size) | 0) - ((b / size) | 0)));

export const mine = (s: State, i: number) => s.tiles[i].town >= 0 && s.towns[s.tiles[i].town].joined;

// --- What each tile gives ----------------------------------------------------

export interface Reason { text: string; amount: number }

/** Everything that makes a home at `i` happy or unhappy. Pass `why` to collect the reasons. */
export function happiness(s: State, i: number, why?: Reason[]): number {
  let total = 0;
  let water = false;
  const count = why && new Map<string, Reason>();
  const add = (text: string, amount: number) => {
    total += amount;
    if (!count) return;
    const r = count.get(text);
    if (r) r.amount += amount;
    else count.set(text, { text, amount });
  };
  for (const j of around(s.size, i)) {
    const t = s.tiles[j];
    if (t.ground === 'water') water = true;
    if (t.feature === 'forest' && !t.kind) add('Forest', 1);
    else if (t.feature === 'wonder') add('Natural wonder', 3);
    switch (t.kind) {
      case 'park': add('Parks', 2); break;
      case 'shop': add('Shops', 1); break;
      case 'market': add('Markets', 1); break;
      case 'mine': if (!s.ideas.includes('clean')) add('Mines', -1); break;
      case 'factory': if (!s.ideas.includes('clean')) add('Factories', -2); break;
      case 'farm': if (s.ideas.includes('freshfood')) add('Farms', 1); break;
      case 'harbor': if (s.ideas.includes('boardwalks')) add('Harbors', 2); break;
    }
  }
  if (water) add('Near water', 1);
  const { town } = s.tiles[i];
  if (town >= 0) {
    for (const j of around(s.size, s.towns[town].at, 2)) {
      const t = s.tiles[j];
      if (t.town !== town) continue;
      if (t.kind === 'school') add('School', 2);
      else if (t.kind === 'theater') add('Theater', 3);
    }
    const joy = s.towns[town].perks.reduce((n, p) => n + (p.joy ?? 0), 0);
    if (joy) add('Town reward', joy);
  }
  if (count) why!.push(...count.values());
  return total;
}

/** Coins the building at `i` earns each turn. */
export function earns(s: State, i: number, why?: Reason[]): number {
  const { kind, town } = s.tiles[i];
  if (!kind) return 0;
  let total = 0;
  const add = (text: string, amount: number) => {
    total += amount;
    if (why && amount) why.push({ text, amount });
  };
  const near = (test: (t: Tile) => boolean) => around(s.size, i).reduce((n, j) => n + (test(s.tiles[j]) ? 1 : 0), 0);
  switch (kind) {
    case 'hall': {
      const t = s.towns[town];
      if (!t.linked) break;
      add('Town level', t.level);
      if (!town) add('Capital', CAPITAL_COINS);
      add('Town reward', t.perks.reduce((n, p) => n + (p.income ?? 0), 0));
      break;
    }
    case 'shop': {
      const people = Math.floor(around(s.size, i).reduce((n, j) => n + residentsAt(s.tiles[j]), 0) / 3);
      add('Residents around it', people);
      // Other Shops can only take what there is
      add('Other Shops around it', -Math.min(people, 2 * near((t) => t.kind === 'shop')));
      break;
    }
    case 'park': if (s.ideas.includes('fairs')) add('Shops and Theaters around it', 3 * near((t) => t.kind === 'shop' || t.kind === 'theater')); break;
    case 'farm': add('Crops', 1); break;
    case 'market': add('Farms and Harbors around it', 4 * near((t) => t.kind === 'farm' || t.kind === 'harbor')); break;
    case 'lumber': add('Lumber', 1); add('Forests around it', near((t) => t.feature === 'forest') >> 1); break;
    case 'mine': add('Ore', 2); break;
    case 'factory': add('Mines and Lumber Camps around it', 5 * near((t) => t.kind === 'mine' || t.kind === 'lumber')); break;
    case 'harbor': add('Trade', 1); add('Fish around it', near((t) => t.feature === 'fish')); break;
  }
  return total;
}

export const residentsAt = (t: Tile) => (t.kind === 'home' ? HOMES[t.level - 1].residents : 0);

/** The highest level a home could reach at this happiness, with these ideas. */
export function levelFor(happy: number, ideas: readonly Idea[]) {
  let level = 1;
  for (let l = 1; l < HOMES.length; l++) {
    const h = HOMES[l];
    if (happy < h.needs || (h.idea && !ideas.includes(h.idea))) break;
    level = l + 1;
  }
  return level;
}

export const landOf = (s: State, town: number) => around(s.size, s.towns[town].at, 2).filter((j) => s.tiles[j].town === town);
export const residentsOf = (s: State, town: number) => landOf(s, town).reduce((n, j) => n + residentsAt(s.tiles[j]), 0);

// --- Everything together ----------------------------------------------------------

export interface City {
  residents: number;
  income: number;
  /** Towns that are yours, and how many of them have a road to the capital. */
  towns: number;
  linked: number;
  /** Level of the biggest town. */
  level: number;
  /** Homes with at least HAPPY happiness. */
  happy: number;
}

export function city(s: State): City {
  const c: City = { residents: 0, income: 0, towns: 0, linked: 0, level: 0, happy: 0 };
  s.tiles.forEach((t, i) => {
    if (!t.kind || !mine(s, i)) return;
    if (t.kind === 'home') {
      c.residents += residentsAt(t);
      if (happiness(s, i) >= HAPPY) c.happy++;
    } else c.income += earns(s, i);
  });
  for (const t of s.towns) if (t.joined) { c.towns++; if (t.linked) c.linked++; c.level = Math.max(c.level, t.level); }
  return c;
}

// --- Goals ----------------------------------------------------------------------------

export const starsOf = (s: State) => s.met.reduce((n, t) => n + t.stars, 0);
export const progress = (goal: Goal, c: City) => ({ residents: c.residents, linked: c.linked, level: c.level, income: c.income, happy: c.happy })[goal];

/** What a goal asks for: `step` counts the goals you have met, and more for a bold or daring one. */
const EASE: Record<Level, number> = { easy: 0.8, normal: 1, hard: 1.2 };
export function ask(level: Level, goal: Goal, step: number) {
  const k = EASE[level];
  switch (goal) {
    case 'residents': return Math.round(8 * k * 1.78 ** step);
    case 'income': return Math.round(10 * k * 1.63 ** step);
    case 'happy': return Math.max(1, Math.round(1.6 * k * 1.66 ** step));
    case 'level': return Math.round(2.4 + 1.2 * k * step);
    case 'linked': return Math.round(2 + step * 1.05 * k);
  }
}

const TERMS = [{ stars: 1, turns: 3 }, { stars: 2, turns: 3 }, { stars: 3, turns: 4 }] as const;

/** Three different goals: a safe one, a bold one and a daring one. */
export function offers(s: State): Target[] {
  const step = s.met.length;
  const random = seeded(s.seed * 31 + step * 977);
  const c = city(s);
  const last = s.met.at(-1)?.goal;
  const kinds = GOALS.map((goal) => ({ goal, order: random() + (goal === last ? 0.6 : 0) })).sort((a, b) => a.order - b.order).map((x) => x.goal);
  const amount = (goal: Goal, n: number) => {
    // If you are far ahead, a goal still asks for a little more than you have
    const now = progress(goal, c);
    return Math.max(ask(s.level, goal, step + n * 0.75), now + Math.max(1, Math.round(now * 0.12)));
  };
  return TERMS.map((terms, n) => {
    const k = kinds.findIndex((g) => g !== 'linked' || amount(g, n) <= s.towns.length);
    const [goal] = kinds.splice(k, 1);
    const t: Target = { goal, amount: amount(goal, n), ...terms };
    const idea = s.ideas.length + s.gifts < IDEAS.length;
    if (n === 1) t.coins = 20 + step * 12;
    else if (n === 2) {
      if (idea && random() < 0.65) t.idea = true;
      else if (random() < 0.5 && s.scouts.length < 3) t.scout = true;
      else t.coins = 50 + step * 25;
    }
    return t;
  });
}

export const firstTarget = (level: Level): Target => ({ goal: 'residents', amount: ask(level, 'residents', 0), stars: 1, turns: 3, coins: 20 });

// --- What can be done ---------------------------------------------------------

export const ideaCost = (s: State, idea: Idea) => (s.gifts > 0 ? 0 : IDEA_COST[IDEA[idea].tier]);

export const unlocked = (s: State, kind: Kind) => kind !== 'hall' && (!INFO[kind].idea || s.ideas.includes(INFO[kind].idea!));

/** Is this the right sort of ground, wherever it is? */
export function suits(t: Tile, kind: Kind) {
  if (t.kind || t.feature === 'wonder') return false;
  switch (INFO[kind].site) {
    case 'soil': return t.feature === 'soil';
    case 'ore': return t.feature === 'ore';
    case 'water': return t.ground === 'water' && t.feature !== 'fish';
    case 'forest': return t.feature === 'forest';
    default: return t.ground === 'grass' || t.ground === 'sand';
  }
}

export const canPlace = (s: State, i: number, kind: Kind) =>
  mine(s, i) && unlocked(s, kind) && suits(s.tiles[i], kind) && !(INFO[kind].single && landOf(s, s.tiles[i].town).some((j) => s.tiles[j].kind === kind));

export const canLearn = (s: State, idea: Idea) => !s.ideas.includes(idea) && (!IDEA[idea].needs || s.ideas.includes(IDEA[idea].needs!));

/** Water or bare mountain that Engineering can turn into building land. */
export const canFill = (s: State, i: number) => {
  const t = s.tiles[i];
  return mine(s, i) && !t.kind && !t.feature && (t.ground === 'water' || t.ground === 'mountain') && s.ideas.includes('engineering');
};

export const canClear = (s: State, i: number) => mine(s, i) && !!s.tiles[i].kind && s.tiles[i].kind !== 'hall';

// --- Land ---------------------------------------------------------------------------

/** Sides of a town: up, right, down and left on the map grid. */
export type Side = 0 | 1 | 2 | 3;
export const SIDES: readonly Side[] = [0, 1, 2, 3];

/** The three tiles a town would claim on this side. Fewer at the edge of the map. */
export function rowOf(size: number, at: number, side: Side): number[] {
  const x = at % size;
  const y = (at / size) | 0;
  return [-1, 0, 1].flatMap((k) => {
    const [a, b] = [[x + k, y - 2], [x + 2, y + k], [x + k, y + 2], [x - 2, y + k]][side];
    return a >= 0 && b >= 0 && a < size && b < size ? [b * size + a] : [];
  });
}
/** What is still free there. */
export const freeRow = (s: State, town: number, side: Side) => rowOf(s.size, s.towns[town].at, side).filter((j) => s.tiles[j].town < 0);
export const openSides = (s: State, town: number) => SIDES.filter((side) => freeRow(s, town, side).length);

// --- Roads ----------------------------------------------------------------------------
// Roads run along the lines between tiles, from corner to corner, so they never take up a tile.

/** A piece of road between two neighboring corners, as one number. Corners count like tiles, on a grid one wider. */
export const piece = (a: number, b: number) => Math.min(a, b) * 2 + (Math.abs(a - b) === 1 ? 0 : 1);
export const ends = (size: number, p: number): [number, number] => [p >> 1, (p >> 1) + (p & 1 ? size + 1 : 1)];
/** The tiles on both sides of a piece, or null along the edge of the map. */
export function flanks(size: number, p: number): [number, number] | null {
  const x = (p >> 1) % (size + 1);
  const y = Math.floor((p >> 1) / (size + 1));
  if (p & 1) return x < 1 || x >= size || y >= size ? null : [y * size + x - 1, y * size + x];
  return y < 1 || y >= size || x >= size ? null : [(y - 1) * size + x, y * size + x];
}
export function cornersOf(size: number, i: number) {
  const a = Math.floor(i / size) * (size + 1) + (i % size);
  return [a, a + 1, a + size + 1, a + size + 2];
}
function nextCorners(size: number, a: number) {
  const x = a % (size + 1);
  return [x > 0 ? a - 1 : -1, x < size ? a + 1 : -1, a - size - 1, a + size + 1].filter((b) => b >= 0 && b < (size + 1) ** 2);
}

/** Open water or mountains on both sides need Engineering. */
export function rough(s: State, p: number) {
  const f = flanks(s.size, p);
  return !!f && (['water', 'mountain'] as const).some((g) => f.every((i) => s.tiles[i].ground === g && s.tiles[i].kind !== 'harbor'));
}

export interface Road { pieces: number[]; price: number }

/** Every corner a new road could reach, with the cheapest way there. Roads always grow out from the capital's network. */
export function roadsFrom(s: State): Map<number, Road> {
  const best = new Map<number, Road>();
  const open: number[] = [];
  const start = (c: number) => { if (!best.has(c)) { best.set(c, { pieces: [], price: 0 }); open.push(c); } };
  linkedCorners(s).forEach(start);
  const value = (r: Road) => r.price + r.pieces.length * 0.01;
  while (open.length) {
    let k = 0;
    for (let a = 1; a < open.length; a++) if (value(best.get(open[a])!) < value(best.get(open[k])!)) k = a;
    const a = open.splice(k, 1)[0];
    const from = best.get(a)!;
    for (const b of nextCorners(s.size, a)) {
      const p = piece(a, b);
      const price = piecePrice(s, p);
      if (price === Infinity) continue;
      const road = { pieces: [...from.pieces, p], price: from.price + price };
      const old = best.get(b);
      if (old && value(old) <= value(road)) continue;
      best.set(b, road);
      if (!open.includes(b)) open.push(b);
    }
  }
  for (const [c, r] of best) if (!r.pieces.length) best.delete(c);
  return best;
}

/** What one piece costs, or Infinity where none can go. */
export function piecePrice(s: State, p: number) {
  const f = flanks(s.size, p);
  if (!f || s.roads.includes(p) || f.some((i) => s.seen[i] !== '1')) return Infinity;
  if (!rough(s, p)) return ROAD_COST;
  return s.ideas.includes('engineering') ? ROAD_COST * BRIDGE : Infinity;
}

/** The price of a road, laid piece by piece from the network on. Infinity if the pieces do not hang together. */
export function roadPrice(s: State, pieces: number[]) {
  const reached = linkedCorners(s);
  let price = pieces.length && new Set(pieces).size === pieces.length ? 0 : Infinity;
  for (const p of pieces) {
    const [a, b] = ends(s.size, p);
    if (!reached.has(a) && !reached.has(b)) return Infinity;
    reached.add(a).add(b);
    price += piecePrice(s, p);
  }
  return price;
}

/** Where a road could go on from these corners: each next corner, and the piece that leads there. */
export function nextPieces(s: State, from: Iterable<number>): Map<number, number> {
  const out = new Map<number, number>();
  const start = new Set(from);
  for (const a of start) for (const b of nextCorners(s.size, a)) if (!start.has(b) && !out.has(b) && piecePrice(s, piece(a, b)) < Infinity) out.set(b, piece(a, b));
  return out;
}

/** The cheapest road that would connect a town to the capital, or null. */
export function roadToTown(s: State, town: number, all = roadsFrom(s)): Road | null {
  let best: Road | null = null;
  for (const to of cornersOf(s.size, s.towns[town].at)) { const r = all.get(to); if (r && (!best || r.price < best.price)) best = r; }
  return best;
}

/** All corners that hang together with the capital. Your town centers join their own corners. */
export function linkedCorners(s: State) {
  const near = new Map<number, number[]>();
  const join = (a: number, b: number) => { near.set(a, [...(near.get(a) ?? []), b]); near.set(b, [...(near.get(b) ?? []), a]); };
  for (const p of s.roads) join(...ends(s.size, p));
  for (const t of s.towns) if (t.joined) { const [a, ...rest] = cornersOf(s.size, t.at); rest.forEach((b) => join(a, b)); }
  const found = new Set([cornersOf(s.size, s.towns[0].at)[0]]);
  for (const a of found) for (const b of near.get(a) ?? []) found.add(b);
  return found;
}

// --- Scouts -----------------------------------------------------------------------------

/** Tiles that touch a road. Walking from one to the next is twice as fast. */
const beside = (s: State) => new Set(s.roads.flatMap((p) => flanks(s.size, p) ?? []));

/** What a step onto a tile takes. Nobody knows what lies under the clouds. */
function stepCost(s: State, road: Set<number>, from: number, to: number) {
  if (road.has(from) && road.has(to)) return 0.5;
  const t = s.tiles[to];
  return s.seen[to] === '1' && (t.ground === 'water' || t.ground === 'mountain') ? 2 : 1;
}

/** Distance in steps from a tile to every other, and the way there. */
export function walks(s: State, start: number) {
  const road = beside(s);
  const cost = new Array<number>(s.tiles.length).fill(Infinity);
  const from = new Array<number>(s.tiles.length).fill(-1);
  cost[start] = 0;
  const open = [start];
  while (open.length) {
    let k = 0;
    for (let a = 1; a < open.length; a++) if (cost[open[a]] < cost[open[k]]) k = a;
    const i = open.splice(k, 1)[0];
    for (const j of around(s.size, i)) {
      const straight = i % s.size === j % s.size || ((i / s.size) | 0) === ((j / s.size) | 0);
      const c = cost[i] + stepCost(s, road, i, j) + (straight ? 0 : 0.001);
      if (c >= cost[j]) continue;
      cost[j] = c;
      from[j] = i;
      if (!open.includes(j)) open.push(j);
    }
  }
  return { cost, way: (to: number) => { const out: number[] = []; for (let i = to; i !== start && i >= 0; i = from[i]) out.unshift(i); return out; } };
}

/** Walks as far as this turn allows. A last step may be longer than what is left. */
function walk(s: State, n: number, out: Outcome) {
  const u = s.scouts[n];
  const path = [u.at];
  while (u.to !== null && u.steps > 0) {
    const next = walks(s, u.at).way(u.to)[0];
    if (next === undefined) break;
    u.steps = Math.max(0, u.steps - stepCost(s, beside(s), u.at, next));
    u.at = next;
    path.push(next);
    out.revealed.push(...reveal(s, [next], SIGHT));
    out.ruins.push(...search(s, [next]));
    const { town } = s.tiles[next];
    if (town >= 0 && !s.towns[town].joined) {
      s.towns[town].joined = true;
      out.opened.push(town);
      out.revealed.push(...reveal(s, [s.towns[town].at], SIGHT));
    }
    if (u.at === u.to) u.to = null;
  }
  if (path.length > 1) out.walked.push({ scout: n, path });
}

// --- Doing it -------------------------------------------------------------------

export type Action =
  | { do: 'place'; at: number; kind: Kind }
  | { do: 'road'; pieces: number[] }
  | { do: 'hire'; at: number }
  | { do: 'grow'; town: number; side: Side }
  | { do: 'walk'; scout: number; to: number }
  | { do: 'learn'; idea: Idea }
  | { do: 'fill'; at: number }
  | { do: 'clear'; at: number };

/** Everything that happened because of one action. */
export interface Outcome {
  revealed: number[];
  /** Tiles where ruins were found. Each gives RUIN_COINS. */
  ruins: number[];
  walked: { scout: number; path: number[] }[];
  /** Villages that became yours. */
  opened: number[];
  /** Towns that now have a road to the capital. */
  linked: number[];
  /** Homes that changed, and by how many residents. */
  homes: { at: number; residents: number }[];
  /** Towns that reached a new level. */
  grown: number[];
  /** Land that a town claimed. */
  land: number[];
  /** Coins that towns got for a small level. */
  gifts: { town: number; coins: number }[];
  /** The goal that was met. */
  met: Target | null;
}
const nothing = (): Outcome => ({ revealed: [], ruins: [], walked: [], opened: [], linked: [], homes: [], grown: [], land: [], gifts: [], met: null });

export function reveal(s: State, from: number[], reach: number): number[] {
  const seen = s.seen.split('');
  const fresh = [...new Set(from.flatMap((i) => [i, ...around(s.size, i, reach)]))].filter((j) => seen[j] !== '1');
  for (const j of fresh) seen[j] = '1';
  s.seen = seen.join('');
  // A village is found whole
  const whole = s.towns.flatMap((t) => (fresh.includes(t.at) ? around(s.size, t.at).filter((j) => s.seen[j] !== '1') : []));
  return whole.length ? [...fresh, ...reveal(s, whole, 0)] : fresh;
}

export function priceOf(s: State, a: Action): number {
  switch (a.do) {
    case 'place': return INFO[a.kind].cost;
    case 'learn': return ideaCost(s, a.idea);
    case 'road': return roadPrice(s, a.pieces);
    case 'hire': return SCOUT_COST;
    case 'walk': case 'grow': return 0;
    case 'fill': return FILL_COST;
    case 'clear': return CLEAR_COST;
  }
}

export function allowed(s: State, a: Action): boolean {
  if (s.done || s.offer || s.picks.length || s.coins < priceOf(s, a)) return false;
  switch (a.do) {
    case 'place': return canPlace(s, a.at, a.kind);
    case 'learn': return canLearn(s, a.idea);
    case 'road': return true;
    case 'hire': return mine(s, a.at) && s.tiles[a.at].kind === 'hall';
    case 'grow': return !!s.towns[a.town]?.joined && s.towns[a.town].room > 0 && freeRow(s, a.town, a.side).length > 0;
    case 'walk': return !!s.scouts[a.scout] && a.to >= 0 && a.to < s.tiles.length;
    case 'fill': return canFill(s, a.at);
    case 'clear': return canClear(s, a.at);
  }
}

const flat = (s: State) => (s.map === 'desert' ? 'sand' : 'grass') as Ground;

/** Land that is new to a town may hide coins. */
function search(s: State, tiles: number[]) {
  const ruins = tiles.filter((i) => s.tiles[i].feature === 'ruin');
  for (const i of ruins) { s.tiles[i].feature = null; s.coins += RUIN_COINS; }
  return ruins;
}

/** Changes the state. Returns null if the action is not allowed. */
export function act(s: State, a: Action): Outcome | null {
  if (!allowed(s, a)) return null;
  const out = nothing();
  if (a.do === 'learn' && s.gifts > 0) s.gifts--;
  else s.coins -= priceOf(s, a);
  switch (a.do) {
    case 'learn': s.ideas.push(a.idea); break;
    case 'road': s.roads.push(...a.pieces); break;
    case 'hire': s.scouts.push({ at: a.at, to: null, steps: STEPS }); break;
    case 'walk': {
      s.scouts[a.scout].to = a.to === s.scouts[a.scout].at ? null : a.to;
      walk(s, a.scout, out);
      break;
    }
    case 'grow': {
      const row = freeRow(s, a.town, a.side);
      s.towns[a.town].room--;
      for (const j of row) s.tiles[j].town = a.town;
      out.land.push(...row);
      out.ruins.push(...search(s, row));
      out.revealed.push(...reveal(s, row, 1));
      break;
    }
    case 'fill': s.tiles[a.at].ground = flat(s); break;
    case 'clear': Object.assign(s.tiles[a.at], { kind: null, level: 0 }); break;
    case 'place': {
      const t = s.tiles[a.at];
      t.kind = a.kind;
      t.level = a.kind === 'home' ? 1 : 0;
      if (t.feature === 'forest') t.feature = null;
    }
  }
  return settle(s, out);
}

/** Homes, towns and goals react at once to whatever has changed. */
function settle(s: State, out: Outcome): Outcome {
  s.tiles.forEach((t, i) => {
    if (t.kind !== 'home' || !mine(s, i)) return;
    const level = levelFor(happiness(s, i), s.ideas);
    if (level === t.level) return;
    out.homes.push({ at: i, residents: HOMES[level - 1].residents - HOMES[t.level - 1].residents });
    t.level = level;
  });
  s.towns.forEach((t, n) => {
    if (!t.joined) return;
    const people = residentsOf(s, n);
    while (people >= needFor(t.level + 1)) {
      t.level++;
      if (isMilestone(t.level)) s.picks.push({ town: n, level: t.level });
      else t.room++;
      if (!out.grown.includes(n)) out.grown.push(n);
    }
  });
  // Where a town has no room left, it gets coins instead. That can also happen when a neighbor takes the last of it.
  s.towns.forEach((t, n) => {
    const spare = t.room - openSides(s, n).length;
    if (spare <= 0) return;
    t.room -= spare;
    s.coins += spare * SMALL_COINS;
    out.gifts.push({ town: n, coins: spare * SMALL_COINS });
  });
  const side = linkedCorners(s);
  s.towns.forEach((t, n) => {
    if (t.linked || !t.joined || !cornersOf(s.size, t.at).some((c) => side.has(c))) return;
    t.linked = true;
    out.linked.push(n);
  });
  if (!s.offer && progress(s.target.goal, city(s)) >= s.target.amount) {
    const t = s.target;
    out.met = t;
    s.met.push(t);
    s.clock += t.turns;
    s.coins += t.coins ?? 0;
    if (t.idea && s.ideas.length + s.gifts < IDEAS.length) s.gifts++;
    if (t.scout) s.scouts.push({ at: s.towns[0].at, to: null, steps: STEPS });
    s.offer = offers(s);
  }
  return out;
}

export function pickPerk(s: State, which: 0 | 1): Outcome {
  const p = s.picks.shift();
  if (!p) return nothing();
  const perk = perksFor(p.level)[which];
  if (perk.coins) s.coins += perk.coins;
  else s.towns[p.town].perks.push(perk);
  return settle(s, nothing());
}

export function pickTarget(s: State, which: number): Outcome {
  if (s.offer) s.target = s.offer[which];
  s.offer = null;
  return settle(s, nothing());
}

/** Coins come in, the clock runs, and scouts walk on. The game ends when the clock does. */
export function endTurn(s: State): Outcome & { income: number } {
  const { income } = city(s);
  const out = nothing();
  s.coins += income;
  s.clock--;
  if (s.clock <= 0) { s.done = true; return { ...out, income }; }
  s.turn++;
  s.scouts.forEach((u, n) => { u.steps = STEPS; walk(s, n, out); });
  return { ...settle(s, out), income };
}

// --- Previews ---------------------------------------------------------------------

export interface Preview {
  cost: number;
  /** Change in coins per turn. */
  coins: number;
  /** The coins the new building itself earns. */
  own: number;
  /** Happiness a new home would have here. */
  happy: number | null;
  /** Change in residents, in this home and all others. */
  residents: number;
  /** Other buildings whose coins or happiness would change. */
  effects: { at: number; coins: number; happy: number; residents: number }[];
}

/** What would happen if this were built, without building it. */
export function preview(s: State, i: number, kind: Kind): Preview {
  const t = s.tiles[i];
  // The 8 tiles around it always matter, as building on a forest removes the trees
  const near = [...new Set([...around(s.size, i), ...(INFO[kind].reach === 'town' ? landOf(s, t.town) : [])])].filter((j) => j !== i);
  // Homes react to the new building, and Shops one step further react to those homes
  const homes = near.filter((j) => s.tiles[j].kind === 'home' && mine(s, j));
  const spots = [...new Set([...near, ...homes.flatMap((j) => around(s.size, j).filter((k) => s.tiles[k].kind === 'shop'))])].filter((j) => j !== i && s.tiles[j].kind && mine(s, j));
  const read = () => spots.map((j) => (s.tiles[j].kind === 'home' ? { coins: 0, happy: happiness(s, j) } : { coins: earns(s, j), happy: 0 }));
  const before = read();
  const old = { ...t };
  const levels = homes.map((j) => s.tiles[j].level);
  t.kind = kind;
  if (t.feature === 'forest') t.feature = null;
  const happy = kind === 'home' ? happiness(s, i) : null;
  t.level = happy === null ? 0 : levelFor(happy, s.ideas);
  for (const j of homes) s.tiles[j].level = levelFor(happiness(s, j), s.ideas);
  const after = read();
  const own = earns(s, i);
  let residents = residentsAt(t);
  Object.assign(t, old);
  const more = new Map(homes.map((j, n) => {
    const home = s.tiles[j];
    const grown = residentsAt(home);
    home.level = levels[n];
    return [j, grown - residentsAt(home)];
  }));
  const effects = spots.flatMap((at, n) => {
    const coins = after[n].coins - before[n].coins;
    const change = after[n].happy - before[n].happy;
    const people = more.get(at) ?? 0;
    residents += people;
    return coins || change ? [{ at, coins, happy: change, residents: people }] : [];
  });
  return { cost: INFO[kind].cost, own, happy, effects, residents, coins: own + effects.reduce((n, e) => n + e.coins, 0) };
}

export const buildable = KINDS.filter((k) => k !== 'hall');
