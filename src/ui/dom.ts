type Child = Node | string | null | false | undefined;

/** Tiny element builder: el('button.big', { onclick }, 'Play') */
export function el<T extends HTMLElement = HTMLElement>(spec: string, props: Record<string, unknown> = {}, ...children: Child[]): T {
  const [tag, ...classes] = spec.split('.');
  const node = document.createElement(tag || 'div') as T;
  if (classes.length) node.className = classes.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (k === 'style') node.style.cssText = v as string;
    else if (k.includes('-')) node.setAttribute(k, String(v));
    else (node as unknown as Record<string, unknown>)[k] = v;
  }
  node.append(...children.filter((c): c is Node | string => c !== null && c !== false && c !== undefined));
  return node;
}

/** Restarts a CSS animation class. */
export function replay(node: HTMLElement, name: string) {
  node.classList.remove(name);
  void node.offsetWidth;
  node.classList.add(name);
}

const PATHS = {
  coin: '<circle cx="12" cy="12" r="9.5" fill="#ffbf2b"/><circle cx="12" cy="12" r="6.6" fill="#f09d10"/><path d="M12 8.2v7.6M9.9 10h3.2a1.5 1.5 0 0 1 0 3h-2.2" stroke="#fff3cf" stroke-width="1.9" stroke-linecap="round" fill="none"/>',
  heart: '<path d="M12 20.5C5.4 15.9 2.6 12.6 2.6 8.9 2.6 6.200 4.700 4.200 7.300 4.200c1.900 0 3.600 1 4.700 2.700 1.100-1.700 2.800-2.700 4.700-2.700 2.600 0 4.700 2 4.700 4.700 0 3.700-2.800 7-9.400 11.600Z" fill="#f0476a"/>',
  people: '<circle cx="12" cy="7.2" r="4.4" fill="currentColor"/><path d="M3.400 20.500c0-4.600 3.700-7.300 8.600-7.300s8.600 2.700 8.600 7.300Z" fill="currentColor"/>',
  land: '<path d="M12 4 22 10.500 12 17 2 10.500Z" fill="#6cbf55"/><path d="M2 10.500V14l10 6.500V17ZM22 10.500V14l-10 6.500V17Z" fill="#a9764e"/>',
  idea: '<path d="M12 2.500a6.800 6.800 0 0 0-4 12.300c.7.500 1 1.200 1 2V17.500h6v-.7c0-.8.3-1.500 1-2A6.800 6.800 0 0 0 12 2.500Z" fill="currentColor"/><path d="M9.500 19.500h5M10.500 21.800h3" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/>',
  close: '<path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/>',
  check: '<path d="m5 12.500 4.700 4.700L19 7.500" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
  lock: '<rect x="5" y="10.500" width="14" height="10" rx="2.500" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" stroke-width="2.400" fill="none"/>',
  next: '<path d="M4.500 12h14M12.500 5.500 19 12l-6.500 6.500" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  wait: '<circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="34 20"/>',
  clock: '<circle cx="12" cy="12.500" r="8.500" stroke="currentColor" stroke-width="2.600"/><path d="M12 7.800v5l3.200 2" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"/>',
  scout: '<circle cx="11" cy="8.500" r="3.600" fill="currentColor"/><path d="M4 7.600h14l-3-1.100c-.4-2.600-1.700-4-4-4s-3.600 1.400-4 4Z" fill="currentColor"/><path d="M5.500 21c0-5 2-7.500 5.500-7.500s5.500 2.500 5.500 7.500Z" fill="currentColor"/><path d="M19.500 7v14" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>',
  town: '<path d="M3 20.500V11l5-4 5 4v9.500Z" fill="currentColor"/><path d="M14.500 20.500V6.500L18 3l3.500 3.500v14Z" fill="currentColor"/>',
  road: '<path d="M8.500 3h7L20 21H4Z" fill="currentColor"/><path d="M12 5.500v3M12 11v3M12 16.500v3" stroke="#0f1922" stroke-width="1.800"/>',
  star: '<path d="m12 2.800 2.800 6 6.500.8-4.800 4.500 1.300 6.500L12 17.400l-5.800 3.200 1.300-6.500L2.700 9.600l6.500-.8Z" fill="currentColor"/>',
  trade: '<path d="M4 20V10.500l5-3v3l5-3v3l6-3.500V20Z" fill="currentColor"/>',
};
export type Icon = keyof typeof PATHS;

export function icon(name: Icon) {
  const span = el('i.icon', { 'aria-hidden': 'true' });
  span.innerHTML = `<svg viewBox="0 0 24 24" fill="none">${PATHS[name]}</svg>`;
  return span;
}

/** Turns a rule's `+[2 coins]` marks into coloured text. */
export const rich = (rule: string) =>
  rule.split(/([+-]\[[^\]]*\])/).filter(Boolean).map((part) => (/^[+-]\[/.test(part) ? el(`b.${part[0] === '+' ? 'good' : 'bad'}`, {}, part.slice(2, -1)) : part));

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : '0');
