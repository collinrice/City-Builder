/** Plays one game and keeps the finished map as the backdrop of the title screen: npx vite-node tools/make-demo.ts [game number] */
import { writeFileSync } from 'node:fs';
import { playGame, seat } from './bots';
const n = Number(process.argv.at(-1)) || 11;
const { s, scores } = playGame(n * 977, 'river', ['marlow', 'juno'], [seat('hard'), seat('hard')]);
s.players[0].seen = '1'.repeat(s.tiles.length);
writeFileSync('src/demo.json', JSON.stringify(s));
console.log(scores.map((c) => c.total), s.tiles.filter((t) => t.kind === 'home' && t.level === 4 && t.owner === 0).length, 'towers');
