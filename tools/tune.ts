/**
 * Tunes the rivals: tries small changes to their weights and keeps those that
 * win against the current best. npx vite-node tools/tune.ts [seconds]
 */
import { fork } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { WEIGHTS, type Weights } from '../src/game/ai';
import { seeded } from '../src/game/random';
import { lineup, playGame, seat } from './bots';

/** Average lead of `a` over `b`, as a share of the points, when both play every seat. */
function duel(a: Weights, b: Weights, games: number[]) {
  let sum = 0;
  for (const n of games) {
    const { seed, map, mayors } = lineup(n);
    for (const turn of [0, 1]) {
      const { scores } = playGame(seed, map, mayors, mayors.map((_, p) => seat('hard', (p + turn) % 2 ? b : a)));
      const mean = (k: number) => { const l = scores.filter((_, p) => (p + turn) % 2 === k); return l.reduce((x, y) => x + y.total, 0) / l.length; };
      sum += (mean(0) - mean(1)) / (mean(0) + mean(1));
    }
  }
  return sum / games.length / 2;
}

if (process.send) {
  process.on('message', ({ a, b, games }: { a: Weights; b: Weights; games: number[] }) => process.send!(duel(a, b, games)));
} else {
  const file = 'src/game/weights.json';
  let best: Weights = WEIGHTS;
  const until = Date.now() + (Number(process.argv.at(-1)) || 50) * 1000;
  const random = seeded(Date.now());
  const gauss = () => Math.sqrt(-2 * Math.log(random() + 1e-9)) * Math.cos(6.283 * random());
  const kids = Array.from({ length: 4 }, () => fork('node_modules/vite-node/dist/cli.mjs', ['tools/tune.ts']));
  const ask = (kid: (typeof kids)[number], a: Weights, b: Weights, games: number[]) =>
    new Promise<number>((done) => { kid.once('message', (m) => done(m as number)); kid.send({ a, b, games }); });
  let base = 1;
  let tried = 0;
  while (Date.now() < until) {
    const pick = () => 3 * Math.floor(random() * 3000);
    const first = [0, 1, 2].map((k) => pick() + k);
    // Four candidates play a short match, and the best of them a longer one
    const kin = kids.map(() => Object.fromEntries(Object.entries(best).map(([k, v]) => [k, random() < 0.35 ? v * Math.exp(gauss() * 0.35) : v])) as Weights);
    const quick = await Promise.all(kids.map((c, i) => ask(c, kin[i], best, first)));
    const top = quick.indexOf(Math.max(...quick));
    tried += 4;
    if (quick[top] < 0.008) continue;
    const proof = await Promise.all(kids.map((c) => ask(c, kin[top], best, [0, 1, 2].map((k) => pick() + k))));
    const lead = proof.reduce((x, y) => x + y, 0) / proof.length;
    if (lead > 0.006 && proof.filter((x) => x > 0).length >= 3) {
      best = kin[top];
      base++;
      console.log(`better by ${(lead * 100).toFixed(1)}%`);
      writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(best).map(([k, v]) => [k, Math.round(v * 1000) / 1000])), null, 2) + '\n');
    }
  }
  console.log(`${tried} tried, ${base - 1} kept`, best);
  kids.forEach((k) => k.disconnect());
}
