/** Puts previews, tiles, towns and targets into plain words. `+[...]` marks good numbers and `-[...]` bad ones. */
import { HAPPY, HOMES, IDEA, INFO, SMALL_COINS, isMilestone, needFor, ruleOf, type Goal, type Idea, type Kind, type Perk } from './content';
import { RUIN_COINS, act, city, earns, happiness, landOf, levelFor, openSides, residentsAt, residentsOf, suits, type Preview, type Reason, type State, type Target, type Tile } from './rules';

const coins = (n: number) => `${n > 0 ? '+' : '-'}[${Math.abs(n)} ${Math.abs(n) === 1 ? 'coin' : 'coins'}]`;
const a = (word: string) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word.toLowerCase()}`;

/** What happiness means for a home: how far it grows, and what it still needs. */
export function outlook(happy: number, ideas: readonly Idea[]) {
  const level = levelFor(happy, ideas);
  const next = HOMES[level];
  if (!next) return 'This is as big as a home can get.';
  const idea = next.idea && !ideas.includes(next.idea) ? IDEA[next.idea].name : null;
  if (happy >= next.needs) return `Learn ${idea} to turn it into ${a(next.name)}.`;
  return `At ${next.needs} happiness${idea ? `, and with the ${idea} idea,` : ''} it becomes ${a(next.name)}.`;
}

export function explainPlace(s: State, kind: Kind, v: Preview): string {
  const out: string[] = [];
  if (kind === 'home') {
    const home = HOMES[levelFor(v.happy!, s.ideas) - 1];
    out.push(`${home.name} with ${v.happy} happiness and +[${home.residents} residents].`);
  }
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
  const grown = v.effects.reduce((n, e) => n + e.residents, 0);
  if (grown) out.push(grown > 0 ? `Homes grow by +[${grown} residents] right away.` : `Homes shrink by -[${-grown} residents] right away.`);
  if (['park', 'school', 'theater'].includes(kind) && !v.effects.some((e) => e.happy)) out.push(INFO[kind].reach === 'town' ? 'This town has no homes yet.' : 'You have no homes in the 8 tiles around it yet.');
  return out.join(' ') || 'It would do nothing here yet.';
}

/** What building a road would bring. */
export function explainRoad(s: State, pieces: number[]): string {
  const after = structuredClone(s);
  after.coins += 1e6;
  const done = act(after, { do: 'road', pieces });
  if (!done) return '';
  const names = done.linked.map((n) => s.towns[n].name);
  if (!names.length) return 'Tap the next dot to make it longer. It does not reach the center of a town yet.';
  const pay = done.linked.reduce((n, t) => n + earns(after, s.towns[t].at), 0);
  return `Connects ${names.join(' and ')}, which then ${names.length > 1 ? 'pay' : 'pays'} ${coins(pay)} a turn.`;
}

export const goalText = (goal: Goal, n: number) => ({
  residents: `${n} residents`, linked: `${n} connected towns`, level: `A level ${n} town`, income: `${n} coins a turn`, happy: n === 1 ? '1 happy home' : `${n} happy homes`,
})[goal];
export const goalHint: Record<Goal, string> = {
  residents: 'In all your towns together.', linked: 'With a road to your capital, which counts too.', level: 'Any one of your towns.', income: 'From all your towns and buildings.', happy: `Homes with ${HAPPY} happiness or more.`,
};
const more = (n: number) => `${n} more turns`;
export const rewardText = (t: Target) => [more(t.turns), t.coins ? `${t.coins} coins` : null, t.idea ? 'a free idea' : null, t.scout ? 'a scout' : null].filter(Boolean).join(' and ');
export const perkText = (p: Perk): [string, string] => (p.coins ? [`${p.coins} coins`, 'To spend right away.'] : p.income ? [`+${p.income} coins a turn`, 'From this town, while it is connected.'] : [`+${p.joy} happiness`, 'For every home in this town, now and later.']);
export const now = (s: State, goal: Goal) => { const c = city(s); return { residents: c.residents, linked: c.linked, level: c.level, income: c.income, happy: c.happy }[goal]; };

const GROUND: Record<Tile['ground'], [string, string]> = {
  grass: ['Meadow', 'Flat, open land. Most buildings fit here.'],
  sand: ['Sand', 'Flat, open land. Most buildings fit here.'],
  water: ['Water', 'Homes with water in the 8 tiles around them get +[1 happiness], however much water there is. Harbors are built here.'],
  mountain: ['Mountain', 'Too steep to build on. Once you learn Engineering, you can flatten it.'],
};
const FEATURE: Record<NonNullable<Tile['feature']>, [string, string]> = {
  forest: ['Forest', 'Homes in the 8 tiles around it get +[1 happiness]. Building here removes the trees, and so does a Lumber Camp. Roads do not.'],
  soil: ['Fertile soil', 'Farms can only be built on soil like this. Most other buildings fit here too.'],
  ore: ['Ore', 'Mines can only be built on ore like this, and nothing else fits here.'],
  fish: ['Fish', 'Harbors in the 8 tiles around it earn +[1 coin] more. Nothing can be built here.'],
  ruin: ['Ruins', `You find +[${RUIN_COINS} coins] when a scout walks here, or when a town grows onto it.`],
  wonder: ['Natural wonder', 'Homes in the 8 tiles around it get +[3 happiness]. Nothing can be built here.'],
};

export interface About { title: string; text: string; reasons: Reason[]; residents?: number; happy?: number; earns?: number; bar?: { now: number; of: number; text: string } }

export function describe(s: State, i: number): About {
  const t = s.tiles[i];
  if (t.kind === 'hall') return describeTown(s, t.town);
  if (!t.kind) {
    const [title, text] = t.feature ? FEATURE[t.feature] : GROUND[t.ground];
    return { title, text, reasons: [] };
  }
  const reasons: Reason[] = [];
  if (t.kind === 'home') {
    const happy = happiness(s, i, reasons);
    return { title: HOMES[t.level - 1].name, text: outlook(happy, s.ideas), reasons, residents: residentsAt(t), happy };
  }
  const income = earns(s, i, reasons);
  return { title: INFO[t.kind].name, text: ruleOf(t.kind, s.ideas), reasons, earns: income };
}

export function describeTown(s: State, n: number): About {
  const t = s.towns[n];
  if (!t.joined) {
    const land = landOf(s, n);
    const have = (['soil', 'forest', 'ore', 'fish'] as const).map((f) => [f, land.filter((j) => s.tiles[j].feature === f).length] as const).filter(([, c]) => c);
    const names = { soil: 'fertile soil', forest: 'forest', ore: 'ore', fish: 'fish' };
    const flat = land.filter((j) => suits(s.tiles[j], 'home')).length;
    return { title: t.name, text: `Send a scout here to make it yours. It has ${flat} tiles you can build on${have.length ? `, and ${have.map(([f]) => names[f]).join(', ').replace(/, ([^,]*)$/, ' and $1')} nearby` : ''}.`, reasons: [] };
  }
  const reasons: Reason[] = [];
  const income = earns(s, s.towns[n].at, reasons);
  const now = residentsOf(s, n);
  const next = needFor(t.level + 1);
  return {
    title: t.name, earns: income, residents: now, reasons,
    text: `${t.linked ? '' : `Not connected yet. With a road to your capital it pays ${coins(earns({ ...s, towns: s.towns.map((o, k) => (k === n ? { ...o, linked: true } : o)) }, t.at))} a turn. `}${t.room ? 'It can claim more land: tap one of the arrows around it. ' : ''}Each level pays 1 more coin a turn. Level ${t.level + 1} also brings ${isMilestone(t.level + 1) ? 'a reward of your choice' : openSides(s, n).length > t.room ? 'a row of land' : `${SMALL_COINS} coins`}.`,
    bar: { now: now - needFor(t.level), of: next - needFor(t.level), text: `${now} of ${next} residents for level ${t.level + 1}` },
  };
}
