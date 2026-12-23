/** Puts previews, tiles, towns and targets into plain words. `+[...]` marks good numbers and `-[...]` bad ones. */
import { HAPPY, HOMES, IDEA, INFO, TOWNS, WIDE, type Goal, type Idea, type Kind, type Perk } from './content';
import { earns, happiness, landOf, levelFor, mine, residentsAt, residentsOf, suits, type Preview, type Reason, type State, type Target, type Tile } from './rules';

const coins = (n: number) => `${n > 0 ? '+' : '-'}[${Math.abs(n)} ${Math.abs(n) === 1 ? 'coin' : 'coins'}]`;
const a = (word: string) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word.toLowerCase()}`;

/** What happiness means for a home: how far it grows, and what it still needs. */
export function outlook(happy: number, ideas: readonly Idea[], level: number) {
  const goal = levelFor(happy, ideas);
  if (goal < level) return `Not happy enough to stay ${a(HOMES[level - 1].name)}. It will shrink when you end your turn.`;
  const next = HOMES[Math.max(goal, level)];
  if (goal > level) return goal === level + 1 ? `It will grow into ${a(HOMES[goal - 1].name)} when you end your turn.` : `It will grow one step a turn, up to ${a(HOMES[goal - 1].name)}.`;
  if (!next) return 'This is as big as a home can get.';
  const idea = next.idea && !ideas.includes(next.idea) ? IDEA[next.idea].name : null;
  if (happy >= next.needs) return `Learn ${idea} to let it grow into ${a(next.name)}.`;
  return `It needs ${next.needs} happiness${idea ? ` and the ${idea} idea` : ''} to grow into ${a(next.name)}.`;
}

export function explainPlace(s: State, kind: Kind, v: Preview): string {
  const out: string[] = [];
  if (kind === 'home') out.push(`Happiness ${v.happy}. ${outlook(v.happy!, s.ideas, 1)}`);
  if (v.own) out.push(`Earns ${coins(v.own)} a turn.`);
  else if (['shop', 'factory', 'market'].includes(kind)) out.push('Earns nothing here yet.');
  const others = v.effects.reduce((n, e) => n + e.coins, 0);
  if (others) out.push(others > 0 ? `Your other buildings earn ${coins(others)} more.` : `Your other buildings earn ${coins(others)} less.`);
  for (const sign of [1, -1]) {
    const homes = v.effects.filter((e) => Math.sign(e.happy) === sign);
    if (!homes.length) continue;
    const sum = homes.reduce((n, e) => n + Math.abs(e.happy), 0);
    out.push(`${sign > 0 ? 'Adds +' : 'Takes away -'}[${sum} happiness] ${homes.length === 1 ? (sign > 0 ? 'to 1 home' : 'from 1 home') : `in total, across ${homes.length} homes`}.`);
  }
  if (['park', 'school', 'theater'].includes(kind) && !v.effects.some((e) => e.happy)) out.push(INFO[kind].reach === 'town' ? 'This town has no homes yet.' : 'You have no homes in the 8 tiles around it yet.');
  return out.join(' ') || 'It would do nothing here yet.';
}

export const goalText = (goal: Goal, n: number) => ({
  residents: `${n} residents`, towns: `${n} towns`, level: `A level ${n} town`, income: `${n} coins a turn`, happy: n === 1 ? '1 happy home' : `${n} happy homes`,
})[goal];
export const goalHint: Record<Goal, string> = {
  residents: 'In all your towns together.', towns: 'Connected by road, counting your capital.', level: 'Any one of your towns.', income: 'From all your towns and buildings.', happy: `Homes with ${HAPPY} happiness or more.`,
};
export const rewardText = (t: Target) => (t.reward.idea ? 'a free idea' : `${t.reward.coins} coins`);
export const perkText = (p: Perk): [string, string] => (p.coins ? [`${p.coins} coins`, 'To spend right away.'] : p.income ? [`+${p.income} coins a turn`, 'From this town, for the rest of the game.'] : [`+${p.joy} happiness`, 'For every home in this town, now and later.']);

const GROUND: Record<Tile['ground'], [string, string]> = {
  grass: ['Meadow', 'Flat, open land. Most buildings fit here.'],
  sand: ['Sand', 'Flat, open land. Most buildings fit here.'],
  water: ['Water', 'Homes with water in the 8 tiles around them get +[1 happiness], however much water there is. Harbors are built here.'],
  mountain: ['Mountain', 'Too steep to build on. Once you learn Engineering, you can flatten it.'],
};
const FEATURE: Record<NonNullable<Tile['feature']>, [string, string]> = {
  forest: ['Forest', 'Homes in the 8 tiles around it get +[1 happiness]. Building here removes the trees, and so does a Lumber Camp.'],
  soil: ['Fertile soil', 'Farms can only be built on soil like this. Most other buildings fit here too.'],
  ore: ['Ore', 'Mines can only be built on ore like this, and nothing else fits here.'],
  fish: ['Fish', 'Harbors in the 8 tiles around it earn +[1 coin] more. Nothing can be built here.'],
  ruin: ['Ruins', 'You find +[8 coins] when a road or a growing town reaches this tile.'],
  wonder: ['Natural wonder', 'Homes in the 8 tiles around it get +[3 happiness]. Nothing can be built here.'],
};

export interface About { title: string; text: string; reasons: Reason[]; residents?: number; happy?: number; earns?: number; bar?: { now: number; of: number; text: string } }

export function describe(s: State, i: number): About {
  const t = s.tiles[i];
  if (t.kind === 'hall') return describeTown(s, t.town);
  if (!t.kind) {
    if (t.road && !t.feature) return { title: t.ground === 'water' ? 'Bridge' : 'Road', text: mine(s, i) ? 'You can build over it. The town stays connected.' : 'Connects your towns.', reasons: [] };
    const [title, text] = t.feature ? FEATURE[t.feature] : GROUND[t.ground];
    return { title, text, reasons: [] };
  }
  const reasons: Reason[] = [];
  if (t.kind === 'home') {
    const happy = happiness(s, i, reasons);
    return { title: HOMES[t.level - 1].name, text: outlook(happy, s.ideas, t.level), reasons, residents: residentsAt(t), happy };
  }
  const income = earns(s, i, reasons);
  return { title: INFO[t.kind].name, text: INFO[t.kind].rule, reasons, earns: income };
}

export function describeTown(s: State, n: number): About {
  const t = s.towns[n];
  if (!t.joined) {
    const land = landOf(s, n);
    const have = (['soil', 'forest', 'ore', 'fish'] as const).map((f) => [f, land.filter((j) => s.tiles[j].feature === f).length] as const).filter(([, c]) => c);
    const names = { soil: 'fertile soil', forest: 'forest', ore: 'ore', fish: 'fish' };
    const flat = land.filter((j) => suits(s.tiles[j], 'home')).length;
    return { title: t.name, text: `A free village with ${flat} tiles you can build on${have.length ? `, and ${have.map(([f]) => names[f]).join(', ').replace(/, ([^,]*)$/, ' and $1')} nearby` : ''}.`, reasons: [] };
  }
  const reasons: Reason[] = [];
  const income = earns(s, s.towns[n].at, reasons);
  const now = residentsOf(s, n);
  const next = TOWNS[t.level];
  return {
    title: t.name, earns: income, residents: now, reasons,
    text: !next ? 'This town has reached the highest level.' : t.level + 1 === WIDE ? 'At the next level its land grows from 8 to 20 tiles, and you pick a reward.' : 'At the next level it pays 1 more coin a turn, and you pick a reward.',
    bar: next ? { now, of: next.residents, text: `${now} of ${next.residents} residents for level ${t.level + 1}` } : undefined,
  };
}
