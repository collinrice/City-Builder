/** The full-screen panels: new game, ideas, results and help. */
import { HAPPY, HOMES, IDEA, IDEAS, INFO, LEVELS, MAP, MAPS, MAYOR, MAYORS, SMALL_COINS, WIN, perksFor, type Goal, type Idea, type Level, type MapType, type Mayor, type Perk, type Tool } from '../game/content';
import { goalHint, goalText, now, perkText, rewardText } from '../game/explain';
import { CAPITAL_COINS, ROAD_COST, STEPS, canLearn, city, ideaCost, starsOf, type State } from '../game/rules';
import type { Choices, Save } from '../game/save';
import { blueprint } from './blueprint';
import { el, icon, plural, replay, rich, type Icon } from './dom';
import { diagram, reaches } from './reach';

export type Pictures = (look: string) => HTMLCanvasElement;
const LEVEL: Record<Level, [string, string]> = {
  easy: ['Easy', 'Gentle goals. Good for a first game.'],
  normal: ['Normal', 'Goals that need a plan.'],
  hard: ['Hard', 'Every turn counts.'],
};

/** Each mayor's color, for everything inside `node`. */
export function dress(node: HTMLElement, mayor: Mayor) {
  const { color, dark, on } = MAYOR[mayor];
  node.style.setProperty('--mine', color);
  node.style.setProperty('--mine-dark', dark);
  node.style.setProperty('--on-mine', on);
}

export const lookFor = (kind: Tool) => (kind === 'home' ? 'home1-0' : kind === 'shop' ? 'shop-1' : kind);

export function sheet(title: string, close: (() => void) | null, ...body: (Node | string | null)[]) {
  return el('section.sheet', { role: 'dialog', 'aria-label': title },
    el('header', {}, el('h2', {}, title), close && el('button.round', { onclick: close, ariaLabel: 'Close' }, icon('close'))),
    el('div.scroll', {}, ...body));
}

// --- New game -------------------------------------------------------------------------

export function startPanel(save: Save, picture: Pictures, on: { start: (c: Choices) => void; resume: () => void }) {
  const c = { ...save.choices };
  const node = el('section.start');
  const choose = <T extends string | number>(label: string, options: readonly T[], now: () => T, set: (v: T) => void, show: (v: T) => (Node | string)[], cls = '') =>
    el('fieldset', {}, el('legend', {}, label), el(`div.options${cls}`, {}, ...options.map((o) => {
      const b = el('button', { onclick: () => { set(o); draw(); } }, ...show(o));
      b.setAttribute('aria-pressed', String(now() === o));
      return b;
    })));
  const draw = () => {
    const setup = node.querySelector('.setup');
    const scroll = setup?.scrollTop ?? 0;
    dress(node, c.mayor);
    const m = MAYOR[c.mayor];
    const game = save.game && !save.game.done ? save.game : null;
    node.replaceChildren(
      el('div.title', {}, el('h1', {}, 'Cornerstone'), el('p', {}, 'Open villages and beat the clock.')),
      el('div.setup', {},
        game && el('button.wide.resume', { onclick: on.resume }, 'Continue', el('small', {}, `${MAYOR[game.mayor].city}, ${plural(starsOf(game), 'star')}`)),
        choose('Mayor', MAYORS, () => c.mayor, (v) => (c.mayor = v), (v) => {
          const tile = el('span.face', { style: `--face:${MAYOR[v].color}` }, picture(`hall-${v}`));
          return [tile, MAYOR[v].name];
        }, '.faces'),
        el('p.note', {}, m.about),
        choose('Map', MAPS, () => c.map, (v: MapType) => (c.map = v), (v) => [MAP[v].name], '.maps'),
        el('p.note', {}, MAP[c.map].about),
        choose('Difficulty', LEVELS, () => c.level, (v: Level) => (c.level = v), (v) => [LEVEL[v][0]]),
        el('p.note', {}, LEVEL[c.level][1], save.best[c.level] ? ` Your best: ${plural(save.best[c.level]!, 'star')}.` : '')),
      el('button.wide.primary', { onclick: () => on.start({ ...c }) }, game ? 'Start a new game' : 'Start building'),
    );
    const next = node.querySelector('.setup');
    if (next) next.scrollTop = scroll;
  };
  draw();
  return node;
}

// --- Ideas -----------------------------------------------------------------------------

const PICTURE: Partial<Record<Idea, string>> = { masonry: 'home3-0', steel: 'home4-0', engineering: 'bridge', freshfood: 'stall', clean: 'turbine', boardwalks: 'boardwalk', fairs: 'fair' };
const BRANCH = ['#ffd257', '#7be08a', '#ff9d6b', '#6fdcff', '#e2a6ff'];

/** A sheet of blueprints. Learning an idea turns its drawing into the real thing. */
export function ideasPanel(s: State, picture: Pictures, learn: (i: Idea) => boolean, close: () => void) {
  const about = el('div.idea-about');
  const purse = el('div.purse', {}, icon('coin'), String(s.coins));
  const nodes = new Map<Idea, HTMLElement>();
  const both = (idea: Idea) => {
    const real = picture(PICTURE[idea] ?? lookFor(IDEA[idea].kind!));
    const lines = document.createElement('canvas');
    lines.width = real.width;
    lines.height = real.height;
    lines.getContext('2d')!.drawImage(blueprint(real), 0, 0);
    lines.className = 'picture lines';
    return el('span.pic', {}, lines, real);
  };
  const look = (idea: Idea) => {
    const known = s.ideas.includes(idea);
    const ready = canLearn(s, idea);
    const node = nodes.get(idea)!;
    node.className = `idea ${known ? 'known' : ready ? (s.coins >= ideaCost(s, idea) ? 'ready rich' : 'ready') : 'locked'}${node.classList.contains('picked') ? ' picked' : ''}`;
    node.querySelector('.price')!.replaceChildren(...(known ? [icon('check')] : ready ? s.gifts ? ['Free'] : [icon('coin'), String(ideaCost(s, idea))] : [icon('lock')]));
  };
  const show = (idea: Idea) => {
    for (const [i, n] of nodes) n.classList.toggle('picked', i === idea);
    const { name, kind, needs, rule } = IDEA[idea];
    const known = s.ideas.includes(idea);
    const price = ideaCost(s, idea);
    const ready = canLearn(s, idea);
    const short = price - s.coins;
    about.className = `idea-about${known ? ' known' : ''}`;
    about.replaceChildren(
      el('div.what', {}, both(idea), el('div', {}, el('h3', {}, name), el('p', {}, ...rich(kind ? `${rule} ${INFO[kind].rule}` : rule)), kind ? reaches(kind) : null)),
      known ? el('span.state', {}, icon('check'), 'Learned')
        : !ready ? el('span.state', {}, icon('lock'), `Learn ${IDEA[needs!].name} first`)
          : el('button.wide.primary', { disabled: short > 0, onclick: () => take(idea) }, short > 0 ? `You need ${plural(short, 'more coin', 'more coins')}` : 'Learn', price ? el('span.price', {}, icon('coin'), String(price)) : ' for free'),
    );
  };
  const take = (idea: Idea) => {
    if (!learn(idea)) return;
    purse.lastChild!.textContent = String(s.coins);
    for (const i of nodes.keys()) look(i);
    show(idea);
    replay(nodes.get(idea)!, 'fresh');
    replay(about, 'fresh');
    setTimeout(close, 1350);
  };
  const tree = el('div.tree', {}, ...IDEAS.map((idea) => {
    const node = el('button.idea', { onclick: () => show(idea), style: `--b:${BRANCH[IDEA[idea].branch]};grid-area:${4 - IDEA[idea].tier}/${IDEA[idea].branch + 1}` }, both(idea), el('b', {}, IDEA[idea].name), el('span.price'));
    nodes.set(idea, node);
    look(idea);
    return node;
  }));
  const panel = el('section.sheet.ideas', { role: 'dialog', 'aria-label': 'Ideas' },
    el('header', {}, el('h2', {}, 'Ideas'), purse, el('button.round', { onclick: close, ariaLabel: 'Close' }, icon('close'))),
    el('p.note', {}, s.gifts ? 'Your reward: the next idea is free.' : 'Start at the bottom. The top row gives your buildings new ways to help each other.'),
    tree, about);
  show(IDEAS.find((i) => canLearn(s, i) && s.coins >= ideaCost(s, i)) ?? IDEAS.find((i) => canLearn(s, i)) ?? 'farming');
  return panel;
}

// --- Choices: a town's reward, or the next goal -------------------------------------------

export const GOAL_ICON: Record<Goal, Icon> = { residents: 'people', linked: 'road', level: 'town', income: 'coin', happy: 'heart' };
const RISK = ['Safe', 'Bold', 'Daring'];

export const stars = (n: number) => el('span.stars', { role: 'img', 'aria-label': plural(n, 'star') }, ...Array.from({ length: n }, () => icon('star')));

const choice = (title: string, text: string, ...options: HTMLElement[]) =>
  el('section.sheet.end.choice', { role: 'dialog', 'aria-label': title }, el('div.scroll', {}, el('h2.big', {}, title), el('p', {}, text), ...options));

export function perkPanel(s: State, pick: (which: 0 | 1) => void) {
  const { town, level } = s.picks[0];
  const show = (p: Perk, which: 0 | 1) => el('button.option', { onclick: () => pick(which) }, icon(p.joy ? 'heart' : 'coin'), el('span', {}, el('b', {}, perkText(p)[0]), el('span', {}, perkText(p)[1])));
  const [a, b] = perksFor(level);
  return choice(`${s.towns[town].name} is now level ${level}`, 'This is a milestone, so you pick a reward.', show(a, 0), show(b, 1));
}

export function targetPanel(s: State, pick: (which: number) => void) {
  const all = starsOf(s);
  const last = s.met.at(-1)!;
  const won = all >= WIN && all - last.stars < WIN;
  return choice(won ? 'You win!' : 'Goal met!', won ? `You have ${all} stars. Keep going and see how many more you can get.` : `${plural(all, 'star')} so far${all < WIN ? `, ${WIN} to win` : ''}. You have ${plural(s.clock, 'turn')} left. What is next?`,
    ...s.offer!.map((t, n) => el(`button.option.risk${n}`, { onclick: () => pick(n) }, icon(GOAL_ICON[t.goal]),
      el('span', {}, el('span.risk', {}, RISK[t.stars - 1], stars(t.stars)), el('b', {}, goalText(t.goal, t.amount)),
        el('span', {}, `${t.goal === 'happy' ? `${goalHint.happy} ` : ''}You have ${t.goal === 'level' ? `level ${now(s, t.goal)}` : now(s, t.goal)} now.`), el('em', {}, rewardText(t).replace(/^./, (x) => x.toUpperCase()))))));
}

// --- Results ------------------------------------------------------------------------------

export function resultsPanel(s: State, record: boolean, on: { again: () => void; look: () => void }) {
  const c = city(s);
  const all = starsOf(s);
  const won = all >= WIN;
  const best = Math.max(...s.towns.map((t) => (t.joined ? t.level : 0)));
  const rows: [Icon, string, number][] = [
    ['check', 'Goals met', s.met.length], ['clock', 'Turns played', s.turn], ['people', 'Residents', c.residents], ['town', `Towns, the biggest at level ${best}`, c.towns], ['coin', 'Coins a turn', c.income],
  ];
  const panel = el('section.sheet.end', { role: 'dialog', 'aria-label': 'Results' },
    el('div.scroll', {},
      el('p.kicker', {}, `${MAP[s.map].name}, ${LEVEL[s.level][0]}`),
      el('h2.big', {}, `${plural(all, 'star')}${won ? ', you win!' : ''}`),
      el('p', {}, `Time ran out with ${now(s, s.target.goal)} of ${goalText(s.target.goal, s.target.amount).replace(/^A level (\d+) town/, 'level $1')}.${won ? '' : ` You need ${WIN} stars to win.`}${record ? ' This is your best yet.' : ''}`),
      el('div.tally', {}, ...rows.flatMap(([i, name, n]) => [icon(i), el('span', {}, name), el('b', {}, String(n))]))),
    el('div.actions', {}, el('button.wide', { onclick: on.look }, 'Look around'), el('button.wide.primary', { onclick: on.again }, 'New game')));
  dress(panel, s.mayor);
  return panel;
}

// --- Help and menu -----------------------------------------------------------------------------

export function helpPanel(picture: Pictures, close: () => void) {
  const item = (look: string, title: string, text: string) => el('div.help', {}, picture(look), el('div', {}, el('h3', {}, title), el('p', {}, ...rich(text))));
  return sheet('How to play', close,
    item('hall-marlow', 'The goal', `The clock shows how many turns you have left. Each goal you meet adds turns and earns stars. ${WIN} stars win the game, and you can keep going for a record. The game ends when the clock runs out.`),
    el('div.help', {}, el('span.stand', {}, icon('star')), el('div', {}, el('h3', {}, 'Choosing goals'), el('p', {}, 'After each goal you pick the next from three. Daring goals ask for more, but earn more stars and better rewards. Goals get harder as you go. Turns you have left carry over.'))),
    item('scout-marlow', 'Scouts', `Tap your scout, then a tile to send it there, even into the clouds. It walks ${STEPS} tiles a turn, twice as fast along roads and slower over water and mountains. A village becomes yours when a scout walks onto its land.`),
    item('road', 'Roads', `Roads run between tiles and cost ${ROAD_COST} coins a piece. A town with a road to your capital pays coins equal to its level every turn. Crossing open water or mountains needs Engineering and costs double.`),
    item('home2-0', 'Growing towns', `A town goes up a level as soon as enough residents live in it, and there is no highest level. Each level pays 1 more coin a turn. Every third level is a milestone, where you pick a reward. The levels between bring a row of land, up to 20 tiles: tap an arrow to choose the side. Once a town has no room left, it gets ${SMALL_COINS} coins instead.`),
    item('home3-0', 'Growing homes', `Homes grow or shrink right away when their happiness changes. A ${HOMES[1].name.toLowerCase()} needs ${HOMES[1].needs} happiness, an ${HOMES[2].name.toLowerCase()} ${HOMES[2].needs} and a ${HOMES[3].name.toLowerCase()} ${HOMES[3].needs}. The last two also need an idea.`),
    el('div.help', {}, diagram(), el('div', {}, el('h3', {}, 'What affects what'), el('p', {}, 'Buildings affect the 8 tiles around them, corners included, even in another of your towns. Schools and Theaters affect every home in their own town instead.'))),
    item('market', 'Earning coins', `You collect coins each time you end your turn. Your capital pays its level plus ${CAPITAL_COINS}. The best earners work together: Farms and Harbors feed Markets, and Mines and Lumber Camps feed Factories. Shops earn from the residents around them, but take customers from each other. Prices never change.`),
    item('stall', 'Ideas that connect things', 'The ideas in the top row add no new buildings. They give buildings you already have a new way to help each other, so pick the ones that suit your towns.'),
    el('p.note', {}, `A happy home is one with ${HAPPY} happiness or more.`),
  );
}

export function menuPanel(on: { help: () => void; quit: () => void; close: () => void }) {
  return sheet('Menu', on.close,
    el('button.wide', { onclick: on.close }, 'Back to the game'),
    el('button.wide', { onclick: on.help }, 'How to play'),
    el('button.wide', { onclick: on.quit }, 'New game'),
    el('p.note', {}, 'Your game is saved after every move, so you can continue it from the start screen.'));
}
