/** Plays one game and keeps the finished map as the backdrop of the title screen: npx vite-node tools/make-demo.ts [game number] */
import { writeFileSync } from 'node:fs';
import { TASTES, playGame } from './bot';

const n = Number(process.argv.at(-1)) || 11;
const { s, total } = playGame({ mayor: 'marlow', map: 'river', level: 'easy', seed: n * 977 }, TASTES.balanced, undefined, undefined, true);
s.seen = '1'.repeat(s.tiles.length);
writeFileSync('src/demo.json', JSON.stringify(s));
console.log(total, 'points,', s.tiles.filter((t) => t.kind === 'home' && t.level === 4).length, 'towers,', s.towns.filter((t) => t.joined).length, 'towns');
