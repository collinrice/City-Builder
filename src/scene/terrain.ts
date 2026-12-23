import * as THREE from 'three';
import { MAYOR, type MapType } from '../game/content';
import { ends, flanks, mine as yours, rough, type State, type Tile } from '../game/rules';
import { Kit, ball, box, cone, cyl } from './kit';
import { palm, tree } from './models';

export const SEA = -0.1;
const DEEP = -0.5;
const CHUNK = 4;

type Colour = [number, number, number];
const rgb = (hex: string): Colour => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const mix = (a: Colour, b: Colour, t: number): Colour => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const GRASS: Record<MapType, [string, string]> = {
  river: ['#86cf62', '#7cc658'], islands: ['#8bd368', '#80ca5d'], highlands: ['#79c267', '#70b95e'], desert: ['#93cc63', '#89c259'],
};
const SAND = [rgb('#f3d596'), rgb('#eecd8b')];
const ROCK = rgb('#a7a4ae');
const STREET = rgb('#a9adb4');
const SOIL = [rgb('#a8764a'), rgb('#9f6e43')];
const EARTH = rgb('#a9764e');
const EARTH_SAND = rgb('#cf9f62');
const BEACH = rgb('#f6e2ac');
const FOAM = rgb('#d3f3f6');
const DEEP_WATER = rgb('#2f8fc9');
const FREE = rgb('#ffffff');

export const isWater = (t: Tile | undefined) => t?.ground === 'water';
export const groundHeight = (t: Tile) => (t.ground === 'water' ? SEA : 0);

/** Gathers many painted shapes into one mesh, quickly. */
class Merger {
  private pos: Float32Array[] = [];
  private nor: Float32Array[] = [];
  private col: Float32Array[] = [];
  private size = 0;

  add(g: THREE.BufferGeometry, x: number, z: number, o: { y?: number; turn?: number; scale?: number; edge?: number; paint?: (normalY: number, y: number) => Colour } = {}) {
    const { y = 0, turn = 0, scale = 1, edge = Infinity, paint } = o;
    const clip = (v: number) => Math.max(-edge, Math.min(edge, v));
    const p = g.getAttribute('position').array;
    const n = g.getAttribute('normal').array;
    const c = paint ? null : g.getAttribute('color').array;
    const len = p.length;
    const P = new Float32Array(len);
    const N = new Float32Array(len);
    const C = new Float32Array(len);
    const cos = Math.cos(turn);
    const sin = Math.sin(turn);
    for (let i = 0; i < len; i += 3) {
      P[i] = clip((p[i] * cos + p[i + 2] * sin) * scale + x);
      P[i + 1] = p[i + 1] * scale + y;
      P[i + 2] = clip((p[i + 2] * cos - p[i] * sin) * scale + z);
      N[i] = n[i] * cos + n[i + 2] * sin;
      N[i + 1] = n[i + 1];
      N[i + 2] = n[i + 2] * cos - n[i] * sin;
      const k = paint ? paint(n[i + 1], P[i + 1]) : null;
      for (let j = 0; j < 3; j++) C[i + j] = k ? k[j] : c![i + j];
    }
    this.pos.push(P);
    this.nor.push(N);
    this.col.push(C);
    this.size += len;
  }

  build() {
    const g = new THREE.BufferGeometry();
    const join = (parts: Float32Array[]) => {
      const out = new Float32Array(this.size);
      let at = 0;
      for (const p of parts) { out.set(p, at); at += p.length; }
      return new THREE.BufferAttribute(out, 3);
    };
    g.setAttribute('position', join(this.pos));
    g.setAttribute('normal', join(this.nor));
    g.setAttribute('color', join(this.col));
    return g;
  }
}

/** A tile-sized block whose corners are rounded where `mask` says so (bits: -x-z, +x-z, +x+z, -x+z). */
const blocks = new Map<string, THREE.BufferGeometry>();
function block(mask: number, size: number, top: number, radius: number) {
  const key = `${mask}/${size}/${top}`;
  let g = blocks.get(key);
  if (g) return g;
  const a = size / 2;
  const r = (bit: number) => (mask & bit ? radius : 0.0001);
  const s = new THREE.Shape();
  // Shape y becomes world -z after the turn below
  const [nn, pn, pp, np] = [r(1), r(2), r(4), r(8)];
  s.moveTo(-a + np, -a);
  s.lineTo(a - pp, -a).quadraticCurveTo(a, -a, a, -a + pp);
  s.lineTo(a, a - pn).quadraticCurveTo(a, a, a - pn, a);
  s.lineTo(-a + nn, a).quadraticCurveTo(-a, a, -a, a - nn);
  s.lineTo(-a, -a + np).quadraticCurveTo(-a, -a, -a + np, -a);
  g = new THREE.ExtrudeGeometry(s, { depth: top - DEEP, bevelEnabled: false, curveSegments: 5 }).rotateX(-Math.PI / 2).translate(0, DEEP, 0);
  if (g.index) g = g.toNonIndexed();
  g.computeVertexNormals();
  blocks.set(key, g);
  return g;
}

// --- What stands on the land ----------------------------------------------------

const once = <T>(make: () => T) => { let v: T | undefined; return () => (v ??= make()); };
const kit = (fill: (k: Kit) => void) => once(() => { const k = new Kit(0.18, 0.15); fill(k); return k.build().body; });
const kitFlat = (fill: (k: Kit) => void) => once(() => { const k = new Kit(0); fill(k); return k.build().body; });

/** Roads stand a little above the ground, so that they show between two buildings. */
export const ROAD_TOP = 0.066;
const ROAD_WIDTH = 0.2;
const ASPHALT = '#4a5361';
const KERB = '#e9e2d2';
/** One tile of road along x, on the line between two tiles. */
const ROAD = kitFlat((k) => {
  k.add(box(1, 0.16, ROAD_WIDTH), KERB, { at: [0, ROAD_TOP - 0.168, 0] });
  k.add(box(1, 0.01, ROAD_WIDTH - 0.045), ASPHALT, { at: [0, ROAD_TOP - 0.008, 0] });
  for (const x of [-0.25, 0.25]) k.add(box(0.2, 0.003, 0.018), '#ffe08a', { at: [x, ROAD_TOP + 0.002, 0] });
});
/** Where pieces meet or end. */
const JOINT = kitFlat((k) => {
  k.add(cyl(ROAD_WIDTH / 2, ROAD_WIDTH / 2, 0.16, 14), KERB, { at: [0, ROAD_TOP - 0.169, 0] });
  k.add(cyl((ROAD_WIDTH - 0.045) / 2, (ROAD_WIDTH - 0.045) / 2, 0.01, 14), ASPHALT, { at: [0, ROAD_TOP - 0.0085, 0] });
});
const BRIDGE = kitFlat((k) => {
  k.add(box(1, 0.05, ROAD_WIDTH + 0.02), '#c9483a', { at: [0, ROAD_TOP - 0.058, 0] });
  k.add(box(1, 0.01, ROAD_WIDTH - 0.045), ASPHALT, { at: [0, ROAD_TOP - 0.008, 0] });
  for (const z of [-0.105, 0.105]) {
    k.add(box(1, 0.018, 0.018), '#e2604f', { at: [0, ROAD_TOP + 0.07, z] });
    for (const x of [-0.4, -0.2, 0, 0.2, 0.4]) k.add(box(0.016, 0.08, 0.016), '#e2604f', { at: [x, ROAD_TOP, z] });
  }
  for (const x of [-0.3, 0.3]) k.add(box(0.07, 0.3, 0.17), '#d8d3c8', { at: [x, ROAD_TOP - 0.35, 0] });
});
/** The shapes for some pieces of road, merged into one. */
export function roadShape(s: State, pieces: number[]) {
  const m = new Merger();
  const w = s.size + 1;
  const place = (c: number) => [(c % w) - s.size / 2, Math.floor(c / w) - s.size / 2] as const;
  const used = new Set<number>();
  for (const p of pieces) {
    const [a, b] = ends(s.size, p);
    const [ax, az] = place(a);
    const [bx, bz] = place(b);
    const over = rough(s, p) && s.tiles[flanks(s.size, p)![0]].ground === 'water';
    m.add((over ? BRIDGE : ROAD)(), (ax + bx) / 2, (az + bz) / 2, { turn: p & 1 ? Math.PI / 2 : 0 });
    used.add(a).add(b);
  }
  for (const c of used) m.add(JOINT(), ...place(c));
  return m.build();
}

const pine = (k: Kit, x: number, z: number, s: number, c: string) => {
  k.add(cyl(0.02 * s, 0.028 * s, 0.1 * s, 5), '#83593f', { at: [x, 0, z] });
  k.add(cone(0.13 * s, 0.2 * s, 7), c, { at: [x, 0.07 * s, z] });
  k.add(cone(0.1 * s, 0.18 * s, 7), c, { at: [x, 0.18 * s, z] });
  k.add(cone(0.065 * s, 0.15 * s, 7), c, { at: [x, 0.29 * s, z] });
};
const SPOTS = [[-0.27, -0.25], [0.04, -0.3], [0.3, -0.18], [-0.12, 0.02], [0.2, 0.1], [-0.31, 0.22], [0.02, 0.31], [0.32, 0.33]];
const FOREST: Record<MapType, (() => THREE.BufferGeometry)[]> = {
  river: [0, 1].map((v) => kit((k) => SPOTS.forEach(([x, z], i) => tree(k, x * (v ? -1 : 1), z, 1.5 + ((i * 5 + v) % 4) * 0.2, ['#4f9f4e', '#5fae55', '#459046'][(i + v) % 3], 0)))),
  islands: [0, 1].map((v) => kit((k) => SPOTS.slice(0, 6).forEach(([x, z], i) => (i % 2 === v ? palm(k, x, z, 1.15 + (i % 3) * 0.15, 0) : tree(k, x, z, 1.4, ['#4fa35a', '#5fb35d'][i % 2], 0))))),
  highlands: [0, 1].map((v) => kit((k) => SPOTS.forEach(([x, z], i) => pine(k, x * (v ? -1 : 1), z, 1 + ((i * 3 + v) % 4) * 0.13, ['#2f7d58', '#3c8a5c', '#2a6f52'][(i + v) % 3])))),
  desert: [0, 1].map((v) => kit((k) => SPOTS.slice(0, 6).forEach(([x, z], i) => palm(k, x * (v ? -1 : 1), z, 1.05 + (i % 3) * 0.2, 0)))),
};

const peak = (snow: string, rock: string, dark: string, ore: boolean) => kit((k) => {
  k.add(cone(0.46, 0.74, 6), rock, { at: [-0.05, 0, -0.06], turn: [0, 0.3, 0] });
  k.add(cone(0.163, 0.263, 6), snow, { at: [-0.05, 0.482, -0.06], turn: [0, 0.3, 0] });
  k.add(cone(0.3, 0.42, 5), dark, { at: [0.24, 0, 0.18], turn: [0, 1, 0] });
  k.add(cone(0.26, 0.34, 5), dark, { at: [-0.3, 0, 0.22] });
  if (ore) for (const [x, y, z, r] of [[0.13, 0.2, 0.2, 0.075], [-0.02, 0.32, 0.17, 0.065], [0.27, 0.27, 0.27, 0.06], [-0.19, 0.17, 0.28, 0.07], [0.27, 0.15, 0.0, 0.065], [0.05, 0.08, 0.36, 0.06]]) k.add(ball(r, 0), '#ffb92e', { at: [x, y, z] });
});
const PEAKS: Record<MapType, [() => THREE.BufferGeometry, () => THREE.BufferGeometry]> = Object.fromEntries(
  (['river', 'islands', 'highlands', 'desert'] as const).map((m) => {
    const c: [string, string, string] = m === 'desert' ? ['#f0b27a', '#d98a58', '#c4774a'] : m === 'islands' ? ['#8fce6e', '#9b8f8b', '#857a78'] : ['#ffffff', '#9c9aa8', '#868493'];
    return [m, [peak(...c, false), peak(...c, true)]];
  }),
) as never;

const soil = kit((k) => {
  for (let r = 0; r < 5; r++) {
    k.add(box(0.86, 0.035, 0.09), '#8a5a35', { at: [0, 0, -0.34 + r * 0.17] });
    for (let i = 0; i < 6; i++) k.add(cone(0.03, 0.09, 4), (i + r) % 3 ? '#6fbf4e' : '#a6d95c', { at: [-0.35 + i * 0.14, 0.03, -0.34 + r * 0.17] });
  }
});
const ruin = kit((k) => {
  k.add(box(0.7, 0.05, 0.6), '#d8cbb0', { at: [0, 0, 0] });
  for (const [x, z, h] of [[-0.24, -0.2, 0.42], [0, -0.2, 0.24], [0.24, -0.2, 0.36], [-0.24, 0.16, 0.16]]) {
    k.add(cyl(0.05, 0.055, h, 8), '#f1e7d2', { at: [x, 0.05, z] });
    k.add(box(0.14, 0.035, 0.14), '#e3d6bb', { at: [x, 0.05 + h, z] });
  }
  k.add(cyl(0.05, 0.05, 0.3, 8), '#e9dcc3', { at: [0.05, 0.1, 0.16], turn: [0, 0.5, Math.PI / 2] });
  k.add(box(0.2, 0.13, 0.13), '#b9803f', { at: [0.2, 0.05, 0.12], turn: [0, -0.4, 0] });
  k.add(box(0.21, 0.03, 0.14), '#ffc93c', { at: [0.2, 0.13, 0.12], turn: [0, -0.4, 0] });
});
const WONDER: Record<MapType, () => THREE.BufferGeometry> = {
  // A giant blossom tree
  river: kit((k) => {
    k.add(cyl(0.07, 0.15, 0.6, 8), '#8f6248');
    for (const a of [0.4, 2.4, 4.4]) k.add(cyl(0.03, 0.05, 0.36, 6), '#8f6248', { at: [Math.cos(a) * 0.06, 0.4, Math.sin(a) * 0.06], turn: [Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8] });
    for (const [x, y, z, r, c] of [[0, 0.95, 0, 0.32, '#ff9fc6'], [0.27, 0.74, 0.1, 0.23, '#ffb7d3'], [-0.27, 0.76, 0.06, 0.24, '#f789b4'], [0.02, 0.74, 0.28, 0.21, '#ffc4dc'], [0.02, 0.78, -0.27, 0.24, '#f789b4']] as const) k.add(ball(r, 2), c, { at: [x, y, z] });
    for (const [x, z] of [[0.35, 0.3], [-0.3, 0.34], [0.38, -0.1], [-0.38, 0.02]]) k.add(ball(0.03, 0), '#ffb7d3', { at: [x, 0.01, z] });
  }),
  // A small volcano
  islands: kit((k) => {
    k.add(cyl(0.14, 0.48, 0.66, 9), '#7a5a55');
    k.add(cyl(0.15, 0.17, 0.05, 9), '#5d423f', { at: [0, 0.63, 0] });
    k.add(cyl(0.11, 0.11, 0.02, 9), '#ff7a2e', { at: [0, 0.665, 0] });
    for (const [a, l] of [[0.6, 0.4], [1.5, 0.28]]) k.add(box(0.05, l, 0.03), '#ff8f3c', { at: [Math.cos(a) * 0.3, 0.3, Math.sin(a) * 0.3], turn: [-0.48 * Math.sin(a), 0, 0.48 * Math.cos(a)] });
    for (const [x, z] of [[-0.38, 0.3], [0.38, 0.32], [-0.36, -0.3]]) tree(k, x, z, 1, '#4fa35a', 0);
  }),
  // Tall crystals
  highlands: kit((k) => {
    for (const [x, z, h, r, tx, tz, c] of [[0, -0.05, 0.95, 0.13, 0, 0, '#7fdcf0'], [0.2, 0.08, 0.62, 0.1, 0.1, -0.3, '#a3e9f5'], [-0.2, 0.06, 0.68, 0.1, 0.1, 0.3, '#5cc3e6'], [0.03, 0.22, 0.45, 0.085, 0.35, 0, '#c1f2f8'], [-0.1, -0.24, 0.5, 0.09, -0.3, 0.1, '#5cc3e6']] as const) {
      k.add(cyl(r, r * 0.8, h * 0.75, 6), c, { at: [x, 0, z], turn: [tx, 0, tz] });
      k.add(cone(r, h * 0.25, 6), '#e2fafd', { at: [x - Math.sin(tz) * h * 0.75, h * 0.75 * Math.cos(tz) * Math.cos(tx), z + Math.sin(tx) * h * 0.75], turn: [tx, 0, tz] });
    }
    for (const [x, z] of [[0.33, 0.3], [-0.34, 0.28], [0.34, -0.25]]) k.add(ball(0.09, 0), '#868493', { at: [x, 0.02, z] });
  }),
  // A sandstone arch
  desert: kit((k) => {
    k.add(cyl(0.1, 0.17, 0.62, 7), '#d98a58', { at: [-0.27, 0, 0.04] });
    k.add(cyl(0.12, 0.19, 0.56, 7), '#cf7c4b', { at: [0.27, 0, -0.04] });
    k.add(box(0.78, 0.2, 0.24, 0.07), '#e59b67', { at: [0, 0.55, 0], turn: [0, 0.12, 0.05] });
    k.add(box(0.5, 0.1, 0.2, 0.04), '#efae7c', { at: [-0.04, 0.73, 0], turn: [0, 0.12, 0.05] });
    for (const [x, z, r] of [[0.02, 0.28, 0.08], [0.16, 0.32, 0.05], [-0.36, 0.32, 0.06]]) k.add(ball(r, 0), '#cf7c4b', { at: [x, 0.02, z] });
  }),
};
const TUFT = kit((k) => {
  for (const [x, z] of [[-0.2, 0.1], [0.24, -0.16], [0.08, 0.3]]) for (const a of [-0.02, 0, 0.02]) k.add(cone(0.01, 0.06, 3), '#5fa646', { at: [x + a, 0, z + a * 0.5] });
  k.add(ball(0.02, 0), '#ffffff', { at: [-0.1, 0.02, -0.22] });
});
const CACTUS = kit((k) => {
  k.add(cyl(0.035, 0.04, 0.26, 7), '#4f9a5c', { at: [0.18, 0, -0.12] });
  k.add(cyl(0.022, 0.022, 0.12, 6), '#4f9a5c', { at: [0.25, 0.12, -0.12] });
  k.add(ball(0.05, 0), '#d9a869', { at: [-0.22, 0.01, 0.2] });
});

const FISH = once(() => {
  const k = new Kit(0);
  for (const [x, z, a] of [[-0.14, 0.04, 0.4], [0.16, -0.1, 0.9], [0.1, 0.2, 0.1]]) {
    k.add(ball(0.06), '#ff9a4a', { at: [x, 0.03, z], scale: [1.5, 0.75, 0.6], turn: [0, a, 0] });
    k.add(cone(0.05, 0.07, 4), '#ffb36b', { at: [x - Math.cos(a) * 0.15, 0.03, z + Math.sin(a) * 0.15], turn: [0, a, -Math.PI / 2], scale: [1, 1, 0.5] });
  }
  return k.build().body;
});

/** Clouds over land nobody has explored. */
const CLOUD = once(() => {
  const k = new Kit(0);
  for (const [x, y, z, r] of [[0, 0.3, 0, 0.44], [-0.34, 0.2, -0.3, 0.36], [0.34, 0.18, -0.32, 0.36], [-0.32, 0.17, 0.33, 0.37], [0.35, 0.2, 0.3, 0.36]]) k.add(ball(r, 2), '#ffffff', { at: [x, y, z], scale: [1, 0.72, 1] });
  k.add(box(1, 0.2, 1), '#e8f1f8', { at: [0, DEEP, 0] });
  return k.build().body;
});

const waterMaterial = (time: { value: number }) => new THREE.ShaderMaterial({
  uniforms: { time, tint: { value: new THREE.Color('#ffffff') } },
  vertexShader: 'varying vec3 at; void main() { vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `
    uniform float time; uniform vec3 tint; varying vec3 at;
    float wave(vec2 p, float t) { return sin(p.x * 3.1 + t) * sin(p.y * 2.7 - t * 0.8) + sin((p.x + p.y) * 4.3 - t * 1.3) * 0.5; }
    void main() {
      vec2 p = at.xz;
      float w = wave(p, time);
      vec3 c = mix(vec3(0.11, 0.50, 0.79), vec3(0.20, 0.64, 0.88), smoothstep(-1.2, 1.3, w));
      float glint = smoothstep(0.80, 0.92, sin(p.x * 5.0 + sin(p.y * 3.0 + time * 0.7) * 1.6) * sin(p.y * 6.0 - time * 0.5 + p.x));
      c = mix(c, vec3(0.80, 0.95, 1.0), glint * 0.55);
      gl_FragColor = vec4(c * tint, 1.0);
      #include <colorspace_fragment>
    }`,
});

export class Terrain {
  readonly group = new THREE.Group();
  private solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  private time = { value: 0 };
  readonly water = waterMaterial(this.time);
  private chunks = new Map<number, { key: string; mesh: THREE.Mesh; sea: THREE.Mesh }>();
  private border = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  private borderKey = '';
  private road = new THREE.Mesh(new THREE.BufferGeometry(), this.solid);
  private roadKey = '';
  private roadside = new Set<number>();
  private fish = new THREE.InstancedMesh(FISH(), this.solid, 64);
  private shoals: number[] = [];
  private clouds: THREE.InstancedMesh;
  private fog: { hidden: boolean; size: number; wait: number }[] = [];
  private fogMoving = true;
  private size = 0;
  /** Set when shadows need drawing again. */
  changed = true;

  constructor() {
    this.clouds = new THREE.InstancedMesh(CLOUD(), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#dfeefb', emissiveIntensity: 0.28 }), 18 * 18);
    this.clouds.frustumCulled = this.fish.frustumCulled = false;
    this.road.castShadow = this.road.receiveShadow = true;
    this.group.add(this.border, this.road, this.fish, this.clouds);
  }

  /** World position of the middle of a tile. */
  at(i: number, out = new THREE.Vector3()) {
    const n = this.size;
    return out.set((i % n) - (n - 1) / 2, 0, Math.floor(i / n) - (n - 1) / 2);
  }

  /** Brings the land up to date. Only the parts that changed are built again. */
  sync(s: State, hidden: (i: number) => boolean, instantly = false) {
    const { seen } = s;
    if (this.size !== s.size || instantly) {
      this.size = s.size;
      for (const c of this.chunks.values()) for (const m of [c.mesh, c.sea]) { m.removeFromParent(); m.geometry.dispose(); }
      this.chunks.clear();
      this.fog = s.tiles.map((_, i) => ({ hidden: seen[i] !== '1', size: seen[i] === '1' ? 0 : 1, wait: 0 }));
      this.borderKey = '';
      this.roadKey = '';
    }
    const roads = `${s.roads.join()}/${s.tiles.filter((t) => t.ground === 'water').length}`;
    if (roads !== this.roadKey) {
      this.roadKey = roads;
      this.road.geometry.dispose();
      this.road.geometry = roadShape(s, s.roads);
      this.roadside = new Set(s.roads.flatMap((p) => flanks(s.size, p) ?? []));
      this.changed = true;
    }
    for (let cy = 0; cy < s.size; cy += CHUNK) for (let cx = 0; cx < s.size; cx += CHUNK) this.chunk(s, seen, cx, cy, hidden);
    this.shoals = s.tiles.flatMap((t, i) => (t.feature === 'fish' && seen[i] === '1' ? [i] : []));
    this.fog.forEach((f, i) => (f.hidden = seen[i] !== '1'));
    this.fogMoving = true;
    this.borders(s, seen);
  }

  /** Clouds part from `i` outwards. */
  part(i: number, tiles: number[]) {
    for (const j of tiles) {
      const d = Math.hypot((i % this.size) - (j % this.size), Math.floor(i / this.size) - Math.floor(j / this.size));
      this.fog[j].wait = d * 0.07;
    }
  }

  private chunk(s: State, seen: string, cx: number, cy: number, hidden: (i: number) => boolean) {
    const n = s.size;
    let key = '';
    for (let y = cy - 1; y <= cy + CHUNK; y++) for (let x = cx - 1; x <= cx + CHUNK; x++) {
      if (x < 0 || y < 0 || x >= n || y >= n) continue;
      const t = s.tiles[y * n + x];
      key += seen[y * n + x] === '1' ? t.ground[0] + (t.feature?.[1] ?? '') + t.town + (yours(s, y * n + x) ? 'm' : '') + (this.roadside.has(y * n + x) ? 'r' : '') + (t.kind && !hidden(y * n + x) ? 'k' : '') : '?';
      key += ',';
    }
    const id = cy * 100 + cx;
    const old = this.chunks.get(id);
    if (old?.key === key) return;
    if (old) for (const m of [old.mesh, old.sea]) { m.removeFromParent(); m.geometry.dispose(); }
    const land = new Merger();
    const seaAt: number[] = [];
    for (let y = cy; y < Math.min(n, cy + CHUNK); y++) for (let x = cx; x < Math.min(n, cx + CHUNK); x++) if (seen[y * n + x] === '1') this.tile(s, x, y, land, seaAt, hidden(y * n + x));
    const mesh = new THREE.Mesh(land.build(), this.solid);
    mesh.castShadow = mesh.receiveShadow = true;
    const plane = new THREE.BufferGeometry();
    plane.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seaAt.flatMap((i) => {
      const { x, z } = this.at(i);
      const [a, b, c, d] = [x - 0.5, x + 0.5, z - 0.5, z + 0.5];
      return [a, SEA, c, a, SEA, d, b, SEA, d, a, SEA, c, b, SEA, d, b, SEA, c];
    })), 3));
    const sea = new THREE.Mesh(plane, this.water);
    this.group.add(mesh, sea);
    this.chunks.set(id, { key, mesh, sea });
    this.changed = true;
  }

  private tile(s: State, x: number, y: number, out: Merger, seaAt: number[], hidden: boolean) {
    const n = s.size;
    const i = y * n + x;
    const t = s.tiles[i];
    const { x: wx, z: wz } = this.at(i);
    const get = (a: number, b: number) => (a < 0 || b < 0 || a >= n || b >= n ? undefined : s.tiles[b * n + a]);
    if (t.ground === 'water') {
      seaAt.push(i);
      out.add(block(0, 1, SEA - 0.012, 0), wx, wz, { paint: () => DEEP_WATER });
      return;
    }
    const [l, r, u, d] = [get(x - 1, y), get(x + 1, y), get(x, y - 1), get(x, y + 1)].map(isWater);
    const mask = (l && u ? 1 : 0) | (r && u ? 2 : 0) | (r && d ? 4 : 0) | (l && d ? 8 : 0);
    const shade = (x + y) % 2;
    const built = !!t.kind && !hidden && t.kind !== 'mine';
    let top = t.ground === 'sand' ? SAND[shade] : rgb(GRASS[s.map][shade]);
    if (t.ground === 'mountain') top = mix(ROCK, yours(s, i) ? top : rgb(GRASS[s.map][shade]), s.map === 'desert' ? 0 : 0.35);
    if (s.map === 'desert' && t.ground === 'mountain') top = SAND[shade];
    if (t.feature === 'soil' && !built) top = SOIL[shade];
    if (built) top = STREET;
    if (yours(s, i)) top = mix(top, rgb(MAYOR[s.mayor].color), built ? 0.12 : 0.42);
    const side = t.ground === 'sand' ? EARTH_SAND : EARTH;
    out.add(block(mask, 1, 0, 0.32), wx, wz, { paint: (ny) => (ny > 0.5 ? top : side) });
    if (l || r || u || d) {
      // Beaches stop at the edge of the map
      const edge = n / 2 - 0.004;
      out.add(block(mask, 1.13, SEA + 0.03, 0.36), wx, wz, { edge, paint: () => BEACH });
      out.add(block(mask, 1.27, SEA + 0.004, 0.42), wx, wz, { edge: edge - 0.002, paint: () => FOAM });
      seaAt.push(i);
    }
    if (built || t.kind) return;
    // Woods and mountains step back a little from a road, so that it stays in view
    const room = this.roadside.has(i) ? 0.84 : 1;
    const turn = ((x * 7 + y * 13) % 4) * (Math.PI / 2);
    if (t.feature === 'forest') out.add(FOREST[s.map][(x + y * 3) % 2](), wx, wz, { scale: room });
    else if (t.feature === 'soil') out.add(soil(), wx, wz);
    else if (t.feature === 'ruin') out.add(ruin(), wx, wz);
    else if (t.feature === 'wonder') out.add(WONDER[s.map](), wx, wz);
    else if (t.ground === 'mountain') out.add(PEAKS[s.map][t.feature === 'ore' ? 1 : 0](), wx, wz, { scale: (0.96 + ((x * 3 + y) % 3) * 0.05) * room });
    else if (t.ground === 'grass' && (x * 5 + y * 3) % 3 === 0) out.add(TUFT(), wx, wz, { turn });
    else if (t.ground === 'sand' && (x * 5 + y * 3) % 5 === 0) out.add(CACTUS(), wx, wz, { turn });
  }

  /** A white line around the land of villages that nobody opened yet. Your own land is tinted instead, as roads run along its edges. */
  private borders(s: State, seen: string) {
    const key = s.tiles.map((t, i) => (seen[i] === '1' ? `${t.town}${yours(s, i) ? 'm' : ''}` : '-') + (t.ground === 'water' ? 'w' : '')).join('');
    if (key === this.borderKey) return;
    this.borderKey = key;
    const n = s.size;
    const m = new Merger();
    const IN = 0.05;
    const W = 0.055;
    const mine = (x: number, y: number, o: number) => x >= 0 && y >= 0 && x < n && y < n && s.tiles[y * n + x].town === o;
    const strip = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).toNonIndexed();
    s.tiles.forEach((t, i) => {
      if (t.town < 0 || seen[i] !== '1' || yours(s, i)) return;
      const x = i % n;
      const y = Math.floor(i / n);
      const c = FREE;
      const { x: wx, z: wz } = this.at(i);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (mine(x + dx, y + dy, t.town)) continue;
        // How far the line runs each way: short at outer corners, long at inner ones
        const end = (side: number) => {
          const [ax, ay] = dx ? [0, side] : [side, 0];
          if (!mine(x + ax, y + ay, t.town)) return 0.5 - IN + W / 2;
          return mine(x + ax + dx, y + ay + dy, t.town) ? 0.5 + IN + W / 2 : 0.5;
        };
        const a = end(-1);
        const b = end(1);
        const g = strip.clone();
        if (dx) g.scale(W, 1, a + b).translate(dx * (0.5 - IN), 0, (b - a) / 2);
        else g.scale(a + b, 1, W).translate((b - a) / 2, 0, dy * (0.5 - IN));
        m.add(g, wx, wz, { y: groundHeight(t) + 0.02, paint: () => c });
      }
    });
    this.border.geometry.dispose();
    this.border.geometry = m.build();
  }

  /** Returns true while something other than the water is moving. */
  update(dt: number, time: number, calm: boolean) {
    if (!calm) this.time.value = time;
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    this.fish.count = Math.min(64, this.shoals.length);
    this.shoals.slice(0, 64).forEach((i, k) => {
      this.at(i, p);
      p.y = SEA - 0.035 + (calm ? 0.02 : Math.sin(time * 1.6 + i) * 0.03);
      q.setFromAxisAngle(up, calm ? i : i + time * 0.35);
      this.fish.setMatrixAt(k, m.compose(p, q, new THREE.Vector3(1.25, 1.25, 1.25)));
    });
    this.fish.instanceMatrix.needsUpdate = true;
    if (!this.fogMoving) return false;
    this.fogMoving = false;
    let k = 0;
    this.fog.forEach((f, i) => {
      if (!f.hidden && f.size > 0) {
        this.fogMoving = true;
        if (f.wait > 0) f.wait -= dt;
        else f.size = Math.max(0, f.size - dt * 2.6);
      }
      if (f.size <= 0) return;
      this.at(i, p);
      p.y = (1 - f.size) * 0.7;
      const e = f.size * f.size * (3 - 2 * f.size);
      q.setFromAxisAngle(up, ((i * 7) % 4) * (Math.PI / 2));
      const size = e * (1 + ((i * 13) % 5) * 0.02);
      this.clouds.setMatrixAt(k++, m.compose(p, q, new THREE.Vector3(size, size * (0.9 + ((i * 11) % 5) * 0.07), size)));
    });
    this.clouds.count = k;
    this.clouds.instanceMatrix.needsUpdate = true;
    return this.fogMoving;
  }
}
