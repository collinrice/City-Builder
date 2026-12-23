import './ui/style.css';
import { IDEA, INFO, MAYOR, MAYORS, TOOL, WIN, isTool, needFor, type Idea, type Kind, type Tool } from './game/content';
import { describe, explainPlace, explainRoad } from './game/explain';
import { newGame } from './game/mapgen';
import {
  CLEAR_COST, FILL_COST, RUIN_COINS, act, canClear, canFill, canPlace, city, earns, endTurn as finishTurn, mine, pickPerk, pickTarget, preview, residentsOf, linkedCorners, nextPieces, roadPrice, SCOUT_COST, openSides, starsOf, walks,
  type Outcome, type Side, type State,
} from './game/rules';
import { load, store, type Choices } from './game/save';
import { lookOf } from './scene/models';
import { Stage, type Mark } from './scene/stage';
import demo from './demo.json';
import { el } from './ui/dom';
import { tap } from './ui/haptics';
import { Hud } from './ui/hud';
import { Overlay, type Plate } from './ui/overlay';
import { dress, helpPanel, ideasPanel, lookFor, menuPanel, perkPanel, resultsPanel, startPanel, targetPanel } from './ui/panels';

const root = document.getElementById('app')!;
const save = load();
const mapCanvas = el<HTMLCanvasElement>('canvas.map');
const labelCanvas = el<HTMLCanvasElement>('canvas.labels');
root.append(mapCanvas, labelCanvas);
const edge = el('div.edge', { 'aria-hidden': 'true' });
document.body.append(edge);

const stage = new Stage(mapCanvas);
const overlay = new Overlay(labelCanvas, stage);

// --- Pictures for the menus -------------------------------------------------------------
const looks = [...(Object.keys(INFO) as Kind[]).filter((k) => k !== 'hall').map(lookFor), 'home2-0', 'home3-0', 'home4-0', 'bridge', 'chapel-free', 'road', 'stall', 'turbine', 'boardwalk', 'fair', ...MAYORS.map((m) => `scout-${m}`), ...MAYORS.map((m) => lookOf('hall', { mayor: m, town: 'capital', level: 3 }))];
const pictures = stage.portraits(looks);
const picture = (look: string) => {
  const from = pictures.get(look)!;
  const c = el<HTMLCanvasElement>('canvas.picture', { 'aria-hidden': 'true' });
  c.width = from.width;
  c.height = from.height;
  c.getContext('2d')!.drawImage(from, 0, 0);
  return c;
};

// --- What is going on ---------------------------------------------------------------------
let game: State = demo as unknown as State;
let playing = false;
/** What is in hand from the build bar, and the tile picked for it. */
let kind: Tool | null = null;
let at: number | null = null;
/** The scout that is picked. */
let scout: number | null = null;
/** It was picked for you, not by you. Then a tap on your own land still means that land. */
let offered = false;
/** The road being laid out, corner by corner, and where it could go next. */
let plan: { corner: number; piece: number }[] = [];
let nexts = new Map<number, number>();
let busy = false;
let panel: HTMLElement | null = null;

const hud = new Hud(root, picture, {
  pick: (k) => pickKind(k), build: () => build(), goal: () => refresh(), ideas: () => openIdeas(), end: () => void endTurn(), menu: () => openMenu(), dismiss: () => drop(),
}, () => layout());

function layout() {
  const { top, bottom } = playing ? hud.insets() : { top: 0, bottom: 0 };
  stage.setInsets(top, bottom);
  if (playing && at !== null) stage.ensure(at, hud.cover());
}

function resize() {
  const { clientWidth: w, clientHeight: h } = root;
  stage.resize(w, h);
  overlay.resize(w, h);
  layout();
}

function open(node: HTMLElement | null) {
  panel?.remove();
  panel = node;
  if (node) root.append(node);
  root.classList.toggle('covered', !!node);
  // The phone colors its status bar to match
  edge.dataset.on = node?.classList.contains('ideas') ? 'ideas' : node?.classList.contains('start') ? 'start' : playing ? 'play' : 'sky';
}

// --- Drawing the current choice ---------------------------------------------------------------

const seen = (i: number) => game.seen[i] === '1';

function plates() {
  const m = MAYOR[game.mayor];
  overlay.plates = game.towns.flatMap((t, n): Plate[] => {
    if (!seen(t.at)) return [];
    if (!t.joined) return [{ at: t.at, height: 1.25, name: t.name, color: '#22313f', on: '#ffffff', you: false }];
    const base = needFor(t.level);
    return [{ at: t.at, height: t.level >= 9 ? 3.1 : t.level >= 6 ? 2 : t.level >= 3 ? 1.75 : n ? 1.25 : 1.5, name: t.name, color: m.color, on: m.on, you: !n, level: t.level, linked: t.linked, share: Math.max(0, residentsOf(game, n) - base) / (needFor(t.level + 1) - base) }];
  });
  overlay.pins = playing && !busy && !kind ? game.scouts.flatMap((u, n) => (scout === n || (u.steps > 0 && u.to === null) ? [{ scout: n, steps: u.steps, picked: scout === n, color: m.color, on: m.on }] : [])) : [];
  overlay.arrows = playing && !busy && !kind ? game.towns.flatMap((t, n) => (t.joined && t.room > 0 ? openSides(game, n).map((side) => ({ town: n, side, from: t.at, to: stage.beside(t.at, side), color: m.color, on: m.on })) : [])) : [];
}

function refresh(instantly = false) {
  const marks = new Map<number, Mark>();
  overlay.badges = [];
  overlay.dots = [];
  let ghost = false;
  if (kind !== 'road') plan = [];

  if (busy) hud.clear();
  else if (kind === 'road') {
    const pieces = plan.map((p) => p.piece);
    const price = plan.length ? roadPrice(game, pieces) : 0;
    const used = new Set(plan.map((p) => p.corner));
    nexts = new Map([...nextPieces(game, plan.length ? [plan.at(-1)!.corner] : linkedCorners(game))].filter(([c, p]) => !used.has(c) && roadPrice(game, [...pieces, p]) <= game.coins));
    overlay.dots = [...nexts.keys()].map((corner) => ({ corner, price: null as number | null }));
    if (plan.length) overlay.dots.push({ corner: plan.at(-1)!.corner, price });
    if (plan.length) hud.tool('road', explainRoad(game, pieces), { label: 'Build', price, ok: true });
    else hud.tool('road', TOOL.road.rule, null, nexts.size ? '' : 'You need more coins.');
  } else if (kind === 'scout') {
    game.towns.forEach((t) => { if (t.joined) marks.set(t.at, 'open'); });
    at ??= game.towns[0].at;
    marks.set(at, 'chosen');
    hud.tool('scout', `${TOOL.scout.rule} It starts in ${game.towns[game.tiles[at].town].name}. Tap another town to start there.`, { label: 'Hire', price: SCOUT_COST, ok: SCOUT_COST <= game.coins });
  } else if (kind) {
    const price = INFO[kind].cost;
    const spots = game.tiles.flatMap((_, i) => (canPlace(game, i, kind as Kind) ? [i] : []));
    for (const i of spots) marks.set(i, 'open');
    if (at !== null && canPlace(game, at, kind)) {
      const v = preview(game, at, kind);
      stage.showGhost(kind, at);
      ghost = true;
      marks.clear();
      for (const e of v.effects) {
        marks.set(e.at, e.coins < 0 || e.happy < 0 ? (e.coins > 0 || e.happy > 0 ? 'mixed' : 'bad') : 'good');
        overlay.badges.push({ at: e.at, height: stage.heightAt(e.at) + 0.12, coins: e.coins || undefined, hearts: e.happy || undefined, people: e.residents || undefined });
      }
      marks.set(at, 'chosen');
      if (v.own || v.happy !== null) overlay.badges.push({ at, height: 1.02, coins: v.own || undefined, hearts: v.happy ?? undefined, total: true, strong: true });
      hud.preview(kind, price, explainPlace(game, kind, v), game.coins >= price);
    } else {
      at = null;
      for (const i of spots) {
        const v = preview(game, i, kind);
        const hearts = v.happy ?? v.effects.reduce((n, e) => n + e.happy, 0);
        if (v.coins || hearts || kind === 'home') overlay.badges.push({ at: i, height: 0.05, coins: v.coins || undefined, hearts: hearts || kind === 'home' ? hearts : undefined, total: kind === 'home' });
      }
      hud.building(kind, game.ideas, spots.length, price - game.coins);
    }
  } else if (scout !== null) {
    const u = game.scouts[scout];
    const { cost } = walks(game, u.at);
    if (u.steps > 0) cost.forEach((c, i) => { if (seen(i) && c < u.steps + 0.5) marks.set(i, 'open'); });
    if (u.to !== null) marks.set(u.to, 'good');
    marks.set(u.at, 'chosen');
    hud.scout(u.steps, u.to !== null ? 'On its way to the green tile. It walks on every turn. Tap another tile to change course.' : u.steps > 0 ? 'Tap a tile to send it there, even into the clouds. Light tiles are close enough for this turn.' : 'It has no steps left this turn. Tap a tile, and it will set off next turn.',
      u.to !== null ? () => send(scout!, u.at) : null);
  } else if (at !== null) showTile(at, marks);
  else hud.clear();

  if (!ghost) stage.hideGhost();
  stage.planRoad(plan.map((p) => p.piece));
  stage.mark(marks);
  hud.refresh(game, { kind, at, busy, instantly });
  plates();
  teach();
}

function showTile(i: number, marks: Map<number, Mark>) {
  const t = game.tiles[i];
  const { coins } = game;
  // Anywhere in a village that is not yours, the village itself is what matters
  if (t.town >= 0 && !game.towns[t.town].joined) {
    const village = game.towns[t.town];
    marks.set(village.at, 'chosen');
    const near = game.scouts.map((u, n) => ({ n, cost: walks(game, u.at).cost[village.at] })).sort((a, b) => a.cost - b.cost)[0];
    return hud.tile(describe(game, village.at), null, null, near ? [{ label: 'Send a scout', main: true, price: 0, ok: true, run: () => send(near.n, village.at) }] : []);
  }
  marks.set(i, 'chosen');
  const actions = [];
  if (canFill(game, i)) actions.push({ label: t.ground === 'water' ? 'Fill in' : 'Level the ground', price: FILL_COST, ok: coins >= FILL_COST, run: () => work('fill', i) });
  if (canClear(game, i)) actions.push({ label: 'Tear down', price: CLEAR_COST, ok: coins >= CLEAR_COST, run: () => work('clear', i) });
  hud.tile(describe(game, i), t.kind === 'hall' ? null : t.kind, t.town < 0 ? 'You can only build inside your towns.' : null, actions);
}

function drop() {
  kind = null;
  at = null;
  scout = null;
  refresh();
}

// --- Taking a turn ---------------------------------------------------------------------------------

function pickKind(k: Tool) {
  if (busy) return;
  tap();
  scout = null;
  if (isTool(k)) {
    kind = kind === k ? null : k;
    at = null;
  } else if (kind === k && at === null) kind = null;
  else {
    // With a free tile already chosen, picking a building tries it right there
    if (at !== null && (isTool(kind) || !canPlace(game, at, k))) at = null;
    kind = k;
  }
  refresh();
}

function tapAt(x: number, y: number) {
  if (!playing || busy || panel) return;
  if (kind === 'road') {
    const c = stage.pickCorner(x, y, [...nexts.keys(), ...plan.map((p) => p.corner)]);
    if (c !== null) return tapCorner(c);
  }
  const arrow = overlay.arrowAt(x, y);
  if (arrow) return claim(arrow.town, arrow.side);
  tapTile(stage.pick(x, y));
}

/** A town takes a row of land on this side. */
function claim(town: number, side: Side) {
  if (busy) return;
  const done = act(game, { do: 'grow', town, side });
  if (!done) return;
  tap();
  after(done, game.towns[town].at);
  for (const i of done.land) stage.hop(i, 1.2);
}

function tapCorner(c: number) {
  const end = plan.at(-1);
  if (c === end?.corner) return build();
  const back = plan.findIndex((p) => p.corner === c);
  // An earlier corner of the plan shortens it again
  if (back >= 0) plan = plan.slice(0, back + 1);
  else if (nexts.has(c)) plan.push({ corner: c, piece: nexts.get(c)! });
  else return;
  tap();
  refresh();
}

function tapTile(i: number | null) {
  if (!playing || busy || panel) return;
  if (scout !== null) {
    const n = scout;
    // Tapping the scout again lets go of it, and shows the tile it stands on
    if (i === null) return drop();
    const land = offered && i !== game.scouts[n].at && mine(game, i);
    if (!land && i !== game.scouts[n].at) return send(n, i);
    scout = null;
    at = i;
    return refresh();
  }
  if (kind === 'scout' && i !== null && mine(game, i) && game.tiles[i].kind === 'hall') {
    if (at === i) return build();
    at = i;
    tap();
    return refresh();
  }
  if (isTool(kind)) { kind = null; at = null; }
  const here = kind || i === null ? -1 : game.scouts.findIndex((u) => u.at === i);
  if (here >= 0 && at !== i) {
    tap();
    scout = here;
    offered = false;
    at = null;
    refresh();
    return stage.ensure(i!, hud.cover());
  }
  if (i === null || !seen(i)) {
    if (kind || at !== null) return drop();
    return refresh();
  }
  if (kind && at === i) return build();
  if (kind && !canPlace(game, i, kind as Kind)) kind = null;
  else if (!kind && at === i) return drop();
  tap();
  at = i;
  stage.hop(i, 1.3);
  refresh();
  if (at !== null) stage.ensure(at, hud.cover());
}

const distanceFrom = (a: number, b: number) => Math.hypot((a % game.size) - (b % game.size), Math.floor(a / game.size) - Math.floor(b / game.size));

/** Shows everything an action caused, one thing after another. Returns how long that takes, in seconds. */
function show(o: Outcome, from: number): number {
  let time = 0;
  for (const w of o.walked) {
    const last = stage.walk(w.scout, w.path);
    time = Math.max(time, last);
    if (o.revealed.length) stage.terrain.part(w.path[0], o.revealed);
  }
  if (!o.walked.length && o.revealed.length) stage.terrain.part(from, o.revealed);
  const start = time;
  const waits = new Map(o.homes.map((h) => [h.at, start + 0.28 + distanceFrom(from, h.at) * 0.06]));
  stage.sync(game, 'lively', waits);
  for (const h of o.homes) {
    overlay.float(h.at, `${h.residents > 0 ? '+' : '\u2212'}${Math.abs(h.residents)}`, h.residents > 0 ? '#9fe0ff' : '#ff9d96', waits.get(h.at)! + 0.1);
    time = Math.max(time, waits.get(h.at)! + 0.3);
  }
  const color = MAYOR[game.mayor].color;
  const party = (n: number, count: number) => stage.later(time + 0.1, () => {
    stage.hop(game.towns[n].at, 2.2);
    stage.confetti(game.towns[n].at, ['#ffffff', color, '#ffbf2b'], count);
  });
  for (const n of o.opened) { party(n, 22); hud.toast(`${game.towns[n].name} is yours. Build on its land, and connect it with a road.`, 3.2); }
  for (const n of o.linked) if (n) { party(n, 14); overlay.float(game.towns[n].at, `+${earns(game, game.towns[n].at)} a turn`, '#ffd257', time + 0.1, 1.1); }
  for (const n of o.grown) { party(n, 20); time += 0.35; }
  for (const g of o.gifts) overlay.float(game.towns[g.town].at, `+${g.coins}`, '#ffd257', time + 0.1, 1.1);
  const wide = o.grown.find((n) => game.towns[n].room > 0);
  if (wide !== undefined && !o.opened.length) hud.toast(`${game.towns[wide].name} is now level ${game.towns[wide].level}. Tap an arrow to choose where it grows.`, 3.4);
  for (const r of o.ruins) stage.later(start, () => {
    overlay.float(r, `+${RUIN_COINS}`, '#ffd257', 0, 0.4);
    stage.confetti(r, ['#ffbf2b', '#fff0c2']);
  });
  if (o.ruins.length) hud.toast(`You found ${o.ruins.length * RUIN_COINS} coins in the ruins.`);
  if (o.met) time += 0.35;
  return time;
}

/** Shows what an action did, saves, and asks for the choices it brought up. */
function after(o: Outcome, from: number) {
  const time = show(o, from);
  store(save);
  refresh();
  if (!game.picks.length && !game.offer) return;
  // Let the city finish its hop before a panel covers it
  const round = game;
  busy = true;
  kind = null;
  at = null;
  scout = null;
  refresh();
  setTimeout(() => {
    if (game !== round || !playing) return;
    busy = false;
    refresh();
    decide();
  }, time * 1000 + 250);
}

function build() {
  if (busy) return;
  if (kind === 'road') {
    const pieces = plan.map((p) => p.piece);
    const done = act(game, { do: 'road', pieces });
    if (!done) return;
    tap();
    stage.dust(pieces);
    plan = [];
    if (done.linked.length) kind = null;
    return after(done, game.towns[done.linked[0] ?? 0].at);
  }
  if (kind === null || at === null) return;
  const here = at;
  if (kind === 'scout') {
    const done = act(game, { do: 'hire', at: here });
    if (!done) return;
    tap();
    kind = null;
    at = null;
    scout = game.scouts.length - 1;
    offered = false;
    return after(done, here);
  }
  const k: Kind = kind;
  const v = preview(game, here, k);
  const price = INFO[k].cost;
  const done = act(game, { do: 'place', at: here, kind: k });
  if (!done) return;
  tap();
  if (v.own) overlay.float(here, `+${v.own}`, '#ffd257', 0.4, 0.8);
  for (const e of v.effects) {
    if (e.coins > 0 || e.happy > 0) stage.later(0.38, () => stage.hop(e.at, 1.6));
    if (e.happy && !e.residents) overlay.float(e.at, `${e.happy > 0 ? '+' : '\u2212'}${Math.abs(e.happy)}`, '#ff8fa6', 0.42);
    if (e.coins) overlay.float(e.at, `${e.coins > 0 ? '+' : '\u2212'}${Math.abs(e.coins)}`, '#ffd257', 0.42);
  }
  at = null;
  // Keep the same building in hand while there are coins and room for another
  if (INFO[k].single || game.coins < price || !game.tiles.some((_, i) => canPlace(game, i, k))) kind = null;
  after(done, here);
}

function send(n: number, to: number) {
  if (busy) return;
  const done = act(game, { do: 'walk', scout: n, to });
  if (!done) return;
  tap();
  const u = game.scouts[n];
  scout = u.steps > 0 && u.to === null && done.walked.length ? n : null;
  at = null;
  after(done, u.at);
  // On to the next one that still waits
  if (scout === null && offered) wake();
}

/** Picks a scout that has nothing to do, as long as there is something left to find. */
function wake() {
  if (!playing || busy || kind || at !== null || scout !== null) return;
  const left = game.seen.includes('0') || game.towns.some((t) => !t.joined) || game.tiles.some((t) => t.feature === 'ruin');
  const n = game.scouts.findIndex((u) => u.to === null && u.steps > 0);
  if (!left || n < 0) return;
  scout = n;
  offered = true;
  refresh();
  stage.ensure(game.scouts[n].at, hud.cover());
}

function work(what: 'fill' | 'clear', i: number) {
  const done = act(game, { do: what, at: i });
  if (!done) return;
  tap();
  at = i;
  after(done, i);
}

function openIdeas() {
  if (busy) return;
  drop();
  let fresh: Outcome | null = null;
  let idea: Idea | null = null;
  const p = ideasPanel(game, picture, (i: Idea) => {
    if (fresh || !(fresh = act(game, { do: 'learn', idea: i }))) return false;
    idea = i;
    tap();
    store(save);
    return true;
  }, () => {
    if (panel !== p) return;
    open(null);
    refresh();
    if (fresh && idea) {
      learned(idea);
      after(fresh, game.towns[0].at);
    }
  });
  dress(p, game.mayor);
  open(p);
}

function learned(idea: Idea) {
  const k = (Object.keys(INFO) as Kind[]).find((x) => INFO[x].idea === idea);
  hud.toast(k ? `You can now build the ${INFO[k].name}.` : idea === 'engineering' ? 'Roads can now cross open water and mountains.' : idea === 'masonry' ? 'Happy townhouses now become apartment blocks.' : idea === 'steel' ? 'Happy apartment blocks now become towers.' : `${IDEA[idea].name}: ${IDEA[idea].rule}`, k ? 2.6 : 3.8);
  if (k) kind = k;
}

const wait = (seconds: number) => new Promise<void>((done) => setTimeout(done, seconds * 1000));

async function endTurn() {
  if (busy || panel) return;
  tap();
  busy = true;
  kind = null;
  at = null;
  scout = null;
  const round = game;
  const income = game.tiles.map((_, i) => (mine(game, i) ? earns(game, i) : 0));
  // Work the whole turn out first and save it, so closing the app halfway loses nothing
  const end = finishTurn(game);
  store(save);
  const hallAt = game.towns[0].at;
  income.forEach((n, i) => { if (n) overlay.float(i, `+${n}`, '#ffd257', distanceFrom(hallAt, i) * 0.05); });
  refresh();
  const time = show(end, hallAt);
  await wait(Math.max(0.75, time + 0.1));
  if (game !== round) return;
  busy = false;
  if (game.done) return finish();
  stage.setTime(game.turn, DAY);
  morning = true;
  refresh();
  decide();
}

/** A new turn has begun, and nobody has looked at the scouts yet. */
let morning = false;

/** Asks for every choice that is still open: rewards of towns first, then the next goal. */
function decide() {
  if (!playing || busy) return;
  const next = (o: Outcome, from: number) => {
    tap();
    open(null);
    after(o, from);
    if (!busy) decide();
  };
  let p: HTMLElement;
  if (game.picks.length) {
    const from = game.towns[game.picks[0].town].at;
    stage.look(from);
    p = perkPanel(game, (which) => next(pickPerk(game, which), from));
  } else if (game.offer) {
    const from = game.towns[0].at;
    const all = starsOf(game);
    if (all >= WIN && all - game.met.at(-1)!.stars < WIN) for (let n = 0; n < 4; n++) stage.later(n * 0.4, () => stage.confetti(from, ['#ffbf2b', '#ffffff', MAYOR[game.mayor].color], 26));
    p = targetPanel(game, (which) => next(pickTarget(game, which), from));
  } else {
    if (game.gifts && !game.done) hud.toast('Your next idea is free. Tap the light bulb to pick it.', 3.4);
    else if (game.clock === 1) hud.toast('This is your last turn, unless you meet the goal now.', 3.4);
    if (morning) wake();
    morning = false;
    return;
  }
  dress(p, game.mayor);
  open(p);
}

/** After this many turns it is evening. */
const DAY = 26;

function finish() {
  const total = starsOf(game);
  const won = total >= WIN;
  const record = total > (save.best[game.level] ?? 0);
  if (record) save.best[game.level] = total;
  save.games++;
  if (won) save.wins++;
  save.taught = true;
  save.game = null;
  playing = false;
  store(save);
  // Clear the sky, so the whole map can be admired
  game.seen = '1'.repeat(game.tiles.length);
  stage.sync(game);
  hud.show(false);
  open(null);
  stage.setInsets(0, root.clientHeight * 0.6);
  const hallAt = game.towns[0].at;
  stage.look(hallAt, 0);
  const colors = ['#ffbf2b', '#ffffff', MAYOR[game.mayor].color];
  if (won) for (let n = 0; n < 5; n++) stage.later(0.4 + n * 0.45, () => stage.confetti(hallAt, colors, 26));
  overlay.clear();
  overlay.plates = [];
  const results = () => {
    root.querySelector('.back')?.remove();
    stage.setInsets(0, root.clientHeight * 0.6);
    stage.look(hallAt, 0);
    open(resultsPanel(game, record, {
      again: title,
      look: () => {
        open(null);
        stage.setInsets(0, 70);
        plates();
        root.append(el('button.wide.back', { onclick: results }, 'Back to the results'));
      },
    }));
  };
  setTimeout(results, won ? 1900 : 1100);
}

// --- The first game ----------------------------------------------------------------------------------

function teach() {
  if (save.taught || !playing) return void (hud.teach(null), hud.nudge(null));
  const skip = () => {
    save.taught = true;
    store(save);
    teach();
  };
  const have = (k: Kind) => game.tiles.filter((t, i) => t.kind === k && mine(game, i)).length;
  const say = (text: string, nudge: Parameters<Hud['nudge']>[0]) => { hud.teach(text, skip); hud.nudge(nudge); };
  if (busy) return hud.nudge(null);
  const step = (k: Tool, first: string, second: string) => {
    if (kind !== k) say(first, k);
    else if (k === 'road' ? !plan.length : at === null) say(second, null);
    else say(k === 'road' ? 'Keep tapping dots until you reach the center of the town, then tap Build.' : 'Tap Build to confirm, or tap another spot to compare.', 'build');
  };
  const joined = game.towns.filter((t) => t.joined).length;
  const linked = game.towns.filter((t) => t.linked).length;
  if (!have('home')) return step('home', 'Welcome, Mayor! Tap Home below to build your first home.', 'Tap a tile to try it out. The heart shows how happy a home would be there, so look for a high number.');
  const wide = game.towns.find((t) => t.room > 0);
  if (wide && !kind && game.turn <= 9) return say(`${wide.name} went up a level and can claim a row of land. Tap one of the arrows around it to pick the side.`, null);
  if (joined === 1 && game.scouts[0].to === null && game.scouts[0].steps > 0) {
    return say(scout === null ? 'Now tap your scout, the little figure with the flag.' : game.towns.some((t) => !t.joined && seen(t.at)) ? 'Tap a village with a white border. It becomes yours when your scout gets there.' : 'Tap the clouds to see what is behind them.', null);
  }
  if (game.turn <= 2 && !game.met.length && game.coins < INFO.home.cost) return say('Tap the arrow to end your turn and collect coins. The clock at the top shows how many turns you have left.', 'end');
  if (!game.met.length) return step('home', `Your goal is at the top: ${game.target.amount} residents. Build homes with high hearts to get there. They grow at once when they are happy.`, 'Look for a high number, and keep homes close together so they can share parks and shops.');
  if (joined > 1 && linked === 1 && game.turn <= 9) return step('road', `${game.towns.find((t) => t.joined && !t.linked)!.name} pays nothing until a road connects it to your capital. Tap Road.`, 'Tap the dots one by one to lay the road out towards that town.');
  if (!have('park') && game.coins >= INFO.park.cost && game.turn <= 6) return step('park', 'Happy homes grow bigger. Tap Park to build one near your homes.', 'Pick one of the 8 tiles around a home. Corners count too.');
  if (game.turn <= 7 && game.ideas.length === 1) return say('Tap the light bulb to see ideas. They unlock new buildings, so pick one that suits the land you have.', 'ideas');
  if (game.turn <= 7) return say('The blue bar under a town fills with residents. When it is full, the town levels up. Every third level brings a reward you choose.', null);
  save.taught = true;
  store(save);
  hud.teach(null);
  hud.nudge(null);
}

// --- Moving between screens -----------------------------------------------------------------------------

function play(s: State) {
  game = s;
  playing = true;
  busy = false;
  kind = null;
  at = null;
  scout = null;
  hud.closeGoal();
  save.game = s;
  open(null);
  root.querySelector('.back')?.remove();
  overlay.clear();
  stage.load(s);
  stage.setTime(s.turn, DAY, true);
  hud.show(true);
  refresh(true);
  layout();
  const hallAt = s.towns[0].at;
  const zoom = Math.min(74, root.clientWidth / 6.1);
  stage.look(hallAt, zoom * 0.8, true);
  stage.look(hallAt, zoom);
  decide();
}

function begin(c: Choices) {
  save.choices = c;
  morning = save.taught;
  const s = newGame({ ...c, seed: Math.floor(Math.random() * 2 ** 31) });
  play(s);
  store(save);
}

function title() {
  playing = false;
  morning = false;
  busy = false;
  root.querySelector('.back')?.remove();
  game = structuredClone(demo) as unknown as State;
  hud.show(false);
  overlay.clear();
  overlay.plates = [];
  stage.load(game);
  stage.setTime(14, DAY, true);
  stage.setInsets(root.clientHeight * 0.13, root.clientHeight * 0.52);
  stage.look(game.towns[0].at, root.clientWidth / 6.6, true);
  open(startPanel(save, picture, { start: begin, resume: () => save.game && play(save.game) }));
}

function openMenu() {
  const menu = () => {
    const m = menuPanel({ close: () => open(null), help: () => { const h = helpPanel(picture, menu); dress(h, game.mayor); open(h); }, quit: title });
    dress(m, game.mayor);
    open(m);
  };
  menu();
}

// --- Fingers ----------------------------------------------------------------------------------------------

const fingers = new Map<number, { x: number; y: number }>();
let moved = 0;
let speed = { x: 0, y: 0 };
let lastMove = 0;

mapCanvas.addEventListener('pointerdown', (e) => {
  if (!fingers.size) moved = 0;
  else moved = 99;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  mapCanvas.setPointerCapture(e.pointerId);
  speed = { x: 0, y: 0 };
  stage.fling(0, 0);
  stage.wake();
});
mapCanvas.addEventListener('pointermove', (e) => {
  const f = fingers.get(e.pointerId);
  if (!f) return;
  const dx = e.clientX - f.x;
  const dy = e.clientY - f.y;
  if (fingers.size === 1) {
    moved += Math.hypot(dx, dy);
    f.x = e.clientX;
    f.y = e.clientY;
    if (moved < 9) return;
    stage.drag(dx, dy);
    const dt = Math.max(1, e.timeStamp - lastMove) / 1000;
    const k = Math.min(1, dt * 22);
    speed = { x: speed.x + (dx / dt - speed.x) * k, y: speed.y + (dy / dt - speed.y) * k };
    lastMove = e.timeStamp;
    return;
  }
  const [a, b] = [...fingers.values()];
  const before = Math.hypot(a.x - b.x, a.y - b.y);
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  f.x = e.clientX;
  f.y = e.clientY;
  const after = Math.hypot(a.x - b.x, a.y - b.y);
  stage.drag((a.x + b.x) / 2 - mx, (a.y + b.y) / 2 - my);
  if (before > 10) stage.pinch(after / before, (a.x + b.x) / 2, (a.y + b.y) / 2);
});
const lift = (e: PointerEvent) => {
  if (!fingers.delete(e.pointerId) || fingers.size) return;
  if (moved < 9 && e.type === 'pointerup') tapAt(e.clientX, e.clientY);
  else if (moved < 1e4 && e.timeStamp - lastMove < 60 && moved !== 99) stage.fling(speed.x, speed.y);
};
mapCanvas.addEventListener('pointerup', lift);
mapCanvas.addEventListener('pointercancel', lift);
mapCanvas.addEventListener('wheel', (e) => { e.preventDefault(); stage.pinch(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
// Safari's own pinch zoom would fight the map
for (const type of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (!(e.target as Element).closest?.('.scroll, .setup, .cards')) e.preventDefault(); }, { passive: false });

/**
 * An app that was added to the Home Screen while its status bar was see-through gets a page that is
 * too short on iOS 26, by exactly the height of that bar. Asking for the whole screen fixes it.
 */
function fillScreen() {
  const probe = el('div', { style: 'position:absolute;visibility:hidden;padding-top:env(safe-area-inset-top)' });
  document.body.append(probe);
  const bar = probe.offsetHeight;
  probe.remove();
  const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
  if (installed && bar > 0 && Math.abs(screen.height - innerHeight - bar) < 3) document.documentElement.style.setProperty('--full', `${screen.height}px`);
}
fillScreen();

addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && playing) store(save);
  // iOS can throw the drawing away while the app is in the background
  else if (!document.hidden && stage.lost) location.reload();
});

stage.onFrame = (dt) => { overlay.draw(dt); if (playing) hud.tick(dt); };
root.append(el('div.upright', {}, 'Please turn your phone upright.'));

const ready = document.fonts?.load('800 16px "Overpass Variable"') ?? Promise.resolve();
void Promise.race([ready, wait(1.2)]).finally(() => {
  resize();
  title();
  stage.start();
  root.classList.add('ready');
});

// Lets automated checks read the game without guessing from pixels
Object.assign(window, { cornerstone: { state: () => game, stage, tapTile, city: () => city(game), play, endTurn, tapCorner, dots: () => overlay.dots, arrows: () => overlay.arrows, scoutAt: (n: number) => stage.scoutAt(n) } });

if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => undefined));
