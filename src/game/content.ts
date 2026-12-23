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
  /** Free land it claims: 0 is the 4 tiles on its sides, 1 all 8 around it, 2 all 24 within two steps. */
  claims: number;
  /** How far its effects go: 0 is nowhere, 1 all 8 tiles around it, 2 all 24 within two steps. */
  reach: number;
  /** The rule in plain words. `+[...]` marks something good and `-[...]` something bad. */
  rule: string;
}

export const INFO: Record<Kind, KindInfo> = {
  hall: { name: 'City Hall', cost: 0, site: 'land', single: true, claims: 0, reach: 0, rule: 'The heart of your city. Earns +[4 coins] a turn.' },
  home: { name: 'Home', cost: 5, site: 'land', claims: 0, reach: 1, rule: 'Residents live here and pay taxes: +[1 coin] a turn for every 5 residents in your city. A home gets most of its happiness from the 8 tiles around it, and happy homes grow.' },
  shop: { name: 'Shop', cost: 8, site: 'land', claims: 0, reach: 1, rule: 'Earns +[1 coin] for each home in the 8 tiles around it. Those homes get +[1 happiness].' },
  park: { name: 'Park', cost: 5, site: 'land', claims: 0, reach: 1, rule: 'Homes in the 8 tiles around it get +[2 happiness].' },
  farm: { name: 'Farm', cost: 5, site: 'soil', idea: 'farming', claims: 0, reach: 0, rule: 'Earns +[2 coins] a turn. Needs fertile soil.' },
  market: { name: 'Market', cost: 10, site: 'land', idea: 'markets', claims: 0, reach: 1, rule: 'Earns +[1 coin], plus +[1 coin] for each farm or harbor in the 8 tiles around it. Homes in those 8 tiles get +[1 happiness].' },
  station: { name: 'Station', cost: 22, site: 'land', idea: 'railways', claims: 2, reach: 2, rule: 'Earns +[1 coin] for each home up to 2 tiles away (24 tiles). Claims all 24 of those tiles too.' },
  lumber: { name: 'Lumber Camp', cost: 6, site: 'forest', idea: 'forestry', claims: 0, reach: 1, rule: 'Earns +[1 coin], plus +[1 coin] for every 2 forests in the 8 tiles around it. It replaces the forest it stands on.' },
  mine: { name: 'Mine', cost: 8, site: 'ore', idea: 'mining', claims: 0, reach: 1, rule: 'Earns +[3 coins] a turn. Needs a mountain with ore. Homes in the 8 tiles around it get -[1 happiness].' },
  factory: { name: 'Factory', cost: 14, site: 'land', idea: 'industry', claims: 0, reach: 1, rule: 'Earns +[2 coins] for each mine or lumber camp in the 8 tiles around it. Homes in those 8 tiles get -[2 happiness].' },
  power: { name: 'Power Plant', cost: 18, site: 'land', idea: 'electricity', claims: 0, reach: 2, rule: 'Shops, markets and factories up to 2 tiles away (24 tiles) earn +[1 coin] more. Homes in the 8 tiles around it get -[2 happiness].' },
  harbor: { name: 'Harbor', cost: 7, site: 'water', idea: 'sailing', claims: 1, reach: 1, rule: 'Earns +[1 coin], plus +[1 coin] for each shoal of fish in the 8 tiles around it. Needs open water. Claims all 8 tiles around it.' },
  hotel: { name: 'Hotel', cost: 16, site: 'land', idea: 'tourism', claims: 0, reach: 1, rule: 'Earns +[1 coin] for each park in the 8 tiles around it. Water in those 8 tiles adds +[2 coins], and a natural wonder adds +[3 coins].' },
  outpost: { name: 'Outpost', cost: 3, site: 'land', idea: 'surveying', claims: 1, reach: 0, rule: 'A cheap way to claim land. It takes all 8 tiles around it, and you can replace it with another building later.' },
  school: { name: 'School', cost: 14, site: 'land', idea: 'schooling', claims: 0, reach: 2, rule: 'Homes up to 2 tiles away (24 tiles) get +[2 happiness]. A home only counts one school.' },
  theater: { name: 'Theater', cost: 22, site: 'land', idea: 'culture', claims: 0, reach: 2, rule: 'Homes up to 2 tiles away (24 tiles) get +[3 happiness]. A home only counts one theater.' },
  lighthouse: { name: 'Lighthouse', cost: 14, site: 'shore', single: true, claims: 2, reach: 0, rule: 'Earns +[2 coins] a turn. Stands on land or water and claims every free tile up to 2 away (24 tiles). You can only have one.' },
  bazaar: { name: 'Grand Bazaar', cost: 12, site: 'land', single: true, claims: 0, reach: 2, rule: 'Earns +[1 coin] for each different kind of building up to 2 tiles away (24 tiles). You can only have one.' },
  foundry: { name: 'Foundry', cost: 10, site: 'land', single: true, claims: 0, reach: 2, rule: 'Earns +[2 coins] for each mine, lumber camp and factory up to 2 tiles away (24 tiles). You can only have one.' },
  conservatory: { name: 'Conservatory', cost: 7, site: 'land', single: true, claims: 0, reach: 2, rule: 'Homes up to 2 tiles away (24 tiles) get +[3 happiness]. Earns +[2 coins] a turn. You can only have one.' },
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
  masonry: { name: 'Masonry', tier: 2, needs: 'forestry', rule: 'Townhouses with at least 5 happiness grow into apartment blocks, which hold 5 residents instead of 3.' },
  steel: { name: 'Steel', tier: 3, needs: 'masonry', rule: 'Apartment blocks with at least 9 happiness grow into towers, which hold 8 residents instead of 5.' },
  mining: { name: 'Mining', tier: 1, kind: 'mine', rule: 'Unlocks the Mine.' },
  industry: { name: 'Industry', tier: 2, needs: 'mining', kind: 'factory', rule: 'Unlocks the Factory.' },
  electricity: { name: 'Electricity', tier: 3, needs: 'industry', kind: 'power', rule: 'Unlocks the Power Plant.' },
  sailing: { name: 'Sailing', tier: 1, kind: 'harbor', rule: 'Unlocks the Harbor.' },
  engineering: { name: 'Engineering', tier: 2, needs: 'sailing', rule: 'Turn open water and bare mountains on your land into flat ground. It costs 6 coins a tile: tap the tile to start.' },
  tourism: { name: 'Tourism', tier: 3, needs: 'engineering', kind: 'hotel', rule: 'Unlocks the Hotel.' },
  surveying: { name: 'Surveying', tier: 1, kind: 'outpost', rule: 'Unlocks the Outpost.' },
  schooling: { name: 'Schooling', tier: 2, needs: 'surveying', kind: 'school', rule: 'Unlocks the School.' },
  culture: { name: 'Culture', tier: 3, needs: 'schooling', kind: 'theater', rule: 'Unlocks the Theater.' },
};

/** Every building of a kind makes the next one cost this much more. */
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
  marlow: { name: 'Marlow', city: 'Saltmere', color: '#2a7de1', dark: '#1a57a5', on: '#ffffff', idea: 'sailing', special: 'lighthouse', about: 'Knows the coast and claims land fast.' },
  sorrel: { name: 'Sorrel', city: 'Goldacre', color: '#f5b417', dark: '#b27a00', on: '#2a2000', idea: 'farming', special: 'bazaar', about: 'Farms, trades and builds a bit of everything.' },
  flint: { name: 'Flint', city: 'Ironford', color: '#e4502e', dark: '#a5331a', on: '#ffffff', idea: 'mining', special: 'foundry', about: 'Gets rich from mines and industry.' },
  juno: { name: 'Juno', city: 'Highgarden', color: '#8a4fd6', dark: '#5f2fa0', on: '#ffffff', idea: 'forestry', special: 'conservatory', about: 'Builds happy homes that grow into towers.' },
};

export const MAPS = ['river', 'islands', 'highlands', 'desert'] as const;
export type MapType = (typeof MAPS)[number];

export const MAP: Record<MapType, { name: string; about: string }> = {
  river: { name: 'River Valley', about: 'A winding river with fertile soil, and a bit of everything else.' },
  islands: { name: 'Islands', about: 'Little land and plenty of fish. Harbors help you reach the next island.' },
  highlands: { name: 'Highlands', about: 'Mountains full of ore, with forest all around.' },
  desert: { name: 'Desert', about: 'Open sand, a few green oases, and ruins with coins to find.' },
};

export const LEVELS = ['easy', 'normal', 'hard'] as const;
export type Level = (typeof LEVELS)[number];

/** The tiles a building claims, or that its effects reach, in words. */
export const CLAIMED = ['the 4 tiles on its sides', 'the 8 tiles around it', 'the 24 tiles up to 2 away'];
export const TILES = [4, 8, 24];
