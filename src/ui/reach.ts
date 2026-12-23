/** Small map diagrams that show exactly which tiles a building claims or affects. */
import { INFO, TILES, type Kind } from '../game/content';
import { el } from './dom';

/** `steps`: 0 lights the 4 sides, 1 all 8 around, 2 all 24 within two steps. Drawn at the same angle as the map. */
export function diagram(steps: number, use: 'claim' | 'effect') {
  const r = Math.max(1, steps);
  const n = r * 2 + 1;
  const w = 20 / n;
  const h = 12 / n;
  let cells = '';
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
    const on = x || y ? (steps || !x || !y ? use : 'off') : 'me';
    const cx = 20 + (x - y) * w;
    const cy = 12 + (x + y) * h;
    const k = 0.86;
    cells += `<path class="${on}" d="M${cx} ${cy - h * k}L${cx + w * k} ${cy}L${cx} ${cy + h * k}L${cx - w * k} ${cy}Z"/>`;
  }
  const span = el('i.diagram', { 'aria-hidden': 'true' });
  span.innerHTML = `<svg viewBox="0 0 40 24">${cells}</svg>`;
  return span;
}

export function reaches(kind: Kind, claims = true) {
  const i = INFO[kind];
  const chip = (steps: number, use: 'claim' | 'effect', text: string) => el('span', {}, diagram(steps, use), text);
  const chips = [
    i.reach ? chip(i.reach, 'effect', kind === 'home' ? 'The 8 tiles around it matter most' : `Reaches ${TILES[i.reach]} tiles`) : null,
    claims && kind !== 'hall' ? chip(i.claims, 'claim', `Claims ${TILES[i.claims]} tiles`) : null,
  ].filter((x) => x !== null);
  return chips.length ? el('div.reaches', {}, ...chips) : null;
}
