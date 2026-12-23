import './ui/style.css';
import { INFO, MAYOR, TURNS, type Idea, type Kind } from './game/content';
import { STYLE, playTurn } from './game/ai';
import { describe, explainPlace } from './game/explain';
import { newGame } from './game/mapgen';
import { seeded } from './game/random';
import {
  CLEAR_COST, FILL_COST, HALL_COINS, RUIN_COINS, act, canClear, canFill, canPlace, city, costOf, earns, nextTurn, preview, residentsAt, score, settle,
  type Outcome, type State,
} from './game/rules';
import { load, store, type Choices } from './game/save';
import { lookOf } from './scene/models';
import { Stage, type Mark } from './scene/stage';
import demo from './demo.json';
import { el } from './ui/dom';
import { tap } from './ui/haptics';
import { Hud } from './ui/hud';
import { Overlay } from './ui/overlay';
import { dress, helpPanel, ideasPanel, lookFor, menuPanel, resultsPanel, startPanel } from './ui/panels';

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
const looks = [...(Object.keys(INFO) as Kind[]).filter((k) => k !== 'hall').map(lookFor), 'home3-0', 'home4-0', lookOf('hall', { mayor: 'marlow' })];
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
/** Rivals whose land you have seen. You always know yourself. */
let met = new Set([0]);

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

const seen = (i: number) => game.players[0].seen[i] === '1';

function meet() {
  for (let i = 0; i < game.tiles.length; i++) {
    const { owner } = game.tiles[i];
    if (owner > 0 && seen(i) && !met.has(owner)) {
      met.add(owner);
      const m = MAYOR[game.players[owner].mayor];
      hud.toast(`You found ${m.city}, ${m.name}'s city.`, 3.4);
    }
  }
}

function plates() {
  overlay.plates = game.tiles.flatMap((t, i) => {
    if (t.kind !== 'hall' || !seen(i)) return [];
    const m = MAYOR[game.players[t.owner].mayor];
    return [{ at: i, height: 1.72, name: m.city, color: m.color, on: m.on, you: t.owner === 0 }];
  });
}

function refresh(instantly = false) {
  const me = game.players[0];
  const marks = new Map<number, Mark>();
  overlay.badges = [];
  stage.hideGhost();

  if (kind && !busy) {
    const price = costOf(game, 0, kind);
    const spots = game.tiles.flatMap((_, i) => (canPlace(game, 0, i, kind!) ? [i] : []));
    for (const i of spots) marks.set(i, 'open');
    if (at !== null && canPlace(game, 0, at, kind)) {
      const v = preview(game, 0, at, kind);
      stage.showGhost(kind, at);
      marks.clear();
      for (const j of v.claims) if (seen(j)) marks.set(j, 'claim');
      for (const e of v.effects) {
        marks.set(e.at, e.coins < 0 || e.happy < 0 ? (e.coins > 0 || e.happy > 0 ? 'mixed' : 'bad') : 'good');
        overlay.badges.push({ at: e.at, height: stage.heightAt(e.at) + 0.12, coins: e.coins || undefined, hearts: e.happy || undefined });
      }
      marks.set(at, 'chosen');
      if (v.own || v.happy !== null) overlay.badges.push({ at, height: 1.02, coins: v.own || undefined, hearts: v.happy ?? undefined, total: true, strong: true });
      hud.preview(kind, price, explainPlace(game, 0, kind, v), me.coins >= price);
    } else {
      at = null;
      for (const i of spots) {
        const v = preview(game, 0, i, kind);
        const hearts = v.happy ?? v.effects.reduce((n, e) => n + e.happy, 0);
        const claims = kind === 'outpost' || kind === 'lighthouse';
        if (claims && !v.claims.length) continue;
        if (v.coins || hearts || kind === 'home') overlay.badges.push({ at: i, height: 0.05, coins: v.coins || undefined, hearts: hearts || kind === 'home' ? hearts : undefined, total: kind === 'home' });
      }
      hud.building(kind, spots.length, price - me.coins);
    }
  } else if (at !== null && !busy) {
    showTile(at, marks);
  } else hud.clear();

  stage.mark(marks);
  hud.refresh(game, { kind, at, busy, met, instantly });
  plates();
  teach();
}

function showTile(i: number, marks: Map<number, Mark>) {
  marks.set(i, 'chosen');
  const t = game.tiles[i];
  const coins = game.players[0].coins;
  const owner = t.owner > 0 ? `This land belongs to ${MAYOR[game.players[t.owner].mayor].city}.` : t.owner < 0 ? 'Nobody owns this land yet.' : null;
  const actions = [];
  if (canFill(game, 0, i)) actions.push({ label: t.ground === 'water' ? 'Fill in' : 'Level the ground', price: FILL_COST, ok: coins >= FILL_COST, run: () => work('fill', i) });
  if (canClear(game, 0, i)) actions.push({ label: 'Tear down', price: CLEAR_COST, ok: coins >= CLEAR_COST, run: () => work('clear', i) });
  hud.tile(describe(game, i), t.kind, owner, actions);
}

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
    if (at !== null && !canPlace(game, 0, at, k)) at = null;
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
  if (kind && !canPlace(game, 0, i, kind)) kind = null;
  else if (!kind && at === i) return drop();
  tap();
  at = i;
  stage.hop(i, 1.3);
  refresh();
  if (at !== null) stage.ensure(at, hud.cover());
}

function show(o: Outcome, from: number) {
  if (o.revealed.length) stage.terrain.part(from, o.revealed);
  for (const r of o.ruins) {
    stage.later(0.45, () => {
      overlay.float(r, `+${RUIN_COINS}`, '#ffd257', 0, 0.4);
      stage.confetti(r, ['#ffbf2b', '#fff0c2']);
    });
    hud.toast(`You found ${RUIN_COINS} coins in the ruins.`);
  }
}

function build() {
  if (kind === null || at === null || busy) return;
  const v = preview(game, 0, at, kind);
  const price = costOf(game, 0, kind);
  const done = act(game, 0, { do: 'place', at, kind });
  if (!done) return;
  tap();
  const here = at;
  show(done, here);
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
  if (INFO[kind].single || game.players[0].coins < price || !game.tiles.some((_, i) => canPlace(game, 0, i, kind!))) kind = null;
  meet();
  refresh();
  store(save);
}

function work(what: 'fill' | 'clear', i: number) {
  if (!act(game, 0, { do: what, at: i })) return;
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
  const p = ideasPanel(game.players[0], picture, (idea: Idea) => {
    if (fresh || !act(game, 0, { do: 'learn', idea })) return false;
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
  dress(p, game.players[0].mayor);
  open(p);
}

function learned(idea: Idea) {
  const k = (Object.keys(INFO) as Kind[]).find((x) => INFO[x].idea === idea);
  hud.toast(k ? `You can now build the ${INFO[k].name}.` : idea === 'engineering' ? 'Tap open water or a bare mountain you own to turn it into flat ground.' : idea === 'masonry' ? 'Townhouses with 5 happiness can now grow into apartment blocks.' : 'Apartment blocks with 9 happiness can now grow into towers.');
  if (k) {
    kind = k;
    refresh();
  }
}

const wait = (seconds: number) => new Promise<void>((done) => setTimeout(done, seconds * 1000));

async function endTurn() {
  if (busy) return;
  tap();
  busy = true;
  kind = null;
  at = null;
  const round = game;
  const before = game.tiles.map((t) => (t.kind === 'home' ? t.level : 0));
  // Work the whole round out first and save it, so closing the app halfway loses nothing
  const { changes } = settle(game, 0);
  const mine = game.tiles.flatMap((t, i) => (t.owner === 0 && t.kind ? [i] : []));
  refresh();
  const hallAt = game.tiles.findIndex((t) => t.owner === 0 && t.kind === 'hall');
  const { x, y } = { x: hallAt % game.size, y: Math.floor(hallAt / game.size) };
  const far = (i: number) => Math.hypot((i % game.size) - x, Math.floor(i / game.size) - y) * 0.055;

  stage.sync(game, 'lively', new Map(changes.map((c) => [c.at, 0.05 + far(c.at)])));
  for (const i of mine) {
    const n = game.tiles[i].kind === 'hall' ? HALL_COINS : earns(game, i);
    if (n) overlay.float(i, `+${n}`, '#ffd257', far(i));
  }
  for (const c of changes) {
    const now = residentsAt(game.tiles[c.at]);
    if (c.up) overlay.float(c.at, `+${now - [0, 2, 3, 5, 8][before[c.at]]}`, '#9fe0ff', 0.15 + far(c.at));
  }

  // Rivals think while your coins roll in
  const random = seeded(game.seed + game.turn * 7919);
  const moves: { at: number; o: number }[] = [];
  for (let p = 1; p < game.players.length; p++) {
    await wait(0.05);
    if (game !== round) return;
    for (const a of playTurn(game, p, STYLE[game.level], random)) if ('at' in a && a.do === 'place') moves.push({ at: a.at, o: p });
    settle(game, p);
  }
  nextTurn(game);
  store(save);
  await wait(mine.length > 6 ? 0.75 : 0.5);
  if (game !== round) return;
  const waits = new Map(moves.map((m, n) => [m.at, n * 0.05] as const));
  stage.sync(game, 'lively', waits);
  if (moves.some((m) => seen(m.at))) await wait(Math.min(0.7, 0.25 + moves.length * 0.03));
  if (game !== round) return;
  busy = false;
  meet();
  if (game.done) return finish();
  stage.setTime(game.turn, TURNS);
  refresh();
  if (game.turn === TURNS) hud.toast('This is the last turn. Coins are worth nothing after it, so spend them.', 3.4);
  else if (game.turn === TURNS - 4) hud.toast('5 turns left. New homes still have time to grow.', 3.4);
}

function finish() {
  const mine = score(game, 0).total;
  const won = game.players.every((_, i) => i === 0 || score(game, i).total <= mine);
  const record = mine > (save.best[game.level] ?? 0);
  if (record) save.best[game.level] = mine;
  save.games++;
  if (won) save.wins++;
  save.taught = true;
  save.game = null;
  playing = false;
  store(save);
  // Clear the sky, so the whole map can be admired
  game.players[0].seen = '1'.repeat(game.tiles.length);
  met = new Set(game.players.map((_, i) => i));
  stage.sync(game);
  hud.show(false);
  open(null);
  stage.setInsets(0, root.clientHeight * 0.6);
  const hallAt = game.tiles.findIndex((t) => t.owner === 0 && t.kind === 'hall');
  stage.look(hallAt, 0);
  const colors = ['#ffbf2b', '#ffffff', MAYOR[game.players[0].mayor].color];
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
  const mine = (k: Kind) => game.tiles.filter((t) => t.owner === 0 && t.kind === k).length;
  const say = (text: string, nudge: Parameters<Hud['nudge']>[0]) => { hud.teach(text, skip); hud.nudge(nudge); };
  if (busy) return hud.nudge(null);
  const step = (k: 'home' | 'park', first: string, second: string) => {
    if (kind !== k) say(first, k);
    else if (at === null) say(second, null);
    else say('Tap Build to confirm, or tap another tile to compare.', 'build');
  };
  const { coins } = game.players[0];
  if (!mine('home')) return step('home', 'Welcome, Mayor! Tap Home below to build your first home.', 'Tap a tile to try it out. The heart shows how happy a home would be there, so look for a high number.');
  if (!mine('park') && coins >= costOf(game, 0, 'park') && game.turn < 3) return step('park', 'Happy homes grow bigger. Tap Park to build one near your home.', 'Pick one of the 8 tiles around your home. Corners count too.');
  if (game.turn === 1) return say('Tap the arrow to end your turn. You collect coins, and happy homes grow.', 'end');
  if (game.turn <= 3 && game.players[0].ideas.length === 1) return say('Tap the light bulb to see ideas. They unlock new buildings, so pick one that suits the land around you.', 'ideas');
  if (game.turn <= 5) return say('A new building claims the free tiles on its 4 sides. Build outward to reach good land before your rivals.', null);
  if (game.turn <= 7) return say('A shop earns 1 coin for each home in the 8 tiles around it, so put it in the middle of your homes.', null);
  if (game.turn === 8) return say(`The city with the most points after ${TURNS} turns wins. How to play, in the menu, lists what scores points.`, null);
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
  met = new Set([0]);
  save.game = s;
  open(null);
  root.querySelector('.back')?.remove();
  overlay.clear();
  stage.load(s, 0);
  stage.setTime(s.turn, TURNS, true);
  hud.show(true);
  s.tiles.forEach((t, i) => { if (t.owner > 0 && seen(i)) met.add(t.owner); });
  refresh(true);
  layout();
  const hallAt = s.tiles.findIndex((t) => t.owner === 0 && t.kind === 'hall');
  const zoom = Math.min(74, root.clientWidth / 6.1);
  stage.look(hallAt, zoom * 0.8, true);
  stage.look(hallAt, zoom);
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
  stage.load(game, 0);
  stage.setTime(16, TURNS, true);
  stage.setInsets(root.clientHeight * 0.13, root.clientHeight * 0.52);
  stage.look(game.tiles.findIndex((t) => t.owner === 0 && t.kind === 'hall'), root.clientWidth / 6.6, true);
  open(startPanel(save, picture, { start: begin, resume: () => save.game && play(save.game) }));
}

function openMenu() {
  const menu = () => {
    const m = menuPanel({ close: () => open(null), help: () => { const h = helpPanel(picture, menu); dress(h, game.players[0].mayor); open(h); }, quit: title });
    dress(m, game.players[0].mayor);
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
Object.assign(window, { cornerstone: { state: () => game, stage, tapTile, city: () => city(game, 0), play, endTurn } });

if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => undefined));
