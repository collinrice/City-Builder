import './ui/style.css';
import { HOMES, IDEAS, INFO, MAYOR, MAYORS, STAGE, TOWNS, TURNS, type Idea, type Kind } from './game/content';
import { describe, explainPlace } from './game/explain';
import { newGame } from './game/mapgen';
import {
  CLEAR_COST, FILL_COST, RUIN_COINS, act, canClear, canFill, canPlace, city, costOf, earns, endTurn as settle, mine, pickPerk, pickTarget, preview, residentsAt, residentsOf, roadTo, score,
  type State,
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
const looks = [...(Object.keys(INFO) as Kind[]).filter((k) => k !== 'hall').map(lookFor), 'home2-0', 'home3-0', 'home4-0', 'bridge', 'chapel-free', ...MAYORS.map((m) => lookOf('hall', { mayor: m, town: 'capital' }))];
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
let kind: Kind | null = null;
let at: number | null = null;
let busy = false;
let panel: HTMLElement | null = null;

const hud = new Hud(root, picture, {
  pick: (k) => pickKind(k), build: () => build(), ideas: () => openIdeas(), end: () => void endTurn(), menu: () => openMenu(), dismiss: () => drop(),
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
    const big = !n || t.level >= 3;
    if (t.joined) {
      const next = TOWNS[t.level];
      return [{ at: t.at, height: big ? 1.72 : 1.25, name: t.name, color: m.color, on: m.on, you: !n, level: t.level, share: next ? residentsOf(game, n) / next.residents : undefined }];
    }
    const price = playing ? roadTo(game, n)?.price : undefined;
    return [{ at: t.at, height: 1.25, name: t.name, color: '#22313f', on: '#ffffff', you: false, price, dear: (price ?? 0) > game.coins }];
  });
}

function refresh(instantly = false) {
  const marks = new Map<number, Mark>();
  overlay.badges = [];
  stage.hideGhost();

  if (kind && !busy) {
    const price = costOf(game, kind);
    const spots = game.tiles.flatMap((_, i) => (canPlace(game, i, kind!) ? [i] : []));
    for (const i of spots) marks.set(i, 'open');
    if (at !== null && canPlace(game, at, kind)) {
      const v = preview(game, at, kind);
      stage.showGhost(kind, at);
      marks.clear();
      for (const e of v.effects) {
        marks.set(e.at, e.coins < 0 || e.happy < 0 ? (e.coins > 0 || e.happy > 0 ? 'mixed' : 'bad') : 'good');
        overlay.badges.push({ at: e.at, height: stage.heightAt(e.at) + 0.12, coins: e.coins || undefined, hearts: e.happy || undefined });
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
      hud.building(kind, spots.length, price - game.coins);
    }
  } else if (at !== null && !busy) {
    showTile(at, marks);
  } else hud.clear();

  stage.mark(marks);
  hud.refresh(game, { kind, at, busy, instantly });
  plates();
  teach();
}

function showTile(i: number, marks: Map<number, Mark>) {
  const t = game.tiles[i];
  const { coins } = game;
  // Anywhere in a village that is not yours, the village itself is what matters
  const village = t.town >= 0 && !game.towns[t.town].joined ? t.town : null;
  marks.set(village === null ? i : game.towns[village].at, 'chosen');
  if (village !== null) {
    const road = roadTo(game, village);
    for (const j of road?.path ?? []) marks.set(j, coins >= road!.price ? 'good' : 'mixed');
    const { at: center } = game.towns[village];
    return hud.tile(describe(game, center), null, road ? null : canBridge() ? 'Explore more land or connect a closer village first.' : 'No road can reach it yet. Connect a closer village first, or learn Engineering to build bridges.',
      road ? [{ label: coins >= road.price ? 'Build the road' : 'Not enough coins', main: true, price: road.price, ok: coins >= road.price, run: () => connect(village) }] : []);
  }
  const actions = [];
  if (canFill(game, i)) actions.push({ label: t.ground === 'water' ? 'Fill in' : 'Level the ground', price: FILL_COST, ok: coins >= FILL_COST, run: () => work('fill', i) });
  if (canClear(game, i)) actions.push({ label: 'Tear down', price: CLEAR_COST, ok: coins >= CLEAR_COST, run: () => work('clear', i) });
  hud.tile(describe(game, i), t.kind === 'hall' ? null : t.kind, t.town < 0 && !t.road ? 'You can only build inside your towns.' : null, actions);
}

const canBridge = () => game.ideas.includes('engineering');

function drop() {
  kind = null;
  at = null;
  refresh();
}

// --- Taking a turn ---------------------------------------------------------------------------------

function pickKind(k: Kind) {
  if (busy) return;
  tap();
  // With a free tile already chosen, picking a building tries it right there
  if (kind === k && at === null) kind = null;
  else {
    if (at !== null && !canPlace(game, at, k)) at = null;
    kind = k;
  }
  refresh();
}

function tapTile(i: number | null) {
  if (!playing || busy || panel) return;
  if (i === null || !seen(i)) {
    if (kind || at !== null) drop();
    return;
  }
  if (kind && at === i) return build();
  if (kind && !canPlace(game, i, kind)) kind = null;
  else if (!kind && at === i) return drop();
  tap();
  at = i;
  stage.hop(i, 1.3);
  refresh();
  if (at !== null) stage.ensure(at, hud.cover());
}

function found(ruins: number[]) {
  for (const r of ruins) stage.later(0.45, () => {
    overlay.float(r, `+${RUIN_COINS}`, '#ffd257', 0, 0.4);
    stage.confetti(r, ['#ffbf2b', '#fff0c2']);
  });
  if (ruins.length) hud.toast(`You found ${ruins.length * RUIN_COINS} coins in the ruins.`);
}

/** Builds the road to a village, which makes it yours. */
function connect(town: number) {
  if (busy) return;
  const done = act(game, { do: 'road', town });
  if (!done) return;
  tap();
  const { at: center, name } = game.towns[town];
  if (done.revealed.length) stage.terrain.part(center, done.revealed);
  stage.sync(game);
  stage.hop(center, 2);
  stage.later(0.25, () => stage.confetti(center, ['#ffffff', MAYOR[game.mayor].color, '#ffbf2b'], 22));
  hud.toast(`${name} joins you. You can build on its land now.`);
  found(done.ruins);
  at = null;
  refresh();
  store(save);
}

function build() {
  if (kind === null || at === null || busy) return;
  const v = preview(game, at, kind);
  const price = costOf(game, kind);
  if (!act(game, { do: 'place', at, kind })) return;
  tap();
  const here = at;
  stage.sync(game);
  if (v.own) overlay.float(here, `+${v.own}`, '#ffd257', 0.4, 0.8);
  for (const e of v.effects) {
    const good = e.coins > 0 || e.happy > 0;
    stage.later(0.38, () => { if (good) stage.hop(e.at, 1.6); });
    if (e.happy) overlay.float(e.at, `${e.happy > 0 ? '+' : '\u2212'}${Math.abs(e.happy)}`, '#ff8fa6', 0.42);
    if (e.coins) overlay.float(e.at, `${e.coins > 0 ? '+' : '\u2212'}${Math.abs(e.coins)}`, '#ffd257', 0.42);
  }
  at = null;
  // Keep the same building in hand while there are coins and room for another
  if (INFO[kind].single || game.coins < price || !game.tiles.some((_, i) => canPlace(game, i, kind!))) kind = null;
  refresh();
  store(save);
}

function work(what: 'fill' | 'clear', i: number) {
  if (!act(game, { do: what, at: i })) return;
  tap();
  stage.sync(game);
  if (what === 'clear') at = i;
  refresh();
  store(save);
}

function openIdeas() {
  if (busy) return;
  kind = null;
  at = null;
  refresh();
  let fresh: Idea | null = null;
  const p = ideasPanel(game, picture, (idea: Idea) => {
    if (fresh || !act(game, { do: 'learn', idea })) return false;
    fresh = idea;
    tap();
    store(save);
    return true;
  }, () => {
    if (panel !== p) return;
    open(null);
    refresh();
    if (fresh) learned(fresh);
  });
  dress(p, game.mayor);
  open(p);
}

function learned(idea: Idea) {
  const k = (Object.keys(INFO) as Kind[]).find((x) => INFO[x].idea === idea);
  hud.toast(k ? `You can now build the ${INFO[k].name}.` : idea === 'engineering' ? 'Roads can now cross water and mountains.' : idea === 'masonry' ? `Townhouses with ${HOMES[2].needs} happiness can now grow into apartment blocks.` : `Apartment blocks with ${HOMES[3].needs} happiness can now grow into towers.`);
  if (k) {
    kind = k;
    refresh();
  }
}

const wait = (seconds: number) => new Promise<void>((done) => setTimeout(done, seconds * 1000));

async function endTurn() {
  if (busy || panel) return;
  tap();
  busy = true;
  kind = null;
  at = null;
  const round = game;
  const before = game.tiles.map((t) => (t.kind === 'home' ? t.level : 0));
  const income = game.tiles.map((_, i) => (mine(game, i) ? earns(game, i) : 0));
  // Work the whole turn out first and save it, so closing the app halfway loses nothing
  const end = settle(game);
  store(save);
  hud.refresh(game, { kind, at, busy });
  hud.clear();
  stage.mark(new Map());
  const hallAt = game.towns[0].at;
  const far = (i: number) => distanceFrom(hallAt, i) * 0.05;
  stage.sync(game, 'lively', new Map(end.homes.map((c) => [c.at, 0.05 + far(c.at)])));
  income.forEach((n, i) => { if (n) overlay.float(i, `+${n}`, '#ffd257', far(i)); });
  for (const c of end.homes) if (c.up) overlay.float(c.at, `+${residentsAt(game.tiles[c.at]) - HOMES[before[c.at] - 1].residents}`, '#9fe0ff', 0.15 + far(c.at));
  plates();
  await wait(0.7);
  if (game !== round) return;
  if (end.revealed.length) stage.terrain.part(game.towns[end.grown[0]].at, end.revealed);
  stage.sync(game);
  for (const n of end.grown) {
    stage.hop(game.towns[n].at, 2.2);
    stage.confetti(game.towns[n].at, ['#ffffff', MAYOR[game.mayor].color, '#ffbf2b'], 20);
  }
  found(end.ruins);
  if (end.grown.length || end.target) await wait(0.55);
  if (game !== round) return;
  busy = false;
  if (game.done) return finish();
  stage.setTime(game.turn, TURNS);
  refresh();
  decide();
}

const distanceFrom = (a: number, b: number) => Math.hypot((a % game.size) - (b % game.size), Math.floor(a / game.size) - Math.floor(b / game.size));

/** Asks for every choice that is still open: rewards of towns first, then the next target. */
function decide() {
  if (!playing || busy) return;
  const next = () => {
    tap();
    store(save);
    open(null);
    refresh();
    decide();
  };
  let p: HTMLElement;
  if (game.picks.length) {
    const { town } = game.picks[0];
    stage.look(game.towns[town].at);
    p = perkPanel(game, (which) => { pickPerk(game, which); next(); });
  } else if (game.offer) p = targetPanel(game, (which) => { pickTarget(game, which); next(); });
  else {
    if (game.gifts && IDEAS.some((i) => !game.ideas.includes(i))) hud.toast('Your next idea is free. Tap the light bulb to pick it.', 3.4);
    else if (game.turn === TURNS) hud.toast('This is the last turn. Coins are worth nothing after it, so spend them.', 3.4);
    return;
  }
  dress(p, game.mayor);
  open(p);
}

function finish() {
  const { total } = score(game);
  const won = !game.lost;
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
  const step = (k: 'home' | 'park', first: string, second: string) => {
    if (kind !== k) say(first, k);
    else if (at === null) say(second, null);
    else say('Tap Build to confirm, or tap another tile to compare.', 'build');
  };
  const joined = game.towns.filter((t) => t.joined).length;
  if (!have('home')) return step('home', 'Welcome, Mayor! Tap Home below to build your first home.', 'Tap a tile to try it out. The heart shows how happy a home would be there, so look for a high number.');
  if (joined === 1 && game.turn <= 4) {
    const near = game.towns.some((t, n) => n && seen(t.at) && (roadTo(game, n)?.price ?? Infinity) <= game.coins);
    if (near) return say('Now tap a village with a price you can pay, and build a road to it. Its land becomes yours to build on.', null);
  }
  if (game.turn === 1) return say(`Tap the arrow to end your turn. You collect coins, and happy homes grow. Your target is at the top: you have until the end of turn ${STAGE}.`, 'end');
  if (game.turn >= 2 && game.turn <= STAGE && city(game).residents < game.target.amount && game.coins >= costOf(game, 'home') && have('home') < 3)
    return step('home', `You need ${game.target.amount} residents by the end of turn ${STAGE}. Tap Home to build another one.`, 'Look for a high number, and keep homes close together so they can share parks and shops.');
  if (!have('park') && game.coins >= costOf(game, 'park') && game.turn <= 4) return step('park', 'Happy homes grow bigger. Tap Park to build one near your home.', 'Pick one of the 8 tiles around your home. Corners count too.');
  if (game.turn <= 4 && game.ideas.length === 1) return say('Tap the light bulb to see ideas. They unlock new buildings, so pick one that suits the land you have.', 'ideas');
  if (game.turn <= 5) return say('The blue bar under a town fills with residents. When it is full, the town pays more and you pick a reward.', null);
  if (game.turn <= 7) return say('Buildings that work together earn the most. Tap a building below to see what it wants around it.', null);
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
  save.game = s;
  open(null);
  root.querySelector('.back')?.remove();
  overlay.clear();
  stage.load(s);
  stage.setTime(s.turn, TURNS, true);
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
  const s = newGame({ ...c, seed: Math.floor(Math.random() * 2 ** 31) });
  play(s);
  store(save);
}

function title() {
  playing = false;
  busy = false;
  root.querySelector('.back')?.remove();
  game = structuredClone(demo) as unknown as State;
  hud.show(false);
  overlay.clear();
  overlay.plates = [];
  stage.load(game);
  stage.setTime(Math.round(TURNS * 0.55), TURNS, true);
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
  if (moved < 9 && e.type === 'pointerup') tapTile(stage.pick(e.clientX, e.clientY));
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
Object.assign(window, { cornerstone: { state: () => game, stage, tapTile, city: () => city(game), play, endTurn, connect } });

if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => undefined));
