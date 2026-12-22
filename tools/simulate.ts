/**
 * Has rivals play many games against each other, to check the balance.
 * npm run simulate -- [games]
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { IDEAS, KINDS, LEVELS, MAPS, MAYORS } from '../src/game/content';
import { city } from '../src/game/rules';
import { lineup, playGame, seat } from './bots';

type Tally = Record<string, [number, number]>;

function run(from: number, to: number, step: number) {
  const t: Tally = {};
  const add = (key: string, value: number) => {
    const e = (t[key] ??= [0, 0]);
    e[0] += value;
    e[1]++;
  };
  for (let n = from; n < to; n += step) {
    const { seed, map, mayors } = lineup(n);
    const actions = mayors.map(() => 0);
    const seats = mayors.map(() => seat('hard'));
    const { s, scores } = playGame(seed, map, mayors, seats, (st, p, a, income) => {
      actions[p] += a.length;
      if ([5, 10, 15, 20, 25, 30].includes(st.turn)) {
        add(`turn ${String(st.turn).padStart(2)}/income`, income);
        add(`turn ${String(st.turn).padStart(2)}/land`, city(st, p).land);
        add(`turn ${String(st.turn).padStart(2)}/unspent`, st.players[p].coins - income);
        add(`turn ${String(st.turn).padStart(2)}/score`, st.players[p].history.at(-1)!);
      }
    });
    const best = Math.max(...scores.map((c) => c.total));
    scores.forEach((c, p) => {
      const won = c.total === best ? 1 : 0;
      const share = won * mayors.length;
      add(`mayor ${mayors[p]}/wins`, share);
      add(`mayor ${mayors[p]}/score`, c.total);
      add(`mayor ${mayors[p]} on ${map}/wins`, share);
      add(`seat ${p + 1}/wins`, share);
      add(`map ${map}/score`, c.total);
      for (const k of ['residents', 'happiness', 'trade', 'land', 'ideas'] as const) add(`score/${k}`, c[k]);
      add('score/actions', actions[p]);
      const has = (k: string) => s.tiles.filter((x) => x.owner === p && x.kind === k).length;
      for (const k of KINDS) add(`building ${k}/count`, has(k));
      for (let l = 1; l <= 4; l++) add(`home level ${l}/count`, s.tiles.filter((x) => x.owner === p && x.kind === 'home' && x.level === l).length);
      for (const i of IDEAS) {
        const known = s.players[p].ideas.includes(i);
        add(`idea ${i}/known`, known ? 1 : 0);
        if (known) add(`idea ${i}/wins`, share);
      }
    });
    if (mayors.length === 2 || n % 2) {
      const mix = mayors.map((_, p) => LEVELS[(p + n) % 3]);
      const r = playGame(seed, map, mayors, mix.map((l) => seat(l)));
      r.scores.forEach((c, p) => add(`level ${mix[p]}/score`, c.total));
    }
  }
  return t;
}

if (process.send) {
  const [from, to, step] = process.argv.slice(-3).map(Number);
  process.send(run(from, to, step));
} else {
  const games = Number(process.argv.at(-1)) || 200;
  const workers = Math.min(4, availableParallelism());
  const started = Date.now();
  const parts = await Promise.all(Array.from({ length: workers }, (_, w) => new Promise<Tally>((done, fail) => {
    const child = fork('node_modules/vite-node/dist/cli.mjs', ['tools/simulate.ts', String(w), String(games), String(workers)]);
    child.on('message', (m) => { done(m as Tally); child.disconnect(); });
    child.on('exit', (code) => code && fail(new Error(`worker stopped with code ${code}`)));
  })));
  const rows: Record<string, Record<string, number>> = {};
  for (const key of [...new Set(parts.flatMap(Object.keys))].sort()) {
    const [row, col] = key.split('/');
    const [sum, n] = parts.reduce((a, t) => [a[0] + (t[key]?.[0] ?? 0), a[1] + (t[key]?.[1] ?? 0)], [0, 0]);
    (rows[row] ??= {})[col] = Math.round((sum / n) * 100) / 100;
  }
  for (const [row, cols] of Object.entries(rows)) console.log(row.padEnd(28), Object.entries(cols).map(([k, v]) => `${k} ${v}`).join('  '));
  console.log(`${games} games in ${((Date.now() - started) / 1000).toFixed(0)}s. "wins" is 1 when a side wins exactly its fair share.`);
}
void MAPS; void MAYORS;
