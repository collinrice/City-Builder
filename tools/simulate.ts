/** Plays many games and reports how they went: npm run simulate -- [easy|normal|hard] [games per row] */
import { LEVELS, MAPS, MAYORS, type Level } from '../src/game/content';
import { city } from '../src/game/rules';
import { TASTES, playGame } from './bot';

const G = Number(process.argv.at(-1)) || 48;
const pct = (n: number, of: number) => `${Math.round((100 * n) / of)}%`.padStart(4);
const byMayor: Record<string, [number, number, number]> = {};
const byMap: Record<string, [number, number, number]> = {};
const goals: Record<string, [number, number]> = {};
const only = LEVELS.filter((l) => process.argv.includes(l));
console.log('level   style      won   lost at 5/10/15/20    score of winners');
for (const level of (only.length ? only : LEVELS) as readonly Level[]) for (const style of Object.keys(TASTES)) {
  let won = 0;
  let sum = 0;
  const lost = [0, 0, 0, 0];
  for (let g = 0; g < G; g++) {
    const mayor = MAYORS[g % 4];
    const map = MAPS[(g >> 2) % 4];
    const { s, total } = playGame({ mayor, level, map, seed: 4000 + g }, TASTES[style]);
    const met = s.lost ? 0 : 1;
    if (met) { won++; sum += total; } else lost[s.turn / 5 - 1]++;
    for (const t of s.met) (goals[t.goal] ??= [0, 0])[0]++;
    if (s.lost) (goals[s.target.goal] ??= [0, 0])[1]++;
    if (only.length || level === 'normal') for (const [m, k] of [[byMayor, mayor], [byMap, map]] as const) { const r = (m[k] ??= [0, 0, 0]); r[0] += met; r[1]++; if (met) r[2] += total; }
    if (Number.isNaN(city(s).income)) throw new Error('broken state');
  }
  console.log(level.padEnd(7), style.padEnd(9), pct(won, G), '  ', lost.map((n) => pct(n, G)).join(' '), '   ', won ? Math.round(sum / won) : '-');
}
for (const [name, m] of [['mayor', byMayor], ['map', byMap]] as const) for (const [k, r] of Object.entries(m)) console.log(`${name} ${k.padEnd(10)} won ${pct(r[0], r[1])}  score ${Math.round(r[2] / Math.max(1, r[0]))}`);
for (const [k, [y, n]] of Object.entries(goals)) console.log(`target ${k.padEnd(10)} met ${pct(y, y + n)} of ${y + n}`);
