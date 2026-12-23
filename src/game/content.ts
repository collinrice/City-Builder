/** Everything that is written down about the game: buildings, ideas, towns, targets, mayors and maps. No logic. */

/** Turns on the clock when a game starts. Every goal you meet adds more. */
export const CLOCK = 6;
/** This many stars win the game. You can keep going for as long as you like. */
export const WIN = 10;

export const KINDS = ['hall', 'home', 'shop', 'park', 'farm', 'harbor', 'market', 'lumber', 'mine', 'factory', 'school', 'theater'] as const;
export type Kind = (typeof KINDS)[number];

export const IDEAS = ['farming', 'markets', 'forestry', 'masonry', 'steel', 'mining', 'industry', 'sailing', 'engineering', 'schooling', 'culture', 'freshfood', 'clean', 'boardwalks', 'fairs'] as const;
export type Idea = (typeof IDEAS)[number];

/** Where a building can stand. */
export type Site = 'land' | 'soil' | 'forest' | 'ore' | 'water';

export interface KindInfo {
  name: string;
  cost: number;
  site: Site;
  /** The idea that unlocks it. */
  idea?: Idea;
  /** Only one in each town. */
  single?: boolean;
  /** How far its effects go: nowhere, all 8 tiles around it, or every home in its town. */
  reach: 'none' | 'around' | 'town';
  /** The rule in plain words. `+[...]` marks something good and `-[...]` something bad. */
  rule: string;
}

export const INFO: Record<Kind, KindInfo> = {
  hall: { name: 'Town center', cost: 0, site: 'land', single: true, reach: 'none', rule: 'A town with a road to your capital pays coins equal to its level, each turn.' },
  home: { name: 'Home', cost: 16, site: 'land', reach: 'around', rule: 'Grows as soon as it is happy enough. Most of its happiness comes from the 8 tiles around it. Residents help their town reach the next level.' },
  shop: { name: 'Shop', cost: 32, site: 'land', reach: 'around', rule: 'Earns +[1 coin] for every 3 residents in the 8 tiles around it, but -[2 coins] for each other Shop there. Homes in those 8 tiles get +[1 happiness].' },
  park: { name: 'Park', cost: 12, site: 'land', reach: 'around', rule: 'Homes in the 8 tiles around it get +[2 happiness].' },
  farm: { name: 'Farm', cost: 8, site: 'soil', idea: 'farming', reach: 'none', rule: 'Earns +[1 coin] a turn, and much more with a Market nearby. Needs fertile soil.' },
  harbor: { name: 'Harbor', cost: 18, site: 'water', idea: 'sailing', reach: 'around', rule: 'Earns +[1 coin], plus +[1 coin] for each shoal of fish in the 8 tiles around it. Markets nearby earn more. Needs open water.' },
  market: { name: 'Market', cost: 26, site: 'land', idea: 'markets', reach: 'around', rule: 'Earns +[4 coins] for each Farm or Harbor in the 8 tiles around it. Homes in those 8 tiles get +[1 happiness].' },
  lumber: { name: 'Lumber Camp', cost: 12, site: 'forest', idea: 'forestry', reach: 'around', rule: 'Earns +[1 coin], plus +[1 coin] for every 2 forests in the 8 tiles around it. It replaces the forest it stands on.' },
  mine: { name: 'Mine', cost: 16, site: 'ore', idea: 'mining', reach: 'around', rule: 'Earns +[2 coins] a turn. Needs ore. Homes in the 8 tiles around it get -[1 happiness].' },
  factory: { name: 'Factory', cost: 34, site: 'land', idea: 'industry', reach: 'around', rule: 'Earns +[5 coins] for each Mine or Lumber Camp in the 8 tiles around it. Homes in those 8 tiles get -[2 happiness].' },
  school: { name: 'School', cost: 42, site: 'land', idea: 'schooling', single: true, reach: 'town', rule: 'Every home in its town gets +[2 happiness]. One per town.' },
  theater: { name: 'Theater', cost: 75, site: 'land', idea: 'culture', single: true, reach: 'town', rule: 'Every home in its town gets +[3 happiness]. One per town.' },
};

/** What the build bar offers besides buildings. */
export const TOOL = {
  road: { name: 'Road', rule: 'Runs along the lines between tiles, so it never takes up a tile. Towns with a road to your capital pay coins every turn. Tap the dots one by one to lay it out.' },
  scout: { name: 'Scout', rule: 'Walks across the map, clears the clouds, finds ruins and opens villages.' },
};
export type Tool = Kind | keyof typeof TOOL;
export const isTool = (t: Tool | null): t is keyof typeof TOOL => t === 'road' || t === 'scout';

export interface IdeaInfo {
  name: string;
  tier: 1 | 2 | 3;
  /** Which column of the ideas page it stands in. */
  branch: number;
  needs?: Idea;
  /** Building it unlocks, if any. */
  kind?: Kind;
  /** Buildings that do something new once it is learned. */
  adds?: { to: Kind[]; rule: string };
  rule: string;
}

export const IDEA: Record<Idea, IdeaInfo> = {
  farming: { name: 'Farming', tier: 1, branch: 0, kind: 'farm', rule: 'Unlocks the Farm.' },
  markets: { name: 'Markets', tier: 2, branch: 0, needs: 'farming', kind: 'market', rule: 'Unlocks the Market.' },
  forestry: { name: 'Forestry', tier: 1, branch: 1, kind: 'lumber', rule: 'Unlocks the Lumber Camp.' },
  masonry: { name: 'Masonry', tier: 2, branch: 1, needs: 'forestry', rule: 'Townhouses with at least 5 happiness grow into apartment blocks, which hold 5 residents instead of 3.' },
  steel: { name: 'Steel', tier: 3, branch: 1, needs: 'masonry', rule: 'Apartment blocks with at least 9 happiness grow into towers, which hold 8 residents instead of 5.' },
  mining: { name: 'Mining', tier: 1, branch: 2, kind: 'mine', rule: 'Unlocks the Mine.' },
  industry: { name: 'Industry', tier: 2, branch: 2, needs: 'mining', kind: 'factory', rule: 'Unlocks the Factory.' },
  sailing: { name: 'Sailing', tier: 1, branch: 3, kind: 'harbor', rule: 'Unlocks the Harbor.' },
  engineering: { name: 'Engineering', tier: 2, branch: 3, needs: 'sailing', rule: 'Roads can cross open water and mountains. You can also flatten open water and bare mountains in your towns, for 6 coins a tile.' },
  schooling: { name: 'Schooling', tier: 1, branch: 4, kind: 'school', rule: 'Unlocks the School.' },
  culture: { name: 'Culture', tier: 2, branch: 4, needs: 'schooling', kind: 'theater', rule: 'Unlocks the Theater.' },
  freshfood: { name: 'Fresh Food', tier: 3, branch: 0, needs: 'markets', rule: 'Homes get +1 happiness for each Farm in the 8 tiles around them.', adds: { to: ['farm'], rule: 'Homes in the 8 tiles around it get +[1 happiness].' } },
  clean: { name: 'Clean Power', tier: 3, branch: 2, needs: 'industry', rule: 'Mines and Factories no longer make homes around them unhappy.', adds: { to: ['mine', 'factory'], rule: 'Thanks to Clean Power, homes no longer mind it.' } },
  boardwalks: { name: 'Boardwalks', tier: 3, branch: 3, needs: 'engineering', rule: 'Homes get +2 happiness for each Harbor in the 8 tiles around them.', adds: { to: ['harbor'], rule: 'Homes in the 8 tiles around it get +[2 happiness].' } },
  fairs: { name: 'Street Fairs', tier: 3, branch: 4, needs: 'culture', rule: 'Parks earn 3 coins for each Shop or Theater in the 8 tiles around them.', adds: { to: ['park'], rule: 'Earns +[3 coins] for each Shop or Theater in those 8 tiles.' } },
};

/** Ideas cost this much, by tier. */
export const IDEA_COST = { 1: 16, 2: 40, 3: 75 } as const;

/** What a building does, with everything your ideas have added to it. */
export function ruleOf(kind: Kind, ideas: readonly Idea[]) {
  const added = ideas.flatMap((i) => (IDEA[i].adds?.to.includes(kind) ? [IDEA[i]] : []));
  // Clean Power takes a drawback away, so that sentence goes
  const base = added.some((i) => i === IDEA.clean) ? INFO[kind].rule.replace(/ Homes in [^.]*-\[\d happiness\]\./, '') : INFO[kind].rule;
  return [base, ...added.map((i) => i.adds!.rule)].join(' ');
}

/** Homes, from level 1 up. */
export const HOMES = [
  { name: 'Cottage', residents: 2, needs: 0 },
  { name: 'Townhouse', residents: 3, needs: 2 },
  { name: 'Apartment block', residents: 5, needs: 5, idea: 'masonry' as Idea },
  { name: 'Tower', residents: 8, needs: 9, idea: 'steel' as Idea },
];

// --- Towns ------------------------------------------------------------------------

/** What a new level offers. The mayor picks one. */
export interface Perk { coins?: number; income?: number; joy?: number }
/** The residents a town needs for each level. There is no highest level: past the list, each one takes STEP more. */
const NEED = [0, 3, 7, 12, 18, 25, 33, 42];
const STEP = 10;
export const needFor = (level: number) => NEED[level - 1] ?? NEED[NEED.length - 1] + STEP * (level - NEED.length);
/** Every third level is a milestone with a choice. The levels between them bring a row of land, or coins once there is no room. */
export const isMilestone = (level: number) => level % 3 === 0;
export const SMALL_COINS = 15;
/** The two rewards of each milestone. The last pair repeats for every one after it. */
const PERKS: [Perk, Perk][] = [[{ coins: 30 }, { joy: 1 }], [{ income: 4 }, { joy: 2 }], [{ income: 6 }, { joy: 2 }]];
export const perksFor = (level: number) => PERKS[Math.min(level / 3, PERKS.length) - 1];

export const NAMES = ['Alder', 'Birchwick', 'Clayford', 'Dunmere', 'Elmstead', 'Fernley', 'Greyhill', 'Hazelton', 'Ivybridge', 'Kestrel', 'Larkfield', 'Mossgate', 'Northcot', 'Oakham', 'Pinewell', 'Rowanby', 'Stonebeck', 'Thornley'];

// --- Goals -----------------------------------------------------------------------

export const GOALS = ['residents', 'linked', 'level', 'income', 'happy'] as const;
export type Goal = (typeof GOALS)[number];
/** A home counts as happy from here on. */
export const HAPPY = 5;

// --- Mayors, maps, difficulty --------------------------------------------------------

export const MAYORS = ['marlow', 'sorrel', 'flint', 'juno'] as const;
export type Mayor = (typeof MAYORS)[number];

export const MAYOR: Record<Mayor, { name: string; city: string; color: string; dark: string; on: string; idea: Idea; about: string }> = {
  marlow: { name: 'Marlow', city: 'Saltmere', color: '#2a7de1', dark: '#1a57a5', on: '#ffffff', idea: 'sailing', about: 'Starts with Sailing: Harbors earn well near fish, and Engineering comes sooner.' },
  sorrel: { name: 'Sorrel', city: 'Goldacre', color: '#f5b417', dark: '#b27a00', on: '#2a2000', idea: 'farming', about: 'Starts with Farming: cheap Farms now, and rich Markets soon after.' },
  flint: { name: 'Flint', city: 'Ironford', color: '#e4502e', dark: '#a5331a', on: '#ffffff', idea: 'mining', about: 'Starts with Mining: strong early coins, but homes dislike the mines.' },
  juno: { name: 'Juno', city: 'Highgarden', color: '#8a4fd6', dark: '#5f2fa0', on: '#ffffff', idea: 'forestry', about: 'Starts with Forestry: coins from the woods, and apartment blocks sooner.' },
};

export const MAPS = ['river', 'islands', 'highlands', 'desert'] as const;
export type MapType = (typeof MAPS)[number];

export const MAP: Record<MapType, { name: string; about: string }> = {
  river: { name: 'River Valley', about: 'A winding river with fertile soil, and a bit of everything else.' },
  islands: { name: 'Lakes', about: 'Land broken up by water, with plenty of fish. Some roads need a bridge.' },
  highlands: { name: 'Highlands', about: 'Mountains full of ore, with forest all around.' },
  desert: { name: 'Desert', about: 'Open sand, a few green oases, and ruins with coins to find.' },
};

export const LEVELS = ['easy', 'normal', 'hard'] as const;
export type Level = (typeof LEVELS)[number];
