import { describe, expect, it } from 'vitest';
import { STYLE, playTurn } from '../src/game/ai';
import { HOMES, IDEA, IDEAS, INFO, KINDS, LEVELS, MAPS, MAYOR, MAYORS, TILES, TURNS, type Kind } from '../src/game/content';
import { explainPlace } from '../src/game/explain';
import { SIZES, newGame } from '../src/game/mapgen';
import { seeded } from '../src/game/random';
import { HALL_COINS, act, allowed, around, canPlace, city, costOf, earns, happiness, ideaCost, levelFor, nextTurn, preview, score, settle, suits, type State, type Tile } from '../src/game/rules';
import { sound } from '../src/game/save';

/** An empty, fully owned meadow for trying out rules. */
function meadow(size = 7): State {
  const tile = (): Tile => ({ ground: 'grass', feature: null, owner: 0, kind: null, level: 0 });
  const player = { mayor: 'marlow' as const, human: true, coins: 1000, ideas: [...IDEAS], seen: '1'.repeat(size * size), history: [] };
  return { seed: 1, map: 'river', level: 'easy', size, tiles: Array.from({ length: size * size }, tile), players: [player, { ...player, mayor: 'juno', ideas: [] }], turn: 1, done: false };
}
const MID = 24;
const put = (s: State, i: number, kind: Kind, level = kind === 'home' ? 1 : 0) => Object.assign(s.tiles[i], { kind, level });
const NEAR = around(7, MID);

describe('what the rules say', () => {
  /** The numbers in a building's text, in order. */
  const said = (k: Kind) => [...INFO[k].rule.matchAll(/([+-])\[(\d+)/g)].map((m) => Number(m[1] + m[2]));

  it('homes gain or lose what each building promises', () => {
    for (const [kind, reach] of [['park', 1], ['shop', 1], ['market', 1], ['mine', 1], ['factory', 1], ['power', 1], ['school', 2], ['theater', 2], ['conservatory', 2]] as const) {
      const s = meadow();
      const before = happiness(s, MID);
      put(s, MID + reach, kind);
      const change = happiness(s, MID) - before;
      expect(said(kind), kind).toContain(change);
      put(s, MID + reach, 'hall');
      put(s, MID + reach + 1, kind);
      if (MID + reach + 1 < 28) expect(happiness(s, MID), `${kind} out of reach`).toBe(before);
    }
  });

  it('buildings earn what they promise', () => {
    const s = meadow();
    put(s, MID, 'shop');
    NEAR.slice(0, 3).forEach((i) => put(s, i, 'home'));
    expect(earns(s, MID)).toBe(3 * said('shop')[0]);
    put(s, NEAR[4], 'power');
    expect(earns(s, MID)).toBe(3 + said('power')[0]);
    put(s, NEAR[5], 'power');
    expect(earns(s, MID), 'a second plant adds nothing').toBe(4);

    const f = meadow();
    put(f, MID, 'factory');
    put(f, NEAR[0], 'mine');
    put(f, NEAR[1], 'lumber');
    expect(earns(f, MID)).toBe(2 * said('factory')[0]);
    expect(earns(f, NEAR[0])).toBe(said('mine')[0]);
    put(f, NEAR[2], 'farm');
    expect(earns(f, NEAR[2])).toBe(said('farm')[0]);
    put(f, NEAR[3], 'hall');
    expect(earns(f, NEAR[3])).toBe(HALL_COINS);
    expect(said('hall')[0]).toBe(HALL_COINS);
    for (const k of ['lighthouse', 'conservatory'] as const) {
      put(f, NEAR[4], k);
      expect(said(k)).toContain(earns(f, NEAR[4]));
    }
  });

  it('texts name exactly the tiles that are claimed or affected', () => {
    const far = (i: number) => Math.max(Math.abs((i % 7) - 3), Math.abs(Math.floor(i / 7) - 3));
    for (const kind of KINDS) {
      const { claims, reach, rule } = INFO[kind];
      const wild = meadow();
      wild.tiles.forEach((t, i) => { if (i !== MID) t.owner = -1; });
      if (kind !== 'hall') expect(preview(wild, 0, MID, kind).claims.length, `${kind} claims`).toBe(TILES[claims]);
      // Put every other thing at every distance, and see how far away anything still changes
      let seen = 0;
      const others: ((t: Tile) => void)[] = [
        ...KINDS.map((k) => (t: Tile) => { t.kind = k; t.level = k === 'home' ? 1 : 0; }),
        ...(['fish', 'wonder', 'forest'] as const).map((f) => (t: Tile) => { t.feature = f; }), (t: Tile) => { t.ground = 'water'; },
      ];
      for (const change of others) for (const i of [MID + 1, MID + 2, MID + 3, MID + 8, MID + 16, MID + 24]) {
        const s = meadow();
        put(s, MID, kind);
        change(s.tiles[i]);
        if (change === others.at(-2)) change(s.tiles[around(7, i).find((j) => far(j) === far(i))!]);
        const both = [earns(s, MID), happiness(s, MID), earns(s, i), happiness(s, i)];
        const alone = structuredClone(s);
        Object.assign(alone.tiles[i], { kind: null, level: 0, feature: null, ground: 'grass' });
        if (change === others.at(-2)) alone.tiles.forEach((t) => (t.feature = null));
        const without = structuredClone(s);
        Object.assign(without.tiles[MID], { kind: null, level: 0 });
        const mine = kind === 'home' ? happiness(alone, MID) !== both[1] : earns(alone, MID) !== both[0];
        const other = s.tiles[i].kind === 'home' ? happiness(without, i) !== both[3] : !!s.tiles[i].kind && earns(without, i) !== both[2];
        // A power plant two tiles from a shop is the plant's reach, not the shop's
        const longer = s.tiles[i].kind && INFO[s.tiles[i].kind!].reach > reach;
        if ((mine || other) && !longer) seen = Math.max(seen, far(i));
      }
      if (reach) expect(rule, kind).toContain(`${TILES[reach]} tiles`);
      // Farms and the like do nothing by themselves; the buildings that count them say so
      if (reach) expect(seen, `${kind} reach`).toBe(reach);
      if (claims && kind !== 'outpost' && kind !== 'lighthouse') expect(rule, kind).toMatch(/Claims all/);
      if (claims) expect(rule, kind).toContain(claims === 1 ? '8 tiles' : '24');
    }
  });

  it('only your own buildings count', () => {
    const s = meadow();
    put(s, MID, 'home');
    put(s, NEAR[0], 'park');
    expect(happiness(s, MID)).toBe(2);
    s.tiles[NEAR[0]].owner = 1;
    expect(happiness(s, MID)).toBe(0);
  });
});

describe('homes', () => {
  it('grow one step a turn, as far as happiness and ideas allow', () => {
    const s = meadow();
    put(s, MID, 'home');
    NEAR.slice(0, 5).forEach((i) => put(s, i, 'park'));
    const levels = [1, 2, 3, 4].map(() => { settle(s, 0); return s.tiles[MID].level; });
    expect(levels).toEqual([2, 3, 4, 4]);
    expect(levelFor(99, [])).toBe(2);
    expect(levelFor(HOMES[2].needs, ['masonry'])).toBe(3);
    NEAR.slice(0, 5).forEach((i) => put(s, i, 'factory'));
    settle(s, 0);
    expect(s.tiles[MID].level).toBe(3);
  });
});

describe('actions', () => {
  it('refuses what is not allowed, and changes nothing', () => {
    const s = newGame({ mayor: 'marlow', rivals: 1, level: 'easy', map: 'river', seed: 3 });
    const before = JSON.stringify(s);
    const theirs = s.tiles.findIndex((t) => t.owner === 1 && !t.kind);
    const free = s.tiles.findIndex((t) => t.owner === -1);
    for (const at of [theirs, free]) expect(act(s, 0, { do: 'place', at, kind: 'home' })).toBeNull();
    const own = s.tiles.findIndex((t) => t.owner === 0 && suits(t, 'home'));
    expect(act(s, 0, { do: 'place', at: own, kind: 'factory' })).toBeNull();
    expect(act(s, 0, { do: 'learn', idea: 'steel' })).toBeNull();
    expect(act(s, 0, { do: 'clear', at: s.tiles.findIndex((t) => t.owner === 0 && t.kind === 'hall') })).toBeNull();
    expect(JSON.stringify(s)).toBe(before);
  });

  it('a preview changes nothing and matches what then happens', () => {
    const random = seeded(8);
    for (let seed = 1; seed <= 12; seed++) {
      const s = newGame({ mayor: 'sorrel', rivals: 1, level: 'hard', map: MAPS[seed % 4], seed });
      for (let t = 0; t < 14; t++) { s.players.forEach((_, p) => { playTurn(s, p, STYLE.normal, random); settle(s, p); }); nextTurn(s); }
      s.players[0].coins = 999;
      s.players[0].ideas = [...IDEAS];
      for (const kind of KINDS) {
        const at = s.tiles.findIndex((_, i) => canPlace(s, 0, i, kind));
        if (at < 0) continue;
        const before = JSON.stringify(s);
        const v = preview(s, 0, at, kind);
        expect(explainPlace(s, 0, kind, v)).not.toMatch(/undefined|NaN/);
        expect(JSON.stringify(s)).toBe(before);
        const [trade, coins] = [city(s, 0).trade, s.players[0].coins];
        const ruins = v.claims.filter((i) => s.tiles[i].feature === 'ruin').length;
        const done = act(s, 0, { do: 'place', at, kind })!;
        expect(done.claimed).toEqual(v.claims);
        expect(city(s, 0).trade - trade, kind).toBe(v.coins);
        expect(coins - s.players[0].coins).toBe(v.cost - ruins * 8);
      }
    }
  });

  it('prices rise with each building and idea', () => {
    const s = meadow();
    const [home, idea] = [costOf(s, 0, 'home'), ideaCost({ ...s.players[0], ideas: ['farming'] }, 'mining')];
    put(s, 0, 'home');
    expect(costOf(s, 0, 'home')).toBeGreaterThan(home);
    expect(ideaCost({ ...s.players[0], ideas: ['farming', 'markets'] }, 'mining')).toBeGreaterThan(idea);
  });
});

describe('maps', () => {
  it('give everyone a fair start, the same way every time', () => {
    for (const map of MAPS) for (let seed = 1; seed <= 150; seed++) {
      const rivals = 1 + (seed % 3);
      const setup = { mayor: MAYORS[seed % 4], rivals, level: LEVELS[0], map, seed };
      const s = newGame(setup);
      expect(s.size).toBe(SIZES[rivals]);
      expect(sound(s)).toBe(true);
      expect(JSON.stringify(newGame(setup))).toBe(JSON.stringify(s));
      expect(new Set(s.players.map((p) => p.mayor)).size).toBe(rivals + 1);
      s.players.forEach((player, p) => {
        expect(player.ideas).toEqual([MAYOR[player.mayor].idea]);
        const hall = s.tiles.findIndex((t) => t.owner === p && t.kind === 'hall');
        expect(hall).toBeGreaterThanOrEqual(0);
        expect(s.tiles.some((t, i) => canPlace(s, p, i, 'home') && t.owner === p), `${map} ${seed} has room for a home`).toBe(true);
        const near = around(s.size, hall, 2).map((i) => s.tiles[i].feature);
        for (const f of ['forest', 'soil', 'ore']) expect(near.filter((x) => x === f).length, `${map} ${seed} ${f}`).toBeGreaterThan(1);
      });
    }
  });
});

describe('rivals', () => {
  it('finish whole games by the rules on every map and level', () => {
    for (const map of MAPS) for (const level of LEVELS) {
      const s = newGame({ mayor: 'flint', rivals: 2, level, map, seed: 77 });
      const random = seeded(5);
      while (!s.done) {
        s.players.forEach((_, p) => {
          const copy = structuredClone(s);
          const moves = playTurn(s, p, STYLE[level], random);
          // Replaying the same moves one by one must be allowed, and end the same way
          for (const m of moves) { expect(allowed(copy, p, m)).toBe(true); act(copy, p, m); }
          expect(copy).toEqual(s);
          expect(s.players[p].coins).toBeGreaterThanOrEqual(0);
          settle(s, p);
        });
        nextTurn(s);
      }
      expect(s.turn).toBe(TURNS);
      expect(s.tiles.filter((t) => t.kind === 'hall')).toHaveLength(3);
      s.players.forEach((_, p) => expect(score(s, p).total).toBeGreaterThan(100));
      expect(sound(s)).toBe(true);
    }
  });
});

describe('saved games', () => {
  it('are refused when damaged', () => {
    const s = newGame({ mayor: 'juno', rivals: 1, level: 'easy', map: 'desert', seed: 1 });
    expect(sound(JSON.parse(JSON.stringify(s)))).toBe(true);
    expect(sound(null)).toBe(false);
    expect(sound({ ...s, tiles: s.tiles.slice(1) })).toBe(false);
    expect(sound({ ...s, tiles: s.tiles.map((t, i) => (i ? t : { ...t, kind: 'castle' as Kind })) })).toBe(false);
  });
});

it('every idea after the first row builds on one that exists', () => {
  for (const i of IDEAS) expect(IDEA[i].tier === 1 ? !IDEA[i].needs : IDEA[IDEA[i].needs!].tier === IDEA[i].tier - 1).toBe(true);
});
