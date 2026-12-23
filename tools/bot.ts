/** A test player. It is greedy and looks only one move ahead, but can be told what to care about. */
import { HAPPY, HOMES, IDEA, INFO, needFor, perksFor, type Idea, type Kind, type Level, type MapType, type Mayor } from '../src/game/content';
import { newGame } from '../src/game/mapgen';
import { seeded } from '../src/game/random';
import {
  act, around, buildable, canLearn, canPlace, city, earns, endTurn, happiness, ideaCost, landOf, levelFor, pickPerk, pickTarget, preview, progress, residentsOf, roadToTown, roadsFrom, SCOUT_COST, freeRow, openSides, unlocked, walks,
  type Action, type City, type State, type Target,
} from '../src/game/rules';

export interface Taste { people: number; coins: number; roads: number; ideas: number; target: number; /** Scouts it wants. */ scouts: number; /** Which goal it picks: always this many stars, or the most promising one. */ stars: 1 | 2 | 3 | null; /** How much its judgment wobbles, 0 to 1. */ noise: number }
const BASE: Taste = { people: 1, coins: 1, roads: 1, ideas: 1, target: 1, scouts: 1, stars: null, noise: 0.05 };
export const TASTES: Record<string, Taste> = {
  balanced: BASE,
  wide: { ...BASE, people: 0.9, roads: 2, scouts: 2 },
  tall: { ...BASE, people: 1.4, roads: 0.4 },
  rich: { ...BASE, people: 0.8, coins: 1.6 },
  safe: { ...BASE, stars: 1 },
  bold: { ...BASE, stars: 2 },
  daring: { ...BASE, stars: 3 },
  casual: { ...BASE, target: 0.6, noise: 0.6 },
};

/** Turns ahead that count. The end is never certain, so the far future matters less. */
const AHEAD = 7;

/** What a resident is worth in a town: something by itself, plus a share of the next level. */
function worth(s: State, town: number) {
  const { level } = s.towns[town];
  const need = Math.max(1, needFor(level + 1) - residentsOf(s, town));
  return 1.6 + Math.min(5, (AHEAD + 12) / (need + 2));
}

export function gain(s: State, a: Action, k: Taste, c = city(s)): number {
  const { goal } = s.target;
  const missing = Math.max(0, s.target.amount - progress(goal, c));
  const rush = missing ? k.target * (1.5 + 8 / (s.clock + 0.5)) : 0;
  if (a.do === 'place') {
    const v = preview(s, a.at, a.kind);
    const { town } = s.tiles[a.at];
    const top = goal === 'level' && s.towns[town].level === c.level;
    const each = worth(s, town) * k.people + (goal === 'residents' ? rush : top ? rush * 0.8 : 0);
    let g = v.coins * (AHEAD * k.coins + (goal === 'income' ? rush * 2 : 0)) + v.residents * each;
    if (v.happy !== null) g += Math.min(10, v.happy) * 0.6 + (goal === 'happy' && v.happy >= HAPPY ? rush * 5 : 0);
    for (const e of v.effects) if (e.happy) {
      const now = happiness(s, e.at);
      g += e.happy * 1.1 + (goal === 'happy' ? ((now + e.happy >= HAPPY ? 1 : 0) - (now >= HAPPY ? 1 : 0)) * rush * 5 : 0);
    }
    // Leave the sites that only suit one thing for that thing, and value room to grow
    const f = s.tiles[a.at].feature;
    if (INFO[a.kind].site === 'land' && f) g -= f === 'forest' ? 3 : 2;
    if (a.kind === 'home') g += around(s.size, a.at).filter((j) => s.tiles[j].town === town && !s.tiles[j].kind).length * 0.4;
    if (['farm', 'harbor'].includes(a.kind) && !s.ideas.includes('markets')) g += 1;
    return g;
  }
  if (a.do === 'learn') {
    const { kind, tier } = IDEA[a.idea];
    let g = 4 * tier;
    const free = s.tiles.flatMap((t, i) => (t.town >= 0 && s.towns[t.town].joined && !t.kind ? [i] : []));
    if (kind) {
      const price = INFO[kind].cost;
      // Try the new building everywhere, and trust the best few places
      s.ideas.push(a.idea);
      const best = free.filter((i) => canPlace(s, i, kind)).map((i) => gain(s, { do: 'place', at: i, kind }, k, c) - price * 0.8).sort((x, y) => y - x).slice(0, 3);
      s.ideas.pop();
      g += best.reduce((n, x) => n + Math.max(0, x), 0) * 0.7 + 5;
    } else if (a.idea === 'masonry' || a.idea === 'steel') {
      s.tiles.forEach((t, i) => { if (t.kind === 'home' && t.town >= 0 && s.towns[t.town].joined) {
        const h = happiness(s, i); const d = HOMES[levelFor(h, [...s.ideas, a.idea]) - 1].residents - HOMES[levelFor(h, s.ideas) - 1].residents;
        g += d * (worth(s, t.town) * k.people + (goal === 'residents' ? rush : 0)) + 1; } });
    } else if (IDEA[a.idea].adds) {
      const read = () => s.tiles.reduce((v, t, i) => {
        if (!t.kind || t.town < 0 || !s.towns[t.town].joined) return v;
        if (t.kind !== 'home') return v + earns(s, i) * AHEAD * k.coins;
        const h = happiness(s, i);
        return v + h * 1.1 + HOMES[levelFor(h, s.ideas) - 1].residents * worth(s, t.town) * k.people;
      }, 0);
      const before = read();
      s.ideas.push(a.idea);
      const after = read();
      s.ideas.pop();
      // What stands already counts, and some more will follow
      g += (after - before) * 1.3;
    } else g += s.towns.filter((t, n) => t.joined && !t.linked && !roadToTown(s, n)).length * AHEAD * k.roads;
    return g * k.ideas;
  }
  if (a.do === 'hire') return s.scouts.length < k.scouts && s.towns.some((t) => !t.joined) ? 40 : 0;
  return 0;
}

const linkGain = (s: State, n: number, k: Taste, c: City) => {
  const t = s.towns[n];
  const pay = t.level + t.perks.reduce((x, p) => x + (p.income ?? 0), 0);
  const short = s.target.amount - progress(s.target.goal, c);
  return (pay * AHEAD * 1.1 + 3) * k.roads + (s.target.goal === 'linked' && short > 0 ? k.target * (10 + 40 / (s.clock + 0.5)) : s.target.goal === 'income' && short > 0 ? k.target * pay * 5 : 0);
};

export function moves(s: State, k: Taste) {
  const c = city(s);
  const out: { a: Action; v: number; p: number }[] = [];
  const add = (a: Action, p: number) => { if (p <= s.coins) out.push({ a, p, v: gain(s, a, k, c) }); };
  for (const kind of buildable) if (unlocked(s, kind)) { const p = INFO[kind].cost; if (p <= s.coins) s.tiles.forEach((_, i) => { if (canPlace(s, i, kind)) add({ do: 'place', at: i, kind }, p); }); }
  const roads = s.towns.some((t) => t.joined && !t.linked) ? roadsFrom(s) : undefined;
  s.towns.forEach((t, n) => {
    if (!t.joined || t.linked) return;
    const r = roadToTown(s, n, roads);
    if (r && r.price <= s.coins) out.push({ a: { do: 'road', pieces: r.pieces }, v: linkGain(s, n, k, c), p: r.price });
  });
  for (const idea of Object.keys(IDEA) as Idea[]) if (canLearn(s, idea)) add({ do: 'learn', idea }, ideaCost(s, idea));
  add({ do: 'hire', at: s.towns[0].at }, SCOUT_COST);
  return out;
}

/** How likely a goal looks from here, as a share of what is asked. */
function promise(s: State, t: Target, k: Taste) {
  if (k.stars) return t.stars === k.stars ? 1 : 0;
  const lean = { residents: k.people, happy: k.people, level: k.people, income: k.coins, linked: k.roads }[t.goal];
  const share = progress(t.goal, city(s)) / t.amount;
  // Bolder when there is time to spare
  return share * (0.7 + 0.3 * lean) + t.stars * 0.06 * Math.min(2, s.clock / 5) + (t.idea ? 0.05 : 0);
}

/** Sends idle scouts to the nearest village, ruin or cloud. */
function scouting(s: State) {
  s.scouts.forEach((u, n) => {
    if (u.to !== null || u.steps <= 0) return;
    const { cost } = walks(s, u.at);
    const taken = new Set(s.scouts.map((o) => o.to));
    let best = -1;
    let worst = Infinity;
    s.tiles.forEach((t, i) => {
      if (i === u.at || taken.has(i)) return;
      const village = t.town >= 0 && !s.towns[t.town].joined && s.seen[i] === '1';
      const v = village ? cost[i] - 3 : t.feature === 'ruin' && s.seen[i] === '1' ? cost[i] - 1 : s.seen[i] !== '1' ? cost[i] + 1 : Infinity;
      if (v < worst) { worst = v; best = i; }
    });
    if (best >= 0) act(s, { do: 'walk', scout: n, to: best });
  });
}

function choose(s: State, k: Taste) {
  while (s.picks.length || s.offer) {
    if (s.picks.length) {
      const { town, level } = s.picks[0];
      const homes = landOf(s, town).filter((j) => s.tiles[j].kind === 'home').length;
      const [a, b] = perksFor(level);
      const coins = (a.coins ?? 0) + (a.income ?? 0) * AHEAD * (s.towns[town].linked ? 1 : 0.6);
      pickPerk(s, coins * k.coins > (b.joy ?? 0) * (homes + 3) * 2.2 * k.people ? 0 : 1);
    } else {
      const best = s.offer!.map((t, n) => [promise(s, t, k), n]).sort((x, y) => y[0] - x[0])[0][1];
      pickTarget(s, best);
    }
  }
}

/** Claims waiting land on the side that offers most. */
function claim(s: State) {
  s.towns.forEach((t, n) => {
    while (t.joined && t.room > 0) {
      const value = (j: number) => { const { ground, feature } = s.tiles[j]; return feature === 'ruin' ? 5 : feature === 'wonder' ? 1 : feature ? 2.2 : ground === 'water' ? 1.2 : ground === 'mountain' ? 0.2 : 2; };
      const side = openSides(s, n).map((x) => [freeRow(s, n, x).reduce((v, j) => v + value(j), 0), x] as const).sort((x, y) => y[0] - x[0])[0][1];
      if (!act(s, { do: 'grow', town: n, side })) return;
      choose(s, BASE);
    }
  });
}

export function playTurn(s: State, k: Taste, random: () => number, watch?: (a: Action, options: number) => void) {
  choose(s, k);
  scouting(s);
  for (let n = 0; n < 60; n++) {
    choose(s, k);
    claim(s);
    // Coins are worth less the more of them lie around
    const { income } = city(s);
    const coin = 0.75 / (1 + Math.max(0, s.coins - income * 1.3) / (income + 5));
    const rate = (x: { v: number; p: number }) => x.v / Math.sqrt(x.p + 2);
    const list = moves(s, k).map((x) => ({ ...x, v: x.v * (1 + (random() - 0.5) * 2 * k.noise) - x.p * coin })).filter((x) => x.v > 0).sort((x, y) => rate(y) - rate(x));
    if (!list.length) break;
    // How many clearly different things are worth doing about as much?
    const near = new Set(list.filter((x) => rate(x) > rate(list[0]) * 0.75).map((x) => (x.a.do === 'place' ? x.a.kind : x.a.do)));
    watch?.(list[0].a, near.size);
    if (!act(s, list[0].a)) throw new Error(`refused: ${JSON.stringify(list[0].a)}`);
  }
  choose(s, k);
}

export function playGame(o: { mayor: Mayor; level: Level; map: MapType; seed: number }, k: Taste, each?: (s: State) => void, watch?: (s: State, a: Action, options: number) => void, longest = 60) {
  const s = newGame(o);
  const random = seeded(o.seed + 5);
  while (!s.done && s.turn < longest) {
    playTurn(s, k, random, (a, n) => watch?.(s, a, n));
    each?.(s);
    endTurn(s);
  }
  return s;
}
export const kindsOf = (s: State) => s.tiles.reduce<Partial<Record<Kind, number>>>((m, t) => (t.kind ? { ...m, [t.kind]: (m[t.kind] ?? 0) + 1 } : m), {});
