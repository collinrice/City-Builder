/** Prints one game move by move: npx vite-node tools/trace.ts [game number] [players] */
import { lineup, playGame, seat } from './bots';
import { score, city, earns } from '../src/game/rules';
const n = Number(process.argv.at(-2)) || 3;
const { seed, map, mayors } = lineup(n, Number(process.argv.at(-1)) || 2);
console.log(map, mayors.join(' vs '));
const { s, scores } = playGame(seed, map, mayors, mayors.map(() => seat('hard')), (st, p, a, income) => {
  if (p) return;
  const c = city(st, p);
  console.log(`t${st.turn} +${income} =${st.players[p].coins} land ${c.land} res ${c.residents} homes ${c.homes} pts ${score(st, p).total} |`, a.map((x) => ('at' in x ? `${x.do === 'place' ? x.kind : x.do}@${x.at}` : `*${x.idea}*`)).join(' '));
});
console.log(scores);
const mark: Record<string, string> = { grass: '.', sand: ',', water: '~', mountain: '^' };
for (let y = 0; y < s.size; y++) console.log(s.tiles.slice(y * s.size, (y + 1) * s.size).map((t, x) => `${t.owner < 0 ? ' ' : t.owner}${t.kind ? (t.kind === 'home' ? `H${t.level}` : t.kind.slice(0, 2)) : mark[t.ground] + (t.feature?.[0] ?? ' ')}${t.kind && t.kind !== 'home' ? String(earns(s, y * s.size + x)).padEnd(2) : '  '}`).join(' '));
