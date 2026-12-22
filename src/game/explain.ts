/** Puts previews and tiles into plain words. `+[...]` marks good numbers and `-[...]` bad ones. */
import { HOMES, IDEA, INFO, type Kind } from './content';
import { earns, happiness, levelFor, residentsAt, type Preview, type Reason, type State, type Tile } from './rules';

const coins = (n: number) => `${n > 0 ? '+' : '-'}[${Math.abs(n)} ${Math.abs(n) === 1 ? 'coin' : 'coins'}]`;
const a = (word: string) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word.toLowerCase()}`;

/** What happiness means for a home: how far it grows, and what it still needs. */
export function outlook(happy: number, ideas: State['players'][number]['ideas'], level: number) {
  const goal = levelFor(happy, ideas);
  if (goal < level) return `Too unhappy to stay ${a(HOMES[level - 1].name)}. It will shrink.`;
  const next = HOMES[Math.max(goal, level)];
  if (goal > level) return `It will grow into ${a(HOMES[goal - 1].name)}.`;
  if (!next) return 'It cannot grow any bigger.';
  const idea = next.idea && !ideas.includes(next.idea) ? IDEA[next.idea].name : null;
  if (happy >= next.needs) return `Learn ${idea} and it will grow into ${a(next.name)}.`;
  return `It grows into ${a(next.name)} at ${next.needs} happiness${idea ? `, once you learn ${idea}` : ''}.`;
}

export function explainPlace(s: State, p: number, kind: Kind, v: Preview): string {
  const out: string[] = [];
  if (kind === 'home') out.push(`Happiness ${v.happy}. ${outlook(v.happy!, s.players[p].ideas, 1)}`);
  if (v.own) out.push(`Earns ${coins(v.own)} a turn.`);
  else if (['shop', 'factory', 'hotel', 'station', 'foundry'].includes(kind)) out.push('Earns nothing here yet.');
  const others = v.effects.reduce((n, e) => n + e.coins, 0);
  if (others) out.push(others > 0 ? `Its neighbors earn ${coins(others)} more.` : `Its neighbors lose ${coins(others)}.`);
  for (const sign of [1, -1]) {
    const homes = v.effects.filter((e) => Math.sign(e.happy) === sign);
    if (!homes.length) continue;
    const sum = homes.reduce((n, e) => n + Math.abs(e.happy), 0);
    out.push(`${sign > 0 ? '+' : '-'}[${sum} happiness] across ${homes.length === 1 ? '1 home' : `${homes.length} homes`}.`);
  }
  if (['park', 'school', 'theater', 'conservatory'].includes(kind) && !v.effects.some((e) => e.happy)) out.push('No homes in reach yet.');
  if (v.claims.length) out.push(`Claims ${v.claims.length === 1 ? '1 tile' : `${v.claims.length} tiles`}.`);
  return out.join(' ') || 'Has no effect here yet.';
}

const GROUND: Record<Tile['ground'], [string, string]> = {
  grass: ['Meadow', 'Open land, ready to build on.'],
  sand: ['Sand', 'Open land, ready to build on.'],
  water: ['Water', 'Homes beside water get +[1 happiness]. Harbors are built here.'],
  mountain: ['Mountain', 'Too steep to build on without Engineering.'],
};
const FEATURE: Record<NonNullable<Tile['feature']>, [string, string]> = {
  forest: ['Forest', 'Homes next to it get +[1 happiness]. Building here clears the trees, except for a Lumber Camp.'],
  soil: ['Fertile soil', 'The only place for a Farm.'],
  ore: ['Ore', 'The only place for a Mine.'],
  fish: ['Fish', 'A Harbor next to it earns +[1 coin] more.'],
  ruin: ['Ruins', 'The first mayor to claim this tile finds +[8 coins].'],
  wonder: ['Natural wonder', 'Homes next to it get +[3 happiness]. Nothing can be built on it.'],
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
