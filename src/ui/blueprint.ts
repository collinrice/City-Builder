/** Turns the picture of a building into a line drawing, by tracing where its colors change. */
const drawn = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

export function blueprint(from: HTMLCanvasElement): HTMLCanvasElement {
  const done = drawn.get(from);
  if (done) return done;
  const { width: w, height: h } = from;
  const src = from.getContext('2d')!.getImageData(0, 0, w, h).data;
  // Red and blue apart, so that a red roof still stands out from a gray wall
  const at = (x: number, y: number, c: number) => {
    const i = (Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4;
    return c === 3 ? src[i + 3] : (src[i + c] * src[i + 3]) / 255;
  };
  const out = new ImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let edge = 0;
    for (const c of [0, 2, 3]) edge = Math.max(edge, Math.hypot(at(x + 1, y, c) - at(x - 1, y, c), at(x, y + 1, c) - at(x, y - 1, c)));
    const i = (y * w + x) * 4;
    out.data[i] = 214;
    out.data[i + 1] = 234;
    out.data[i + 2] = 255;
    // A faint wash fills the shape, lines go on top
    out.data[i + 3] = Math.max(src[i + 3] * 0.13, Math.min(255, Math.max(0, edge - 14) * 3.4));
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.putImageData(out, 0, 0);
  drawn.set(from, canvas);
  return canvas;
}
