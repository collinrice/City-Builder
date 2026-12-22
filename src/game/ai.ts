/**
 * Rival mayors. They follow the same rules as people, see only what they have
 * explored, and get no extra coins. A move is worth the points it should add by
 * the last turn. The weights were tuned by letting rivals play each other, see
 * tools/tune.ts.
 */
import { HOMES, IDEA, IDEAS, INFO, KINDS, TURNS, type Idea, type Kind, type Level } from './content';
import {
  CLEAR_COST, FILL_COST, PEOPLE_PER_COIN, POINTS, RUIN_COINS, act, around, city, canFill, canLearn, claimsFrom, costOf, distance, earns, happiness, ideaCost, joyOf, levelFor,
  suits, unlocked, type Action, type State,
} from './rules';
import type { Random } from './random';
import tuned from './weights.json';

export interface Weights {
  /** Points one coin is worth with plenty of turns left, and how fast that fades at the end. */
  coin: number;
  fade: number;
  /** Coins count for less once there are this many to spend each turn. */
  rich: number;
  /** Credit for happiness that does not reach the next level yet. */
  hope: number;
  locked: number;
  /** Worth of an empty tile, of its resources, and of taking it before a rival does. */
  land: number;
  resource: number;
  contest: number;
  /** Worth of free space around shops, homes and industry. */
  shopRoom: number;
  homeRoom: number;
  siteRoom: number;
  /** Reluctance to cover good soil. */
  soil: number;
  /** Ideas: repeat uses, and what they lead to. */
  repeat: number;
  follow: number;
  growth: number;
  /** 0 picks the biggest gain, 1 the best gain for the money. */
  thrift: number;
  /** How much better a dearer move must be to save up for it. */
  patience: number;
}
export const WEIGHTS: Weights = tuned;

export interface Style {
  noise: number;
  /** Chance to stop early each time a move is considered. */
  idle: number;
  saves: boolean;
  rebuilds: boolean;
}

export const STYLE: Record<Level, Style> = {
  easy: { noise: 1.1, idle: 0.34, saves: false, rebuilds: false },
  normal: { noise: 0.7, idle: 0.16, saves: false, rebuilds: true },
  hard: { noise: 0, idle: 0, saves: true, rebuilds: true },
};

interface Option {
  steps: Action[];
  cost: number;
  gain: number;
}

export class Rival {
  private empties = 0;
  private values: Float64Array;
  private left = 0;
  /** Worth of one coin now, and of one coin per turn from now on. */
  private coin = 0;
  private stream = 0;
  private ideaWorth = new Map<Idea, number>();
  private ideaKey = '';
  /** How contested each tile is, worked out once a turn. */
  private rivalry: Float32Array;
  private rivalryTurn = 0;

  constructor(private s: State, private p: number, private style: Style, private random: Random, private w: Weights = WEIGHTS) {
    this.values = new Float64Array(s.tiles.length);
    this.rivalry = new Float32Array(s.tiles.length);
  }

  /** Plays one whole turn. Returns what was done, in order. */
  play(): Action[] {
    const done: Action[] = [];
    for (let n = 0; n < 40; n++) {
      if (this.random() < this.style.idle && n > 0) break;
      const best = this.choose();
      if (!best) break;
      let ok = true;
      for (const a of best.steps) {
        if (!act(this.s, this.p, a)) {
          ok = false;
          break;
        }
        done.push(a);
      }
      if (!ok) break;
    }
    return done;
  }

  private worthOfCoin = (left: number) => (left <= 0 ? 0 : this.w.coin * Math.min(1, left / this.w.fade));

  private prepare() {
    const { s, p } = this;
    this.left = TURNS - s.turn + 1;
    // Coins earned at the end of this turn can be spent with one turn less to go
    const plenty = 1 + (s.players[p].coins / 2 + city(s, p).income) / this.w.rich;
    this.coin = this.worthOfCoin(this.left) / plenty;
    this.stream = 0;
    for (let l = this.left - 1; l > 0; l--) this.stream += this.worthOfCoin(l) / plenty;
    this.empties = 0;
    s.tiles.forEach((t, i) => {
      this.values[i] = 0;
      if (t.owner !== p) return;
      if (!t.kind) {
        if (t.ground !== 'water' && t.ground !== 'mountain') this.empties++;
      } else this.values[i] = this.valueAt(i);
    });
    if (this.rivalryTurn === s.turn) return;
    this.rivalryTurn = s.turn;
    this.rivalry.fill(0);
    const { seen } = s.players[p];
    s.tiles.forEach((t, i) => {
      if (t.owner === -1 || t.owner === p || !t.kind || seen[i] !== '1') return;
      this.rivalry[i] = 4;
      for (const j of around(s.size, i, 4)) this.rivalry[j] = Math.max(this.rivalry[j], 5 - distance(s.size, i, j));
    });
  }

  private homeValue(level: number, happy: number, ideas = this.s.players[this.p].ideas) {
    const { left, stream, w } = this;
    const at = (l: number) => HOMES[l - 1].residents * (POINTS.resident + stream / PEOPLE_PER_COIN);
    const goal = Math.min(levelFor(happy, ideas), level + left);
    let v = at(goal) + joyOf(happy) * POINTS.joy;
    if (goal < HOMES.length && left > 1) {
      const next = HOMES[goal];
      const from = HOMES[goal - 1].needs;
      const progress = Math.max(0, Math.min(1, (happy - from) / (next.needs - from)));
      const open = !next.idea || ideas.includes(next.idea);
      v += (at(goal + 1) - at(goal)) * progress * (open ? w.hope : w.locked) * Math.min(1, left / 10);
    }
    return v + Math.min(0, happy) * 0.5;
  }

  /** Points the building at `i` should bring by the end. */
  private valueAt(i: number) {
    const t = this.s.tiles[i];
    return t.kind === 'home' ? this.homeValue(t.level, happiness(this.s, i, this.p)) : earns(this.s, i) * (this.stream + POINTS.trade);
  }

  private claimValue(i: number, reach: number) {
    const { s, p, w, left } = this;
    const late = left / TURNS;
    const roomy = 1 / (1 + this.empties / 10);
    let v = 0;
    for (const j of claimsFrom(s, i, reach)) {
      const t = s.tiles[j];
      if (s.players[p].seen[j] !== '1') {
        v += POINTS.land + w.land * late * 0.5;
        continue;
      }
      let worth = t.ground === 'water' || t.ground === 'mountain' ? 0.25 : 1;
      if (t.feature === 'soil') worth += 2 * w.resource;
      else if (t.feature === 'ore') worth += 3 * w.resource;
      else if (t.feature === 'fish') worth += 1.5 * w.resource;
      else if (t.feature === 'forest') worth += w.resource;
      else if (t.feature === 'wonder') worth += 4 * w.resource;
      worth *= 1 + w.contest * this.rivalry[j] * 0.25;
      v += POINTS.land + worth * w.land * late * (0.35 + roomy);
      if (t.feature === 'ruin') v += RUIN_COINS * this.coin;
    }
    return v;
  }

  /** Room for later neighbors that would make this building better. */
  private roomValue(i: number, kind: Kind) {
    const { s, p, w } = this;
    const late = Math.max(0, this.left - 3) / TURNS;
    let homes = 0;
    let sites = 0;
    for (const j of around(s.size, i)) {
      const t = s.tiles[j];
      if (t.kind || (t.owner !== p && t.owner !== -1)) continue;
      if (t.ground !== 'water' && t.ground !== 'mountain' && !t.feature) homes++;
      if (kind === 'market' && (t.feature === 'soil' || t.ground === 'water')) sites++;
      if ((kind === 'factory' || kind === 'foundry') && (t.feature === 'ore' || t.feature === 'forest')) sites++;
    }
    switch (kind) {
      case 'shop': return homes * w.shopRoom * late * this.stream;
      case 'home': case 'park': return homes * w.homeRoom * late * 2;
      case 'market': case 'factory': case 'foundry': return sites * 2 * w.siteRoom * late * this.stream;
      case 'station': case 'school': case 'theater': case 'conservatory': return homes * w.homeRoom * late * 3;
      default: return 0;
    }
  }

  /** Points gained by building here, before the cost. The tile must suit the building. */
  private gain(i: number, kind: Kind) {
    const { s, p } = this;
    const t = s.tiles[i];
    const { kind: oldKind, feature, level } = t;
    let v = -this.values[i];
    t.kind = kind;
    t.level = kind === 'home' ? 1 : 0;
    if (feature === 'forest') t.feature = null;
    v += this.valueAt(i);
    for (const j of around(s.size, i, 2)) {
      const o = s.tiles[j];
      if (o.owner === p && o.kind) v += this.valueAt(j) - this.values[j];
    }
    t.kind = oldKind;
    t.level = level;
    t.feature = feature;
    v += this.claimValue(i, INFO[kind].claims) + this.roomValue(i, kind);
    if (feature === 'soil' && kind !== 'farm') v -= this.w.soil * this.stream;
    // Using up a tile costs something while there are better uses to come
    if (!oldKind && INFO[kind].site === 'land') v -= (this.w.land * 1.5 * this.left) / TURNS / (1 + this.empties / 6);
    return v;
  }

  private *placements(kind: Kind): Generator<{ at: number; gain: number }> {
    const { s, p } = this;
    for (let i = 0; i < s.tiles.length; i++) {
      const t = s.tiles[i];
      if (t.owner === p && suits(t, kind)) yield { at: i, gain: this.gain(i, kind) };
    }
  }

  private ownIdeaValue(idea: Idea): number {
    const { s, p, w } = this;
    const player = s.players[p];
    const { kind, tier } = IDEA[idea];
    let v = POINTS.idea[tier];
    if (kind) {
      const cost = costOf(s, p, kind);
      const gains = [...this.placements(kind)].map((o) => o.gain - cost * this.coin).filter((g) => g > 0).sort((a, b) => b - a);
      let k = 1;
      for (const g of gains.slice(0, 6)) {
        v += g * k * Math.min(1, this.left / 8);
        k *= w.repeat;
      }
    } else if (idea === 'engineering') {
      let spots = 0;
      for (const t of s.tiles) if (t.owner === p && !t.kind && !t.feature && (t.ground === 'water' || t.ground === 'mountain')) spots++;
      v += (Math.min(spots, 8) * w.land * 1.5 * this.left) / TURNS / (1 + this.empties / 3);
    } else {
      const ideas = [...player.ideas, idea];
      s.tiles.forEach((t, i) => {
        if (t.owner === p && t.kind === 'home') v += this.homeValue(t.level, happiness(s, i, p), ideas) - this.values[i];
      });
      v += w.growth * Math.max(0, this.left - 4) * (idea === 'steel' ? 0.8 : 1);
    }
    return v;
  }

  private ideaValue(idea: Idea): number {
    let v = this.ownIdeaValue(idea);
    if (this.left > 5) {
      let best = 0;
      const player = this.s.players[this.p];
      for (const next of IDEAS)
        if (IDEA[next].needs === idea) best = Math.max(best, this.ideaValue(next) - (ideaCost(player, next) + 1) * this.coin);
      v += best * this.w.follow;
    }
    return v;
  }

  private choose(): Option | null {
    const { s, p, style, w } = this;
    const player = s.players[p];
    this.prepare();
    const reach = player.coins + (style.saves && this.left > 2 ? 14 : 0);
    let best: Option | null = null;
    let bestScore = 0;
    let dream = 0;
    const consider = (steps: Action[], cost: number, gross: number) => {
      const gain = gross - cost * this.coin;
      if (gain <= 0.01) return;
      let score = gain / Math.pow(Math.max(2, cost), w.thrift);
      if (style.noise) score *= Math.exp((this.random() - 0.5) * 2 * style.noise);
      if (cost > player.coins) dream = Math.max(dream, score);
      else if (score > bestScore) {
        bestScore = score;
        best = { steps, cost, gain };
      }
    };

    for (const kind of KINDS) {
      if (!unlocked(player, kind)) continue;
      const cost = costOf(s, p, kind);
      if (cost > reach || (INFO[kind].single && s.tiles.some((t) => t.owner === p && t.kind === kind))) continue;
      for (const o of this.placements(kind)) consider([{ do: 'place', at: o.at, kind }], cost, o.gain);
      // Tear something down for it once space runs out
      if (style.rebuilds && this.empties < 5 && INFO[kind].site === 'land')
        for (let i = 0; i < s.tiles.length; i++) {
          const t = s.tiles[i];
          if (t.owner !== p || !t.kind || t.kind === kind || t.kind === 'hall' || t.kind === 'home' || t.kind === 'outpost' || t.ground === 'water' || t.feature === 'ore') continue;
          consider([{ do: 'clear', at: i }, { do: 'place', at: i, kind }], cost + CLEAR_COST, this.gain(i, kind));
        }
    }
    if (player.ideas.includes('engineering') && this.empties < 5 && FILL_COST + 4 <= reach && this.left > 1)
      for (let i = 0; i < s.tiles.length; i++) {
        if (!canFill(s, p, i)) continue;
        const { ground } = s.tiles[i];
        s.tiles[i].ground = 'grass';
        for (const kind of ['home', 'shop', 'park'] as const) consider([{ do: 'fill', at: i }, { do: 'place', at: i, kind }], FILL_COST + costOf(s, p, kind), this.gain(i, kind));
        s.tiles[i].ground = ground;
      }

    // Ideas change slowly, so their worth is worked out once a turn
    const key = `${s.turn}/${player.ideas.length}`;
    if (key !== this.ideaKey) {
      this.ideaKey = key;
      this.ideaWorth.clear();
      for (const idea of IDEAS) if (canLearn(player, idea)) this.ideaWorth.set(idea, this.ideaValue(idea));
    }
    for (const [idea, value] of this.ideaWorth) {
      const cost = ideaCost(player, idea);
      if (cost <= reach) consider([{ do: 'learn', idea }], cost, value);
    }

    if (style.saves && dream > bestScore * w.patience) return null;
    return best;
  }
}

/** Plays one turn for a rival. */
export const playTurn = (s: State, p: number, style: Style, random: Random, weights?: Weights) => new Rival(s, p, style, random, weights).play();
