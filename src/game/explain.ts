/** Puts previews and tiles into plain words. `+[...]` marks good numbers and `-[...]` bad ones. */
import { CLAIMED, HOMES, IDEA, INFO, type Kind } from './content';
import { earns, happiness, levelFor, residentsAt, type Preview, type Reason, type State, type Tile } from './rules';

const coins = (n: number) => `${n > 0 ? '+' : '-'}[${Math.abs(n)} ${Math.abs(n) === 1 ? 'coin' : 'coins'}]`;
const a = (word: string) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word.toLowerCase()}`;

/** What happiness means for a home: how far it grows, and what it still needs. */
export function outlook(happy: number, ideas: State['players'][number]['ideas'], level: number) {
  const goal = levelFor(happy, ideas);
  if (goal < level) return `Not happy enough to stay ${a(HOMES[level - 1].name)}. It will shrink when you end your turn.`;
  const next = HOMES[Math.max(goal, level)];
  if (goal > level) return goal === level + 1 ? `It will grow into ${a(HOMES[goal - 1].name)} when you end your turn.` : `It will grow one step a turn, up to ${a(HOMES[goal - 1].name)}.`;
  if (!next) return 'This is as big as a home can get.';
  const idea = next.idea && !ideas.includes(next.idea) ? IDEA[next.idea].name : null;
  if (happy >= next.needs) return `Learn ${idea} to let it grow into ${a(next.name)}.`;
  return `It needs ${next.needs} happiness${idea ? ` and the ${idea} idea` : ''} to grow into ${a(next.name)}.`;
}

export function explainPlace(s: State, p: number, kind: Kind, v: Preview): string {
  const out: string[] = [];
  if (kind === 'home') out.push(`Happiness ${v.happy}. ${outlook(v.happy!, s.players[p].ideas, 1)}`);
  if (v.own) out.push(`Earns ${coins(v.own)} a turn.`);
  else if (['shop', 'factory', 'hotel', 'station', 'foundry'].includes(kind)) out.push('Earns nothing here yet.');
  const others = v.effects.reduce((n, e) => n + e.coins, 0);
  if (others) out.push(others > 0 ? `Your other buildings earn ${coins(others)} more.` : `Your other buildings earn ${coins(others)} less.`);
  for (const sign of [1, -1]) {
    const homes = v.effects.filter((e) => Math.sign(e.happy) === sign);
    if (!homes.length) continue;
    const sum = homes.reduce((n, e) => n + Math.abs(e.happy), 0);
    out.push(`${sign > 0 ? 'Adds +' : 'Takes away -'}[${sum} happiness] ${homes.length === 1 ? (sign > 0 ? 'to 1 home' : 'from 1 home') : `in total, across ${homes.length} homes`}.`);
  }
  if (['park', 'school', 'theater', 'conservatory'].includes(kind) && !v.effects.some((e) => e.happy)) out.push(`You have no homes in ${CLAIMED[INFO[kind].reach]} yet.`);
  const { claims } = INFO[kind];
  if (v.claims.length) out.push(`Claims ${v.claims.length} of ${CLAIMED[claims]}.`);
  return out.join(' ') || 'It would do nothing here yet.';
}

const GROUND: Record<Tile['ground'], [string, string]> = {
  grass: ['Meadow', 'Flat, open land. Most buildings fit here.'],
  sand: ['Sand', 'Flat, open land. Most buildings fit here.'],
  water: ['Water', 'Homes with water in the 8 tiles around them get +[1 happiness], however much water there is. Harbors are built here.'],
  mountain: ['Mountain', 'Too steep to build on. Once you learn Engineering, you can level it.'],
};
const FEATURE: Record<NonNullable<Tile['feature']>, [string, string]> = {
  forest: ['Forest', 'Homes in the 8 tiles around it get +[1 happiness]. Building here removes the trees, and so does a Lumber Camp.'],
  soil: ['Fertile soil', 'Farms can only be built on soil like this. Most other buildings fit here too.'],
  ore: ['Ore', 'Mines can only be built on ore like this, and nothing else fits here.'],
  fish: ['Fish', 'Harbors in the 8 tiles around it earn +[1 coin] more. Nothing can be built here.'],
  ruin: ['Ruins', 'The first mayor to claim this tile finds +[8 coins].'],
  wonder: ['Natural wonder', 'Homes in the 8 tiles around it get +[3 happiness], and Hotels earn +[3 coins] more. Nothing can be built here.'],
};

export interface About { title: string; text: string; reasons: Reason[]; residents?: number; happy?: number; earns?: number }

export function describe(s: State, i: number): About {
  const t = s.tiles[i];
  if (!t.kind) {
    const [title, text] = t.feature ? FEATURE[t.feature] : GROUND[t.ground];
    return { title, text, reasons: [] };
  }
  const reasons: Reason[] = [];
  if (t.kind === 'home') {
    const happy = happiness(s, i, t.owner, reasons);
    return { title: HOMES[t.level - 1].name, text: outlook(happy, s.players[t.owner].ideas, t.level), reasons, residents: residentsAt(t), happy };
  }
  const income = earns(s, i, reasons);
  return { title: INFO[t.kind].name, text: INFO[t.kind].rule, reasons, earns: income };
}
