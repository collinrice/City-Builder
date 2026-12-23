/** The game itself: no rendering, no storage. People and the test player play by exactly these rules. */
import { GOALS, HAPPY, HOMES, IDEA, IDEAS, INFO, KINDS, STAGE, TOWNS, TURNS, WIDE, rise, type Goal, type Idea, type Kind, type Level, type MapType, type Mayor, type Perk } from './content';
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
  road: boolean;
}

export interface Town {
  at: number;
  name: string;
  /** Connected to the capital by road, so it is yours. */
  joined: boolean;
  level: number;
  perks: Perk[];
}

export interface Target { goal: Goal; amount: number; reward: { coins?: number; idea?: true } }

export interface State {
  seed: number;
  map: MapType;
  level: Level;
  mayor: Mayor;
  size: number;
  tiles: Tile[];
  /** The first one is the capital. */
  towns: Town[];
  coins: number;
  ideas: Idea[];
  /** Ideas that can be learned for free. */
  gifts: number;
  /** One character per tile: '1' once it has been explored. */
  seen: string;
  /** Score at the end of every turn. */
  history: number[];
  turn: number;
  target: Target;
  /** Two targets to choose from, right after one was met. */
  offer: [Target, Target] | null;
  /** Towns that reached a level and still wait for their reward. */
  picks: { town: number; level: number }[];
  met: Target[];
  done: boolean;
  /** Set when the last target was missed. */
  lost: boolean;
}

export const RUIN_COINS = 8;
export const FILL_COST = 6;
export const CAPITAL_COINS = 3;
export const CLEAR_COST = 3;
/** Coins for each tile of the first road, and how much every town you connect adds to that. */
export const ROAD_COST = 4;
export const ROAD_RISE = 2;
export const BRIDGE = 2;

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

/** The 4 tiles that share an edge. */
export const sides = (size: number, i: number) => around(size, i).filter((j) => i % size === j % size || ((i / size) | 0) === ((j / size) | 0));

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
      case 'mine': add('Mines', -1); break;
      case 'factory': add('Factories', -2); break;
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
      if (!t.joined) break;
      add('Town level', t.level);
      if (!town) add('Capital', CAPITAL_COINS);
      add('Town reward', t.perks.reduce((n, p) => n + (p.income ?? 0), 0));
      break;
    }
    case 'shop': add('Homes around it', near((t) => t.kind === 'home')); break;
    case 'farm': add('Crops', 1); break;
    case 'market': add('Farms and Harbors around it', 2 * near((t) => t.kind === 'farm' || t.kind === 'harbor')); break;
    case 'lumber': add('Lumber', 1); add('Forests around it', near((t) => t.feature === 'forest') >> 1); break;
    case 'mine': add('Ore', 2); break;
    case 'factory': add('Mines and Lumber Camps around it', 3 * near((t) => t.kind === 'mine' || t.kind === 'lumber')); break;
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
  towns: number;
  /** Level of the biggest town. */
  level: number;
  /** All town levels added up. */
  levels: number;
  /** Homes with at least HAPPY happiness. */
  happy: number;
  /** Sum of every home's happiness, between 0 and 10 each. */
  joy: number;
}

export function city(s: State): City {
  const c: City = { residents: 0, income: 0, towns: 0, level: 0, levels: 0, happy: 0, joy: 0 };
  s.tiles.forEach((t, i) => {
    if (!t.kind || !mine(s, i)) return;
    if (t.kind === 'home') {
      const h = happiness(s, i);
      c.residents += residentsAt(t);
      if (h >= HAPPY) c.happy++;
      c.joy += Math.max(0, Math.min(10, h));
    } else c.income += earns(s, i);
  });
  for (const t of s.towns) if (t.joined) { c.towns++; c.levels += t.level; c.level = Math.max(c.level, t.level); }
  return c;
}

export const POINTS = { resident: 2, joy: 1, level: 5, income: 2, idea: [0, 5, 10, 15], target: 20 };

export interface Score { residents: number; happiness: number; towns: number; income: number; ideas: number; targets: number; total: number }

export function score(s: State, c = city(s)): Score {
  const out = {
    residents: c.residents * POINTS.resident, happiness: c.joy * POINTS.joy, towns: c.levels * POINTS.level, income: c.income * POINTS.income,
    ideas: s.ideas.reduce((n, i) => n + POINTS.idea[IDEA[i].tier], 0), targets: s.met.length * POINTS.target,
  };
  return { ...out, total: Object.values(out).reduce((a, b) => a + b, 0) };
}

// --- Targets --------------------------------------------------------------------------

export const progress = (goal: Goal, c: City) => ({ residents: c.residents, towns: c.towns, level: c.level, income: c.income, happy: c.happy })[goal];
/** The turn at whose end the current target is checked. */
export const deadline = (s: State) => Math.ceil(s.turn / STAGE) * STAGE;

/** What each target asks for at turns 5, 10, 15 and 20, by difficulty. */
export const ASK: Record<Level, Record<Goal, [number, number, number, number]>> = {
  easy: { residents: [4, 11, 21, 42], towns: [2, 3, 4, 5], level: [2, 2, 3, 4], income: [7, 16, 28, 42], happy: [1, 2, 5, 9] },
  normal: { residents: [5, 13, 30, 58], towns: [2, 4, 6, 7], level: [2, 2, 3, 4], income: [9, 20, 36, 55], happy: [1, 3, 7, 12] },
  hard: { residents: [6, 17, 38, 78], towns: [2, 5, 7, 8], level: [2, 3, 4, 5], income: [10, 26, 48, 74], happy: [2, 4, 10, 16] },
};

/** Villages that a road could reach with what you know now, yours included. */
function reachable(s: State) {
  const bridges = s.ideas.includes('engineering');
  const seen = new Set<number>([s.towns[0].at]);
  const todo = [s.towns[0].at];
  for (let i = todo.pop(); i !== undefined; i = todo.pop()) for (const j of sides(s.size, i)) if (!seen.has(j) && roadable(s, j, bridges)) { seen.add(j); todo.push(j); }
  return s.towns.filter((t) => t.joined || seen.has(t.at)).length;
}

export function offers(s: State, stage: number): [Target, Target] {
  const random = seeded(s.seed * 31 + stage * 977);
  const c = city(s);
  const most = reachable(s);
  const last = s.met.at(-1)?.goal;
  const pool = GOALS.map((goal) => ({ goal, amount: ASK[s.level][goal][stage] }))
    // A target that is already met, or cannot be, is no choice
    .filter((t) => progress(t.goal, c) < t.amount && (t.goal !== 'towns' || t.amount <= most))
    .map((t) => ({ t, order: random() + (t.goal === last ? 1 : 0) }))
    .sort((a, b) => a.order - b.order)
    .map((x) => x.t);
  // When you are far ahead, ask for more residents and coins than usual
  while (pool.length < 2) {
    const goal = pool[0]?.goal === 'residents' ? 'income' : 'residents';
    pool.push({ goal, amount: Math.ceil((progress(goal, c) * 1.35) / 5) * 5 });
  }
  const coins = [0, 15, 30, 50][stage];
  return [{ ...pool[0], reward: { coins } }, { ...pool[1], reward: s.ideas.length + s.gifts < IDEAS.length ? { idea: true } : { coins } }];
}

export const firstTarget = (level: Level): Target => ({ goal: 'residents', amount: ASK[level].residents[0], reward: { coins: 10 } });

// --- What can be done ---------------------------------------------------------

const count = (s: State, kind: Kind) => s.tiles.reduce((n, t, i) => n + (t.kind === kind && mine(s, i) ? 1 : 0), 0);

export const costOf = (s: State, kind: Kind) => INFO[kind].cost + rise(kind) * count(s, kind);

export const ideaCost = (s: State, idea: Idea) => (s.gifts > 0 ? 0 : [0, 8, 16, 28][IDEA[idea].tier] + 4 * Math.max(0, s.ideas.length - 1));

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

// --- Roads ----------------------------------------------------------------------------

function roadable(s: State, i: number, bridges: boolean) {
  const t = s.tiles[i];
  if (t.feature === 'wonder') return false;
  if (t.town >= 0) return t.ground !== 'water' || !!t.kind || bridges;
  if (t.ground === 'mountain') return bridges && !t.feature;
  return t.ground !== 'water' || bridges;
}

export interface Road { path: number[]; price: number }

export const roadPrice = (s: State) => ROAD_COST + ROAD_RISE * (s.towns.filter((t) => t.joined).length - 1);

/** The cheapest road from any of your towns to a village, or null when there is none yet. */
export function roadTo(s: State, town: number): Road | null {
  const goal = s.towns[town];
  if (goal.joined) return null;
  const bridges = s.ideas.includes('engineering');
  const step = roadPrice(s);
  const n = s.tiles.length;
  const cost = new Array<number>(n).fill(Infinity);
  const from = new Array<number>(n).fill(-1);
  const open: number[] = [];
  s.towns.forEach((t) => { if (t.joined) { cost[t.at] = 0; open.push(t.at); } });
  while (open.length) {
    let k = 0;
    for (let a = 1; a < open.length; a++) if (cost[open[a]] < cost[open[k]]) k = a;
    const i = open.splice(k, 1)[0];
    if (i === goal.at) break;
    for (const j of sides(s.size, i)) {
      const t = s.tiles[j];
      if (!roadable(s, j, bridges) || s.seen[j] !== '1') continue;
      // Another village would have to be connected first
      if (t.town >= 0 && t.town !== town && !s.towns[t.town].joined) continue;
      const wild = t.town < 0 && !t.road;
      const rough = t.ground === 'water' || t.ground === 'mountain';
      // Within towns the way is free. The tiny extra keeps roads short, and on flat ground where there is a choice
      const c = cost[i] + (wild ? step * (rough ? BRIDGE : 1) : 0) + (rough || t.kind ? 0.03 : 0.01);
      if (c < cost[j]) { cost[j] = c; from[j] = i; if (!open.includes(j)) open.push(j); }
    }
  }
  if (cost[goal.at] === Infinity) return null;
  const path: number[] = [];
  for (let i = from[goal.at]; i >= 0 && from[i] >= 0; i = from[i]) path.unshift(i);
  return { path, price: Math.max(step, Math.floor(cost[goal.at])) };
}

// --- Doing it -------------------------------------------------------------------

export type Action =
  | { do: 'place'; at: number; kind: Kind }
  | { do: 'road'; town: number }
  | { do: 'learn'; idea: Idea }
  | { do: 'fill'; at: number }
  | { do: 'clear'; at: number };

export interface Outcome {
  revealed: number[];
  /** Tiles where ruins were found. Each gives RUIN_COINS. */
  ruins: number[];
}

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
  if (a.do === 'place') return costOf(s, a.kind);
  if (a.do === 'learn') return ideaCost(s, a.idea);
  if (a.do === 'road') return roadTo(s, a.town)?.price ?? Infinity;
  return a.do === 'fill' ? FILL_COST : CLEAR_COST;
}

export function allowed(s: State, a: Action): boolean {
  if (s.done || s.offer || s.picks.length || s.coins < priceOf(s, a)) return false;
  if (a.do === 'place') return canPlace(s, a.at, a.kind);
  if (a.do === 'learn') return canLearn(s, a.idea);
  if (a.do === 'road') return true;
  return a.do === 'fill' ? canFill(s, a.at) : canClear(s, a.at);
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
  const nothing: Outcome = { revealed: [], ruins: [] };
  if (a.do === 'learn') {
    if (s.gifts > 0) s.gifts--;
    else s.coins -= ideaCost(s, a.idea);
    s.ideas.push(a.idea);
    return nothing;
  }
  if (a.do === 'road') {
    const { path, price } = roadTo(s, a.town)!;
    s.coins -= price;
    for (const i of path) {
      const t = s.tiles[i];
      // In towns, fields and woods stay: the road runs through them
      if (t.town >= 0) { if (!t.kind && t.ground !== 'mountain') t.road = true; continue; }
      if (t.feature !== 'ruin') t.feature = null;
      if (t.ground === 'mountain') t.ground = flat(s);
      t.road = true;
    }
    const town = s.towns[a.town];
    town.joined = true;
    const land = landOf(s, a.town);
    return { ruins: search(s, [...path, ...land]), revealed: reveal(s, [...path, town.at], 4) };
  }
  s.coins -= priceOf(s, a);
  const t = s.tiles[a.at];
  if (a.do === 'fill') t.ground = flat(s);
  else if (a.do === 'clear') { t.kind = null; t.level = 0; }
  else {
    t.kind = a.kind;
    t.level = a.kind === 'home' ? 1 : 0;
    t.road = false;
    if (t.feature === 'forest') t.feature = null;
  }
  return nothing;
}

export function pickPerk(s: State, which: 0 | 1) {
  const p = s.picks.shift();
  if (!p) return;
  const perk = TOWNS[p.level - 1].perks![which];
  if (perk.coins) s.coins += perk.coins;
  else s.towns[p.town].perks.push(perk);
}

export function pickTarget(s: State, which: 0 | 1) {
  if (!s.offer) return;
  s.target = s.offer[which];
  s.offer = null;
}

// --- Ending a turn ---------------------------------------------------------------------

export interface TurnEnd {
  homes: { at: number; up: boolean }[];
  income: number;
  /** Towns that reached a new level. */
  grown: number[];
  /** Tiles that were added to a town. */
  land: number[];
  revealed: number[];
  ruins: number[];
  /** Whether a target was checked, and how that went. */
  target: { met: boolean; target: Target } | null;
}

/** Homes change, towns level up, coins come in, and every few turns the target is checked. */
export function endTurn(s: State): TurnEnd {
  const homes: TurnEnd['homes'] = [];
  s.tiles.forEach((t, i) => {
    if (t.kind !== 'home' || !mine(s, i)) return;
    const goal = levelFor(happiness(s, i), s.ideas);
    if (goal !== t.level) homes.push({ at: i, up: goal > t.level });
  });
  for (const c of homes) s.tiles[c.at].level += c.up ? 1 : -1;

  const { income } = city(s);
  s.coins += income;

  const out: TurnEnd = { homes, income, grown: [], land: [], revealed: [], ruins: [], target: null };
  s.towns.forEach((t, n) => {
    if (!t.joined || t.level >= TOWNS.length || residentsOf(s, n) < TOWNS[t.level].residents) return;
    t.level++;
    out.grown.push(n);
    s.picks.push({ town: n, level: t.level });
    if (t.level !== WIDE) return;
    // The corners stay out, so 20 tiles in all
    const wide = around(s.size, t.at, 2).filter((j) => s.tiles[j].town < 0 && !(Math.abs((j % s.size) - (t.at % s.size)) === 2 && Math.abs(((j / s.size) | 0) - ((t.at / s.size) | 0)) === 2));
    for (const j of wide) s.tiles[j].town = n;
    out.land.push(...wide);
    out.ruins.push(...search(s, wide));
    out.revealed.push(...reveal(s, [t.at], 5));
  });

  if (s.turn % STAGE === 0) {
    const met = progress(s.target.goal, city(s)) >= s.target.amount;
    out.target = { met, target: s.target };
    if (met) {
      s.met.push(s.target);
      s.coins += s.target.reward.coins ?? 0;
      if (s.target.reward.idea && s.ideas.length + s.gifts < IDEAS.length) s.gifts++;
      if (s.turn < TURNS) s.offer = offers(s, s.turn / STAGE);
    } else s.lost = true;
  }
  s.history.push(score(s).total);
  if (s.lost || s.turn >= TURNS) { s.done = true; s.picks = []; }
  else s.turn++;
  return out;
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
  /** Other buildings whose coins or happiness would change. */
  effects: { at: number; coins: number; happy: number }[];
}

/** What would happen if this were built, without building it. */
export function preview(s: State, i: number, kind: Kind): Preview {
  const t = s.tiles[i];
  const near = INFO[kind].reach === 'town' ? landOf(s, t.town).filter((j) => j !== i) : around(s.size, i);
  const read = () => near.map((j) => {
    const o = s.tiles[j];
    if (!o.kind || !mine(s, j)) return null;
    return o.kind === 'home' ? { coins: 0, happy: happiness(s, j) } : { coins: earns(s, j), happy: 0 };
  });
  const before = read();
  const old = { ...t };
  t.kind = kind;
  t.level = kind === 'home' ? 1 : 0;
  if (t.feature === 'forest') t.feature = null;
  const after = read();
  const own = earns(s, i);
  const happy = kind === 'home' ? happiness(s, i) : null;
  Object.assign(t, old);
  const effects = near.flatMap((at, n) => {
    const a = after[n];
    const b = before[n];
    if (!a || !b) return [];
    const coins = a.coins - b.coins;
    const change = a.happy - b.happy;
    return coins || change ? [{ at, coins, happy: change }] : [];
  });
  return { cost: costOf(s, kind), own, happy, effects, coins: own + effects.reduce((n, e) => n + e.coins, 0) };
}

export const buildable = KINDS.filter((k) => k !== 'hall');
