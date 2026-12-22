/** Everything that is written down about the game: buildings, ideas, mayors and maps. No logic. */

export const TURNS = 30;

export const KINDS = [
  'hall', 'home', 'shop', 'park',
  'farm', 'market', 'station',
  'lumber', 'mine', 'factory', 'power',
  'harbor', 'hotel',
  'outpost', 'school', 'theater',
  'lighthouse', 'bazaar', 'foundry', 'conservatory',
] as const;
export type Kind = (typeof KINDS)[number];

export const IDEAS = [
  'farming', 'markets', 'railways',
  'forestry', 'masonry', 'steel',
  'mining', 'industry', 'electricity',
  'sailing', 'engineering', 'tourism',
  'surveying', 'schooling', 'culture',
] as const;
export type Idea = (typeof IDEAS)[number];

/** Where a building can stand. */
export type Site = 'land' | 'soil' | 'forest' | 'ore' | 'water' | 'shore';

export interface KindInfo {
  name: string;
  cost: number;
  site: Site;
  /** The idea that unlocks it. */
  idea?: Idea;
  /** Only one per city. */
  single?: boolean;
  /** Free land it claims: 0 is the 4 tiles beside it, 1 or more is everything within that many tiles. */
  claims: number;
  /** The rule in plain words. `+[...]` marks something good and `-[...]` something bad. */
  rule: string;
}

export const INFO: Record<Kind, KindInfo> = {
  hall: { name: 'City Hall', cost: 0, site: 'land', single: true, claims: 0, rule: 'The heart of your city. Earns +[4 coins] every turn.' },
  home: { name: 'Home', cost: 5, site: 'land', claims: 0, rule: 'Houses residents, who pay taxes. The happier it is, the bigger it grows.' },
  shop: { name: 'Shop', cost: 8, site: 'land', claims: 0, rule: 'Earns +[1 coin] for each home next to it. Homes next to it get +[1 happiness].' },
  park: { name: 'Park', cost: 5, site: 'land', claims: 0, rule: 'Homes next to it get +[2 happiness].' },
  farm: { name: 'Farm', cost: 5, site: 'soil', idea: 'farming', claims: 0, rule: 'Built on fertile soil. Earns +[2 coins].' },
  market: { name: 'Market', cost: 10, site: 'land', idea: 'markets', claims: 0, rule: 'Earns +[1 coin], and +[1 coin] for each farm and harbor next to it. Homes next to it get +[1 happiness].' },
  station: { name: 'Station', cost: 22, site: 'land', idea: 'railways', claims: 2, rule: 'Earns +[1 coin] for each home within 2 tiles. Claims land up to 2 tiles away.' },
  lumber: { name: 'Lumber Camp', cost: 6, site: 'forest', idea: 'forestry', claims: 0, rule: 'Built in a forest. Earns +[1 coin], and +[1 coin] for every 2 forests next to it.' },
  mine: { name: 'Mine', cost: 8, site: 'ore', idea: 'mining', claims: 0, rule: 'Built on ore. Earns +[3 coins]. Homes next to it get -[1 happiness].' },
  factory: { name: 'Factory', cost: 14, site: 'land', idea: 'industry', claims: 0, rule: 'Earns +[2 coins] for each mine and lumber camp next to it. Homes next to it get -[2 happiness].' },
  power: { name: 'Power Plant', cost: 18, site: 'land', idea: 'electricity', claims: 0, rule: 'Shops, markets and factories within 2 tiles earn +[1 coin] more. Homes next to it get -[2 happiness].' },
  harbor: { name: 'Harbor', cost: 7, site: 'water', idea: 'sailing', claims: 1, rule: 'Built on water. Earns +[1 coin], and +[1 coin] for each shoal of fish next to it. Claims all 8 tiles around it.' },
  hotel: { name: 'Hotel', cost: 16, site: 'land', idea: 'tourism', claims: 0, rule: 'Earns +[1 coin] for each park next to it, +[2 coins] beside water and +[3 coins] beside a natural wonder.' },
  outpost: { name: 'Outpost', cost: 3, site: 'land', idea: 'surveying', claims: 1, rule: 'Claims all 8 tiles around it. You can build over it later.' },
  school: { name: 'School', cost: 14, site: 'land', idea: 'schooling', claims: 0, rule: 'Homes within 2 tiles get +[2 happiness]. A second school does not add more.' },
  theater: { name: 'Theater', cost: 22, site: 'land', idea: 'culture', claims: 0, rule: 'Homes within 2 tiles get +[3 happiness]. A second theater does not add more.' },
  lighthouse: { name: 'Lighthouse', cost: 14, site: 'shore', single: true, claims: 2, rule: 'Built on land or water. Claims land up to 2 tiles away and earns +[2 coins]. One per city.' },
  bazaar: { name: 'Grand Bazaar', cost: 12, site: 'land', single: true, claims: 0, rule: 'Earns +[1 coin] for each different kind of building within 2 tiles. One per city.' },
  foundry: { name: 'Foundry', cost: 10, site: 'land', single: true, claims: 0, rule: 'Earns +[2 coins] for each mine, lumber camp and factory within 2 tiles. One per city.' },
  conservatory: { name: 'Conservatory', cost: 7, site: 'land', single: true, claims: 0, rule: 'Homes within 2 tiles get +[3 happiness]. Earns +[2 coins]. One per city.' },
};

export interface IdeaInfo {
  name: string;
  tier: 1 | 2 | 3;
  needs?: Idea;
  /** Building it unlocks, if any. */
  kind?: Kind;
  rule: string;
}

export const IDEA: Record<Idea, IdeaInfo> = {
  farming: { name: 'Farming', tier: 1, kind: 'farm', rule: 'Unlocks the Farm.' },
  markets: { name: 'Markets', tier: 2, needs: 'farming', kind: 'market', rule: 'Unlocks the Market.' },
  railways: { name: 'Railways', tier: 3, needs: 'markets', kind: 'station', rule: 'Unlocks the Station.' },
  forestry: { name: 'Forestry', tier: 1, kind: 'lumber', rule: 'Unlocks the Lumber Camp.' },
  masonry: { name: 'Masonry', tier: 2, needs: 'forestry', rule: 'Townhouses with enough happiness grow into apartment blocks.' },
  steel: { name: 'Steel', tier: 3, needs: 'masonry', rule: 'Apartment blocks with enough happiness grow into towers.' },
  mining: { name: 'Mining', tier: 1, kind: 'mine', rule: 'Unlocks the Mine.' },
  industry: { name: 'Industry', tier: 2, needs: 'mining', kind: 'factory', rule: 'Unlocks the Factory.' },
  electricity: { name: 'Electricity', tier: 3, needs: 'industry', kind: 'power', rule: 'Unlocks the Power Plant.' },
  sailing: { name: 'Sailing', tier: 1, kind: 'harbor', rule: 'Unlocks the Harbor.' },
  engineering: { name: 'Engineering', tier: 2, needs: 'sailing', rule: 'Turns water and mountains you own into building land.' },
  tourism: { name: 'Tourism', tier: 3, needs: 'engineering', kind: 'hotel', rule: 'Unlocks the Hotel.' },
  surveying: { name: 'Surveying', tier: 1, kind: 'outpost', rule: 'Unlocks the Outpost.' },
  schooling: { name: 'Schooling', tier: 2, needs: 'surveying', kind: 'school', rule: 'Unlocks the School.' },
  culture: { name: 'Culture', tier: 3, needs: 'schooling', kind: 'theater', rule: 'Unlocks the Theater.' },
};

/** Every building of a kind makes the next one this much dearer. */
export const rise = (kind: Kind) => Math.max(1, Math.round(INFO[kind].cost / 3));

/** Homes, from level 1 up. */
export const HOMES = [
  { name: 'Cottage', residents: 2, needs: 0 },
  { name: 'Townhouse', residents: 3, needs: 2 },
  { name: 'Apartment block', residents: 5, needs: 5, idea: 'masonry' as Idea },
  { name: 'Tower', residents: 8, needs: 9, idea: 'steel' as Idea },
];

export const MAYORS = ['marlow', 'sorrel', 'flint', 'juno'] as const;
export type Mayor = (typeof MAYORS)[number];

export const MAYOR: Record<Mayor, { name: string; city: string; color: string; dark: string; on: string; idea: Idea; special: Kind; about: string }> = {
  marlow: { name: 'Marlow', city: 'Saltmere', color: '#2a7de1', dark: '#1a57a5', on: '#ffffff', idea: 'sailing', special: 'lighthouse', about: 'Knows the coast and claims land early.' },
  sorrel: { name: 'Sorrel', city: 'Goldacre', color: '#f5b417', dark: '#b27a00', on: '#2a2000', idea: 'farming', special: 'bazaar', about: 'Farms, trades and mixes every kind of building.' },
  flint: { name: 'Flint', city: 'Ironford', color: '#e4502e', dark: '#a5331a', on: '#ffffff', idea: 'mining', special: 'foundry', about: 'Digs for coins first and tidies up later.' },
  juno: { name: 'Juno', city: 'Highgarden', color: '#8a4fd6', dark: '#5f2fa0', on: '#ffffff', idea: 'forestry', special: 'conservatory', about: 'Builds happy homes that grow tall.' },
};

export const MAPS = ['river', 'islands', 'highlands', 'desert'] as const;
export type MapType = (typeof MAPS)[number];

export const MAP: Record<MapType, { name: string; about: string }> = {
  river: { name: 'River Valley', about: 'Fertile soil along a winding river. A bit of everything.' },
  islands: { name: 'Islands', about: 'Little land and plenty of fish. Harbors carry you across.' },
  highlands: { name: 'Highlands', about: 'Mountains full of ore, wrapped in forest.' },
  desert: { name: 'Desert', about: 'Open sand, a few green oases, and ruins to find.' },
};

export const LEVELS = ['easy', 'normal', 'hard'] as const;
export type Level = (typeof LEVELS)[number];
