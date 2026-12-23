/** A test player. It is greedy and looks only one move ahead, but can be told what to care about. */
import { HAPPY, HOMES, IDEA, INFO, TOWNS, TURNS, type Idea, type Kind, type Level, type MapType, type Mayor } from '../src/game/content';
import { newGame } from '../src/game/mapgen';
import { seeded } from '../src/game/random';
import { act, around, buildable, canLearn, canPlace, city, costOf, deadline, endTurn, happiness, ideaCost, landOf, levelFor, pickPerk, pickTarget, preview, progress, residentsOf, roadTo, score, unlocked, type Action, type State, type Target } from '../src/game/rules';

export interface Taste { people: number; coins: number; roads: number; ideas: number; target: number; /** How much its judgment wobbles, 0 to 1. */ noise: number }
export const TASTES: Record<string, Taste> = {
  balanced: { people: 1, coins: 1, roads: 1, ideas: 1, target: 1, noise: 0.05 },
  wide: { people: 0.9, coins: 0.9, roads: 2.2, ideas: 0.8, target: 0.8, noise: 0.05 },
  tall: { people: 1.5, coins: 0.9, roads: 0.35, ideas: 1.2, target: 0.8, noise: 0.05 },
  rich: { people: 0.7, coins: 1.7, roads: 1, ideas: 1, target: 0.7, noise: 0.05 },
  casual: { people: 1, coins: 1, roads: 1, ideas: 1, target: 0.6, noise: 0.6 },
};

/** What a resident is worth in a town: points, plus a share of the next level. */
function worth(s: State, town: number, left: number) {
  const t = s.towns[town];
  const next = TOWNS[t.level];
  if (!next) return 2.2;
  const need = Math.max(1, next.residents - residentsOf(s, town));
  return 2.2 + Math.min(5, (5 + left * 1.2 + 10 + (t.level === 2 ? 12 : 0)) / (need + 2));
}

export function gain(s: State, a: Action, k: Taste): number {
  const left = TURNS - s.turn + 1;
  const c = city(s);
  const goal = s.target.goal;
  const missing = Math.max(0, s.target.amount - progress(goal, c));
  const rush = missing ? k.target * (1.6 + 5 / (deadline(s) - s.turn + 1)) : 0;
  const coin = Math.max(0.15, 1 * k.coins);
  if (a.do === 'place') {
    const v = preview(s, a.at, a.kind);
    const town = s.tiles[a.at].town;
    const each = worth(s, town, left) * k.people + (goal === 'residents' || goal === 'level' ? rush * 1.5 : 0);
    let g = v.coins * (left * coin * 0.9 + 2 + (goal === 'income' ? rush * 3 : 0));
    const steps = (from: number, to: number) => HOMES[Math.min(to, from + Math.max(0, left - 1)) - 1].residents - HOMES[from - 1].residents;
    if (v.happy !== null) {
      const to = levelFor(v.happy, s.ideas);
      g += (2 + steps(1, to)) * each + Math.min(10, v.happy) * 0.8 + (goal === 'happy' && v.happy >= HAPPY ? rush * 5 : 0);
    }
    for (const e of v.effects) if (e.happy) {
      const t = s.tiles[e.at];
      const now = happiness(s, e.at);
      const was = levelFor(now, s.ideas);
      const will = levelFor(now + e.happy, s.ideas);
      const step = (l: number) => HOMES[Math.min(l, t.level + left - 1, 4) - 1].residents;
      g += (step(will) - step(was)) * each + e.happy * 1.3 + (goal === 'happy' ? ((now + e.happy >= HAPPY ? 1 : 0) - (now >= HAPPY ? 1 : 0)) * rush * 5 : 0);
    }
    // Leave the sites that only suit one thing for that thing, and value room to grow
    const f = s.tiles[a.at].feature;
    if (INFO[a.kind].site === 'land' && f) g -= f === 'forest' ? 3 : 2;
    // Homes and producers make future neighbors worth more
    if (a.kind === 'home') g += around(s.size, a.at).filter((j) => s.tiles[j].town === town && !s.tiles[j].kind).length * 0.4;
    if (['farm', 'harbor'].includes(a.kind) && !s.ideas.includes('markets')) g += 1;
    return g;
  }
  if (a.do === 'road') {
    const land = landOf(s, a.town).filter((j) => ['grass', 'sand'].includes(s.tiles[j].ground) || s.tiles[j].feature === 'ore').length;
    return (left * 1.1 + 5 + land * Math.min(4, left * 0.45)) * k.roads + (goal === 'towns' ? rush * 14 : 0);
  }
  if (a.do === 'learn') {
    const { kind, tier } = IDEA[a.idea];
    let g = 5 * tier;
    const mineTiles = s.tiles.flatMap((t, i) => (t.town >= 0 && s.towns[t.town].joined && !t.kind ? [i] : []));
    if (kind) {
      // Try the new building everywhere, and trust the best few places
      s.ideas.push(a.idea);
      const best = mineTiles.filter((i) => canPlace(s, i, kind)).map((i) => gain(s, { do: 'place', at: i, kind }, { ...k, noise: 0 }) - costOf(s, kind) * 0.8).sort((x, y) => y - x).slice(0, 3);
      s.ideas.pop();
      g += best.reduce((n, x) => n + Math.max(0, x), 0) * 0.7;
      if (a.idea === 'farming') g += 6; if (a.idea === 'mining') g += 5;
    } else if (a.idea === 'masonry' || a.idea === 'steel') {
      s.tiles.forEach((t, i) => { if (t.kind === 'home' && t.town >= 0 && s.towns[t.town].joined && left > 1) {
        const h = happiness(s, i); const d = HOMES[levelFor(h, [...s.ideas, a.idea]) - 1].residents - HOMES[levelFor(h, s.ideas) - 1].residents;
        g += d * worth(s, t.town, left) * k.people + (goal === 'residents' ? rush * d * 1.5 : 0) + 1; } });
    } else g += s.towns.filter((t, n) => n && !t.joined && !roadTo(s, n)).length * left * 0.4 * k.roads;
    return g * k.ideas;
  }
  return 0;
}

export function moves(s: State): Action[] {
  const out: Action[] = [];
  for (const kind of buildable) if (unlocked(s, kind) && costOf(s, kind) <= s.coins) s.tiles.forEach((_, i) => { if (canPlace(s, i, kind)) out.push({ do: 'place', at: i, kind }); });
  s.towns.forEach((t, n) => { if (!t.joined && (roadTo(s, n)?.price ?? Infinity) <= s.coins) out.push({ do: 'road', town: n }); });
  for (const idea of Object.keys(IDEA) as Idea[]) if (canLearn(s, idea) && ideaCost(s, idea) <= s.coins) out.push({ do: 'learn', idea });
  return out;
}
const price = (s: State, a: Action) => (a.do === 'place' ? costOf(s, a.kind) : a.do === 'learn' ? ideaCost(s, a.idea) : a.do === 'road' ? roadTo(s, a.town)!.price : 0);

/** How likely a target looks from here, as a share of what is asked. */
function promise(s: State, t: Target, k: Taste) {
  const lean = { residents: k.people, happy: k.people, level: k.people, income: k.coins, towns: k.roads }[t.goal];
  return (progress(t.goal, city(s)) / t.amount) * (0.7 + 0.3 * lean) + (t.reward.idea ? 0.03 : 0);
}

export function playTurn(s: State, k: Taste, random: () => number, watch?: (a: Action, options: number) => void) {
  while (s.picks.length) {
    const t = s.towns[s.picks[0].town];
    const homes = landOf(s, s.picks[0].town).filter((j) => s.tiles[j].kind === 'home').length;
    const perk = TOWNS[s.picks[0].level - 1].perks!;
    const left = TURNS - s.turn;
    const coins = (perk[0].coins ?? 0) + (perk[0].income ?? 0) * left;
    pickPerk(s, coins * k.coins > (perk[1].joy ?? 0) * (homes + 3) * 2.6 * k.people ? 0 : 1);
    void t;
  }
  if (s.offer) pickTarget(s, promise(s, s.offer[0], k) >= promise(s, s.offer[1], k) ? 0 : 1);
  for (let n = 0; n < 40; n++) {
    const left = TURNS - s.turn;
    const coin = left < 1 ? 0.05 : 0.75;
    const list = moves(s).map((a) => ({ a, v: gain(s, a, k) * (1 + (random() - 0.5) * 2 * k.noise) - price(s, a) * coin, p: price(s, a) })).filter((x) => x.v > 0).sort((x, y) => y.v / Math.sqrt(y.p + 2) - x.v / Math.sqrt(x.p + 2));
    if (!list.length) break;
    // How many clearly different things are worth doing about as much?
    const top = list[0].v / Math.sqrt(list[0].p + 2);
    const near = new Set(list.filter((x) => x.v / Math.sqrt(x.p + 2) > top * 0.75).map((x) => (x.a.do === 'place' ? x.a.kind : x.a.do)));
    watch?.(list[0].a, near.size);
    act(s, list[0].a);
  }
}

export function playGame(o: { mayor: Mayor; level: Level; map: MapType; seed: number }, k: Taste, each?: (s: State) => void, watch?: (s: State, a: Action, options: number) => void, endless = false) {
  const s = newGame(o);
  const random = seeded(o.seed + 5);
  while (!s.done) {
    playTurn(s, k, random, (a, n) => watch?.(s, a, n));
    each?.(s);
    if (endless) { const t = s.target; if (s.turn % 5 === 0 && progress(t.goal, city(s)) < t.amount) s.target = { goal: 'towns', amount: 1, reward: {} }; }
    endTurn(s);
  }
  return { s, total: score(s).total };
}
export const kindsOf = (s: State) => s.tiles.reduce<Partial<Record<Kind, number>>>((m, t) => (t.kind ? { ...m, [t.kind]: (m[t.kind] ?? 0) + 1 } : m), {});
