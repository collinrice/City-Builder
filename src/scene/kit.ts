import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Vec = [number, number, number];
interface Place {
  /** Position of the centre of the shape's base. */
  at?: Vec;
  /** Rotation in radians, applied around the base. */
  turn?: Vec;
  scale?: Vec | number;
}

/** Shapes all sit on y = 0, which makes stacking them easy to reason about. */
const sit = (g: THREE.BufferGeometry, h: number) => g.translate(0, h / 2, 0);

/** A plain box, or a softly rounded one when `r` is given. Plain ones are far cheaper to draw. */
export const box = (w: number, h: number, d: number, r = 0) =>
  sit(r ? new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d), h);
export const cyl = (top: number, bottom: number, h: number, seg = 12) => sit(new THREE.CylinderGeometry(top, bottom, h, seg), h);
export const cone = (r: number, h: number, seg = 8) => sit(new THREE.ConeGeometry(r, h, seg), h);
export const ball = (r: number, detail = 1) => new THREE.IcosahedronGeometry(r, detail);
export const dome = (r: number) => new THREE.SphereGeometry(r, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
export const ring = (r: number, tube: number, arc = Math.PI * 2) => new THREE.TorusGeometry(r, tube, 5, 16, arc);

/** A gable roof whose ridge runs along x. `w` is along the ridge, `d` across it. */
export function gable(w: number, h: number, d: number, bevel = 0.018) {
  const s = new THREE.Shape();
  s.moveTo(-d / 2 + bevel, bevel);
  s.lineTo(d / 2 - bevel, bevel);
  s.lineTo(0, h - bevel);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {
    depth: w - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1,
  });
  return g.translate(0, 0, -w / 2 + bevel).rotateY(Math.PI / 2);
}

/** A flat slab with rounded corners in plan. */
export function slab(size: number, h: number, r: number, bevel = 0.02) {
  const s = new THREE.Shape();
  const a = size / 2 - bevel;
  const q = r;
  s.moveTo(-a + q, -a);
  s.lineTo(a - q, -a).quadraticCurveTo(a, -a, a, -a + q);
  s.lineTo(a, a - q).quadraticCurveTo(a, a, a - q, a);
  s.lineTo(-a + q, a).quadraticCurveTo(-a, a, -a, a - q);
  s.lineTo(-a, -a + q).quadraticCurveTo(-a, -a, -a + q, -a);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.001, h - bevel * 2), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 4,
  });
  return g.rotateX(-Math.PI / 2).translate(0, bevel, 0);
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Collects coloured shapes and merges them into one cheap mesh. */
export class Kit {
  private solid: THREE.BufferGeometry[] = [];
  private lit: THREE.BufferGeometry[] = [];

  /** `shade` darkens the part of the model near the ground, like soft contact shadow. */
  constructor(private shade = 0.22, private shadeHeight = 0.22) {}

  add(g: THREE.BufferGeometry, color: string, place: Place = {}) {
    this.solid.push(this.paint(g, color, place, this.shade));
    return this;
  }

  /** Windows and lamps: these light up in the evening. */
  glow(g: THREE.BufferGeometry, place: Place = {}) {
    this.lit.push(this.paint(g, '#ffffff', place, 0));
    return this;
  }

  private paint(source: THREE.BufferGeometry, color: string, { at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }: Place, shade: number) {
    const g = source.index ? source.toNonIndexed() : source;
    g.deleteAttribute('uv');
    const s = typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale);
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), s));
    const c = new THREE.Color(color);
    const pos = g.getAttribute('position');
    const out = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const k = 1 - shade * (1 - smooth(THREE.MathUtils.clamp(pos.getY(i) / this.shadeHeight, 0, 1)));
      out.set([c.r * k, c.g * k * (1 - shade * 0.05), c.b * k], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(out, 3));
    g.morphAttributes = {};
    return g;
  }

  build() {
    return {
      body: mergeGeometries(this.solid),
      windows: this.lit.length ? mergeGeometries(this.lit) : null,
    };
  }
}
