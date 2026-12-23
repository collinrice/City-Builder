import { describe, expect, it } from 'vitest';
import { IDEA, IDEAS, INFO, KINDS, LEVELS, MAPS, MAYOR, MAYORS, SMALL_COINS, isMilestone, needFor, perksFor, ruleOf, type Kind } from '../src/game/content';
import { describe as about, explainPlace, explainRoad } from '../src/game/explain';
import { SIZE, VILLAGES, newGame } from '../src/game/mapgen';
import { seeded } from '../src/game/random';
import {
  BRIDGE, CAPITAL_COINS, ROAD_COST, RUIN_COINS, STEPS, act, allowed, around, canPlace, city, cornersOf, earns, endTurn, ends, firstTarget, flanks, freeRow, happiness, ideaCost, landOf, levelFor, linkedCorners, nextPieces, offers, openSides, pickPerk,
  pickTarget, piece, preview, progress, residentsOf, roadPrice, roadToTown, SCOUT_COST, SIDES, rowOf, starsOf, suits, walks, type State, type Tile,
} from '../src/game/rules';
import { sound } from '../src/game/save';
import { TASTES, playGame, playTurn } from '../tools/bot';

/** A meadow with a capital in the middle that owns the 24 tiles around it, and a free village on the right. */
const N = 13;
const HALL = 6 * N + 4;
const OTHER = 6 * N + 10;
function meadow(): State {
  const tile = (): Tile => ({ ground: 'grass', feature: null, town: -1, kind: null, level: 0 });
  const s: State = {
    seed: 1, map: 'river', level: 'easy', mayor: 'marlow', size: N, tiles: Array.from({ length: N * N }, tile), coins: 1000, ideas: IDEAS.filter((i) => !IDEA[i].adds), gifts: 0, seen: '1'.repeat(N * N), turn: 1, clock: 6, roads: [], scouts: [{ at: HALL, to: null, steps: STEPS }],
    towns: [{ at: HALL, name: 'Home', joined: true, linked: true, level: 1, room: 0, perks: [] }, { at: OTHER, name: 'Away', joined: false, linked: false, level: 1, room: 0, perks: [] }],
    target: { goal: 'residents', amount: 999, stars: 1, turns: 3, coins: 10 }, offer: null, picks: [], met: [], done: false,
  };
  for (const [n, at, reach] of [[0, HALL, 2], [1, OTHER, 1]]) for (const j of [at, ...around(N, at, reach)]) s.tiles[j].town = n;
  s.tiles[HALL].kind = s.tiles[OTHER].kind = 'hall';
  return s;
}
/** A tile of the capital with 8 neighbors that are not the hall... except one corner. */
const MID = HALL + N + 1;
const NEAR = around(N, MID).filter((i) => i !== HALL);
const put = (s: State, i: number, kind: Kind, level = kind === 'home' ? 1 : 0) => Object.assign(s.tiles[i], { kind, level });

describe('what the rules say', () => {
  const said = (k: Kind) => [...INFO[k].rule.matchAll(/([+-])\[(\d+)/g)].map((m) => Number(m[1] + m[2]));

  it('homes gain or lose what each building promises, exactly as far as it says', () => {
    const home = HALL - 2;
    const at = { near: home + N, far: HALL + 2, other: OTHER - 1 };
    for (const kind of ['park', 'shop', 'market', 'mine', 'factory', 'school', 'theater'] as const) {
      const change = (i: number) => { const s = meadow(); put(s, home, 'home'); put(s, i, kind); return happiness(s, home); };
      expect(said(kind), kind).toContain(change(at.near));
      expect(change(at.far), `${kind} across town`).toBe(INFO[kind].reach === 'town' ? change(at.near) : 0);
      expect(change(at.other), `${kind} in another town`).toBe(0);
      expect(INFO[kind].rule).toMatch(INFO[kind].reach === 'town' ? /in its town/ : /8 tiles/);
    }
  });

  it('buildings earn what they promise', () => {
    const s = meadow();
    put(s, MID, 'shop');
    NEAR.slice(0, 2).forEach((i) => put(s, i, 'home', 3));
    expect(earns(s, MID)).toBe(3 * said('shop')[0]);
    put(s, NEAR[2], 'shop');
    expect(earns(s, MID)).toBe(3 * said('shop')[0] + said('shop')[1]);
    NEAR.slice(3, 6).forEach((i) => put(s, i, 'shop'));
    expect(earns(s, MID), 'never less than nothing').toBe(0);
    for (const [kind, a, b] of [['factory', 'mine', 'lumber'], ['market', 'farm', 'harbor']] as const) {
      const f = meadow();
      put(f, MID, kind);
      put(f, NEAR[0], a);
      put(f, NEAR[1], b);
      put(f, NEAR[2], 'home');
      expect(earns(f, MID), kind).toBe(2 * said(kind)[0]);
      expect(earns(f, NEAR[0]), a).toBe(said(a)[0]);
      expect(earns(f, NEAR[1]), b).toBe(said(b)[0]);
    }
    const f = meadow();
    put(f, MID, 'harbor');
    NEAR.slice(0, 2).forEach((i) => { f.tiles[i].ground = 'water'; f.tiles[i].feature = 'fish'; });
    expect(earns(f, MID)).toBe(3);
    put(f, MID, 'lumber');
    NEAR.slice(0, 5).forEach((i) => (f.tiles[i].feature = 'forest'));
    expect(earns(f, MID)).toBe(3);
    f.towns[0].level = 4;
    expect(earns(f, HALL)).toBe(4 + CAPITAL_COINS);
    expect(earns(f, OTHER), 'a free village pays nothing').toBe(0);
  });
});

describe('ideas that connect buildings', () => {
  const said = (k: Kind, idea: (typeof IDEAS)[number]) => { const extra = ruleOf(k, [idea]).replace(INFO[k].rule, ''); return Number(/\+\[(\d+)/.exec(extra)?.[1]); };

  it('do what they say, and nothing before they are learned', () => {
    for (const [idea, kind] of [['freshfood', 'farm'], ['boardwalks', 'harbor']] as const) {
      const s = meadow();
      put(s, MID, 'home');
      put(s, NEAR[0], kind);
      expect(happiness(s, MID)).toBe(0);
      s.ideas.push(idea);
      expect(happiness(s, MID), idea).toBe(said(kind, idea));
      expect(IDEA[idea].rule).toContain(`+${said(kind, idea)} happiness`);
    }
    const s = meadow();
    put(s, MID, 'park');
    put(s, NEAR[0], 'shop');
    put(s, NEAR[1], 'theater');
    expect(earns(s, MID)).toBe(0);
    s.ideas.push('fairs');
    expect(earns(s, MID)).toBe(2 * said('park', 'fairs'));
    const f = meadow();
    put(f, MID, 'home');
    put(f, NEAR[0], 'mine');
    put(f, NEAR[1], 'factory');
    expect(happiness(f, MID)).toBe(-3);
    f.ideas.push('clean');
    expect(happiness(f, MID)).toBe(0);
    for (const k of ['mine', 'factory'] as const) expect(ruleOf(k, ['clean'])).not.toContain('-[');
  });

  it('fill the ideas page: three in each of five columns', () => {
    const spots = new Set(IDEAS.map((i) => `${IDEA[i].branch}/${IDEA[i].tier}`));
    expect(spots.size).toBe(15);
    for (const i of IDEAS) if (IDEA[i].needs) expect(IDEA[IDEA[i].needs!].branch).toBe(IDEA[i].branch);
  });
});

describe('homes and towns', () => {
  it('homes grow and shrink at once, as far as happiness and ideas allow', () => {
    const s = meadow();
    act(s, { do: 'place', at: MID, kind: 'home' });
    expect(s.tiles[MID].level).toBe(1);
    const levels = NEAR.slice(0, 5).map((at) => {
      const v = preview(s, at, 'park');
      const before = residentsOf(s, 0);
      const done = act(s, { do: 'place', at, kind: 'park' })!;
      expect(v.residents).toBe(residentsOf(s, 0) - before);
      expect(done.homes.reduce((n, h) => n + h.residents, 0)).toBe(v.residents);
      s.picks = [];
      return s.tiles[MID].level;
    });
    expect(levels).toEqual([2, 2, 3, 3, 4]);
    act(s, { do: 'place', at: NEAR[5], kind: 'factory' });
    expect(s.tiles[MID].level).toBe(3);
    act(s, { do: 'clear', at: NEAR[5] });
    expect(s.tiles[MID].level).toBe(4);
    expect(levelFor(99, [])).toBe(2);
  });

  /** The capital with only its first 8 tiles. */
  const small = () => {
    const s = meadow();
    for (const i of around(N, HALL, 2)) if (!around(N, HALL).includes(i)) s.tiles[i].town = -1;
    return s;
  };

  it('towns level up at once: rows of land, then coins, and a choice every third level', () => {
    const s = small();
    const ring = around(N, HALL);
    expect(landOf(s, 0)).toHaveLength(8);
    act(s, { do: 'place', at: ring[0], kind: 'home' });
    const done = act(s, { do: 'place', at: ring[1], kind: 'home' })!;
    expect(done.grown).toEqual([0]);
    expect(s.towns[0]).toMatchObject({ level: 2, room: 1 });
    expect(s.picks).toEqual([]);
    expect(openSides(s, 0)).toEqual([...SIDES]);
    s.tiles[freeRow(s, 0, 1)[0]].feature = 'ruin';
    const { coins } = s;
    const claimed = act(s, { do: 'grow', town: 0, side: 1 })!;
    expect(claimed.land).toEqual([HALL - N + 2, HALL + 2, HALL + N + 2]);
    expect(s.coins - coins).toBe(RUIN_COINS);
    expect(landOf(s, 0)).toHaveLength(11);
    expect(openSides(s, 0)).toEqual([0, 2, 3]);
    expect(act(s, { do: 'grow', town: 0, side: 0 }), 'one row for each level').toBeNull();
    // Far ahead: four rows in all, the rest is coins
    s.towns[0].level = 1;
    s.towns[0].room = 0;
    s.towns[0].perks = [{ joy: 9 }];
    for (const j of ring.slice(2)) put(s, j, 'home', 4);
    const before = s.coins;
    s.picks = [];
    const far = act(s, { do: 'walk', scout: 0, to: HALL })!;
    const levels = Array.from({ length: s.towns[0].level - 1 }, (_, k) => k + 2);
    const quiet = levels.filter((l) => !isMilestone(l)).length;
    expect(s.picks.map((p) => p.level)).toEqual(levels.filter(isMilestone));
    expect(s.towns[0].room).toBe(3);
    expect(quiet).toBeGreaterThan(3);
    expect(far.gifts).toEqual([{ town: 0, coins: (quiet - 3) * SMALL_COINS }]);
    expect(s.coins - before).toBe((quiet - 3) * SMALL_COINS);
    expect(allowed(s, { do: 'grow', town: 0, side: 0 }), 'the reward comes first').toBe(false);
    pickPerk(s, 0);
    expect(s.coins - before).toBe((quiet - 3) * SMALL_COINS + perksFor(3)[0].coins!);
    const happy = happiness(s, ring[0]);
    pickPerk(s, 1);
    expect(happiness(s, ring[0]) - happy).toBe(perksFor(6)[1].joy);
    s.picks = [];
    for (const side of [0, 2, 3] as const) expect(act(s, { do: 'grow', town: 0, side })!.land).toHaveLength(3);
    expect(landOf(s, 0)).toHaveLength(20);
    for (let l = 2; l < 40; l++) { expect(needFor(l + 1)).toBeGreaterThan(needFor(l)); if (isMilestone(l)) expect(perksFor(l)).toHaveLength(2); }
    expect(needFor(30) - needFor(29)).toBe(needFor(20) - needFor(19));
  });

  it('rows never leave the map or take land from another town', () => {
    expect(rowOf(N, N + 1, 0)).toEqual([]);
    expect(rowOf(N, N + 1, 1)).toHaveLength(3);
    const s = small();
    s.towns[0].room = 1;
    for (const j of rowOf(N, HALL, 1)) s.tiles[j].town = 1;
    expect(openSides(s, 0)).toEqual([0, 2, 3]);
    expect(act(s, { do: 'grow', town: 0, side: 1 })).toBeNull();
    // A neighbor takes the last of the land, so the waiting row turns into coins
    for (const side of SIDES) for (const j of rowOf(N, HALL, side)) s.tiles[j].town = 1;
    const { coins } = s;
    act(s, { do: 'walk', scout: 0, to: HALL });
    expect(s.towns[0].room).toBe(0);
    expect(s.coins - coins).toBe(SMALL_COINS);
  });
});

describe('scouts', () => {
  it('walk a few tiles a turn, clear clouds, find ruins and open villages', () => {
    const s = meadow();
    s.seen = '0'.repeat(N * N);
    s.tiles[HALL + 3].feature = 'ruin';
    const { coins } = s;
    const done = act(s, { do: 'walk', scout: 0, to: OTHER })!;
    expect(done.walked[0].path).toHaveLength(STEPS + 1);
    expect(done.ruins).toEqual([HALL + 3]);
    expect(s.coins - coins).toBe(RUIN_COINS);
    expect(s.seen[HALL + 4]).toBe('1');
    expect(s.towns[1].joined).toBe(false);
    expect(act(s, { do: 'walk', scout: 0, to: OTHER })!.walked, 'no steps left').toEqual([]);
    const next = endTurn(s);
    expect(next.opened).toEqual([1]);
    expect(canPlace(s, OTHER + 1, 'home')).toBe(true);
    expect(s.towns[1].linked).toBe(false);
  });

  it('are slower over water and faster along roads', () => {
    const s = meadow();
    const far = HALL + 4;
    expect(Math.round(walks(s, HALL).cost[far])).toBe(4);
    for (let y = 0; y < N; y++) s.tiles[y * N + 6].ground = 'water';
    expect(Math.round(walks(s, HALL).cost[far])).toBe(5);
    s.roads = [0, 1, 2, 3, 4].map((k) => piece(cornersOf(N, HALL)[0] + k, cornersOf(N, HALL)[0] + k + 1));
    expect(walks(s, HALL).cost[far]).toBeCloseTo(2, 1);
  });

  it('can be hired in any of your towns', () => {
    const s = meadow();
    expect(act(s, { do: 'hire', at: OTHER })).toBeNull();
    const { coins } = s;
    act(s, { do: 'hire', at: HALL });
    expect(coins - s.coins).toBe(SCOUT_COST);
    expect(s.scouts).toHaveLength(2);
  });
});

describe('roads', () => {
  it('run between tiles, take up none, and make a town pay', () => {
    const s = meadow();
    s.towns[1].joined = true;
    const before = JSON.stringify(s.tiles);
    const road = roadToTown(s, 1)!;
    expect(road.pieces).toHaveLength(5);
    expect(road.price).toBe(5 * ROAD_COST);
    expect(roadPrice(s, road.pieces)).toBe(road.price);
    expect(explainRoad(s, road.pieces)).toContain('Away');
    expect(earns(s, OTHER)).toBe(0);
    const done = act(s, { do: 'road', pieces: road.pieces })!;
    expect(done.linked).toEqual([1]);
    expect(earns(s, OTHER)).toBe(1);
    expect(s.coins).toBe(1000 - road.price);
    expect(JSON.stringify(s.tiles)).toBe(before);
    expect(roadToTown(s, 1)).toBeNull();
  });

  it('can be laid piece by piece, but only onwards from the capital', () => {
    const s = meadow();
    s.towns[1].joined = true;
    let at = cornersOf(N, HALL)[1];
    for (let k = 0; k < 5; k++) {
      const next = nextPieces(s, linkedCorners(s));
      expect(next.has(at + 1)).toBe(true);
      expect(act(s, { do: 'road', pieces: [next.get(at + 1)!] })).not.toBeNull();
      at++;
    }
    expect(s.towns[1].linked).toBe(true);
    const loose = piece(2 * (N + 1) + 9, 2 * (N + 1) + 10);
    expect(act(s, { do: 'road', pieces: [loose] })).toBeNull();
    expect(act(s, { do: 'road', pieces: [s.roads[0]] }), 'twice the same').toBeNull();
    expect(act(s, { do: 'road', pieces: [] })).toBeNull();
  });

  it('know which tiles lie beside them', () => {
    for (let i = 0; i < N * N; i++) {
      const [a, b, c, d] = cornersOf(N, i);
      for (const p of [piece(a, b), piece(a, c), piece(b, d), piece(c, d)]) {
        expect(piece(...ends(N, p))).toBe(p);
        const f = flanks(N, p);
        if (f) expect(f).toContain(i);
      }
    }
  });

  it('need Engineering to cross open water, but not to follow the shore', () => {
    const s = meadow();
    s.towns[1].joined = true;
    for (let y = 0; y < N; y++) s.tiles[y * N + 7].ground = s.tiles[y * N + 6].ground = 'water';
    s.ideas = [];
    expect(roadToTown(s, 1)).toBeNull();
    const shore = piece(3 * (N + 1) + 6, 4 * (N + 1) + 6);
    s.roads = [];
    expect(flanks(N, shore)!.map((i) => s.tiles[i].ground).sort()).toEqual(['grass', 'water']);
    s.ideas = ['engineering'];
    expect(roadToTown(s, 1)!.price).toBe((3 + 2 * BRIDGE) * ROAD_COST);
  });
});

describe('goals', () => {
  it('are met at once: more turns, the reward, and three to choose from', () => {
    const s = meadow();
    s.ideas = ['farming'];
    s.target = { goal: 'residents', amount: 2, stars: 2, turns: 3, idea: true };
    const done = act(s, { do: 'place', at: MID, kind: 'home' })!;
    expect(done.met).toEqual(s.met[0]);
    expect(s.clock).toBe(9);
    expect(s.gifts).toBe(1);
    expect(starsOf(s)).toBe(2);
    expect(s.offer!.map((t) => t.stars)).toEqual([1, 2, 3]);
    expect(allowed(s, { do: 'place', at: NEAR[0], kind: 'home' })).toBe(false);
    pickTarget(s, 1);
    expect(allowed(s, { do: 'place', at: NEAR[0], kind: 'home' })).toBe(true);
  });

  it('end the game when the clock runs out', () => {
    const s = meadow();
    for (let t = 6; t > 0; t--) { expect(s.clock).toBe(t); expect(s.done).toBe(false); endTurn(s); }
    expect(s.done).toBe(true);
    expect(act(s, { do: 'place', at: MID, kind: 'home' })).toBeNull();
  });

  for (const level of LEVELS) it(`on ${level} always offer three different things that are still to do`, () => {
    for (let seed = 1; seed <= 8; seed++) {
      const s = newGame({ mayor: MAYORS[seed % 4], level, map: MAPS[seed % 4], seed });
      expect(s.target).toEqual(firstTarget(level));
      const random = seeded(seed);
      while (!s.done && s.turn < 40) {
        playTurn(s, TASTES.bold, random);
        const all = offers(s);
        expect(new Set(all.map((t) => t.goal)).size).toBe(3);
        for (const t of all) {
          expect(progress(t.goal, city(s))).toBeLessThan(t.amount);
          if (t.goal === 'linked') expect(t.amount).toBeLessThanOrEqual(VILLAGES);
        }
        endTurn(s);
      }
    }
  });
});

describe('actions', () => {
  it('refuses what is not allowed, and changes nothing', () => {
    const s = newGame({ mayor: 'marlow', level: 'easy', map: 'river', seed: 3 });
    const before = JSON.stringify(s);
    const theirs = s.tiles.findIndex((t) => t.town > 0 && suits(t, 'home'));
    const free = s.tiles.findIndex((t) => t.town === -1 && suits(t, 'home'));
    for (const at of [theirs, free]) expect(act(s, { do: 'place', at, kind: 'home' })).toBeNull();
    const own = s.tiles.findIndex((t) => t.town === 0 && suits(t, 'home'));
    expect(act(s, { do: 'place', at: own, kind: 'factory' })).toBeNull();
    expect(act(s, { do: 'learn', idea: 'steel' })).toBeNull();
    expect(act(s, { do: 'clear', at: s.towns[0].at })).toBeNull();
    expect(act(s, { do: 'walk', scout: 5, to: 0 })).toBeNull();
    expect(JSON.stringify(s)).toBe(before);
  });

  it('a preview changes nothing and matches what then happens', () => {
    const random = seeded(8);
    for (let seed = 1; seed <= 12; seed++) {
      const s = newGame({ mayor: 'sorrel', level: 'easy', map: MAPS[seed % 4], seed });
      s.clock = 99;
      for (let t = 0; t < 14; t++) { playTurn(s, TASTES.balanced, random); endTurn(s); }
      s.picks = [];
      s.offer = null;
      s.target = { goal: 'residents', amount: 9999, stars: 1, turns: 1 };
      for (const t of s.towns) t.level = 30;
      s.coins = 999;
      s.ideas = [...IDEAS];
      // Homes that were only waiting for an idea grow first, so that they do not count below
      pickTarget(s, 0);
      s.tiles.forEach((_, i) => { if (s.seen[i] === '1') { const a = about(s, i); expect(a.title + a.text).not.toMatch(/undefined|NaN/); } });
      for (const kind of KINDS) {
        const at = s.tiles.findIndex((_, i) => canPlace(s, i, kind));
        if (at < 0) continue;
        const before = JSON.stringify(s);
        const v = preview(s, at, kind);
        expect(explainPlace(s, kind, v)).not.toMatch(/undefined|NaN/);
        expect(JSON.stringify(s)).toBe(before);
        const { income, residents } = city(s);
        const { coins } = s;
        const homes = v.effects.filter((e) => e.happy).map((e) => [e, happiness(s, e.at)] as const);
        expect(act(s, { do: 'place', at, kind })).not.toBeNull();
        expect(city(s).income - income, kind).toBe(v.coins);
        expect(coins - s.coins).toBe(v.cost);
        expect(city(s).residents - residents, `${kind} residents`).toBe(v.residents);
        for (const [e, h] of homes) expect(happiness(s, e.at) - h).toBe(e.happy);
      }
    }
  });

  it('prices stay the same, however much you have', () => {
    const s = meadow();
    s.ideas = [];
    const idea = ideaCost(s, 'farming');
    const { coins } = s;
    NEAR.slice(0, 3).forEach((at) => { act(s, { do: 'place', at, kind: 'park' }); });
    expect(coins - s.coins).toBe(3 * INFO.park.cost);
    act(s, { do: 'learn', idea: 'mining' });
    expect(ideaCost(s, 'farming')).toBe(idea);
    s.gifts = 1;
    expect(ideaCost(s, 'farming')).toBe(0);
  });
});

describe('maps', () => {
  for (const map of MAPS) it(`${map} gives a fair start, the same way every time`, () => {
    for (let seed = 1; seed <= 100; seed++) {
      const setup = { mayor: MAYORS[seed % 4], level: LEVELS[0], map, seed };
      const s = newGame(setup);
      expect(s.size).toBe(SIZE);
      expect(sound(s)).toBe(true);
      if (seed <= 20) expect(JSON.stringify(newGame(setup))).toBe(JSON.stringify(s));
      expect(s.ideas).toEqual([MAYOR[s.mayor].idea]);
      expect(s.towns).toHaveLength(VILLAGES);
      expect(s.tiles.filter((_, i) => canPlace(s, i, 'home')).length, `${seed} has room`).toBeGreaterThanOrEqual(3);
      const { cost } = walks(s, s.towns[0].at);
      expect(Math.min(...s.towns.slice(1).map((t) => cost[t.at])), `${seed} has a village close by`).toBeLessThanOrEqual(STEPS + 4);
      s.seen = '1'.repeat(SIZE * SIZE);
      const roads = s.towns.flatMap((_, n) => roadToTown(s, n)?.price ?? []);
      expect(roads.length, `${seed} has towns to connect`).toBeGreaterThanOrEqual(3);
      // Every village can start one strong pairing on its first land
      for (const t of s.towns) {
        const ring = around(SIZE, t.at);
        const best = (sites: Kind[]) => Math.max(...ring.filter((i) => suits(s.tiles[i], 'shop')).map((i) => around(SIZE, i).filter((k) => ring.includes(k) && sites.some((x) => suits(s.tiles[k], x))).length));
        expect(Math.max(best(['farm', 'harbor']), best(['mine', 'lumber'])), `${seed} ${t.name} has room for a pairing`).toBeGreaterThanOrEqual(2);
      }
      expect(Math.min(...roads), `${seed} has a road it can pay for soon`).toBeLessThanOrEqual(20);
    }
  });
});

for (const map of MAPS) it(`whole games on ${map} follow the rules on every level`, () => {
  for (const level of LEVELS) {
    const s = playGame({ mayor: 'flint', level, map, seed: 77 }, TASTES.bold, (now) => {
      expect(now.coins).toBeGreaterThanOrEqual(0);
      expect(sound(JSON.parse(JSON.stringify(now)))).toBe(true);
    }, (now, a) => {
      // The same move on two copies must be allowed, and end the same way
      const [x, y] = [structuredClone(now), structuredClone(now)];
      expect(allowed(x, a)).toBe(true);
      expect(act(x, a)).toEqual(act(y, a));
      expect(x).toEqual(y);
    }, 40);
    expect(s.tiles.filter((t) => t.kind === 'hall')).toHaveLength(VILLAGES);
    expect(s.turn).toBeGreaterThan(5);
  }
});

it('damaged saved games are refused', () => {
  const s = newGame({ mayor: 'juno', level: 'easy', map: 'desert', seed: 1 });
  expect(sound(JSON.parse(JSON.stringify(s)))).toBe(true);
  expect(sound(null)).toBe(false);
  expect(sound({ ...s, tiles: s.tiles.slice(1) })).toBe(false);
  expect(sound({ ...s, tiles: s.tiles.map((t, i) => (i ? t : { ...t, kind: 'castle' as Kind })) })).toBe(false);
});

it('every idea after the first row builds on one that exists', () => {
  for (const i of IDEAS) expect(IDEA[i].tier === 1 ? !IDEA[i].needs : IDEA[IDEA[i].needs!].tier === IDEA[i].tier - 1).toBe(true);
});
