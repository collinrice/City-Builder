/** The full-screen panels: new game, ideas, results and help. */
import { HOMES, IDEA, IDEAS, INFO, LEVELS, MAP, MAPS, MAYOR, MAYORS, TURNS, type Idea, type Kind, type Level, type MapType, type Mayor } from '../game/content';
import { POINTS, canLearn, ideaCost, score, type Player, type State } from '../game/rules';
import type { Choices, Save } from '../game/save';
import { el, icon, plural, rich, type Icon } from './dom';

export type Pictures = (look: string) => HTMLCanvasElement;
const LEVEL: Record<Level, [string, string]> = {
  easy: ['Easy', 'Rivals are slow to spot a good move.'],
  normal: ['Normal', 'Rivals plan well and make a few mistakes.'],
  hard: ['Hard', 'Rivals miss very little. They get no extra coins.'],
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
        el('p.note', {}, `${m.about} Starts with ${IDEA[m.idea].name}. Special building: `, el('b', {}, INFO[m.special].name), '. ', ...rich(INFO[m.special].rule)),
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

const COLUMNS: Idea[][] = [0, 3, 6, 9, 12].map((i) => IDEAS.slice(i, i + 3) as Idea[]);
const PICTURE: Partial<Record<Idea, string>> = { masonry: 'home3-0', steel: 'home4-0', engineering: 'lighthouse' };

export function ideasPanel(player: Player, picture: Pictures, learn: (i: Idea) => void, close: () => void) {
  const about = el('div.idea-about');
  let picked: Idea | null = null;
  const nodes = new Map<Idea, HTMLElement>();
  const show = (idea: Idea) => {
    picked = idea;
    for (const [i, n] of nodes) n.classList.toggle('picked', i === picked);
    const { name, kind, needs, rule } = IDEA[idea];
    const known = player.ideas.includes(idea);
    const price = ideaCost(player, idea);
    const ready = canLearn(player, idea);
    about.replaceChildren(
      el('div', {}, el('h3', {}, name), el('p', {}, ...rich(kind ? `${rule} ${INFO[kind].rule}` : rule))),
      known ? el('span.state', {}, icon('check'), 'Learned')
        : !ready ? el('span.state', {}, icon('lock'), `Needs ${IDEA[needs!].name}`)
          : el('button.wide.primary', { disabled: player.coins < price, onclick: () => learn(idea) }, player.coins < price ? `Needs ${plural(price - player.coins, 'more coin', 'more coins')}` : 'Learn', el('span.price', {}, icon('coin'), String(price))),
    );
  };
  const tree = el('div.tree', {}, ...COLUMNS.map((col) => el('div.branch', {}, ...col.map((idea) => {
    const known = player.ideas.includes(idea);
    const ready = canLearn(player, idea);
    const price = ideaCost(player, idea);
    const node = el(`button.idea${known ? '.known' : ready ? (player.coins >= price ? '.ready.rich' : '.ready') : '.locked'}`, { onclick: () => show(idea) },
      el('span.pic', {}, picture(PICTURE[idea] ?? lookFor(IDEA[idea].kind!))),
      el('b', {}, IDEA[idea].name),
      known ? el('span.price', {}, icon('check')) : el('span.price', {}, icon(ready ? 'coin' : 'lock'), ready ? String(price) : ''));
    nodes.set(idea, node);
    return node;
  }))));
  const panel = sheet('Ideas', close, el('p.note', {}, 'Every idea you learn makes the next one dearer. Choose what suits your land.'), tree);
  panel.append(about);
  show(IDEAS.find((i) => canLearn(player, i) && player.coins >= ideaCost(player, i)) ?? IDEAS.find((i) => canLearn(player, i)) ?? 'farming');
  panel.classList.add('ideas');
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
  const point = (i: Icon, text: string) => el('li', {}, icon(i), el('span', {}, text));
  return sheet('How to play', close,
    item('hall-marlow', 'The goal', `Have the most points after ${TURNS} turns. You and your rivals share one map, and land goes to whoever claims it first.`),
    item('outpost', 'Claim land', 'You can only build on your own land. Every building claims free tiles beside it, so building at the edge makes your city bigger.'),
    item('park', 'Mind the neighbors', 'A building affects the 8 tiles around it. Pick a building and the map shows what each tile would bring before you pay.'),
    item('home3-0', 'Grow your homes', `Happy homes grow by one step a turn: ${HOMES.map((h) => `${h.name.toLowerCase()} (${h.needs})`).join(', ')}. The number is the happiness each one needs. Parks, forests, water, shops and schools help. Mines and factories hurt.`),
    item('shop-1', 'Earn coins', 'Coins come in when you end your turn, from buildings and from taxes: +[1 coin] for every 5 residents. Each building of a kind makes the next one dearer.'),
    el('div.help', {}, el('div', {}, el('h3', {}, 'Points'), el('ul.points', {},
      point('people', `${POINTS.resident} for each resident`), point('heart', `${POINTS.joy} for each home's happiness, up to 10 a home`), point('trade', `${POINTS.trade} for each coin your buildings earn a turn`),
      point('land', `${POINTS.land} for each tile of land`), point('idea', `${POINTS.idea[1]}, ${POINTS.idea[2]} or ${POINTS.idea[3]} for each idea, by row`)))),
  );
}

export function menuPanel(on: { help: () => void; quit: () => void; close: () => void }) {
  return sheet('Menu', on.close,
    el('button.wide', { onclick: on.close }, 'Keep building'),
    el('button.wide', { onclick: on.help }, 'How to play'),
    el('button.wide', { onclick: on.quit }, 'New game or other settings'),
    el('p.note', {}, 'Your game is saved after every move.'));
}
