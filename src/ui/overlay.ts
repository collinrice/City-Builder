import type { Side } from '../game/rules';
import type { Stage } from '../scene/stage';

export interface Badge { at: number; height: number; coins?: number; hearts?: number; people?: number; /** Show the hearts as an amount, not a change. */ total?: boolean; strong?: boolean }
export interface Plate { at: number; height: number; name: string; color: string; on: string; you: boolean; /** Town level, for your own. */ level?: number; /** How full the bar to the next level is. */ share?: number; /** Whether a road leads to the capital. */ linked?: boolean }
/** A corner where a road could go. The end of the planned road shows its price. */
export interface Dot { corner: number; price: number | null }
/** A scout that can still walk. */
export interface Pin { scout: number; steps: number; picked: boolean; color: string; on: string }
/** Where a town can claim a row of land: an arrow on the middle of that row. */
export interface Arrow { town: number; side: Side; from: number; to: { x: number; y: number }; color: string; on: string }
interface Float { at: number; height: number; text: string; color: string; age: number; wait: number }

const FONT = '"Overpass Variable", system-ui, sans-serif';

/** Numbers and name plates pinned to the map, drawn on one canvas above it. */
export class Overlay {
  badges: Badge[] = [];
  plates: Plate[] = [];
  dots: Dot[] = [];
  pins: Pin[] = [];
  arrows: Arrow[] = [];
  private floats: Float[] = [];
  private g: CanvasRenderingContext2D;
  private scale = 1;
  private w = 1;
  private h = 1;

  constructor(private canvas: HTMLCanvasElement, private stage: Stage) {
    this.g = canvas.getContext('2d')!;
  }

  resize(w: number, h: number) {
    this.scale = Math.min(devicePixelRatio, 3);
    this.w = w;
    this.h = h;
    this.canvas.width = Math.round(w * this.scale);
    this.canvas.height = Math.round(h * this.scale);
  }

  float(at: number, text: string, color: string, wait = 0, height = this.stage.heightAt(at) + 0.1) {
    this.floats.push({ at, height, text, color, age: 0, wait });
    this.stage.wake(wait + 1.3);
  }

  clear() {
    this.badges = [];
    this.floats = [];
    this.dots = [];
    this.pins = [];
    this.arrows = [];
  }

  /** The arrow at this point of the screen, if there is one. */
  arrowAt(x: number, y: number) {
    return this.arrows.map((a) => ({ a, d: Math.hypot(a.to.x - x, a.to.y - y) })).filter((o) => o.d < 25).sort((p, q) => p.d - q.d)[0]?.a ?? null;
  }

  draw(dt: number) {
    const { g, w, h, stage } = this;
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    g.clearRect(0, 0, w, h);
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    const inside = (p: { x: number; y: number }) => p.x > -60 && p.x < w + 60 && p.y > -40 && p.y < h + 40;

    for (const p of this.plates) {
      const at = stage.project(p.at, p.height);
      if (inside(at)) this.plate(p, at.x, at.y);
    }
    const size = Math.max(9.5, Math.min(15, stage.zoom * 0.23));
    if (stage.zoom > 26) for (const b of this.badges) {
      const at = stage.project(b.at, b.height);
      if (inside(at)) this.badge(b, at.x, at.y, b.strong ? size * 1.2 : size);
    }
    for (const d of this.dots) {
      const at = stage.projectCorner(d.corner, 0.07);
      if (inside(at)) this.dot(d, at.x, at.y);
    }
    for (const a of this.arrows) {
      a.to = stage.beside(a.from, a.side);
      if (inside(a.to)) this.arrow(a);
    }
    for (const p of this.pins) {
      const at = stage.scoutAt(p.scout);
      if (at && inside(at)) this.pin(p, at.x, at.y);
    }
    this.floats = this.floats.filter((f) => {
      if (f.wait > 0) { f.wait -= dt; return true; }
      f.age += dt;
      const t = f.age / 1.15;
      if (t >= 1) return false;
      const at = stage.project(f.at, f.height);
      if (!inside(at)) return true;
      const pop = Math.min(1, f.age * 7);
      g.save();
      g.globalAlpha = Math.min(1, (1 - t) * 3);
      g.translate(at.x, at.y - (stage.calm.matches ? 0 : 1 - (1 - t) ** 3) * 34);
      g.scale(0.6 + 0.4 * pop, 0.6 + 0.4 * pop);
      g.font = `800 17px ${FONT}`;
      g.textAlign = 'center';
      g.lineWidth = 4.5;
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(18,30,42,.88)';
      g.strokeText(f.text, 0, 6);
      g.fillStyle = f.color;
      g.fillText(f.text, 0, 6);
      g.restore();
      return true;
    });
  }

  private pill(x: number, y: number, w: number, h: number, color: string) {
    this.g.fillStyle = color;
    this.g.beginPath();
    this.g.roundRect(x, y, w, h, h / 2);
    this.g.fill();
  }

  private badge(b: Badge, x: number, y: number, size: number) {
    const { g } = this;
    g.font = `800 ${size}px ${FONT}`;
    const parts: { text: string; what: 'coin' | 'heart' | 'person' }[] = [];
    const show = (n: number) => (n > 0 ? `+${n}` : `${n}`).replace('-', '\u2212');
    if (b.coins !== undefined) parts.push({ text: show(b.coins), what: 'coin' });
    if (b.hearts !== undefined) parts.push({ text: b.total ? String(b.hearts).replace('-', '\u2212') : show(b.hearts), what: 'heart' });
    if (b.people !== undefined) parts.push({ text: show(b.people), what: 'person' });
    const mark = size * 0.86;
    const widths = parts.map((p) => mark + size * 0.22 + g.measureText(p.text).width);
    const width = widths.reduce((a, c) => a + c, 0) + size * 0.95 + (parts.length - 1) * size * 0.4;
    const height = size * 1.5;
    const bad = (b.coins ?? 0) < 0 || (b.hearts ?? 0) < 0;
    let left = x - width / 2;
    this.pill(left, y - height / 2, width, height, bad ? 'rgba(150,26,30,.94)' : 'rgba(18,30,42,.88)');
    left += size * 0.45;
    parts.forEach((p, i) => {
      const cy = y;
      if (p.what === 'heart') this.heart(left + mark / 2, cy, mark);
      else if (p.what === 'person') {
        this.disc(left + mark / 2, cy - mark * 0.24, mark * 0.25, '#9fe0ff');
        g.beginPath();
        g.arc(left + mark / 2, cy + mark * 0.48, mark * 0.44, Math.PI, 0);
        g.fill();
      } else {
        g.fillStyle = '#ffbf2b';
        g.beginPath();
        g.arc(left + mark / 2, cy, mark / 2, 0, 7);
        g.fill();
        g.fillStyle = '#ea960c';
        g.beginPath();
        g.arc(left + mark / 2, cy, mark * 0.29, 0, 7);
        g.fill();
      }
      g.fillStyle = '#fff';
      g.fillText(p.text, left + mark + size * 0.22, y + size * 0.36);
      left += widths[i] + size * 0.4;
    });
  }

  private heart(x: number, y: number, s: number) {
    const { g } = this;
    g.fillStyle = '#ff5f80';
    g.beginPath();
    g.moveTo(x, y + s * 0.46);
    g.bezierCurveTo(x - s * 0.78, y - s * 0.05, x - s * 0.42, y - s * 0.62, x, y - s * 0.2);
    g.bezierCurveTo(x + s * 0.42, y - s * 0.62, x + s * 0.78, y - s * 0.05, x, y + s * 0.46);
    g.fill();
  }

  private disc(x: number, y: number, r: number, color: string) {
    this.g.fillStyle = color;
    this.g.beginPath();
    this.g.arc(x, y, r, 0, 7);
    this.g.fill();
  }

  private dot(d: Dot, x: number, y: number) {
    const { g } = this;
    const r = d.price === null ? 7.5 : 15;
    this.disc(x, y + 1.5, r + 1, 'rgba(15,25,34,.5)');
    this.disc(x, y, r, d.price === null ? '#fff' : '#ffbf2b');
    if (d.price === null) return;
    g.font = `800 15px ${FONT}`;
    g.textAlign = 'center';
    g.fillStyle = '#0f1922';
    g.fillText(String(d.price), x, y + 5.3);
    g.textAlign = 'left';
  }

  private arrow({ from, to, color, on }: Arrow) {
    const { g } = this;
    const start = this.stage.project(from, 0);
    this.disc(to.x, to.y + 2, 18, 'rgba(15,25,34,.4)');
    this.disc(to.x, to.y, 17, '#fff');
    this.disc(to.x, to.y, 14.5, color);
    g.save();
    g.translate(to.x, to.y);
    g.rotate(Math.atan2(to.y - start.y, to.x - start.x));
    g.strokeStyle = on;
    g.lineWidth = 3.4;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(-6, 0);
    g.lineTo(6, 0);
    g.moveTo(1, -5);
    g.lineTo(6, 0);
    g.lineTo(1, 5);
    g.stroke();
    g.restore();
  }

  /** How many steps a scout has left, in a drop that points at it. */
  private pin(p: Pin, x: number, y: number) {
    const { g } = this;
    const r = p.picked ? 13 : 10.5;
    const color = p.picked ? '#ffbf2b' : p.color;
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(x - 8, y - 6);
    g.lineTo(x, y + 4);
    g.lineTo(x + 8, y - 6);
    g.fill();
    this.disc(x, y - r - 2, r + 2, '#fff');
    this.disc(x, y - r - 2, r, color);
    g.font = `850 ${p.picked ? 15 : 13}px ${FONT}`;
    g.textAlign = 'center';
    g.fillStyle = p.picked ? '#0f1922' : p.on;
    g.fillText(String(Math.ceil(p.steps)), x, y - r + 2.8);
    g.textAlign = 'left';
  }

  private plate(p: Plate, x: number, y: number) {
    const { g } = this;
    g.font = `750 13px ${FONT}`;
    const front = p.level ? 19 : 0;
    const back = p.linked === false ? 18 : 0;
    const width = g.measureText(p.name).width + 20 + front + back;
    const left = x - width / 2;
    if (p.you) this.pill(left - 2, y - 13, width + 4, 26, '#fff');
    this.pill(left, y - 11, width, 22, p.color);
    if (p.level) {
      this.disc(left + 11, y, 8.5, '#fff');
      g.fillStyle = '#0f1922';
      g.textAlign = 'center';
      if (p.level > 9) g.font = `800 11px ${FONT}`;
      g.fillText(String(p.level), left + 11, y + 4.4);
      g.font = `750 13px ${FONT}`;
      g.textAlign = 'left';
    }
    g.fillStyle = p.on;
    g.fillText(p.name, left + 10 + front, y + 4.7);
    if (p.linked === false) {
      // A little road that breaks off
      const at = left + width - 21;
      g.lineWidth = 3;
      g.lineCap = 'round';
      g.strokeStyle = '#ffbf2b';
      g.beginPath();
      g.moveTo(at, y + 4);
      g.lineTo(at + 4, y + 0.8);
      g.moveTo(at + 9, y - 2.8);
      g.lineTo(at + 13, y - 5.5);
      g.stroke();
    }
    if (p.share !== undefined) {
      this.pill(left + 8, y + 15, width - 16, 6, 'rgba(15,25,34,.75)');
      if (p.share > 0) this.pill(left + 9, y + 16, Math.max(4, (width - 18) * Math.min(1, p.share)), 4, '#7fe3ff');
    }
  }
}
