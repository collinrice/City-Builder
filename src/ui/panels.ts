/** The full-screen panels: new game, ideas, results and help. */
import { HAPPY, HOMES, IDEA, IDEAS, INFO, LEVELS, MAP, MAPS, MAYOR, MAYORS, STAGE, TOWNS, TURNS, WIDE, type Goal, type Idea, type Kind, type Level, type MapType, type Mayor, type Perk } from '../game/content';
import { goalHint, goalText, perkText, rewardText } from '../game/explain';
import { CAPITAL_COINS, POINTS, ROAD_COST, ROAD_RISE, canLearn, city, ideaCost, progress, score, type State } from '../game/rules';
import type { Choices, Save } from '../game/save';
import { blueprint } from './blueprint';
import { el, icon, plural, replay, rich, type Icon } from './dom';
import { diagram, reaches } from './reach';

export type Pictures = (look: string) => HTMLCanvasElement;
const LEVEL: Record<Level, [string, string]> = {
  easy: ['Easy', 'Gentle targets. Good for a first game.'],
  normal: ['Normal', 'Targets that need a plan.'],
  hard: ['Hard', 'Every turn counts.'],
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
      el('div.title', {}, el('h1', {}, 'Cornerstone'), el('p', {}, `Connect villages and grow them in ${TURNS} turns.`)),
      el('div.setup', {},
        game && el('button.wide.resume', { onclick: on.resume }, 'Continue', el('small', {}, `${MAYOR[game.mayor].city}, turn ${game.turn} of ${TURNS}`)),
        choose('Mayor', MAYORS, () => c.mayor, (v) => (c.mayor = v), (v) => {
          const tile = el('span.face', { style: `--face:${MAYOR[v].color}` }, picture(`hall-${v}`));
          return [tile, MAYOR[v].name];
        }, '.faces'),
        el('p.note', {}, m.about),
        choose('Map', MAPS, () => c.map, (v: MapType) => (c.map = v), (v) => [MAP[v].name], '.maps'),
        el('p.note', {}, MAP[c.map].about),
        choose('Difficulty', LEVELS, () => c.level, (v: Level) => (c.level = v), (v) => [LEVEL[v][0]]),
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

const PICTURE: Partial<Record<Idea, string>> = { masonry: 'home3-0', steel: 'home4-0', engineering: 'bridge' };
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
    const { name, kind, needs, rule, tier } = IDEA[idea];
    const known = s.ideas.includes(idea);
    const price = ideaCost(s, idea);
    const ready = canLearn(s, idea);
    const short = price - s.coins;
    about.className = `idea-about${known ? ' known' : ''}`;
    about.replaceChildren(
      el('div.what', {}, both(idea), el('div', {}, el('h3', {}, name), el('p', {}, ...rich(kind ? `${rule} ${INFO[kind].rule}` : rule)), kind ? reaches(kind) : null)),
      known ? el('span.state', {}, icon('check'), `Learned, worth ${POINTS.idea[tier]} points`)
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
    el('p.note', {}, s.gifts ? 'Your reward: the next idea is free.' : 'Each idea you learn makes the next one cost 4 coins more.'),
    tree, about);
  show(IDEAS.find((i) => canLearn(s, i) && s.coins >= ideaCost(s, i)) ?? IDEAS.find((i) => canLearn(s, i)) ?? 'farming');
  return panel;
}

// --- Choices: a town's reward, or the next target -------------------------------------------

const GOAL_ICON: Record<Goal, Icon> = { residents: 'people', towns: 'road', level: 'town', income: 'coin', happy: 'heart' };

function choice(title: string, text: string, options: { icon: Icon; name: string; about: string; extra?: string; run: () => void }[]) {
  const panel = el('section.sheet.end.choice', { role: 'dialog', 'aria-label': title },
    el('div.scroll', {}, el('h2.big', {}, title), el('p', {}, text),
      ...options.map((o) => el('button.option', { onclick: o.run }, icon(o.icon), el('span', {}, el('b', {}, o.name), el('span', {}, o.about), o.extra ? el('em', {}, o.extra) : null)))));
  return panel;
}

export function perkPanel(s: State, pick: (which: 0 | 1) => void) {
  const { town, level } = s.picks[0];
  const show = (p: Perk, which: 0 | 1) => ({ icon: (p.joy ? 'heart' : 'coin') as Icon, name: perkText(p)[0], about: perkText(p)[1], run: () => pick(which) });
  const [a, b] = TOWNS[level - 1].perks!;
  return choice(`${s.towns[town].name} is now level ${level}`, `${level === WIDE ? 'Its land grew from 8 to 20 tiles. ' : ''}Pick a reward.`, [show(a, 0), show(b, 1)]);
}

export function targetPanel(s: State, pick: (which: 0 | 1) => void) {
  const c = city(s);
  const by = s.turn - 1 + STAGE;
  return choice('Target met!', `You got ${rewardText(s.met.at(-1)!)}. What will you aim for by the end of turn ${by}?`, s.offer!.map((t, n) => ({
    icon: GOAL_ICON[t.goal], name: goalText(t.goal, t.amount), about: `${goalHint[t.goal]} You have ${t.goal === 'level' ? `level ${c.level}` : progress(t.goal, c)} now.`,
    extra: by >= TURNS ? `Worth ${POINTS.target} points` : `Reward: ${rewardText(t)}`, run: () => pick(n as 0 | 1),
  })));
}

// --- Results ------------------------------------------------------------------------------

export function resultsPanel(s: State, record: boolean, on: { again: () => void; look: () => void }) {
  const p = score(s);
  const c = city(s);
  const rows: [Icon, string, number][] = [
    ['people', `${c.residents} residents`, p.residents], ['heart', 'Happiness of your homes', p.happiness], ['town', `${c.towns} ${c.towns === 1 ? 'town' : 'towns'}, ${c.levels} levels in all`, p.towns],
    ['coin', `${c.income} coins a turn`, p.income], ['idea', `${s.ideas.length} ideas`, p.ideas], ['check', `${s.met.length} of ${TURNS / STAGE} targets met`, p.targets],
  ];
  const panel = el('section.sheet.end', { role: 'dialog', 'aria-label': 'Results' },
    el('div.scroll', {},
      el('p.kicker', {}, `${MAP[s.map].name}, ${LEVEL[s.level][0]}`),
      el('h2.big', {}, s.lost ? 'Target missed' : 'You did it!'),
      el('p', {}, s.lost ? `You needed ${goalText(s.target.goal, s.target.amount).replace(/^A /, 'a ')} by the end of turn ${s.turn}, and had ${s.target.goal === 'level' ? `level ${c.level}` : progress(s.target.goal, c)}.` : `You met every target. ${MAYOR[s.mayor].city} is thriving.`, record ? ' This is your best score yet.' : ''),
      el('div.tally', {}, ...rows.flatMap(([i, name, n]) => [icon(i), el('span', {}, name), el('b', {}, String(n))]), el('span'), el('strong', {}, 'Score'), el('strong', {}, String(p.total)))),
    el('div.actions', {}, el('button.wide', { onclick: on.look }, 'Look around'), el('button.wide.primary', { onclick: on.again }, 'New game')));
  dress(panel, s.mayor);
  return panel;
}

// --- Help and menu -----------------------------------------------------------------------------

export function helpPanel(picture: Pictures, close: () => void) {
  const item = (look: string, title: string, text: string) => el('div.help', {}, picture(look), el('div', {}, el('h3', {}, title), el('p', {}, ...rich(text))));
  const point = (i: Icon, text: string) => el('li', {}, icon(i), el('span', {}, text));
  return sheet('How to play', close,
    item('hall-marlow', 'The goal', `The region gives you a target every ${STAGE} turns. Meet it by the deadline and you choose the next one. Miss it and the game ends. Meet all ${TURNS / STAGE} to win.`),
    item('chapel-free', 'Connecting villages', `Tap a village to see what a road to it costs. Once it is connected, the village and its land are yours. The first road costs ${ROAD_COST} coins a tile, and every town you connect adds ${ROAD_RISE}. Bridges cost double and need Engineering.`),
    item('home2-0', 'Growing towns', `A town goes up a level when enough residents live in it, up to level ${TOWNS.length}. Each level pays 1 more coin a turn and lets you pick a reward. At level ${WIDE} its land grows from 8 to 20 tiles.`),
    item('home3-0', 'Growing homes', `When you end your turn, each happy home grows one step. A ${HOMES[1].name.toLowerCase()} needs ${HOMES[1].needs} happiness, an ${HOMES[2].name.toLowerCase()} ${HOMES[2].needs} and a ${HOMES[3].name.toLowerCase()} ${HOMES[3].needs}. The last two also need an idea.`),
    el('div.help', {}, diagram(), el('div', {}, el('h3', {}, 'What affects what'), el('p', {}, 'Buildings affect the 8 tiles around them, corners included, even in another of your towns. Schools and Theaters affect every home in their own town instead.'))),
    item('market', 'Earning coins', `You collect coins each time you end your turn. Every town pays its level, and your capital pays ${CAPITAL_COINS} more. The best earners work together: Farms and Harbors feed Markets, and Mines and Lumber Camps feed Factories. Each time you build something, the next one of the same kind costs more.`),
    el('div.help', {}, el('div', {}, el('h3', {}, 'Score'), el('ul.points', {},
      point('people', `${POINTS.resident} for each resident`), point('heart', `${POINTS.joy} for each happiness your homes have, up to 10 a home`), point('town', `${POINTS.level} for each town level`),
      point('coin', `${POINTS.income} for each coin you earn a turn`), point('idea', `${POINTS.idea[1]}, ${POINTS.idea[2]} or ${POINTS.idea[3]} for each idea, more for the higher rows`), point('check', `${POINTS.target} for each target you meet`)))),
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
