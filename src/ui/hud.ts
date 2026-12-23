/** Everything around the map while playing: numbers on top, the build bar below, and what is picked floating in between. */
import { IDEAS, INFO, TOOL, WIN, isTool, ruleOf, type Idea, type Kind, type Site, type Tool } from '../game/content';
import { goalHint, goalText, rewardText, type About } from '../game/explain';
import { ROAD_COST, buildable, canLearn, canPlace, city, ideaCost, mine, progress, SCOUT_COST, starsOf, unlocked, type State } from '../game/rules';
import { el, icon, plural, replay, rich, signed } from './dom';
import { GOAL_ICON, dress, lookFor, stars, type Pictures } from './panels';
import { reaches } from './reach';

export interface Handlers { pick: (k: Tool) => void; build: () => void; goal: () => void; ideas: () => void; end: () => void; menu: () => void; dismiss: () => void }

const NOWHERE: Record<Site, string> = {
  land: 'You have no free land for it.', soil: 'You own no free fertile soil yet.', forest: 'You own no forest yet.', ore: 'You own no free ore yet.', water: 'You own no open water yet.',
};

export class Hud {
  private coins = el('b.count');
  private income = el('span.plus');
  private clock = el('div.stat.clock');
  private goalButton: HTMLButtonElement;
  private goal = el('div.goal', { role: 'status' });
  private goalOpen = false;
  private bar: HTMLElement;
  private under: HTMLElement;
  private top: HTMLElement;
  private low: HTMLElement;
  private detail = el('div.detail');
  private cards = el('div.cards', { role: 'group', 'aria-label': 'Buildings' });
  private ideasButton: HTMLButtonElement;
  private endButton: HTMLButtonElement;
  private dock: HTMLElement;
  private tip = el('div.tip', { role: 'status' });
  private toastBox = el('div.toast', { role: 'status' });
  private shown = 0;
  private purse = 0;
  private cardFor = new Map<Tool, HTMLElement>();
  private cardsKey = '';

  constructor(private root: HTMLElement, private picture: Pictures, private on: Handlers, private resized: () => void) {
    this.goalButton = el('button.stat.aim', { onclick: () => this.openGoal(!this.goalOpen) });
    this.bar = el('div.row', {},
      el('div.stat', { title: 'Coins' }, icon('coin'), this.coins, this.income),
      this.goalButton,
      this.clock,
      el('button.round', { onclick: on.menu, ariaLabel: 'Menu' }, icon('menu')));
    this.under = el('div.under', {}, this.goal, this.tip, this.toastBox);
    this.top = el('header.hud', {}, this.bar, this.under);
    this.ideasButton = el('button.ideas-button', { onclick: on.ideas, ariaLabel: 'Ideas' }, icon('idea'));
    this.endButton = el('button.end-button', { onclick: on.end });
    this.dock = el('footer.dock', {}, this.cards);
    this.low = el('div.low', {}, el('div.float', {}, this.detail, el('div.side', {}, this.ideasButton, this.endButton)), this.dock);
    root.append(this.top, this.low);
  }

  show(visible: boolean) {
    this.top.classList.toggle('away', !visible);
    this.low.classList.toggle('away', !visible);
    if (!visible) this.toastBox.classList.remove('on');
  }

  /** The strips that always cover the map. */
  insets() {
    return { top: this.bar.offsetHeight, bottom: this.dock.offsetHeight };
  }

  /** What floats over the map right now, beyond those strips. */
  cover() {
    return { top: this.under.offsetHeight, bottom: this.detail.childElementCount ? this.detail.offsetHeight + 12 : 0 };
  }

  /** Counts coins up or down instead of jumping. */
  tick(dt: number) {
    if (this.shown === this.purse) return;
    const step = Math.max(12, Math.abs(this.purse - this.shown) * 6) * dt;
    this.shown = Math.abs(this.purse - this.shown) <= step ? this.purse : this.shown + Math.sign(this.purse - this.shown) * step;
    this.coins.textContent = String(Math.round(this.shown));
  }

  refresh(s: State, o: { kind: Tool | null; at: number | null; busy: boolean; instantly?: boolean }) {
    dress(this.root, s.mayor);
    const c = city(s);
    this.purse = s.coins;
    if (o.instantly) { this.shown = s.coins; this.coins.textContent = String(s.coins); }
    this.income.textContent = signed(c.income);
    const { target: t } = s;
    const now = progress(t.goal, c);
    this.goalButton.ariaLabel = `Goal: ${goalText(t.goal, t.amount)}. You have ${now}.`;
    this.goalButton.style.setProperty('--share', `${Math.min(100, (100 * now) / t.amount)}%`);
    this.goalButton.replaceChildren(icon(GOAL_ICON[t.goal]), el('b.count', {}, String(now)), el('span', {}, `/${t.amount}`));
    this.goalButton.classList.toggle('off', !!s.offer);
    // The word "turns" makes room once the numbers get long
    const digits = `${s.coins}${c.income}${now}${t.amount}${s.clock}`.length;
    this.clock.className = `stat clock${s.clock <= 2 ? ' late' : ''}${digits > 8 ? ' tight' : ''}${digits > 11 ? ' full' : ''}`;
    this.clock.title = 'Turns left';
    this.clock.replaceChildren(icon('clock'), el('b.count', {}, String(s.clock)), el('span', {}, s.clock === 1 ? 'turn' : 'turns'));
    if (s.offer) this.goalOpen = false;
    this.goalButton.setAttribute('aria-expanded', String(this.goalOpen));
    this.goal.replaceChildren(...(this.goalOpen ? [
      el('div', {}, el('b', {}, goalText(t.goal, t.amount)), el('small', {}, goalHint[t.goal])),
      stars(t.stars),
      el('p', {}, `Meet it within ${plural(s.clock, 'turn')} to get ${rewardText(t)}.`),
      el('p.sum', {}, `${plural(starsOf(s), 'star')} so far${starsOf(s) < WIN ? `, ${WIN} to win` : ''}. ${plural(c.residents, 'resident')} in ${plural(c.towns, 'town')}.`),
    ] : []));
    this.endButton.disabled = o.busy;
    this.ideasButton.disabled = o.busy;
    this.ideasButton.classList.toggle('rich', IDEAS.some((i) => canLearn(s, i) && ideaCost(s, i) <= s.coins));
    const last = s.clock === 1;
    const end = o.busy ? 'Please wait' : last ? 'End the last turn' : 'End turn';
    if (this.endButton.ariaLabel !== end) {
      this.endButton.ariaLabel = end;
      this.endButton.replaceChildren(icon(o.busy ? 'wait' : last ? 'check' : 'next'));
      this.endButton.classList.toggle('busy', o.busy);
    }
    this.drawCards(s, o.kind, o.at);
  }

  closeGoal() {
    this.goalOpen = false;
  }

  private openGoal(open: boolean) {
    this.goalOpen = open;
    this.on.goal();
    if (open) replay(this.goal, 'rise');
  }

  private drawCards(s: State, picked: Tool | null, at: number | null) {
    const open = buildable.filter((k) => unlocked(s, k));
    const known: Tool[] = [...open.slice(0, 1), 'road', 'scout', ...open.slice(1)];
    // With a tile chosen, what fits there comes first
    const fits = (k: Tool) => at === null || (!isTool(k) && canPlace(s, at, k));
    const free = at !== null && mine(s, at) && known.some(fits);
    const list = free && !picked ? [...known.filter(fits), ...known.filter((k) => !fits(k))] : known;
    const key = `${s.mayor}/${list.join()}`;
    if (key !== this.cardsKey) {
      this.cardsKey = key;
      this.cardFor = new Map(list.map((k) => [k, el('button.card', { onclick: () => this.on.pick(k) }, this.picture(k === 'scout' ? `scout-${s.mayor}` : lookFor(k)), el('b', {}, isTool(k) ? TOOL[k].name : INFO[k].name), el('span.price', {}, icon('coin'), el('span')))]));
      this.cards.replaceChildren(...this.cardFor.values());
      this.cards.scrollLeft = 0;
    }
    for (const [k, card] of this.cardFor) {
      const price = k === 'road' ? ROAD_COST : k === 'scout' ? SCOUT_COST : INFO[k].cost;
      card.classList.toggle('picked', k === picked);
      card.setAttribute('aria-pressed', String(k === picked));
      card.classList.toggle('dear', price > s.coins);
      card.classList.toggle('unfit', free && !picked && !fits(k));
      card.querySelector('.price span')!.textContent = String(price);
    }
  }

  private setDetail(...all: (Node | null)[]) {
    const nodes = all.filter((n) => n !== null);
    const before = this.detail.childElementCount;
    this.detail.replaceChildren(...nodes);
    this.detail.classList.toggle('on', nodes.length > 0);
    if (nodes.length && !before) replay(this.detail, 'rise');
    this.resized();
  }

  clear() {
    if (this.detail.childElementCount) this.setDetail();
  }

  private head(title: string, ...extra: (Node | null)[]) {
    return el('div.head', {}, el('h3', {}, title), ...extra, el('button.round.small', { onclick: this.on.dismiss, ariaLabel: 'Close' }, icon('close')));
  }

  /** A building is picked, but no tile yet. */
  building(kind: Kind, ideas: readonly Idea[], spots: number, short: number) {
    const hint = short > 0 ? `You need ${plural(short, 'more coin', 'more coins')}.` : spots ? '' : NOWHERE[INFO[kind].site];
    this.setDetail(this.head(INFO[kind].name), el('p', {}, ...rich(ruleOf(kind, ideas)), hint ? el('span.warn', {}, ` ${hint}`) : ''), reaches(kind));
  }

  /** A road or a scout. With `ready`, there is something to build. */
  tool(kind: keyof typeof TOOL, text: string, ready: { label: string; price: number; ok: boolean } | null, warn = '') {
    this.setDetail(this.head(TOOL[kind].name), el('p', {}, ...rich(text), warn ? el('span.warn', {}, ` ${warn}`) : ''),
      ready && el('button.wide.primary.build', { disabled: !ready.ok, onclick: this.on.build }, ready.ok ? ready.label : 'Not enough coins', el('span.price', {}, icon('coin'), String(ready.price))));
  }

  /** A scout on the map. */
  scout(steps: number, text: string, stop: (() => void) | null) {
    this.setDetail(this.head('Scout', el('div.facts', {}, el('span', {}, icon('scout'), plural(Math.ceil(steps), 'step')))), el('p', {}, text),
      stop && el('div.actions', {}, el('button.wide.slim', { onclick: stop }, 'Stop here')));
  }

  /** A building is hovering over a tile. */
  preview(kind: Kind, price: number, text: string, affordable: boolean) {
    this.setDetail(this.head(INFO[kind].name), el('p', {}, ...rich(text)),
      el('button.wide.primary.build', { disabled: !affordable, onclick: this.on.build }, affordable ? 'Build' : 'Not enough coins', el('span.price', {}, icon('coin'), String(price))));
  }

  /** A tile on its own. */
  tile(a: About, kind: Kind | null, note: string | null, actions: { label: string; main?: boolean; price: number; run: () => void; ok: boolean }[]) {
    const facts = el('div.facts', {},
      a.residents !== undefined ? el('span', {}, icon('people'), String(a.residents)) : null,
      a.happy !== undefined ? el('span', {}, icon('heart'), String(a.happy)) : null,
      a.earns !== undefined && (a.earns > 0 || a.reasons.length) ? el('span', {}, icon('coin'), String(a.earns)) : null);
    this.setDetail(this.head(a.title, facts.childElementCount ? facts : null),
      ...(a.reasons.length > 0 ? [el('div.reasons', {}, ...a.reasons.map((r) => el('span', {}, `${r.text} `, el(`b.${r.amount < 0 ? 'bad' : 'good'}`, {}, signed(r.amount)))))] : []),
      a.bar ? el('div.fill', {}, el('i.bar', {}, el('i', { style: `width:${Math.max(0, (100 * a.bar.now) / a.bar.of)}%` })), el('span', {}, a.bar.text)) : null,
      el('p', {}, ...rich(a.text), note ? el('span.owner', {}, ` ${note}`) : ''),
      kind && reaches(kind),
      ...(actions.length ? [el('div.actions', {}, ...actions.map((x) => el(x.main ? 'button.wide.primary.build' : 'button.wide.slim', { disabled: !x.ok, onclick: x.run }, x.label, x.price ? el('span.price', {}, icon('coin'), String(x.price)) : null)))] : []));
  }

  /** First-game advice, below the numbers. */
  teach(text: string | null, skip?: () => void) {
    if (!text) {
      if (this.tip.childElementCount) { this.tip.replaceChildren(); this.resized(); }
      return;
    }
    if (this.tip.dataset.text === text && this.tip.childElementCount) return;
    this.tip.dataset.text = text;
    this.tip.replaceChildren(el('p', {}, text), el('button', { onclick: skip }, 'Skip tips'));
    replay(this.tip, 'rise');
    this.resized();
  }

  nudge(what: Tool | 'end' | 'build' | 'ideas' | 'goal' | null) {
    this.root.querySelectorAll('.nudge').forEach((n) => n.classList.remove('nudge'));
    const node = what === 'end' ? this.endButton : what === 'ideas' ? this.ideasButton : what === 'goal' ? this.goalButton : what === 'build' ? this.detail.querySelector('.build') : what ? this.cardFor.get(what as Tool) : null;
    node?.classList.add('nudge');
  }

  private hide = 0;
  toast(text: string, seconds = 2.6) {
    this.toastBox.textContent = text;
    this.toastBox.classList.add('on');
    clearTimeout(this.hide);
    this.hide = window.setTimeout(() => this.toastBox.classList.remove('on'), seconds * 1000);
  }
}
