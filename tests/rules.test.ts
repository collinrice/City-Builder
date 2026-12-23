import { describe, expect, it } from 'vitest';
import { HOMES, IDEA, IDEAS, INFO, KINDS, LEVELS, MAPS, MAYOR, MAYORS, STAGE, TOWNS, TURNS, WIDE, type Kind } from '../src/game/content';
import { describe as about, explainPlace } from '../src/game/explain';
import { SIZE, VILLAGES, newGame } from '../src/game/mapgen';
import { seeded } from '../src/game/random';
import {
  CAPITAL_COINS, act, allowed, around, canPlace, city, costOf, deadline, earns, endTurn, firstTarget, happiness, ideaCost, landOf, levelFor, offers, pickPerk, pickTarget, preview, progress, roadPrice, roadTo, score, sides, suits,
  type State, type Tile,
} from '../src/game/rules';
import { sound } from '../src/game/save';
import { TASTES, playGame, playTurn } from '../tools/bot';

/** A meadow with a capital in the middle that owns the 24 tiles around it, and a free village on the right. */
const N = 13;
const HALL = 6 * N + 4;
const OTHER = 6 * N + 10;
function meadow(): State {
  const tile = (): Tile => ({ ground: 'grass', feature: null, town: -1, kind: null, level: 0, road: false });
  const s: State = {
    seed: 1, map: 'river', level: 'easy', mayor: 'marlow', size: N, tiles: Array.from({ length: N * N }, tile), coins: 1000, ideas: [...IDEAS], gifts: 0, seen: '1'.repeat(N * N), history: [], turn: 1,
    towns: [{ at: HALL, name: 'Home', joined: true, level: 1, perks: [] }, { at: OTHER, name: 'Away', joined: false, level: 1, perks: [] }],
    target: { goal: 'residents', amount: 1, reward: { coins: 10 } }, offer: null, picks: [], met: [], done: false, lost: false,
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
    NEAR.slice(0, 3).forEach((i) => put(s, i, 'home'));
    expect(earns(s, MID)).toBe(3 * said('shop')[0]);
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

describe('homes and towns', () => {
  it('homes grow one step a turn, as far as happiness and ideas allow', () => {
    const s = meadow();
    put(s, MID, 'home');
    NEAR.slice(0, 5).forEach((i) => put(s, i, 'park'));
    const levels = [1, 2, 3, 4].map(() => { endTurn(s); s.picks = []; return s.tiles[MID].level; });
    expect(levels).toEqual([2, 3, 4, 4]);
    expect(levelFor(99, [])).toBe(2);
    expect(levelFor(HOMES[2].needs, ['masonry'])).toBe(3);
  });

  it('a town levels up once it has the residents, offers a reward, and grows its land', () => {
    const s = meadow();
    for (const i of around(N, HALL, 2)) if (!around(N, HALL).includes(i)) s.tiles[i].town = -1;
    around(N, HALL).slice(0, 6).forEach((i) => put(s, i, 'home', 2));
    around(N, HALL).slice(6).forEach((i) => put(s, i, 'school'));
    expect(landOf(s, 0)).toHaveLength(8);
    endTurn(s);
    expect(s.towns[0].level).toBe(2);
    expect(s.picks).toEqual([{ town: 0, level: 2 }]);
    expect(allowed(s, { do: 'learn', idea: 'steel' }), 'the reward comes first').toBe(false);
    const { coins } = s;
    pickPerk(s, 0);
    expect(s.coins - coins).toBe(TOWNS[1].perks![0].coins);
    endTurn(s);
    expect(s.towns[0].level).toBe(WIDE);
    expect(landOf(s, 0)).toHaveLength(20);
    const home = around(N, HALL)[0];
    const happy = happiness(s, home);
    pickPerk(s, 1);
    expect(happiness(s, home) - happy).toBe(TOWNS[2].perks![1].joy);
  });
});

describe('roads', () => {
  it('cost what they say, take the shortest way, and bring the village with its land', () => {
    const s = meadow();
    const road = roadTo(s, 1)!;
    expect(road.path.filter((i) => s.tiles[i].town < 0)).toHaveLength(2);
    expect(road.price).toBe(2 * roadPrice(s));
    [HALL, ...road.path, OTHER].reduce((a, b) => { expect(sides(N, a)).toContain(b); return b; });
    const spot = OTHER + 1;
    expect(canPlace(s, spot, 'home')).toBe(false);
    act(s, { do: 'road', town: 1 });
    expect(s.coins).toBe(1000 - road.price);
    expect(canPlace(s, spot, 'home')).toBe(true);
    expect(roadTo(s, 1)).toBeNull();
    expect(roadPrice(s)).toBeGreaterThan(road.price / 2);
  });

  it('need Engineering to cross water', () => {
    const s = meadow();
    for (let y = 0; y < N; y++) s.tiles[y * N + 7].ground = 'water';
    s.ideas = [];
    expect(roadTo(s, 1)).toBeNull();
    s.ideas = ['engineering'];
    expect(roadTo(s, 1)!.price).toBe(3 * roadPrice(s));
  });
});

describe('targets', () => {
  it('are checked on their turn: met gives the reward and a choice, missed ends the game', () => {
    for (const ok of [true, false]) {
      const s = meadow();
      put(s, MID, 'home');
      s.ideas = ['farming'];
      s.target = { goal: 'residents', amount: ok ? 2 : 50, reward: { idea: true } };
      for (let t = 1; t < STAGE; t++) { expect(endTurn(s).target).toBeNull(); expect(deadline(s)).toBe(STAGE); }
      expect(endTurn(s).target!.met).toBe(ok);
      expect(s.done).toBe(!ok);
      expect(s.lost).toBe(!ok);
      expect(s.gifts).toBe(ok ? 1 : 0);
      if (!ok) continue;
      expect(s.offer).toHaveLength(2);
      expect(allowed(s, { do: 'place', at: NEAR[0], kind: 'home' })).toBe(false);
      pickTarget(s, 1);
      expect(allowed(s, { do: 'place', at: NEAR[0], kind: 'home' })).toBe(true);
    }
  });

  it('always offer two different things that are still to do', () => {
    for (let seed = 1; seed <= 12; seed++) for (const level of LEVELS) {
      const s = newGame({ mayor: MAYORS[seed % 4], level, map: MAPS[seed % 4], seed });
      expect(s.target).toEqual(firstTarget(level));
      const random = seeded(seed);
      while (!s.done) {
        playTurn(s, TASTES.balanced, random);
        for (const stage of [1, 2, 3]) {
          const [a, b] = offers(s, stage);
          expect(a.goal).not.toBe(b.goal);
          for (const t of [a, b]) {
            expect(progress(t.goal, city(s))).toBeLessThan(t.amount);
            if (t.goal === 'towns') expect(t.amount).toBeLessThanOrEqual(VILLAGES);
          }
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
    expect(act(s, { do: 'road', town: 0 })).toBeNull();
    expect(JSON.stringify(s)).toBe(before);
  });

  it('a preview changes nothing and matches what then happens', () => {
    const random = seeded(8);
    for (let seed = 1; seed <= 12; seed++) {
      const s = newGame({ mayor: 'sorrel', level: 'easy', map: MAPS[seed % 4], seed });
      s.target.amount = 0;
      for (let t = 0; t < 14 && !s.done; t++) { playTurn(s, TASTES.balanced, random); if (s.turn % STAGE === 0) s.target = { goal: 'towns', amount: 1, reward: {} }; endTurn(s); }
      s.picks = [];
      s.offer = null;
      s.coins = 999;
      s.ideas = [...IDEAS];
      s.tiles.forEach((_, i) => { if (s.seen[i] === '1') { const a = about(s, i); expect(a.title + a.text).not.toMatch(/undefined|NaN/); } });
      for (const kind of KINDS) {
        const at = s.tiles.findIndex((_, i) => canPlace(s, i, kind));
        if (at < 0) continue;
        const before = JSON.stringify(s);
        const v = preview(s, at, kind);
        expect(explainPlace(s, kind, v)).not.toMatch(/undefined|NaN/);
        expect(JSON.stringify(s)).toBe(before);
        const { income } = city(s);
        const { coins } = s;
        const homes = v.effects.filter((e) => e.happy).map((e) => [e, happiness(s, e.at)] as const);
        expect(act(s, { do: 'place', at, kind })).not.toBeNull();
        expect(city(s).income - income, kind).toBe(v.coins);
        expect(coins - s.coins).toBe(v.cost);
        for (const [e, h] of homes) expect(happiness(s, e.at) - h).toBe(e.happy);
      }
    }
  });

  it('prices rise with each building and idea', () => {
    const s = meadow();
    s.ideas = ['farming'];
    const [home, idea] = [costOf(s, 'home'), ideaCost(s, 'mining')];
    put(s, MID, 'home');
    s.ideas.push('markets');
    expect(costOf(s, 'home')).toBeGreaterThan(home);
    expect(ideaCost(s, 'mining')).toBeGreaterThan(idea);
    s.gifts = 1;
    expect(ideaCost(s, 'mining')).toBe(0);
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
      const roads = s.towns.flatMap((_, n) => { const r = n ? roadTo(s, n) : null; return r ? [r.price] : []; });
      expect(roads.length, `${seed} has roads to choose from`).toBeGreaterThanOrEqual(2);
      expect(Math.min(...roads), `${seed} has a road it can pay for soon`).toBeLessThanOrEqual(20);
    }
  });
});

it('whole games follow the rules on every map and level', () => {
  for (const map of MAPS) for (const level of LEVELS) {
    let copy: State | null = null;
    const { s, total } = playGame({ mayor: 'flint', level, map, seed: 77 }, TASTES.balanced, (now) => {
      expect(now.coins).toBeGreaterThanOrEqual(0);
      expect(sound(JSON.parse(JSON.stringify(now)))).toBe(true);
      copy = null;
    }, (now, a) => {
      // The same move on a copy must be allowed, and end the same way
      if (copy) expect(copy).toEqual(now);
      copy = structuredClone(now);
      expect(allowed(copy, a)).toBe(true);
      act(copy, a);
    }, true);
    expect(s.turn).toBe(TURNS);
    expect(s.tiles.filter((t) => t.kind === 'hall')).toHaveLength(VILLAGES);
    expect(total).toBe(score(s).total);
    expect(total).toBeGreaterThan(100);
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
