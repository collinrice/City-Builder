/** A small map diagram that shows which tiles a building looks at, drawn at the same angle as the map. */
import { INFO, type Kind } from '../game/content';
import { el, icon } from './dom';

export function diagram() {
  const w = 20 / 3;
  const h = 4;
  let cells = '';
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    const cx = 20 + (x - y) * w;
    const cy = 12 + (x + y) * h;
    const k = 0.86;
    cells += `<path class="${x || y ? 'effect' : 'me'}" d="M${cx} ${cy - h * k}L${cx + w * k} ${cy}L${cx} ${cy + h * k}L${cx - w * k} ${cy}Z"/>`;
  }
  const span = el('i.diagram', { 'aria-hidden': 'true' });
  span.innerHTML = `<svg viewBox="0 0 40 24">${cells}</svg>`;
  return span;
}

export function reaches(kind: Kind) {
  const { reach } = INFO[kind];
  if (reach === 'none') return null;
  return el('div.reaches', {}, el('span', {}, ...(reach === 'town' ? [icon('town'), 'Reaches its whole town'] : [diagram(), kind === 'home' ? 'The 8 tiles around it matter most' : 'Reaches 8 tiles'])));
}
