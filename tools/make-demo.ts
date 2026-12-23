/** Plays one game and keeps the finished map as the backdrop of the title screen: npx vite-node tools/make-demo.ts [game number] */
import { writeFileSync } from 'node:fs';
import { TASTES, playGame } from './bot';

const n = Number(process.argv.at(-1)) || 11;
const s = playGame({ mayor: 'marlow', map: 'river', level: 'easy', seed: n * 977 }, TASTES.bold);
s.seen = '1'.repeat(s.tiles.length);
s.scouts = [];
writeFileSync('src/demo.json', JSON.stringify(s));
console.log(s.turn, 'turns,', s.tiles.filter((t) => t.kind === 'home' && t.level === 4).length, 'towers,', s.towns.filter((t) => t.linked).length, 'towns,', s.roads.length, 'pieces of road');
