import * as THREE from 'three';
import type { Kind } from '../game/content';
import { ends, earns, piece, type State } from '../game/rules';
import { Kit, ball, box } from './kit';
import { lookOf, model, type Model } from './models';
import { ROAD_TOP, SEA, Terrain, groundHeight, roadShape } from './terrain';

const YAW = Math.PI / 4;
const PITCH = THREE.MathUtils.degToRad(39);
const VIEW = new THREE.Vector3(Math.sin(YAW) * Math.cos(PITCH), Math.sin(PITCH), Math.cos(YAW) * Math.cos(PITCH));

export type Mark = 'open' | 'good' | 'bad' | 'mixed' | 'claim' | 'chosen' | 'reach';
const MARKS: Record<Mark, [string, number]> = {
  open: ['#ffffff', 0.34], good: ['#3ddc7a', 0.62], bad: ['#ff5a4d', 0.62], mixed: ['#ffc53d', 0.62], claim: ['#ffffff', 0.5], chosen: ['#ffffff', 0.85], reach: ['#ffffff', 0.28],
};

/** A building on the map. It drops, squashes and settles like a toy. */
interface Block {
  at: number;
  look: string;
  model: Model;
  y: number;
  vy: number;
  squash: number;
  vSquash: number;
  scale: number;
  size: number;
  wait: number;
  spin: number;
  puff: number;
  home: THREE.Vector3;
  still: boolean;
}

interface Crowd {
  body: THREE.InstancedMesh;
  glow: THREE.InstancedMesh | null;
  spin: THREE.InstancedMesh | null;
}

/** A scout on the map, and the tiles it still walks over on screen. */
interface Walker { mesh: THREE.Mesh; at: number; path: number[]; t: number }

interface Puff { p: THREE.Vector3; v: THREE.Vector3; age: number; life: number; size: number; color: THREE.Color }
interface Car { from: number; to: number; t: number; color: THREE.Color }

/** Seconds a scout takes for one tile. */
const STRIDE = 0.22;

/** Sun and sky through the game, from a clear morning to a golden evening. */
const SKY = [
  { at: 0, sun: '#fff4df', power: 2.7, sky: '#dcefff', ground: '#cdbb9a', fill: 1.55, water: '#ffffff', glass: '#7fb0cc', lit: 0 },
  { at: 0.7, sun: '#ffefcf', power: 2.75, sky: '#dcefff', ground: '#d6bf98', fill: 1.5, water: '#ffffff', glass: '#8fb8cc', lit: 0 },
  { at: 1, sun: '#ffc48a', power: 2.6, sky: '#d5d3f2', ground: '#d8a688', fill: 1.35, water: '#e6d3dc', glass: '#ffe08f', lit: 1 },
];

export class Stage {
  readonly terrain = new Terrain();
  onFrame?: (dt: number) => void;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 120);
  private solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  private glass = new THREE.MeshBasicMaterial({ color: '#8fb8cc' });
  private sun = new THREE.DirectionalLight('#fff4df', 2.7);
  private fill = new THREE.HemisphereLight('#dcefff', '#cdbb9a', 1.5);
  private blocks = new Map<number, Block>();
  private leaving: Block[] = [];
  private crowds = new Map<string, Crowd>();
  private crowdsDirty = true;
  private ghost: { group: THREE.Group; at: number; pop: number } | null = null;
  private marks: THREE.InstancedMesh;
  private marked = new Map<number, Mark>();
  private marksDirty = true;
  private puffs: Puff[] = [];
  private smoke = new THREE.InstancedMesh(ball(1, 1), new THREE.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0.12 }), 160);
  private cars: Car[] = [];
  private carMesh: THREE.InstancedMesh;
  private roads: number[][] = [];
  private paved = new Set<number>();
  private plan = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.8, emissive: '#ffffff', emissiveIntensity: 0.28 }));
  private planKey = '';
  private walkers: Walker[] = [];
  private state: State | null = null;
  private time = 0;
  private last = 0;
  private skip = false;
  private lively = 0;
  private day = 0;
  private dayGoal = 0;
  private width = 1;
  private height = 1;
  private insets = { top: 0, bottom: 0 };
  /** Pixels per world unit, and the point on the ground in the middle of the free screen. */
  zoom = 60;
  readonly focus = new THREE.Vector3();
  private aim: { x: number; z: number; zoom: number } | null = null;
  private glide = { x: 0, z: 0 };
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0, 0);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.02;
    this.sun.shadow.bias = -0.0006;
    this.sun.position.set(4, 16, 11);
    const tile = new Kit(0).add(box(0.9, 0.012, 0.9), '#ffffff').build().body;
    this.marks = new THREE.InstancedMesh(tile, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 700);
    // Each mark carries its own see-through strength in the color's brightness, so use two passes of color only
    this.marks.renderOrder = 2;
    const car = new Kit(0).add(box(0.1, 0.03, 0.05), '#ffffff', { at: [0, 0.01, 0] }).add(box(0.055, 0.025, 0.044), '#dfeaf2', { at: [-0.005, 0.04, 0] }).build().body;
    this.carMesh = new THREE.InstancedMesh(car, this.solid, 40);
    for (const m of [this.marks, this.smoke, this.carMesh]) { m.frustumCulled = false; m.count = 0; }
    this.scene.add(this.sun, this.sun.target, this.fill, this.terrain.group, this.marks, this.smoke, this.carMesh, this.plan);
    this.plan.visible = false;
    this.light(0);
  }

  start() {
    const frame = (now: number) => {
      requestAnimationFrame(frame);
      // When nothing but the water moves, half the frames are enough
      this.skip = !this.skip;
      if (this.lively <= 0 && this.skip) return;
      const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016);
      this.last = now;
      if (!this.state) return;
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(frame);
  }

  /** For checking how much there is to draw. */
  get load3d() {
    return this.renderer.info.render;
  }

  get lost() {
    return this.renderer.getContext().isContextLost();
  }

  /** Keep drawing at full speed for a moment. */
  wake(seconds = 0.6) {
    this.lively = Math.max(this.lively, seconds);
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2.5));
    this.renderer.setSize(width, height, false);
    this.frame();
  }

  setInsets(top: number, bottom: number) {
    this.insets = { top, bottom };
    this.frame();
  }

  // --- Camera ---------------------------------------------------------------

  private get minZoom() {
    const n = this.state?.size ?? 12;
    return Math.min(this.width / (n * 1.414 + 0.8), (this.height - this.insets.top - this.insets.bottom) / (n * 1.414 * Math.sin(PITCH) + 1.5));
  }

  private frame() {
    const half = this.state ? this.state.size / 2 : 8;
    this.zoom = THREE.MathUtils.clamp(this.zoom, this.minZoom, 130);
    // Zoomed right out, the map stays in the middle
    const slack = THREE.MathUtils.clamp((this.zoom / this.minZoom - 1) * 1.6, 0, 1);
    this.focus.x = THREE.MathUtils.clamp(this.focus.x, -half * slack, half * slack);
    this.focus.z = THREE.MathUtils.clamp(this.focus.z, -half * slack, half * slack);
    const c = this.camera;
    c.position.copy(this.focus).addScaledVector(VIEW, 50);
    c.lookAt(this.focus);
    const cx = this.width / 2;
    const cy = (this.insets.top + this.height - this.insets.bottom) / 2;
    c.left = -cx / this.zoom;
    c.right = (this.width - cx) / this.zoom;
    c.top = cy / this.zoom;
    c.bottom = -(this.height - cy) / this.zoom;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  /** How far the ground moves for a drag across the screen. */
  private ground(dx: number, dy: number) {
    const a = dx / this.zoom;
    const b = dy / this.zoom / Math.sin(PITCH);
    return { x: a * Math.cos(YAW) + b * Math.sin(YAW), z: -a * Math.sin(YAW) + b * Math.cos(YAW) };
  }

  drag(dx: number, dy: number) {
    const g = this.ground(dx, dy);
    this.focus.x -= g.x;
    this.focus.z -= g.z;
    this.aim = null;
    this.glide = { x: 0, z: 0 };
    this.wake();
    this.frame();
  }

  /** Let go of a drag at this speed, in pixels per second. */
  fling(vx: number, vy: number) {
    const g = this.ground(vx, vy);
    this.glide = { x: -g.x, z: -g.z };
  }

  /** Zoom by a factor, keeping the point under the fingers where it is. */
  pinch(factor: number, x: number, y: number) {
    const before = this.groundAt(x, y);
    this.zoom *= factor;
    this.aim = null;
    this.frame();
    const after = this.groundAt(x, y);
    this.focus.x += before.x - after.x;
    this.focus.z += before.z - after.z;
    this.wake();
    this.frame();
  }

  /** Glides to a tile. */
  look(i: number, zoom = this.zoom, instantly = false) {
    const p = this.terrain.at(i);
    if (instantly || this.calm.matches) {
      this.focus.set(p.x, 0, p.z);
      this.zoom = zoom;
      this.aim = null;
      this.frame();
    } else this.aim = { x: p.x, z: p.z, zoom };
    this.wake(1);
  }

  /** Moves just enough to bring a tile clear of the edges and panels. */
  ensure(i: number, cover = { top: 0, bottom: 0 }) {
    const p = this.project(i, 0.4);
    const side = 46;
    const dx = Math.max(0, side - p.x) + Math.min(0, this.width - side - p.x);
    const dy = Math.max(0, this.insets.top + cover.top + 60 - p.y) + Math.min(0, this.height - this.insets.bottom - cover.bottom - 40 - p.y);
    if (!dx && !dy) return;
    const g = this.ground(dx, dy);
    this.aim = { x: this.focus.x - g.x, z: this.focus.z - g.z, zoom: this.zoom };
    this.wake(1);
  }

  private groundAt(x: number, y: number) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2), this.camera);
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()) ?? new THREE.Vector3();
  }

  pick(x: number, y: number): number | null {
    const n = this.state!.size;
    // The floating building covers the tile behind it. People tap what they see.
    if (this.ghost) {
      const p = this.project(this.ghost.at, 0.45);
      if (((x - p.x) / (this.zoom * 0.36)) ** 2 + ((y - p.y) / (this.zoom * 0.4)) ** 2 < 1) return this.ghost.at;
    }
    const g = this.groundAt(x, y);
    const cx = Math.floor(g.x + n / 2);
    const cy = Math.floor(g.z + n / 2);
    return cx >= 0 && cy >= 0 && cx < n && cy < n ? cy * n + cx : null;
  }

  /** Screen position, in CSS pixels, of a point above a tile. */
  project(i: number, height = 0) {
    const p = this.terrain.at(i);
    p.y = height;
    p.project(this.camera);
    return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height };
  }

  /** Screen position of a tile corner. */
  projectCorner(c: number, height = 0) {
    const n = this.state!.size;
    const p = new THREE.Vector3((c % (n + 1)) - n / 2, height, Math.floor(c / (n + 1)) - n / 2).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height };
  }

  /** Screen position two tiles away from this one: 0 is up, 1 right, 2 down and 3 left on the map grid. */
  beside(i: number, side: number) {
    const p = this.terrain.at(i);
    p.x += side === 1 ? 2 : side === 3 ? -2 : 0;
    p.z += side === 0 ? -2 : side === 2 ? 2 : 0;
    p.project(this.camera);
    return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height };
  }

  /** The nearest of these corners to a point on the screen, if one is close enough to mean it. */
  pickCorner(x: number, y: number, from: Iterable<number>): number | null {
    let best: number | null = null;
    let least = Math.max(26, this.zoom * 0.5);
    for (const c of from) {
      const p = this.projectCorner(c);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < least) { least = d; best = c; }
    }
    return best;
  }

  heightAt(i: number) {
    return this.blocks.get(i)?.model.height ?? (this.state?.tiles[i].ground === 'mountain' ? 0.7 : 0.25);
  }

  // --- The city ----------------------------------------------------------------

  private lookAt(s: State, i: number) {
    const t = s.tiles[i];
    const town = s.towns[t.town];
    return lookOf(t.kind!, { level: t.kind === 'hall' ? town.level : t.level, town: !t.town ? 'capital' : town?.joined ? 'mine' : 'free', variant: (i * 7 + Math.floor(i / s.size) * 3) % 12, mayor: s.mayor, earns: t.kind === 'shop' ? earns(s, i) : 0 });
  }

  /** Shows a new or loaded game. */
  load(s: State) {
    this.state = s;
    this.blocks.clear();
    this.leaving = [];
    this.puffs = [];
    this.cars = [];
    this.hideGhost();
    this.planRoad([]);
    for (const w of this.walkers) w.mesh.removeFromParent();
    this.walkers = [];
    this.mark(new Map());
    const r = (s.size / 2) * 1.5;
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 60 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.terrain.sync(s, () => false, true);
    this.sync(s, 'settled');
  }

  /**
   * Makes the buildings match the state. New ones drop in, homes that changed
   * hop into their new shape. `waits` delays each tile, for a rolling effect.
   */
  sync(s: State, how: 'settled' | 'lively' = 'lively', waits?: Map<number, number>) {
    this.state = s;
    const { seen } = s;
    s.tiles.forEach((t, i) => {
      const old = this.blocks.get(i);
      const look = t.kind && seen[i] === '1' ? this.lookAt(s, i) : null;
      if (old?.look === look || (!old && !look)) return;
      if (old && !look) {
        old.size = 0;
        old.still = false;
        this.leaving.push(old);
        this.blocks.delete(i);
        this.burst(i, 8, '#d8cbb8');
        return;
      }
      const home = this.terrain.at(i);
      const settled = how === 'settled';
      if (old) {
        // Changed shape: swap at the top of a hop
        old.wait = waits?.get(i) ?? 0;
        const swap = () => {
          old.look = look!;
          old.model = model(look!);
          old.vy = 2.3;
          old.vSquash -= 4;
          old.still = false;
          this.crowdsDirty = true;
          this.burst(i, 7, '#ffffff');
        };
        if (old.wait > 0) this.later(old.wait, swap);
        else swap();
        return;
      }
      this.blocks.set(i, {
        at: i, look: look!, model: model(look!), home, y: settled ? 0 : 1.6, vy: 0, squash: 0, vSquash: 0, scale: settled ? 1 : 0.4, size: 1,
        wait: settled ? 0 : waits?.get(i) ?? 0, spin: i, puff: (i % 7) * 0.4, still: settled,
      });
    });
    this.crowdsDirty = true;
    this.terrain.sync(s, (i) => !this.blocks.has(i));
    this.findRoads(s);
    s.scouts.forEach((u, n) => {
      if (this.walkers[n]) return;
      const mesh = new THREE.Mesh(model(`scout-${s.mayor}`).body, this.solid);
      mesh.castShadow = true;
      mesh.scale.setScalar(1.45);
      this.scene.add(mesh);
      this.walkers[n] = { mesh, at: u.at, path: [], t: 0 };
      this.stand(this.walkers[n]);
    });
    this.wake(1.4);
  }

  // --- Scouts and planned roads -------------------------------------------------------

  /** Scouts stand at the front of their tile, so that no building hides them. */
  private spot(i: number) {
    const p = this.terrain.at(i);
    const t = this.state!.tiles[i];
    const off = t.ground === 'water' ? 0.1 : t.kind || t.feature || t.ground === 'mountain' ? 0.3 : 0.12;
    return p.set(p.x + off, t.ground === 'water' ? SEA + 0.03 : t.kind ? 0.05 : 0, p.z + off);
  }

  private stand(w: Walker) {
    const s = this.state!;
    w.mesh.position.copy(this.spot(w.at));
    w.mesh.geometry = model(`${s.tiles[w.at].ground === 'water' ? 'boat' : 'scout'}-${s.mayor}`).body;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Lets a scout walk over these tiles. The first one is where it stands. Returns how long that takes. */
  walk(n: number, path: number[]) {
    const w = this.walkers[n];
    if (!w || path.length < 2) return 0;
    if (this.calm.matches) { w.at = path.at(-1)!; this.stand(w); return 0; }
    w.path.push(...path.slice(1));
    this.wake(path.length * 0.3);
    return w.path.length * STRIDE;
  }

  private stroll(dt: number) {
    for (const w of this.walkers) {
      if (!w.path.length) continue;
      w.t += dt / STRIDE;
      if (w.t >= 1) {
        w.at = w.path.shift()!;
        w.t = w.path.length ? w.t - 1 : 0;
        this.stand(w);
        if (!w.path.length) continue;
      }
      const a = this.spot(w.at);
      const b = this.spot(w.path[0]);
      w.mesh.position.lerpVectors(a, b, w.t);
      w.mesh.position.y += Math.sin(w.t * Math.PI) * 0.14;
      this.renderer.shadowMap.needsUpdate = true;
      this.wake(0.2);
    }
  }

  /** Screen position above a scout's head. */
  scoutAt(n: number) {
    const w = this.walkers[n];
    if (!w) return null;
    const p = w.mesh.position.clone();
    p.y += 0.8;
    p.project(this.camera);
    return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height };
  }

  /** Shows where a road would go. */
  planRoad(pieces: number[]) {
    const key = pieces.join();
    if (key === this.planKey) return;
    this.planKey = key;
    this.plan.visible = pieces.length > 0;
    this.plan.geometry.dispose();
    this.plan.geometry = pieces.length ? roadShape(this.state!, pieces) : new THREE.BufferGeometry();
    this.wake(0.4);
  }

  /** Dust along a road that was just built. */
  dust(pieces: number[]) {
    if (this.calm.matches) return;
    const { size } = this.state!;
    for (const p of pieces) {
      const [a, b] = ends(size, p);
      for (const t of [0.1, 0.5, 0.9]) for (const side of [-1, 1]) {
        const x = (a % (size + 1)) + ((b % (size + 1)) - (a % (size + 1))) * t - size / 2;
        const z = Math.floor(a / (size + 1)) + (Math.floor(b / (size + 1)) - Math.floor(a / (size + 1))) * t - size / 2;
        const v = p & 1 ? new THREE.Vector3(side * 0.8, 0.5, 0) : new THREE.Vector3(0, 0.5, side * 0.8);
        this.puffs.push({ p: new THREE.Vector3(x, 0.08, z), v, age: 0, life: 0.5, size: 0.075, color: new THREE.Color('#efe3cf') });
      }
    }
    this.wake(0.8);
  }

  private timers: { at: number; run: () => void }[] = [];
  later(seconds: number, run: () => void) {
    this.timers.push({ at: this.time + seconds, run });
    this.wake(seconds + 0.6);
  }

  hop(i: number, speed = 1.8) {
    const b = this.blocks.get(i);
    if (!b) return;
    b.vy = Math.max(b.vy, speed);
    b.vSquash -= speed * 1.2;
    b.still = false;
    this.wake(1);
  }

  showGhost(kind: Kind, i: number) {
    if (this.ghost?.at === i && this.ghost.group.name === kind) return;
    this.hideGhost();
    const s = this.state!;
    const m = model(lookOf(kind, { level: 1, variant: (i * 7 + Math.floor(i / s.size) * 3) % 12 }));
    const group = new THREE.Group();
    group.name = kind;
    const body = new THREE.Mesh(m.body, this.solid);
    group.add(body);
    if (m.windows) group.add(new THREE.Mesh(m.windows, this.glass));
    this.terrain.at(i, group.position);
    this.scene.add(group);
    this.ghost = { group, at: i, pop: 0 };
    this.wake(1);
  }

  hideGhost() {
    this.ghost?.group.removeFromParent();
    this.ghost = null;
    this.wake(0.3);
  }

  mark(marks: Map<number, Mark>) {
    this.marked = marks;
    this.marksDirty = true;
    this.wake(0.3);
  }

  setTime(turn: number, turns: number, instantly = false) {
    this.dayGoal = Math.min(1, (turn - 1) / (turns - 1));
    if (instantly) this.light((this.day = this.dayGoal));
  }

  private light(t: number) {
    const n = SKY.findIndex((k) => k.at >= t);
    const b = SKY[Math.max(1, n)];
    const a = SKY[Math.max(1, n) - 1];
    const k = (t - a.at) / (b.at - a.at);
    const c = (x: string, y: string) => new THREE.Color(x).lerp(new THREE.Color(y), k);
    this.sun.color = c(a.sun, b.sun);
    this.sun.intensity = a.power + (b.power - a.power) * k;
    this.fill.color = c(a.sky, b.sky);
    this.fill.groundColor = c(a.ground, b.ground);
    this.fill.intensity = a.fill + (b.fill - a.fill) * k;
    this.glass.color = c(a.glass, b.glass);
    this.terrain.water.uniforms.tint.value = c(a.water, b.water);
    this.sun.position.set(4 + t * 6, 16 - t * 5, 11 - t * 1);
    this.renderer.shadowMap.needsUpdate = true;
    document.documentElement.style.setProperty('--dusk', String(Math.max(0, (t - 0.72) / 0.28)));
  }

  // --- Small effects ---------------------------------------------------------------

  private burst(i: number, count: number, color: string) {
    if (this.calm.matches) return;
    const home = this.terrain.at(i);
    for (let n = 0; n < count; n++) {
      const a = (n / count) * 6.3 + Math.random();
      this.puffs.push({ p: home.clone().add(new THREE.Vector3(Math.cos(a) * 0.35, 0.06, Math.sin(a) * 0.35)), v: new THREE.Vector3(Math.cos(a) * 1.1, 0.5 + Math.random() * 0.5, Math.sin(a) * 1.1), age: 0, life: 0.45 + Math.random() * 0.2, size: 0.085, color: new THREE.Color(color) });
    }
    this.wake(0.8);
  }

  confetti(i: number, colors: string[], count = 40) {
    if (this.calm.matches) return;
    const home = this.terrain.at(i);
    for (let n = 0; n < count; n++) this.puffs.push({ p: home.clone().add(new THREE.Vector3(0, 1.2, 0)), v: new THREE.Vector3((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4), age: 0, life: 1.1 + Math.random() * 0.8, size: 0.045, color: new THREE.Color(colors[n % colors.length]) });
    this.wake(2);
  }

  /** Cars use your roads, and the little streets between built tiles. Nodes are tile corners. */
  private findRoads(s: State) {
    const n = s.size;
    const w = n + 1;
    this.roads = Array.from({ length: w * w }, () => []);
    const built = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= n || y >= n) return false;
      const t = s.tiles[y * n + x];
      return !!t.kind && t.ground !== 'water' && t.ground !== 'mountain' && this.blocks.has(y * n + x);
    };
    const join = (a: number, b: number) => { this.roads[a].push(b); this.roads[b].push(a); };
    for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) {
      if (x < n && built(x, y - 1) && built(x, y)) join(y * w + x, y * w + x + 1);
      if (y < n && built(x - 1, y) && built(x, y)) join(y * w + x, (y + 1) * w + x);
    }
    this.paved = new Set(s.roads);
    for (const p of s.roads) { const [a, b] = ends(n, p); if (!this.roads[a].includes(b)) join(a, b); }
    const used = this.roads.flatMap((r, i) => (r.length ? [i] : []));
    this.cars = this.cars.filter((c) => this.roads[c.from].includes(c.to));
    const want = Math.min(40, Math.floor(used.length / 2.2));
    const colors = ['#e5573f', '#ffffff', '#f5b72e', '#3f86d6', '#40464d'];
    while (this.cars.length < want) {
      const from = used[Math.floor(Math.random() * used.length)];
      this.cars.push({ from, to: this.roads[from][Math.floor(Math.random() * this.roads[from].length)], t: Math.random(), color: new THREE.Color(colors[this.cars.length % 5]) });
    }
  }

  private drive(dt: number) {
    const s = this.state!;
    const w = s.size + 1;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    this.carMesh.count = this.cars.length;
    this.cars.forEach((c, k) => {
      if (!this.calm.matches) c.t += dt * 0.42;
      if (c.t >= 1) {
        const ways = this.roads[c.to].filter((x) => x !== c.from);
        const next = ways.length ? ways[Math.floor(Math.random() * ways.length)] : c.from;
        c.from = c.to;
        c.to = next;
        c.t = 0;
      }
      const [ax, ay, bx, by] = [c.from % w, Math.floor(c.from / w), c.to % w, Math.floor(c.to / w)];
      const dx = bx - ax;
      const dy = by - ay;
      const p = new THREE.Vector3(ax + dx * c.t - s.size / 2 - dy * 0.034, this.paved.has(piece(c.from, c.to)) ? ROAD_TOP : 0.004, ay + dy * c.t - s.size / 2 + dx * 0.034);
      q.setFromAxisAngle(up, Math.atan2(-dy, dx));
      this.carMesh.setMatrixAt(k, m.compose(p, q, one));
      this.carMesh.setColorAt(k, c.color);
    });
    this.carMesh.instanceMatrix.needsUpdate = true;
    if (this.carMesh.instanceColor) this.carMesh.instanceColor.needsUpdate = true;
  }

  // --- Every frame --------------------------------------------------------------------

  private update(dt: number) {
    this.time += dt;
    this.lively -= dt;
    const due = this.timers.filter((t) => t.at <= this.time);
    if (due.length) {
      this.timers = this.timers.filter((t) => t.at > this.time);
      due.forEach((t) => t.run());
    }
    this.move(dt);
    if (Math.abs(this.day - this.dayGoal) > 0.001) {
      this.day += (this.dayGoal - this.day) * Math.min(1, dt * 1.5);
      this.light(this.day);
    }
    if (this.terrain.update(dt, this.time, this.calm.matches)) this.wake(0.2);
    if (this.terrain.changed) {
      this.terrain.changed = false;
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.animate(dt);
    this.drive(dt);
    this.stroll(dt);
    this.drawPuffs(dt);
    this.drawMarks();
    if (this.ghost) {
      const g = this.ghost;
      g.pop = Math.min(1, g.pop + dt * 6);
      const e = 1 + Math.sin(g.pop * Math.PI) * 0.18;
      g.group.scale.setScalar((0.5 + 0.5 * g.pop) * e);
      g.group.position.y = 0.16 + Math.sin(this.time * 3.6) * 0.035;
      this.wake(0.1);
    }
    this.onFrame?.(dt);
  }

  private move(dt: number) {
    if (this.aim) {
      const k = 1 - Math.exp(-dt * 7);
      this.focus.x += (this.aim.x - this.focus.x) * k;
      this.focus.z += (this.aim.z - this.focus.z) * k;
      this.zoom += (this.aim.zoom - this.zoom) * k;
      if (Math.abs(this.aim.x - this.focus.x) + Math.abs(this.aim.z - this.focus.z) < 0.01) this.aim = null;
      this.wake(0.1);
      this.frame();
    } else if (Math.abs(this.glide.x) + Math.abs(this.glide.z) > 0.05) {
      this.focus.x += this.glide.x * dt;
      this.focus.z += this.glide.z * dt;
      const k = Math.exp(-dt * 4.5);
      this.glide.x *= k;
      this.glide.z *= k;
      this.wake(0.1);
      this.frame();
    }
  }

  private crowd(look: string, m: Model): Crowd {
    let c = this.crowds.get(look);
    if (c) return c;
    const make = (g: THREE.BufferGeometry, mat: THREE.Material, shadow: boolean) => {
      const mesh = new THREE.InstancedMesh(g, mat, 256);
      mesh.castShadow = mesh.receiveShadow = shadow;
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.scene.add(mesh);
      return mesh;
    };
    c = { body: make(m.body, this.solid, true), glow: m.windows && make(m.windows, this.glass, false), spin: m.spin ? make(m.spin.geometry, this.solid, true) : null };
    this.crowds.set(look, c);
    return c;
  }

  private animate(dt: number) {
    let moving = false;
    const step = (b: Block) => {
      if (b.still) return;
      moving = true;
      if (b.wait > 0) {
        b.wait -= dt;
        return;
      }
      // Two short steps keep the springs steady when frames are slow
      for (let n = 0; n < 2; n++) {
        const h = dt / 2;
        if (b.y > 0 || b.vy > 0) {
          b.vy -= 22 * h;
          b.y += b.vy * h;
          if (b.y <= 0) {
            const speed = -b.vy;
            b.y = b.vy = 0;
            b.vSquash += speed * 2;
            if (speed > 4) this.burst(b.at, 9, '#efe3cf');
          }
        }
        b.vSquash += (-340 * b.squash - 13 * b.vSquash) * h;
        b.squash = THREE.MathUtils.clamp(b.squash + b.vSquash * h, -0.35, 0.42);
        b.scale += (b.size - b.scale) * (1 - Math.exp(-h * 14));
      }
      if (b.y === 0 && b.vy === 0 && Math.abs(b.squash) + Math.abs(b.vSquash) < 0.01 && Math.abs(b.size - b.scale) < 0.01) {
        b.squash = b.vSquash = 0;
        b.scale = b.size;
        b.still = true;
      }
    };
    for (const b of this.blocks.values()) {
      step(b);
      if (b.model.smoke && b.still && !this.calm.matches && (b.puff -= dt) < 0) {
        const [x, y, z] = b.model.smoke[Math.floor(Math.random() * b.model.smoke.length)];
        const heavy = b.look === 'factory';
        b.puff = heavy ? 0.7 : 1.6 + Math.random();
        if ((heavy || b.at % 3 === 0) && this.puffs.length < 110) this.puffs.push({ p: b.home.clone().add(new THREE.Vector3(x, y, z)), v: new THREE.Vector3(0.05, 0.26, -0.05), age: 0, life: 1.9, size: heavy ? 0.08 : 0.045, color: new THREE.Color('#e3e0de') });
      }
    }
    this.leaving.forEach(step);
    this.leaving = this.leaving.filter((b) => b.scale > 0.03);
    if (!moving && !this.crowdsDirty) return;
    if (moving) this.wake(0.2);
    this.crowdsDirty = moving;
    this.renderer.shadowMap.needsUpdate = true;

    for (const c of this.crowds.values()) for (const m of [c.body, c.glow, c.spin]) if (m) m.count = 0;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const p = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (const b of [...this.blocks.values(), ...this.leaving]) {
      if (b.wait > 0 && !b.still && b.y > 1.5) continue;
      const c = this.crowd(b.look, b.model);
      const wide = b.scale * (1 + b.squash * 0.55);
      m.compose(p.set(b.home.x, b.home.y + b.y, b.home.z), q, v.set(wide, b.scale * (1 - b.squash), wide));
      for (const mesh of [c.body, c.glow]) if (mesh && mesh.count < 256) { mesh.setMatrixAt(mesh.count++, m); mesh.instanceMatrix.needsUpdate = true; }
    }
  }

  private drawPuffs(dt: number) {
    if (!this.puffs.length && !this.smoke.count) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    this.puffs = this.puffs.filter((p) => (p.age += dt) < p.life).slice(-160);
    this.puffs.forEach((p, i) => {
      p.p.addScaledVector(p.v, dt);
      if (p.life < 1.9) p.v.y -= dt * (p.size < 0.05 ? 5 : 1.6);
      const t = p.age / p.life;
      this.smoke.setMatrixAt(i, m.compose(p.p, q, v.setScalar(p.size * Math.sin(Math.min(1, t * 1.5 + 0.2) * Math.PI) * 1.2 + 0.0001)));
      this.smoke.setColorAt(i, p.color);
    });
    this.smoke.count = this.puffs.length;
    this.smoke.instanceMatrix.needsUpdate = true;
    if (this.smoke.instanceColor) this.smoke.instanceColor.needsUpdate = true;
  }

  private drawMarks() {
    if (!this.marksDirty) return;
    this.marksDirty = false;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    let n = 0;
    const material = this.marks.material as THREE.MeshBasicMaterial;
    material.opacity = 0.5;
    for (const [i, kind] of this.marked) {
      const p = this.terrain.at(i);
      p.y = groundHeight(this.state!.tiles[i]) + 0.012;
      const [color, strength] = MARKS[kind];
      const size = kind === 'claim' ? 0.62 : 1;
      this.marks.setMatrixAt(n, m.compose(p, q, one.set(size, 1, size)));
      this.marks.setColorAt(n++, new THREE.Color(color));
      // Strong marks are drawn twice, which makes them more solid
      if (strength > 0.6) {
        p.y += 0.004;
        this.marks.setMatrixAt(n, m.compose(p, q, one));
        this.marks.setColorAt(n++, new THREE.Color(color));
      }
    }
    this.marks.count = n;
    this.marks.instanceMatrix.needsUpdate = true;
    if (this.marks.instanceColor) this.marks.instanceColor.needsUpdate = true;
  }

  // --- Pictures for the menus -------------------------------------------------------------

  /** Draws each building on its own, for use in the menus. Call before `resize`. */
  portraits(looks: string[], size = 168): Map<string, HTMLCanvasElement> {
    const scene = new THREE.Scene();
    const sun = new THREE.DirectionalLight('#fff4df', 2.7);
    sun.position.set(4, 16, 11);
    const body = new THREE.Mesh(new THREE.BufferGeometry(), this.solid);
    const glass = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#8fc0d8' }));
    scene.add(body, glass, sun, new THREE.HemisphereLight('#dcefff', '#cdbb9a', 1.6));
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(size, size, false);
    return new Map(looks.map((look) => {
      const m = model(look);
      body.geometry = m.body;
      glass.visible = !!m.windows;
      if (m.windows) glass.geometry = m.windows;
      const tall = Math.max(0.5, m.height);
      const half = look.startsWith('scout') ? 0.36 : Math.max(0.56, (tall * Math.cos(PITCH) + 1.2 * Math.sin(PITCH)) / 2 + 0.03);
      const middle = new THREE.Vector3(0, tall / 2 + SEA / 4, 0);
      cam.position.copy(VIEW).multiplyScalar(15).add(middle);
      cam.lookAt(middle);
      Object.assign(cam, { left: -half, right: half, top: half, bottom: -half });
      cam.updateProjectionMatrix();
      this.renderer.render(scene, cam);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d')!.drawImage(this.renderer.domElement, 0, 0);
      return [look, c] as const;
    }));
  }
}
