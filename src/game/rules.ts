/** The game itself: no rendering, no storage. Rivals and people play by exactly these rules. */
import { HOMES, IDEA, INFO, KINDS, MAYOR, TURNS, rise, type Idea, type Kind, type Level, type MapType, type Mayor } from './content';

export type Ground = 'grass' | 'sand' | 'water' | 'mountain';
export type Feature = 'forest' | 'soil' | 'ore' | 'fish' | 'ruin' | 'wonder';

export interface Tile {
  ground: Ground;
  feature: Feature | null;
  /** Index of the player who owns it, or -1. */
  owner: number;
  kind: Kind | null;
  /** Homes only: 1 to 4. */
  level: number;
}

export interface Player {
  mayor: Mayor;
  human: boolean;
  coins: number;
  ideas: Idea[];
  /** One character per tile: '1' once it has been explored. */
  seen: string;
  /** Score at the start of every turn. */
  history: number[];
}

export interface State {
  seed: number;
  map: MapType;
  level: Level;
  size: number;
  tiles: Tile[];
  players: Player[];
  turn: number;
  done: boolean;
}

export const RUIN_COINS = 8;
export const FILL_COST = 6;
export const HALL_COINS = 4;
export const PEOPLE_PER_COIN = 5;
export const CLEAR_COST = 3;

// --- Neighbors --------------------------------------------------------------

const rings: number[][][] = [];

/** All tiles within `reach` steps, diagonals included, without the tile itself. */
export function around(size: number, i: number, reach = 1): number[] {
  const key = size * 10 + reach;
  let table = rings[key];
  if (!table) {
    table = Array.from({ length: size * size }, (_, t) => {
      const x = t % size;
      const y = (t / size) | 0;
      const out: number[] = [];
      for (let b = Math.max(0, y - reach); b <= Math.min(size - 1, y + reach); b++)
        for (let a = Math.max(0, x - reach); a <= Math.min(size - 1, x + reach); a++) if (a !== x || b !== y) out.push(b * size + a);
      return out;
    });
    rings[key] = table;
  }
  return table[i];
}

/** Do these neighbors share an edge? */
export const beside = (size: number, a: number, b: number) => a % size === b % size || ((a / size) | 0) === ((b / size) | 0);

export const distance = (size: number, a: number, b: number) =>
  Math.max(Math.abs((a % size) - (b % size)), Math.abs(((a / size) | 0) - ((b / size) | 0)));

/** Is there a building of this kind, belonging to the same city, within `reach`? */
function has(s: State, i: number, owner: number, kind: Kind, reach: number) {
  for (const j of around(s.size, i, reach)) {
    const t = s.tiles[j];
    if (t.kind === kind && t.owner === owner) return true;
  }
  return false;
}

// --- What each tile gives ----------------------------------------------------

export interface Reason {
  text: string;
  amount: number;
}

/** Everything that makes a home at `i` happy or unhappy. Pass `why` to collect the reasons. */
export function happiness(s: State, i: number, owner = s.tiles[i].owner, why?: Reason[]): number {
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
    if (t.owner !== owner || !t.kind) continue;
    switch (t.kind) {
      case 'park': add('Parks', 2); break;
      case 'shop': add('Shops', 1); break;
      case 'market': add('Markets', 1); break;
      case 'mine': add('Mines', -1); break;
      case 'factory': add('Factories', -2); break;
      case 'power': add('Power plants', -2); break;
    }
  }
  if (water) add('Beside water', 1);
  let school = false;
  let theater = false;
  let conservatory = false;
  for (const j of around(s.size, i, 2)) {
    const t = s.tiles[j];
    if (t.owner !== owner) continue;
    if (t.kind === 'school') school = true;
    else if (t.kind === 'theater') theater = true;
    else if (t.kind === 'conservatory') conservatory = true;
  }
  if (school) add('School', 2);
  if (theater) add('Theater', 3);
  if (conservatory) add('Conservatory', 3);
  if (count) why!.push(...count.values());
  return total;
}

/** Coins the building at `i` earns each turn, without taxes. */
export function earns(s: State, i: number, why?: Reason[]): number {
  const { kind, owner } = s.tiles[i];
  if (!kind) return 0;
  let total = 0;
  const add = (text: string, amount: number) => {
    total += amount;
    if (why && amount) why.push({ text, amount });
  };
  const near = (reach: number, test: (t: Tile) => number) => {
    let n = 0;
    for (const j of around(s.size, i, reach)) {
      const t = s.tiles[j];
      if (t.owner === owner && t.kind) n += test(t);
    }
    return n;
  };
  switch (kind) {
    case 'hall': add('City Hall', HALL_COINS); break;
    case 'shop': add('Homes next to it', near(1, (t) => (t.kind === 'home' ? 1 : 0))); break;
    case 'farm': add('Crops', 2); break;
    case 'market': add('Stalls', 1); add('Farms and harbors next to it', near(1, (t) => (t.kind === 'farm' || t.kind === 'harbor' ? 1 : 0))); break;
    case 'station': add('Homes within 2 tiles', near(2, (t) => (t.kind === 'home' ? 1 : 0))); break;
    case 'lumber': {
      add('Lumber', 1);
      let trees = 0;
      for (const j of around(s.size, i)) if (s.tiles[j].feature === 'forest') trees++;
      add('Forests next to it', trees >> 1);
      break;
    }
    case 'mine': add('Ore', 3); break;
    case 'factory': add('Mines and lumber camps next to it', near(1, (t) => (t.kind === 'mine' || t.kind === 'lumber' ? 2 : 0))); break;
    case 'harbor': {
      add('Trade', 1);
      let fish = 0;
      for (const j of around(s.size, i)) if (s.tiles[j].feature === 'fish') fish++;
      add('Fish next to it', fish);
      break;
    }
    case 'hotel': {
      let water = false;
      let wonder = false;
      for (const j of around(s.size, i)) {
        if (s.tiles[j].ground === 'water') water = true;
        if (s.tiles[j].feature === 'wonder') wonder = true;
      }
      add('Parks next to it', near(1, (t) => (t.kind === 'park' ? 1 : 0)));
      if (water) add('Beside water', 2);
      if (wonder) add('Natural wonder', 3);
      break;
    }
    case 'lighthouse': add('Passing ships', 2); break;
    case 'conservatory': add('Visitors', 2); break;
    case 'bazaar': {
      const kinds = new Set<Kind>();
      near(2, (t) => (kinds.add(t.kind!), 0));
      add('Different buildings within 2 tiles', kinds.size);
      break;
    }
    case 'foundry': add('Industry within 2 tiles', near(2, (t) => (t.kind === 'mine' || t.kind === 'lumber' || t.kind === 'factory' ? 2 : 0))); break;
  }
  if ((kind === 'shop' || kind === 'market' || kind === 'factory') && has(s, i, owner, 'power', 2)) add('Electric power', 1);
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

// --- The whole city ----------------------------------------------------------

export interface City {
  residents: number;
  land: number;
  /** Coins per turn from buildings. */
  trade: number;
  /** Coins per turn from residents. */
  taxes: number;
  income: number;
  /** Sum of every home's happiness, between 0 and 10 each. */
  joy: number;
  homes: number;
}

export function city(s: State, p: number): City {
  let residents = 0;
  let land = 0;
  let trade = 0;
  let joy = 0;
  let homes = 0;
  s.tiles.forEach((t, i) => {
    if (t.owner !== p) return;
    land++;
    if (!t.kind) return;
    if (t.kind === 'home') {
      homes++;
      residents += residentsAt(t);
      joy += joyOf(happiness(s, i, p));
    } else trade += earns(s, i);
  });
  const taxes = Math.floor(residents / PEOPLE_PER_COIN);
  return { residents, land, trade, taxes, income: trade + taxes, joy, homes };
}

export const joyOf = (happy: number) => Math.max(0, Math.min(10, happy));

export const POINTS = { resident: 2, trade: 2, land: 1, joy: 1, idea: [0, 5, 10, 15] };

export interface Score {
  residents: number;
  happiness: number;
  trade: number;
  land: number;
  ideas: number;
  total: number;
}

export function score(s: State, p: number, c = city(s, p)): Score {
  const residents = c.residents * POINTS.resident;
  const land = c.land * POINTS.land;
  const trade = c.trade * POINTS.trade;
  const happy = c.joy * POINTS.joy;
  const ideas = s.players[p].ideas.reduce((n, i) => n + POINTS.idea[IDEA[i].tier], 0);
  return { residents, happiness: happy, trade, land, ideas, total: residents + trade + land + happy + ideas };
}

// --- What can be done ---------------------------------------------------------

const count = (s: State, p: number, kind: Kind) => s.tiles.reduce((n, t) => n + (t.owner === p && t.kind === kind ? 1 : 0), 0);

export const costOf = (s: State, p: number, kind: Kind) => INFO[kind].cost + rise(kind) * count(s, p, kind);

export const ideaCost = (player: Player, idea: Idea) => [0, 6, 14, 26][IDEA[idea].tier] + 5 * Math.max(0, player.ideas.length - 1);

export function unlocked(player: Player, kind: Kind) {
  if (kind === 'hall') return false;
  const { idea, single } = INFO[kind];
  if (single) return MAYOR[player.mayor].special === kind;
  return !idea || player.ideas.includes(idea);
}

/** Everything this mayor could ever build, in menu order. */
export const catalog = (player: Player) => KINDS.filter((k) => k !== 'hall' && (!INFO[k].single || MAYOR[player.mayor].special === k));

/** Is this the right sort of ground, whoever owns it? */
export function suits(t: Tile, kind: Kind) {
  if (t.kind && t.kind !== 'outpost') return false;
  if (t.kind === 'outpost' && kind === 'outpost') return false;
  if (t.feature === 'wonder') return false;
  switch (INFO[kind].site) {
    case 'soil': return t.feature === 'soil';
    case 'ore': return t.feature === 'ore';
    case 'water': return t.ground === 'water' && t.feature !== 'fish';
    case 'forest': return t.feature === 'forest';
    case 'shore': return t.ground !== 'mountain' && t.feature !== 'fish';
    default: return t.ground === 'grass' || t.ground === 'sand';
  }
}

export function canPlace(s: State, p: number, i: number, kind: Kind) {
  const t = s.tiles[i];
  return t.owner === p && unlocked(s.players[p], kind) && suits(t, kind) && !(INFO[kind].single && count(s, p, kind));
}

export const canLearn = (player: Player, idea: Idea) => {
  const { needs } = IDEA[idea];
  return !player.ideas.includes(idea) && (!needs || player.ideas.includes(needs));
};

/** Water or bare mountain that Engineering can turn into building land. */
export const canFill = (s: State, p: number, i: number) => {
  const t = s.tiles[i];
  return t.owner === p && !t.kind && !t.feature && (t.ground === 'water' || t.ground === 'mountain') && s.players[p].ideas.includes('engineering');
};

export const canClear = (s: State, p: number, i: number) => {
  const t = s.tiles[i];
  return t.owner === p && !!t.kind && t.kind !== 'hall';
};

/** Free tiles that a building here would add to the city. */
export const claimsFrom = (s: State, i: number, reach: number) =>
  around(s.size, i, reach || 1).filter((j) => s.tiles[j].owner === -1 && (reach || beside(s.size, i, j)));

// --- Doing it -------------------------------------------------------------------

export type Action =
  | { do: 'place'; at: number; kind: Kind }
  | { do: 'learn'; idea: Idea }
  | { do: 'fill'; at: number }
  | { do: 'clear'; at: number };

export interface Outcome {
  claimed: number[];
  revealed: number[];
  /** Tiles where ruins were found. Each gives RUIN_COINS. */
  ruins: number[];
}

export function reveal(s: State, p: number, i: number, reach: number): number[] {
  const player = s.players[p];
  const seen = player.seen.split('');
  const fresh = [i, ...around(s.size, i, reach)].filter((j) => seen[j] !== '1');
  if (!fresh.length) return fresh;
  for (const j of fresh) seen[j] = '1';
  player.seen = seen.join('');
  return fresh;
}

export function claim(s: State, p: number, i: number, reach: number): Outcome {
  const claimed = claimsFrom(s, i, reach);
  const ruins: number[] = [];
  for (const j of claimed) {
    const t = s.tiles[j];
    t.owner = p;
    if (t.feature === 'ruin') {
      t.feature = null;
      s.players[p].coins += RUIN_COINS;
      ruins.push(j);
    }
  }
  return { claimed, ruins, revealed: reveal(s, p, i, Math.max(1, reach) + 2) };
}

export function priceOf(s: State, p: number, a: Action): number {
  if (a.do === 'place') return costOf(s, p, a.kind);
  if (a.do === 'learn') return ideaCost(s.players[p], a.idea);
  return a.do === 'fill' ? FILL_COST : CLEAR_COST;
}

export function allowed(s: State, p: number, a: Action): boolean {
  if (s.done || s.players[p].coins < priceOf(s, p, a)) return false;
  if (a.do === 'place') return canPlace(s, p, a.at, a.kind);
  if (a.do === 'learn') return canLearn(s.players[p], a.idea);
  return a.do === 'fill' ? canFill(s, p, a.at) : canClear(s, p, a.at);
}

/** Changes the state. Returns null if the action is not allowed. */
export function act(s: State, p: number, a: Action): Outcome | null {
  if (!allowed(s, p, a)) return null;
  const player = s.players[p];
  player.coins -= priceOf(s, p, a);
  const nothing: Outcome = { claimed: [], revealed: [], ruins: [] };
  if (a.do === 'learn') {
    player.ideas.push(a.idea);
    return nothing;
  }
  const t = s.tiles[a.at];
  if (a.do === 'fill') {
    t.ground = s.map === 'desert' ? 'sand' : 'grass';
    return nothing;
  }
  if (a.do === 'clear') {
    t.kind = null;
    t.level = 0;
    return nothing;
  }
  t.kind = a.kind;
  t.level = a.kind === 'home' ? 1 : 0;
  if (t.feature === 'forest') t.feature = null;
  return claim(s, p, a.at, INFO[a.kind].claims);
}

/** Homes grow or shrink by at most one level each turn. Returns the tiles that changed. */
export function grow(s: State, p: number): { at: number; up: boolean }[] {
  const { ideas } = s.players[p];
  const changes: { at: number; up: boolean }[] = [];
  s.tiles.forEach((t, i) => {
    if (t.owner !== p || t.kind !== 'home') return;
    const goal = levelFor(happiness(s, i, p), ideas);
    if (goal !== t.level) changes.push({ at: i, up: goal > t.level });
  });
  for (const c of changes) s.tiles[c.at].level += c.up ? 1 : -1;
  return changes;
}

/** What happens when a mayor ends a turn: homes change, then the coins come in. */
export function settle(s: State, p: number) {
  const changes = grow(s, p);
  const { income } = city(s, p);
  s.players[p].coins += income;
  s.players[p].history.push(score(s, p).total);
  return { changes, income };
}

/** Call once every mayor has finished the turn. */
export function nextTurn(s: State) {
  if (s.turn >= TURNS) s.done = true;
  else s.turn++;
}

// --- Previews ---------------------------------------------------------------------

export interface Preview {
  cost: number;
  /** Change in coins per turn, taxes from new residents not included. */
  coins: number;
  /** The coins the new building itself earns. */
  own: number;
  /** Happiness a new home would have here. */
  happy: number | null;
  /** Other buildings whose coins or happiness would change. */
  effects: { at: number; coins: number; happy: number }[];
  claims: number[];
}

/** What would happen if this were built, without building it. */
export function preview(s: State, p: number, i: number, kind: Kind): Preview {
  const t = s.tiles[i];
  const near = around(s.size, i, 2);
  const read = () => near.map((j) => {
    const o = s.tiles[j];
    if (o.owner !== p || !o.kind) return null;
    return o.kind === 'home' ? { coins: 0, happy: happiness(s, j, p) } : { coins: earns(s, j), happy: 0 };
  });
  const before = read();
  const old = { ...t };
  t.kind = kind;
  t.level = kind === 'home' ? 1 : 0;
  if (t.feature === 'forest') t.feature = null;
  const after = read();
  const own = earns(s, i);
  const happy = kind === 'home' ? happiness(s, i, p) : null;
  Object.assign(t, old);
  const effects = near.flatMap((at, n) => {
    const a = after[n];
    const b = before[n];
    if (!a || !b) return [];
    const coins = a.coins - b.coins;
    const change = a.happy - b.happy;
    return coins || change ? [{ at, coins, happy: change }] : [];
  });
  return {
    cost: costOf(s, p, kind), own, happy, effects,
    coins: own + effects.reduce((n, e) => n + e.coins, 0),
    claims: claimsFrom(s, i, INFO[kind].claims),
  };
}
