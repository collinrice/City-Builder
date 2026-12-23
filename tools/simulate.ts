/** Plays many games and reports how they went: npm run simulate -- [easy|normal|hard] [style] [games per row] */
import { LEVELS, MAPS, MAYORS, WIN, type Level } from '../src/game/content';
import { city, starsOf } from '../src/game/rules';
import { TASTES, playGame } from './bot';

/** Change it to try other maps than the ones the goals were tuned on. */
const SEED = Number(process.env.SEED ?? 4000);
const G = Number(process.argv.at(-1)) || 24;
const pick = <T extends string>(all: readonly T[]) => { const some = all.filter((x) => process.argv.includes(x)); return some.length ? some : all; };
const mid = (v: number[]) => [...v].sort((a, b) => a - b);
const spread = (v: number[]) => { const m = mid(v); return [0.1, 0.5, 0.9].map((q) => String(m[Math.floor(q * (m.length - 1))]).padStart(3)).join(' '); };
const by: Record<string, number[]> = {};
const goals: Record<string, [number, number, number]> = {};
const turns: Record<number, number[][]> = {};
console.log('level  style      won   last turn     stars        goals met   (10th, middle, 90th of 100)');
for (const level of pick(LEVELS) as readonly Level[]) for (const style of pick(Object.keys(TASTES))) {
  const last: number[] = [];
  const stars: number[] = [];
  const met: number[] = [];
  for (let g = 0; g < G; g++) {
    const mayor = MAYORS[g % 4];
    const map = MAPS[(g >> 2) % 4];
    let since = 0;
    let count = 0;
    const s = playGame({ mayor, level, map, seed: SEED + g }, TASTES[style], (n) => {
      const c = city(n);
      (turns[n.turn] ??= []).push([n.coins, c.towns, c.linked, c.level, c.residents, c.income, n.clock, n.ideas.length, c.happy]);
      for (; count < n.met.length; count++) { const t = n.met[count]; const r = (goals[`${t.goal} ${t.stars}`] ??= [0, 0, 0]); r[0]++; r[2] += n.turn - since; since = n.turn; }
    });
    last.push(s.turn);
    stars.push(starsOf(s));
    met.push(s.met.length);
    const r = (goals[`${s.target.goal} ${s.target.stars}`] ??= [0, 0, 0]);
    r[1]++;
    for (const key of [mayor, map]) (by[key] ??= []).push(starsOf(s) >= WIN ? 1 : 0);
  }
  console.log(level.padEnd(6), style.padEnd(9), `${Math.round((100 * stars.filter((n) => n >= WIN).length) / G)}%`.padStart(4), '  ', spread(last), '  ', spread(stars), '  ', spread(met));
}
console.log(Object.entries(by).map(([k, v]) => `${k} ${Math.round((100 * v.reduce((a, b) => a + b, 0)) / v.length)}%`).join('  '));
for (const [k, [y, n, t]] of Object.entries(goals).sort()) console.log(`goal ${k.padEnd(12)} met ${String(Math.round((100 * y) / (y + n))).padStart(3)}% of ${String(y + n).padStart(4)}, after ${(t / Math.max(1, y)).toFixed(1)} turns`);
console.log('turn games coins towns linked level people income clock ideas happy');
for (const t of [1, 2, 3, 5, 7, 10, 13, 16, 20, 25, 30, 40]) if (turns[t]) console.log([t, turns[t].length, ...turns[t][0].map((_, i) => mid(turns[t].map((r) => r[i]))[turns[t].length >> 1])].map((x) => String(x).padStart(5)).join(' '));
