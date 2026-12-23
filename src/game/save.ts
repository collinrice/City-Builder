import { GOALS, IDEAS, KINDS, MAPS, MAYORS, type Level, type MapType, type Mayor } from './content';
import type { State } from './rules';

const KEY = 'cornerstone-towns-3';

export interface Choices { mayor: Mayor; map: MapType; level: Level }
export interface Save {
  game: State | null;
  choices: Choices;
  /** Most stars for each difficulty. */
  best: Partial<Record<Level, number>>;
  wins: number;
  games: number;
  /** Whether the first-game tips are finished or skipped. */
  taught: boolean;
}

const fresh = (): Save => ({ game: null, choices: { mayor: 'marlow', map: 'river', level: 'easy' }, best: {}, wins: 0, games: 0, taught: false });

/** A damaged or outdated game is dropped rather than half-loaded. */
export function sound(s: State | null | undefined): s is State {
  if (!s || !Array.isArray(s.tiles) || !Array.isArray(s.towns) || !Array.isArray(s.picks)) return false;
  const n = s.size * s.size;
  return n > 0 && s.tiles.length === n && MAPS.includes(s.map) && MAYORS.includes(s.mayor) && s.turn >= 1 && s.clock >= 0 && Array.isArray(s.roads) && s.scouts?.every((u) => u.at >= 0 && u.at < n) && s.towns.length > 1 && s.towns.every((t) => t.room >= 0) &&
    Number.isFinite(s.coins) && s.seen.length === n && s.ideas.every((i) => IDEAS.includes(i)) && GOALS.includes(s.target?.goal) &&
    s.tiles.every((t) => (t.kind === null || KINDS.includes(t.kind)) && t.town >= -1 && t.town < s.towns.length && (t.kind !== 'home' || (t.level >= 1 && t.level <= 4)));
}

export function load(): Save {
  const save = fresh();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Save> | null;
    if (!s) return save;
    Object.assign(save, s, { choices: { ...save.choices, ...s.choices }, game: sound(s.game) ? s.game : null });
  } catch {
    // Storage can be blocked or damaged. The game still works, it just forgets.
  }
  return save;
}

export function store(save: Save) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // See load().
  }
}
