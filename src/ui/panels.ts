/** The full-screen panels: new game, ideas, results and help. */
import { HOMES, IDEA, IDEAS, INFO, LEVELS, MAP, MAPS, MAYOR, MAYORS, TURNS, type Idea, type Kind, type Level, type MapType, type Mayor } from '../game/content';
import { POINTS, canLearn, ideaCost, score, type Player, type State } from '../game/rules';
import type { Choices, Save } from '../game/save';
import { blueprint } from './blueprint';
import { el, icon, plural, replay, rich, type Icon } from './dom';
import { diagram, reaches } from './reach';

export type Pictures = (look: string) => HTMLCanvasElement;
const LEVEL: Record<Level, [string, string]> = {
  easy: ['Easy', 'Rivals often miss good moves.'],
  normal: ['Normal', 'Rivals plan well but make some mistakes.'],
  hard: ['Hard', 'Rivals rarely make mistakes. They follow the same rules as you.'],
};

/** Each mayor's color, for everything inside `node`. */
export function dress(node: HTMLElement, mayor: Mayor) {
  const { color, dark, on } = MAYOR[mayor];
  node.style.setProperty('--mine', color);
  node.style.setProperty('--mine-dark', dark);
  node.style.setProperty('--on-mine', on);
}

export const lookFor = (kind: Kind) => (kind === 'home' ? 'home1-0' : kind === 'shop' ? 'shop-1' : kind);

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
      el('div.title', {}, el('h1', {}, 'Cornerstone'), el('p', {}, 'Build the greatest city in 30 turns.')),
      el('div.setup', {},
        game && el('button.wide.resume', { onclick: on.resume }, 'Continue', el('small', {}, `${MAYOR[game.players[0].mayor].city}, turn ${game.turn} of ${TURNS}`)),
        choose('Mayor', MAYORS, () => c.mayor, (v) => (c.mayor = v), (v) => {
          const tile = el('span.face', { style: `--face:${MAYOR[v].color}` }, picture(MAYOR[v].special));
          return [tile, MAYOR[v].name];
        }, '.faces'),
        el('p.note', {}, `${m.about} Starts with the ${IDEA[m.idea].name} idea. Special building: `, el('b', {}, INFO[m.special].name), '. ', ...rich(INFO[m.special].rule)),
        choose('Map', MAPS, () => c.map, (v: MapType) => (c.map = v), (v) => [MAP[v].name], '.maps'),
        el('p.note', {}, MAP[c.map].about),
        el('div.two', {},
          choose('Rivals', [1, 2, 3], () => c.rivals, (v) => (c.rivals = v), (v) => [String(v)]),
          choose('Difficulty', LEVELS, () => c.level, (v: Level) => (c.level = v), (v) => [LEVEL[v][0]])),
        el('p.note', {}, LEVEL[c.level][1], save.best[c.level] ? ` Your best score: ${save.best[c.level]}.` : '')),
      el('button.wide.primary', { onclick: () => on.start({ ...c }) }, game ? 'Start a new game' : 'Start building'),
    );
    const next = node.querySelector('.setup');
    if (next) next.scrollTop = scroll;
  };
  draw();
  return node;
}

// --- Ideas -----------------------------------------------------------------------------

const PICTURE: Partial<Record<Idea, string>> = { masonry: 'home3-0', steel: 'home4-0', engineering: 'lighthouse' };
const BRANCH = ['#ffd257', '#7be08a', '#ff9d6b', '#6fdcff', '#e2a6ff'];

/** A sheet of blueprints. Learning an idea turns its drawing into the real thing. */
export function ideasPanel(player: Player, picture: Pictures, learn: (i: Idea) => boolean, close: () => void) {
  const about = el('div.idea-about');
  const purse = el('div.purse', {}, icon('coin'), String(player.coins));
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
    const known = player.ideas.includes(idea);
    const ready = canLearn(player, idea);
    const node = nodes.get(idea)!;
    node.className = `idea ${known ? 'known' : ready ? (player.coins >= ideaCost(player, idea) ? 'ready rich' : 'ready') : 'locked'}${node.classList.contains('picked') ? ' picked' : ''}`;
    node.querySelector('.price')!.replaceChildren(...(known ? [icon('check')] : ready ? [icon('coin'), String(ideaCost(player, idea))] : [icon('lock')]));
  };
  const show = (idea: Idea) => {
    for (const [i, n] of nodes) n.classList.toggle('picked', i === idea);
    const { name, kind, needs, rule, tier } = IDEA[idea];
    const known = player.ideas.includes(idea);
    const price = ideaCost(player, idea);
    const ready = canLearn(player, idea);
    const short = price - player.coins;
    about.className = `idea-about${known ? ' known' : ''}`;
    about.replaceChildren(
      el('div.what', {}, both(idea), el('div', {}, el('h3', {}, name), el('p', {}, ...rich(kind ? `${rule} ${INFO[kind].rule}` : rule)), kind ? reaches(kind) : null)),
      known ? el('span.state', {}, icon('check'), `Learned, worth ${POINTS.idea[tier]} points`)
        : !ready ? el('span.state', {}, icon('lock'), `Learn ${IDEA[needs!].name} first`)
          : el('button.wide.primary', { disabled: short > 0, onclick: () => take(idea) }, short > 0 ? `You need ${plural(short, 'more coin', 'more coins')}` : 'Learn', el('span.price', {}, icon('coin'), String(price))),
    );
  };
  const take = (idea: Idea) => {
    if (!learn(idea)) return;
    purse.lastChild!.textContent = String(player.coins);
    for (const i of nodes.keys()) look(i);
    show(idea);
    replay(nodes.get(idea)!, 'fresh');
    replay(about, 'fresh');
    setTimeout(close, 1350);
  };
  const tree = el('div.tree', {}, ...IDEAS.map((idea, n) => {
    const node = el('button.idea', { onclick: () => show(idea), style: `--b:${BRANCH[Math.floor(n / 3)]};grid-area:${4 - IDEA[idea].tier}/${Math.floor(n / 3) + 1}` }, both(idea), el('b', {}, IDEA[idea].name), el('span.price'));
    nodes.set(idea, node);
    look(idea);
    return node;
  }));
  const panel = el('section.sheet.ideas', { role: 'dialog', 'aria-label': 'Ideas' },
    el('header', {}, el('h2', {}, 'Ideas'), purse, el('button.round', { onclick: close, ariaLabel: 'Close' }, icon('close'))),
    el('p.note', {}, 'Each idea you learn makes the next one cost 5 coins more.'),
    tree, about);
  show(IDEAS.find((i) => canLearn(player, i) && player.coins >= ideaCost(player, i)) ?? IDEAS.find((i) => canLearn(player, i)) ?? 'farming');
  return panel;
}

// --- Results ------------------------------------------------------------------------------

const ROWS = [['residents', 'Residents'], ['happiness', 'Happiness'], ['trade', 'Trade'], ['land', 'Land'], ['ideas', 'Ideas']] as const;

function chart(s: State) {
  const W = 340;
  const H = 120;
  const max = Math.max(...s.players.flatMap((p) => p.history), 1);
  const line = (h: number[]) => h.map((v, i) => `${i ? 'L' : 'M'}${(6 + (i / Math.max(1, TURNS - 1)) * (W - 12)).toFixed(1)} ${(H - 6 - (v / max) * (H - 16)).toFixed(1)}`).join('');
  const box = el('div.chart', { role: 'img', 'aria-label': 'Score of each city through the game' });
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}"><path class="base" d="M6 ${H - 6}H${W - 6}"/>${[...s.players].reverse().map((p) => `<path class="under" d="${line(p.history)}"/><path style="stroke:${MAYOR[p.mayor].color}" d="${line(p.history)}"/>`).join('')}</svg>`;
  return box;
}

export function resultsPanel(s: State, record: boolean, on: { again: () => void; look: () => void }) {
  const all = s.players.map((p, i) => ({ p, i, score: score(s, i) })).sort((a, b) => b.score.total - a.score.total);
  const place = all.findIndex((x) => x.i === 0);
  const won = place === 0;
  const table = el('div.results', { style: `--n:${all.length}` },
    el('span'), ...all.map(({ p, i }) => el(`b.city${i ? '' : '.you'}`, { style: `--c:${MAYOR[p.mayor].color};--o:${MAYOR[p.mayor].on}` }, MAYOR[p.mayor].city)),
    ...ROWS.flatMap(([key, name]) => {
      const top = Math.max(...all.map((x) => x.score[key]));
      return [el('span.label', {}, name), ...all.map((x) => el(x.score[key] === top ? 'b' : 'span', {}, String(x.score[key])))];
    }),
    el('strong.label', {}, 'Total'), ...all.map((x) => el('strong', {}, String(x.score.total))));
  const lead = won ? all[0].score.total - all[1].score.total : all[0].score.total - all[place].score.total;
  const panel = el('section.sheet.end', { role: 'dialog', 'aria-label': 'Results' },
    el('div.scroll', {},
      el('p.kicker', {}, `${MAP[s.map].name}, ${LEVEL[s.level][0]}`),
      el('h2.big', {}, won ? `${MAYOR[s.players[0].mayor].city} wins!` : `${MAYOR[all[0].p.mayor].city} wins`),
      el('p', {}, won ? `You finished ${plural(lead, 'point')} ahead.${record ? ' That is a new best score.' : ''}` : `You came ${['', 'second', 'third', 'fourth'][place]}, ${plural(lead, 'point')} behind.${record ? ' It is still a new best score.' : ''}`),
      chart(s), table),
    el('div.actions', {}, el('button.wide', { onclick: on.look }, 'Look around'), el('button.wide.primary', { onclick: on.again }, 'New game')));
  dress(panel, s.players[0].mayor);
  return panel;
}

// --- Help and menu -----------------------------------------------------------------------------

export function helpPanel(picture: Pictures, close: () => void) {
  const item = (look: string, title: string, text: string) => el('div.help', {}, picture(look), el('div', {}, el('h3', {}, title), el('p', {}, ...rich(text))));
  const side = (steps: number, use: 'claim' | 'effect', count: string, text: string) => el('div', {}, diagram(steps, use), el('b', {}, count), el('span', {}, text));
  const point = (i: Icon, text: string) => el('li', {}, icon(i), el('span', {}, text));
  return sheet('How to play', close,
    item('hall-marlow', 'The goal', `Have the most points after ${TURNS} turns. You and your rivals share one map, and each tile belongs to whoever claims it first.`),
    item('outpost', 'Claiming land', 'You can only build on land you own. Each new building claims the free tiles on its 4 sides, but not the corners. Outposts and Harbors claim all 8 tiles around them. Stations and Lighthouses claim all 24 tiles up to 2 away.'),
    item('park', 'What affects what', 'Most buildings reach all 8 tiles around them, corners included. Some reach 2 tiles away, which makes 24 tiles. Only your own buildings count, but forests, water, fish and wonders count no matter who owns them.'),
    el('div.key', {}, side(0, 'claim', '4 tiles', 'What most buildings claim'), side(1, 'effect', '8 tiles', 'How far most buildings reach'), side(2, 'effect', '24 tiles', 'How far a few of them reach')),
    item('home3-0', 'Growing homes', `When you end your turn, each happy home grows one step. A ${HOMES[1].name.toLowerCase()} needs ${HOMES[1].needs} happiness, an ${HOMES[2].name.toLowerCase()} ${HOMES[2].needs} and a ${HOMES[3].name.toLowerCase()} ${HOMES[3].needs}. The last two also need an idea. Parks, forests, water, shops and schools make homes happier. Mines, factories and power plants make them less happy.`),
    item('shop-1', 'Earning coins', 'You collect coins each time you end your turn. They come from your buildings and from taxes, which are +[1 coin] for every 5 residents. Each time you build something, the next one of the same kind costs more.'),
    el('div.help', {}, el('div', {}, el('h3', {}, 'Points'), el('ul.points', {},
      point('people', `${POINTS.resident} for each resident`), point('heart', `${POINTS.joy} for each happiness your homes have, up to 10 a home`), point('trade', `${POINTS.trade} for each coin your buildings earn a turn`),
      point('land', `${POINTS.land} for each tile you own`), point('idea', `${POINTS.idea[1]}, ${POINTS.idea[2]} or ${POINTS.idea[3]} for each idea, more for the higher rows`)))),
  );
}

export function menuPanel(on: { help: () => void; quit: () => void; close: () => void }) {
  return sheet('Menu', on.close,
    el('button.wide', { onclick: on.close }, 'Back to the game'),
    el('button.wide', { onclick: on.help }, 'How to play'),
    el('button.wide', { onclick: on.quit }, 'New game'),
    el('p.note', {}, 'Your game is saved after every move, so you can continue it from the start screen.'));
}
