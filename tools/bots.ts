/** Plays whole games between rivals, as fast as possible. */
import { MAPS, MAYORS, type Level, type MapType, type Mayor } from '../src/game/content';
import { STYLE, playTurn, type Style, type Weights } from '../src/game/ai';
import { newGame } from '../src/game/mapgen';
import { seeded } from '../src/game/random';
import { nextTurn, score, settle, type Action, type State } from '../src/game/rules';

export interface Seat { style: Style; weights?: Weights }

export function playGame(seed: number, map: MapType, mayors: Mayor[], seats: Seat[], watch?: (s: State, p: number, a: Action[], income: number) => void) {
  const s = newGame({ mayor: mayors[0], mayors, rivals: mayors.length - 1, level: 'hard', map, seed });
  const random = seeded(seed ^ 0x5bd1e995);
  while (!s.done) {
    for (let p = 0; p < mayors.length; p++) {
      const a = playTurn(s, p, seats[p].style, random, seats[p].weights);
      const { income } = settle(s, p);
      watch?.(s, p, a, income);
    }
    nextTurn(s);
  }
  return { s, scores: s.players.map((_, p) => score(s, p)) };
}

/** A varied but repeatable line-up for game number `n`. */
export function lineup(n: number, players = 2 + (n % 3)) {
  const random = seeded(n * 7919 + 13);
  const mayors = [...MAYORS].map((m) => [random(), m] as const).sort((a, b) => a[0] - b[0]).map(([, m]) => m).slice(0, players);
  return { seed: n * 104729 + 7, map: MAPS[Math.floor(random() * 4)], mayors };
}

export const seat = (level: Level, weights?: Weights): Seat => ({ style: STYLE[level], weights });
