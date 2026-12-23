import type * as THREE from 'three';
import { MAYOR, type Kind, type Mayor } from '../game/content';
import { Kit, ball, box, cone, cyl, dome, gable, slab } from './kit';

/**
 * Every building is modelled here from simple shapes. One tile is 1 x 1 unit.
 * The camera looks from +x/+z, so doors, signs and windows go on those two sides.
 */
export interface Model {
  body: THREE.BufferGeometry;
  /** Panes that light up in the evening. */
  windows: THREE.BufferGeometry | null;
  /** A part that keeps turning, such as windmill sails. */
  spin?: { geometry: THREE.BufferGeometry; at: [number, number, number]; yaw: number; speed: number };
  /** Where smoke comes from. */
  smoke?: [number, number, number][];
  height: number;
}

const LOT = 0.05;
const lot = (color: string, size = 0.84) => new Kit().add(slab(size, LOT, 0.08, 0.012), color);
const bush = (k: Kit, x: number, z: number, r: number, color = '#5fae55') => k.add(ball(r), color, { at: [x, LOT + r * 0.6, z] });

function tree(k: Kit, x: number, z: number, s = 1, color = '#5fae55', y = LOT) {
  k.add(cyl(0.014 * s, 0.02 * s, 0.1 * s, 5), '#8b6248', { at: [x, y, z] });
  k.add(ball(0.075 * s), color, { at: [x, y + 0.15 * s, z] });
  k.add(ball(0.05 * s), color, { at: [x + 0.02 * s, y + 0.215 * s, z - 0.01 * s] });
}

/** Rows of windows on the two sides the camera sees, for a block centred on x, z. */
function panes(k: Kit, o: { w: number; d: number; x?: number; z?: number; y: number; rows: number; step: number; cols: number; colsX?: number; size?: [number, number]; frame?: string }) {
  const { w, d, x = 0, z = 0, y, rows, step, cols, colsX = cols, size = [0.07, 0.08], frame } = o;
  for (let r = 0; r < rows; r++) {
    const h = y + r * step;
    for (let c = 0; c < cols; c++) {
      const a = x + ((c + 0.5) / cols - 0.5) * w * 0.94;
      if (frame) k.add(box(size[0] + 0.025, size[1] + 0.025, 0.012), frame, { at: [a, h - 0.0125, z + d / 2] });
      k.glow(box(size[0], size[1], 0.014), { at: [a, h, z + d / 2 + 0.004] });
    }
    for (let c = 0; c < colsX; c++) {
      const b = z + ((c + 0.5) / colsX - 0.5) * d * 0.94;
      if (frame) k.add(box(0.012, size[1] + 0.025, size[0] + 0.025), frame, { at: [x + w / 2, h - 0.0125, b] });
      k.glow(box(0.014, size[1], size[0]), { at: [x + w / 2 + 0.004, h, b] });
    }
  }
}

/** A striped awning along the front. */
function awning(k: Kit, x: number, y: number, z: number, w: number, color: string, side = false) {
  const n = Math.round(w / 0.08);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n - 0.5) * w;
    const c = i % 2 ? '#fffaf0' : color;
    if (side) k.add(box(0.12, 0.016, w / n), c, { at: [x + 0.05, y, z + a], turn: [0, 0, -0.45] });
    else k.add(box(w / n, 0.016, 0.12), c, { at: [x + a, y, z + 0.05], turn: [0.45, 0, 0] });
  }
}

const HOUSE = [
  ['#e8604c', '#c94a38', '#fff4e0', '#3f8f88'],
  ['#5b86d6', '#456db8', '#fdf3e6', '#c9603f'],
  ['#f0914a', '#d57733', '#fffaf0', '#5a72b5'],
  ['#4fa38f', '#3c8876', '#fff1dc', '#b9543f'],
];

function cottage(v: number): Model {
  const [roof, ridge, wall, door] = HOUSE[v % 4];
  const k = lot('#8fcb6b');
  k.add(box(0.1, 0.01, 0.22), '#eadbbd', { at: [0.04, LOT, 0.31] });
  k.add(box(0.48, 0.28, 0.4), wall, { at: [0, LOT, -0.02] });
  k.add(gable(0.6, 0.27, 0.56, 0.02), roof, { at: [0, LOT + 0.26, -0.02] });
  k.add(gable(0.02, 0.19, 0.36, 0.004), wall, { at: [0.292, LOT + 0.28, -0.02] });
  k.add(box(0.61, 0.028, 0.05), ridge, { at: [0, LOT + 0.505, -0.02] });
  k.add(box(0.08, 0.2, 0.08), '#d6b796', { at: [-0.15, LOT + 0.4, -0.1] });
  k.add(box(0.1, 0.03, 0.1), '#b08a6c', { at: [-0.15, LOT + 0.6, -0.1] });
  k.add(box(0.1, 0.18, 0.02), door, { at: [0.04, LOT, 0.185] });
  for (const x of [-0.13, 0.17]) {
    k.add(box(0.11, 0.11, 0.012), '#ffffff', { at: [x, LOT + 0.09, 0.183] });
    k.glow(box(0.08, 0.08, 0.014), { at: [x, LOT + 0.105, 0.187] });
  }
  k.add(box(0.012, 0.12, 0.14), '#ffffff', { at: [0.242, LOT + 0.09, -0.02] });
  k.glow(box(0.014, 0.09, 0.11), { at: [0.246, LOT + 0.105, -0.02] });
  bush(k, 0.33, 0.27, 0.06);
  bush(k, 0.26, 0.33, 0.045, '#79c064');
  if (v % 2) tree(k, -0.32, 0.3, 0.9, '#6fba5c');
  else bush(k, -0.32, 0.3, 0.055);
  return { ...k.build(), smoke: [[-0.15, 0.7, -0.1]], height: 0.62 };
}

function townhouse(v: number): Model {
  const k = lot('#d9d3c6');
  const sets = [['#c9654a', '#e2b28c', '#8fa9c9'], ['#7f9fc4', '#cf7350', '#efe0c2'], ['#e3bd8b', '#a9563f', '#93b094']][v % 3];
  sets.forEach((wall, i) => {
    const x = -0.24 + i * 0.24;
    const h = 0.46 + ((i + v) % 3) * 0.045;
    k.add(box(0.235, h, 0.46), wall, { at: [x, LOT, -0.04] });
    k.add(box(0.255, 0.04, 0.49), '#f7efe0', { at: [x, LOT + h, -0.04] });
    k.add(box(0.2, 0.05, 0.4), '#5b5a66', { at: [x, LOT + h + 0.035, -0.04] });
    k.add(box(0.075, 0.14, 0.014), ['#3d6f8f', '#7a3b34', '#3f7a5e'][i], { at: [x - 0.05, LOT + 0.03, 0.193] });
    k.add(box(0.09, 0.03, 0.06), '#efe7d8', { at: [x - 0.05, LOT, 0.215] });
    k.add(box(0.07, 0.08, 0.012), '#fff', { at: [x + 0.055, LOT + 0.075, 0.191] });
    k.glow(box(0.052, 0.062, 0.014), { at: [x + 0.055, LOT + 0.084, 0.194] });
    for (const a of [-0.05, 0.055]) {
      k.add(box(0.066, 0.1, 0.012), '#fff', { at: [x + a, LOT + 0.255, 0.191] });
      k.glow(box(0.048, 0.08, 0.014), { at: [x + a, LOT + 0.265, 0.194] });
    }
  });
  const h = 0.46 + ((2 + v) % 3) * 0.045;
  for (const z of [-0.18, -0.02, 0.12]) k.glow(box(0.014, 0.08, 0.06), { at: [0.359, LOT + 0.265, z - 0.02] });
  k.add(box(0.08, 0.12, 0.08), '#a8634b', { at: [0.26, LOT + h + 0.03, -0.18] });
  k.add(box(0.08, 0.14, 0.08), '#a8634b', { at: [-0.2, LOT + 0.5, -0.18] });
  tree(k, -0.34, 0.33, 0.8);
  tree(k, 0.34, 0.33, 0.8, '#79c064');
  return { ...k.build(), smoke: [[0.26, 0.72, -0.18]], height: 0.72 };
}

function apartments(v: number): Model {
  const k = lot('#cfd2d3');
  const [wall, trim, balcony] = [['#f2e6d3', '#c4694b', '#ffffff'], ['#dfe7ea', '#4f7fa8', '#ffffff'], ['#e9c9a5', '#8c5b45', '#fff6e6']][v % 3];
  const H = 0.96;
  k.add(box(0.58, 0.14, 0.5), trim, { at: [0, LOT, -0.05] });
  k.add(box(0.54, H, 0.46), wall, { at: [0, LOT + 0.12, -0.05] });
  k.add(box(0.58, 0.04, 0.5), trim, { at: [0, LOT + 0.12 + H, -0.05] });
  k.add(box(0.2, 0.12, 0.18), '#b9bec2', { at: [-0.1, LOT + H + 0.15, -0.12] });
  k.add(cyl(0.05, 0.05, 0.12, 10), '#a87a55', { at: [0.15, LOT + H + 0.2, -0.05] });
  k.add(cone(0.06, 0.05, 10), '#7e5a40', { at: [0.15, LOT + H + 0.32, -0.05] });
  for (const [x, z] of [[-0.03, -0.03], [0.03, 0.03], [0.03, -0.03], [-0.03, 0.03]]) k.add(box(0.012, 0.06, 0.012), '#6b6f73', { at: [0.15 + x, LOT + H + 0.15, -0.05 + z] });
  panes(k, { w: 0.54, d: 0.46, z: -0.05, y: LOT + 0.2, rows: 5, step: 0.175, cols: 4, colsX: 3, size: [0.075, 0.1] });
  for (let r = 0; r < 5; r++) {
    k.add(box(0.2, 0.035, 0.05), balcony, { at: [-0.13, LOT + 0.175 + r * 0.175, 0.2] });
    k.add(box(0.05, 0.035, 0.18), balcony, { at: [0.29, LOT + 0.175 + r * 0.175, 0.03] });
  }
  k.glow(box(0.16, 0.09, 0.014), { at: [0.12, LOT + 0.015, 0.203] });
  k.add(box(0.2, 0.018, 0.08), '#ffffff', { at: [0.12, LOT + 0.115, 0.23] });
  tree(k, -0.32, 0.33, 0.9);
  tree(k, -0.14, 0.34, 0.75, '#79c064');
  return { ...k.build(), height: 1.28 };
}

function tower(v: number): Model {
  const k = lot('#c3cad1');
  const [glass, band, cap] = [['#5fa8d8', '#e9f3f8', '#3b7fb0'], ['#59b7b1', '#eef8f6', '#33857f'], ['#8094d4', '#eef0fb', '#5164a8']][v % 3];
  k.add(box(0.66, 0.16, 0.6), '#e8ebee', { at: [0, LOT, -0.03] });
  k.glow(box(0.5, 0.08, 0.014), { at: [0, LOT + 0.04, 0.275] });
  k.glow(box(0.014, 0.08, 0.44), { at: [0.335, LOT + 0.04, -0.03] });
  const floors = (w: number, d: number, y: number, n: number, x = 0, z = -0.04) => {
    k.add(box(w, n * 0.1, d), glass, { at: [x, y, z] });
    for (let i = 0; i <= n; i++) k.add(box(w + 0.014, 0.018, d + 0.014), band, { at: [x, y + i * 0.1, z] });
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < 4; c++) if ((i * 7 + c * 5 + v) % 4 < 2) k.glow(box(w / 5.2, 0.062, 0.01), { at: [x + (c / 3 - 0.5) * w * 0.76, y + i * 0.1 + 0.028, z + d / 2 + 0.002] });
      for (let c = 0; c < 3; c++) if ((i * 5 + c * 3 + v) % 4 < 2) k.glow(box(0.01, 0.062, d / 4.2), { at: [x + w / 2 + 0.002, y + i * 0.1 + 0.028, z + (c / 2 - 0.5) * d * 0.68] });
    }
  };
  let top: number;
  if (v % 3 === 0) {
    floors(0.46, 0.42, LOT + 0.16, 10);
    floors(0.34, 0.32, LOT + 1.18, 5, -0.03, -0.06);
    top = LOT + 1.7;
    k.add(cyl(0.006, 0.012, 0.3, 5), '#dfe5ea', { at: [-0.03, top, -0.06] });
    k.add(ball(0.018, 0), '#ff5a4d', { at: [-0.03, top + 0.3, -0.06] });
  } else if (v % 3 === 1) {
    floors(0.27, 0.46, LOT + 0.16, 15, -0.13);
    floors(0.25, 0.4, LOT + 0.16, 11, 0.15);
    top = LOT + 1.68;
    k.add(box(0.16, 0.012, 0.2), '#6fbf63', { at: [0.15, LOT + 1.28, -0.04] });
    tree(k, 0.15, -0.04, 0.6, '#5fae55', LOT + 1.28);
  } else {
    floors(0.44, 0.44, LOT + 0.16, 14);
    top = LOT + 1.58;
    k.add(gable(0.44, 0.24, 0.44, 0.006), cap, { at: [0, top, -0.04] });
  }
  tree(k, 0.34, 0.34, 0.8);
  tree(k, -0.34, 0.34, 0.8, '#79c064');
  return { ...k.build(), height: 1.85 };
}

function shop(level: number): Model {
  const k = lot('#ddd2c0');
  if (level > 1) {
    // Department store
    k.add(box(0.68, 0.5, 0.52), '#f4ead8', { at: [0, LOT, -0.06] });
    k.add(box(0.72, 0.05, 0.56), '#d9503f', { at: [0, LOT + 0.5, -0.06] });
    k.add(box(0.3, 0.16, 0.05, 0.02), '#d9503f', { at: [0, LOT + 0.55, 0.16] });
    k.glow(box(0.22, 0.08, 0.02), { at: [0, LOT + 0.59, 0.182] });
    panes(k, { w: 0.68, d: 0.52, z: -0.06, y: LOT + 0.29, rows: 1, step: 1, cols: 5, colsX: 4, size: [0.08, 0.14] });
    k.glow(box(0.58, 0.15, 0.014), { at: [0, LOT + 0.03, 0.203] });
    k.glow(box(0.014, 0.15, 0.42), { at: [0.343, LOT + 0.03, -0.06] });
    awning(k, 0, LOT + 0.21, 0.2, 0.66, '#d9503f');
    awning(k, 0.34, LOT + 0.21, -0.06, 0.48, '#d9503f', true);
    k.add(box(0.16, 0.08, 0.14), '#b9bec2', { at: [-0.18, LOT + 0.54, -0.18] });
    return { ...k.build(), height: 0.78 };
  }
  k.add(box(0.56, 0.32, 0.42), '#ffe2a0', { at: [0, LOT, -0.08] });
  k.add(box(0.6, 0.05, 0.46), '#fff8ea', { at: [0, LOT + 0.32, -0.08] });
  k.glow(box(0.26, 0.15, 0.014), { at: [-0.1, LOT + 0.05, 0.133] });
  k.glow(box(0.014, 0.15, 0.26), { at: [0.283, LOT + 0.05, -0.08] });
  k.add(box(0.11, 0.2, 0.014), '#b45a3c', { at: [0.16, LOT, 0.133] });
  awning(k, 0, LOT + 0.23, 0.13, 0.56, '#e5573f');
  awning(k, 0.28, LOT + 0.23, -0.08, 0.4, '#e5573f', true);
  // Fruit crates
  for (const [x, c] of [[-0.24, '#e5573f'], [-0.12, '#f5b72e'], [0, '#7dbb4e']] as const) {
    k.add(box(0.1, 0.05, 0.08), '#b98657', { at: [x, LOT, 0.25] });
    k.add(box(0.08, 0.02, 0.06), c, { at: [x, LOT + 0.05, 0.25] });
  }
  tree(k, 0.33, 0.33, 0.75);
  return { ...k.build(), height: 0.5 };
}

function park(): Model {
  const k = lot('#7cc25d');
  k.add(cyl(0.19, 0.19, 0.012, 18), '#efdfba', { at: [0.06, LOT, 0.08] });
  k.add(box(0.1, 0.012, 0.3), '#efdfba', { at: [0.06, LOT, 0.27] });
  k.add(box(0.3, 0.012, 0.1), '#efdfba', { at: [0.27, LOT, 0.08] });
  k.add(cyl(0.12, 0.13, 0.05, 16), '#f6f1e7', { at: [0.06, LOT, 0.08] });
  k.add(cyl(0.1, 0.1, 0.01, 16), '#5cc3dc', { at: [0.06, LOT + 0.045, 0.08] });
  k.add(cyl(0.02, 0.03, 0.1, 8), '#f6f1e7', { at: [0.06, LOT + 0.04, 0.08] });
  k.add(ball(0.03), '#c9f0f6', { at: [0.06, LOT + 0.16, 0.08] });
  tree(k, -0.26, -0.24, 1.7, '#4f9f4e');
  tree(k, 0.02, -0.29, 1.35, '#6fba5c');
  tree(k, -0.29, 0.06, 1.3, '#f29ab8');
  tree(k, 0.3, -0.27, 1.2, '#4f9f4e');
  for (const [x, z, c] of [[0.3, 0.3, '#ff7d74'], [0.24, 0.33, '#ffd15c'], [-0.12, 0.32, '#ffffff'], [-0.2, 0.3, '#b794ee'], [-0.3, 0.32, '#ff7d74'], [0.33, 0.23, '#ffffff']] as const) k.add(ball(0.028, 0), c, { at: [x, LOT + 0.02, z] });
  return { ...k.build(), height: 0.5 };
}

function farm(): Model {
  const k = lot('#c99a5b');
  for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) {
    const x = -0.36 + i * 0.1;
    const z = 0.08 + r * 0.09;
    k.add(cone(0.032, 0.1 + ((i * 7 + r * 3) % 4) * 0.012, 5), (i + r) % 2 ? '#f7dc7a' : '#e6ba45', { at: [x, LOT, z] });
  }
  k.add(box(0.36, 0.22, 0.26), '#cf4a3a', { at: [-0.16, LOT, -0.2] });
  k.add(gable(0.4, 0.17, 0.32, 0.012), '#8d3a31', { at: [-0.16, LOT + 0.21, -0.2] });
  k.add(box(0.13, 0.14, 0.012), '#fff4e4', { at: [-0.16, LOT, -0.066] });
  k.add(cyl(0.075, 0.075, 0.34, 12), '#dfe3e6', { at: [0.2, LOT, -0.24] });
  k.add(dome(0.077), '#9fb0bb', { at: [0.2, LOT + 0.34, -0.24] });
  return { ...k.build(), height: 0.5 };
}

function market(): Model {
  const k = lot('#e6d6ba');
  const stall = (x: number, z: number, color: string, goods: string) => {
    for (const [a, b] of [[-0.12, -0.08], [0.12, -0.08], [-0.12, 0.08], [0.12, 0.08]]) k.add(box(0.014, 0.24, 0.014), '#8f6248', { at: [x + a, LOT, z + b] });
    k.add(box(0.26, 0.08, 0.15), '#b98657', { at: [x, LOT, z] });
    for (const a of [-0.08, 0, 0.08]) k.add(ball(0.035, 0), goods, { at: [x + a, LOT + 0.09, z + 0.03] });
    for (let i = 0; i < 4; i++) k.add(gable(0.076, 0.09, 0.24, 0.006), i % 2 ? '#fffaf0' : color, { at: [x - 0.114 + i * 0.076, LOT + 0.23, z] });
  };
  stall(-0.2, -0.22, '#4f8fd0', '#f29a3c');
  stall(0.2, -0.22, '#e5573f', '#7dbb4e');
  stall(-0.2, 0.2, '#f0b02e', '#d9503f');
  stall(0.2, 0.2, '#4fa38f', '#f5d04a');
  return { ...k.build(), height: 0.45 };
}

function lumber(): Model {
  const k = lot('#a98a5f');
  k.add(box(0.34, 0.2, 0.28), '#b5794c', { at: [-0.17, LOT, -0.18] });
  for (let i = 1; i < 4; i++) k.add(box(0.345, 0.008, 0.285), '#8f5d38', { at: [-0.17, LOT + i * 0.05, -0.18] });
  k.add(gable(0.4, 0.16, 0.36, 0.012), '#4f7d4d', { at: [-0.17, LOT + 0.19, -0.18] });
  k.glow(box(0.08, 0.08, 0.014), { at: [-0.1, LOT + 0.07, -0.037] });
  k.add(box(0.08, 0.14, 0.014), '#6c4329', { at: [-0.24, LOT, -0.037] });
  const log = (x: number, y: number, z: number) => {
    k.add(cyl(0.045, 0.045, 0.34, 8), '#8f5d38', { at: [x - 0.17, LOT + y, z], turn: [0, 0, -Math.PI / 2] });
    k.add(cyl(0.038, 0.038, 0.012, 8), '#f0cf9a', { at: [x + 0.165, LOT + y, z], turn: [0, 0, -Math.PI / 2] });
  };
  for (const z of [0.14, 0.23, 0.32]) log(0.05, 0.045, z);
  for (const z of [0.185, 0.275]) log(0.05, 0.122, z);
  log(0.05, 0.2, 0.23);
  for (const [x, z] of [[0.2, -0.28], [0.32, -0.14], [0.14, -0.1]]) k.add(cyl(0.04, 0.048, 0.05, 8), '#d9b07a', { at: [x, LOT, z] });
  k.add(cone(0.1, 0.3, 7), '#3f8a55', { at: [0.32, LOT + 0.03, -0.31] });
  return { ...k.build(), height: 0.5 };
}

function mine(): Model {
  const k = new Kit();
  k.add(new Kit(0).add(cone(0.5, 0.62, 6), '#fff').build().body, '#8f8d99', { at: [-0.06, 0, -0.08], turn: [0, 0.4, 0] });
  k.add(cone(0.3, 0.4, 5), '#a3a1ad', { at: [-0.28, 0, 0.12], turn: [0, 1, 0] });
  k.add(cone(0.26, 0.36, 5), '#7d7b88', { at: [0.22, 0, -0.26] });
  // Timber entrance and rails
  k.add(box(0.26, 0.26, 0.1), '#2c2833', { at: [0.14, 0, 0.14], turn: [0, 0.5, 0] });
  k.add(box(0.05, 0.28, 0.06), '#9a6a43', { at: [0.05, 0, 0.23] });
  k.add(box(0.05, 0.28, 0.06), '#9a6a43', { at: [0.26, 0, 0.12] });
  k.add(box(0.32, 0.05, 0.07), '#b98657', { at: [0.155, 0.27, 0.175], turn: [0, 0.48, 0] });
  k.add(box(0.16, 0.1, 0.11), '#5b6a75', { at: [0.27, 0.04, 0.32], turn: [0, 0.48, 0] });
  for (const [x, z] of [[0.24, 0.31], [0.3, 0.33], [0.27, 0.29]]) k.add(ball(0.04, 0), '#f3b63a', { at: [x, 0.15, z] });
  for (const [x, y, z] of [[-0.02, 0.32, 0.12], [0.16, 0.36, -0.08], [-0.2, 0.22, 0.24]]) k.add(ball(0.045, 0), '#f3b63a', { at: [x, y, z] });
  return { ...k.build(), height: 0.62 };
}

function factory(): Model {
  const k = lot('#b7b4ad');
  k.add(box(0.68, 0.28, 0.42), '#b9583f', { at: [0, LOT, -0.02] });
  for (let i = 0; i < 3; i++) {
    const x = -0.227 + i * 0.227;
    k.add(gable(0.42, 0.15, 0.227, 0.004), '#d9dee2', { at: [x, LOT + 0.28, -0.02], turn: [0, Math.PI / 2, 0] });
  }
  panes(k, { w: 0.68, d: 0.42, z: -0.02, y: LOT + 0.12, rows: 1, step: 1, cols: 5, colsX: 3, size: [0.08, 0.1] });
  for (const [x, h] of [[-0.22, 0.78], [0.02, 0.68]]) {
    k.add(cyl(0.042, 0.06, h, 10), '#cf7a5c', { at: [x, LOT, -0.3] });
    k.add(cyl(0.048, 0.048, 0.05, 10), '#fff4e4', { at: [x, LOT + h - 0.12, -0.3] });
  }
  k.add(cyl(0.075, 0.075, 0.2, 12), '#dfe3e6', { at: [0.28, LOT, 0.3] });
  k.add(cyl(0.075, 0.075, 0.16, 12), '#c9ced3', { at: [0.1, LOT, 0.31] });
  k.add(box(0.14, 0.08, 0.1), '#d6a765', { at: [-0.22, LOT, 0.3] });
  return { ...k.build(), smoke: [[-0.22, 0.88, -0.3], [0.02, 0.78, -0.3]], height: 0.85 };
}

/** Harbors stand in water, whose surface is a little below the land. */
const SEA = -0.1;

function harbor(): Model {
  const k = new Kit(0);
  k.add(box(0.8, 0.04, 0.3), '#c08a58', { at: [0, SEA + 0.09, -0.2] });
  k.add(box(0.2, 0.04, 0.44), '#c08a58', { at: [-0.26, SEA + 0.09, 0.15] });
  for (const [x, z] of [[-0.36, -0.32], [0.36, -0.32], [0.36, -0.08], [-0.34, 0.34], [-0.18, 0.34], [0.05, -0.08]]) k.add(cyl(0.022, 0.022, 0.2, 6), '#8f6248', { at: [x, SEA - 0.06, z] });
  k.add(box(0.3, 0.2, 0.2), '#e9eef1', { at: [-0.05, SEA + 0.13, -0.22] });
  k.add(gable(0.34, 0.12, 0.26, 0.01), '#2f7fc4', { at: [-0.05, SEA + 0.32, -0.22] });
  k.glow(box(0.07, 0.07, 0.012), { at: [0.02, SEA + 0.2, -0.117] });
  k.add(box(0.07, 0.12, 0.012), '#c9603f', { at: [-0.1, SEA + 0.13, -0.117] });
  k.add(box(0.09, 0.09, 0.09), '#d6a765', { at: [0.24, SEA + 0.13, -0.24] });
  k.add(box(0.07, 0.07, 0.07), '#b98657', { at: [0.32, SEA + 0.13, -0.18] });
  // Fishing boat
  k.add(box(0.34, 0.08, 0.15, 0.035), '#e5573f', { at: [0.16, SEA - 0.01, 0.18] });
  k.add(box(0.3, 0.012, 0.11), '#f6e3c0', { at: [0.16, SEA + 0.068, 0.18] });
  k.add(box(0.1, 0.09, 0.09), '#ffffff', { at: [0.09, SEA + 0.075, 0.18] });
  k.glow(box(0.07, 0.035, 0.012), { at: [0.09, SEA + 0.115, 0.222] });
  k.add(cyl(0.007, 0.007, 0.26, 5), '#8f6248', { at: [0.2, SEA + 0.07, 0.18] });
  return { ...k.build(), height: 0.4 };
}

function palm(k: Kit, x: number, z: number, s = 1, y = LOT) {
  k.add(cyl(0.014 * s, 0.022 * s, 0.3 * s, 6), '#a9805a', { at: [x, y, z], turn: [0.08, 0, -0.1] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.add(box(0.17 * s, 0.012, 0.05 * s), i % 2 ? '#4fa85a' : '#63ba66', { at: [x + 0.03 * s + Math.cos(a) * 0.07 * s, y + 0.29 * s, z + Math.sin(a) * 0.07 * s + 0.02 * s], turn: [0, -a, -0.45] });
  }
}

function school(): Model {
  const k = lot('#a8d083');
  k.add(box(0.7, 0.3, 0.28), '#d9704f', { at: [0, LOT, -0.18] });
  k.add(gable(0.76, 0.14, 0.36, 0.012), '#4d6473', { at: [0, LOT + 0.29, -0.18] });
  k.add(box(0.2, 0.46, 0.22), '#fff4e4', { at: [0, LOT, -0.1] });
  k.add(cone(0.17, 0.16, 4), '#4d6473', { at: [0, LOT + 0.46, -0.1], turn: [0, Math.PI / 4, 0] });
  k.glow(cyl(0.05, 0.05, 0.014, 14), { at: [0, LOT + 0.36, 0.01], turn: [Math.PI / 2, 0, 0] });
  k.add(box(0.1, 0.16, 0.014), '#3f7a9e', { at: [0, LOT, 0.013] });
  for (const x of [-0.28, -0.17, 0.17, 0.28]) k.glow(box(0.07, 0.11, 0.014), { at: [x, LOT + 0.1, -0.038] });
  for (const z of [-0.25, -0.12]) k.glow(box(0.014, 0.11, 0.07), { at: [0.352, LOT + 0.1, z] });
  // Playing field
  k.add(box(0.6, 0.01, 0.24), '#dd8a5f', { at: [0.04, LOT, 0.24] });
  k.add(box(0.52, 0.014, 0.16), '#6fba5c', { at: [0.04, LOT, 0.24] });
  k.add(box(0.012, 0.018, 0.16), '#ffffff', { at: [0.04, LOT, 0.24] });
  k.add(cyl(0.008, 0.008, 0.4, 5), '#e9eef1', { at: [-0.33, LOT, 0.12] });
  k.add(box(0.12, 0.07, 0.01), '#f5b72e', { at: [-0.265, LOT + 0.32, 0.12] });
  return { ...k.build(), height: 0.7 };
}

function theater(): Model {
  const k = lot('#d7cde0');
  k.add(box(0.72, 0.05, 0.66), '#f6efe4', { at: [0, LOT, -0.02] });
  k.add(box(0.6, 0.36, 0.5), '#fff8ec', { at: [0, LOT + 0.05, -0.06] });
  k.add(box(0.66, 0.05, 0.56), '#e2c892', { at: [0, LOT + 0.41, -0.06] });
  k.add(dome(0.26), '#4aa79a', { at: [0, LOT + 0.46, -0.08], scale: [1, 0.85, 1] });
  k.add(cyl(0.05, 0.05, 0.07, 10), '#fff8ec', { at: [0, LOT + 0.67, -0.08] });
  k.add(ball(0.035), '#f5b72e', { at: [0, LOT + 0.77, -0.08] });
  for (let i = 0; i < 5; i++) {
    const a = -0.24 + i * 0.12;
    k.add(cyl(0.022, 0.026, 0.32, 8), '#ffffff', { at: [a, LOT + 0.05, 0.25] });
    if (i < 4) k.glow(box(0.06, 0.2, 0.014), { at: [a + 0.06, LOT + 0.07, 0.193] });
    k.glow(box(0.014, 0.15, 0.05), { at: [0.303, LOT + 0.14, -0.26 + i * 0.1] });
  }
  k.add(box(0.58, 0.05, 0.14), '#e2c892', { at: [0, LOT + 0.37, 0.22] });
  k.add(gable(0.1, 0.12, 0.56, 0.006), '#ffffff', { at: [0, LOT + 0.42, 0.24], turn: [0, Math.PI / 2, 0] });
  k.add(box(0.14, 0.012, 0.16), '#c8434a', { at: [0, LOT + 0.05, 0.33] });
  return { ...k.build(), height: 0.85 };
}

function hall(mayor: Mayor): Model {
  const { color, dark } = MAYOR[mayor];
  const k = lot('#e4dccb', 0.92);
  k.add(box(0.8, 0.05, 0.7), '#cfc6b4', { at: [0, LOT, -0.02] });
  k.add(box(0.72, 0.36, 0.44), '#fbf4e6', { at: [0, LOT + 0.05, -0.1] });
  k.add(box(0.76, 0.045, 0.48), color, { at: [0, LOT + 0.41, -0.1] });
  k.add(box(0.26, 0.46, 0.3), '#ffffff', { at: [0, LOT + 0.05, -0.06] });
  k.add(box(0.2, 0.46, 0.2), '#fbf4e6', { at: [0, LOT + 0.5, -0.1] });
  k.add(box(0.24, 0.04, 0.24), '#e2d6bf', { at: [0, LOT + 0.94, -0.1] });
  k.add(cone(0.18, 0.26, 4), color, { at: [0, LOT + 0.98, -0.1], turn: [0, Math.PI / 4, 0] });
  k.glow(cyl(0.066, 0.066, 0.014, 16), { at: [0, LOT + 0.8, 0.002], turn: [Math.PI / 2, 0, 0] });
  k.glow(cyl(0.066, 0.066, 0.014, 16), { at: [0.102, LOT + 0.8, -0.1], turn: [0, 0, -Math.PI / 2] });
  for (const x of [-0.3, -0.2, 0.2, 0.3]) for (const y of [0.1, 0.27]) k.glow(box(0.055, 0.1, 0.014), { at: [x, LOT + y, 0.122] });
  for (const z of [-0.23, -0.1, 0.03]) for (const y of [0.1, 0.27]) k.glow(box(0.014, 0.1, 0.055), { at: [0.362, LOT + y, z] });
  for (const x of [-0.1, -0.035, 0.035, 0.1]) k.add(cyl(0.016, 0.018, 0.3, 7), '#ffffff', { at: [x, LOT + 0.05, 0.15] });
  k.add(gable(0.12, 0.1, 0.3, 0.006), color, { at: [0, LOT + 0.35, 0.13], turn: [0, Math.PI / 2, 0] });
  k.add(box(0.28, 0.03, 0.1), '#e2d6bf', { at: [0, LOT + 0.05, 0.2] });
  k.add(box(0.1, 0.17, 0.014), dark, { at: [0, LOT + 0.05, 0.095] });
  k.add(cyl(0.008, 0.008, 0.3, 5), '#6d767c', { at: [0, LOT + 1.2, -0.1] });
  k.add(box(0.18, 0.1, 0.012), color, { at: [0.095, LOT + 1.38, -0.1] });
  for (const x of [-0.34, 0.34]) tree(k, x, 0.33, 0.8);
  return { ...k.build(), height: 1.45 };
}

/** A bigger town hall, from the second milestone on: a dome between two wings. */
function cityHall(mayor: Mayor): Model {
  const { color, dark } = MAYOR[mayor];
  const k = lot('#e4dccb', 0.92);
  k.add(box(0.84, 0.05, 0.76), '#cfc6b4', { at: [0, LOT, -0.01] });
  for (const x of [-0.29, 0.29]) {
    k.add(box(0.24, 0.62, 0.52), '#fbf4e6', { at: [x, LOT + 0.05, -0.08] });
    k.add(box(0.27, 0.04, 0.55), '#e2d6bf', { at: [x, LOT + 0.67, -0.08] });
    k.add(gable(0.56, 0.13, 0.26, 0.01), color, { at: [x, LOT + 0.71, -0.08], turn: [0, Math.PI / 2, 0] });
    for (const y of [0.13, 0.31, 0.49]) for (const d of [-0.055, 0.055]) k.glow(box(0.055, 0.1, 0.014), { at: [x + d, LOT + y, 0.183] });
  }
  for (const y of [0.13, 0.31, 0.49]) for (const z of [-0.26, -0.14, -0.02, 0.1]) k.glow(box(0.014, 0.1, 0.055), { at: [0.412, LOT + y, z] });
  k.add(box(0.36, 0.72, 0.44), '#ffffff', { at: [0, LOT + 0.05, -0.08] });
  k.add(box(0.42, 0.045, 0.5), '#e2d6bf', { at: [0, LOT + 0.77, -0.08] });
  k.add(cyl(0.17, 0.18, 0.24, 18), '#fbf4e6', { at: [0, LOT + 0.81, -0.08] });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.glow(box(0.045, 0.12, 0.045), { at: [Math.sin(a) * 0.155, LOT + 0.86, -0.08 + Math.cos(a) * 0.155], turn: [0, a, 0] }); }
  k.add(cyl(0.2, 0.2, 0.03, 18), '#e2d6bf', { at: [0, LOT + 1.04, -0.08] });
  k.add(dome(0.185), color, { at: [0, LOT + 1.07, -0.08], scale: [1, 1.15, 1] });
  k.add(cyl(0.04, 0.05, 0.1, 10), '#ffffff', { at: [0, LOT + 1.26, -0.08] });
  k.add(cone(0.05, 0.1, 10), '#f5b72e', { at: [0, LOT + 1.36, -0.08] });
  k.add(cyl(0.008, 0.008, 0.26, 5), '#6d767c', { at: [0, LOT + 1.44, -0.08] });
  k.add(box(0.18, 0.1, 0.012), color, { at: [0.095, LOT + 1.59, -0.08] });
  for (const x of [-0.13, -0.045, 0.045, 0.13]) k.add(cyl(0.02, 0.022, 0.42, 8), '#ffffff', { at: [x, LOT + 0.05, 0.2] });
  k.add(gable(0.14, 0.13, 0.38, 0.006), color, { at: [0, LOT + 0.47, 0.19], turn: [0, Math.PI / 2, 0] });
  k.add(box(0.36, 0.03, 0.14), '#e2d6bf', { at: [0, LOT + 0.05, 0.25] });
  k.add(box(0.12, 0.22, 0.014), dark, { at: [0, LOT + 0.05, 0.147] });
  for (const x of [-0.33, 0.33]) tree(k, x, 0.34, 0.8);
  return { ...k.build(), height: 1.7 };
}

/** The landmark of a great city: a stepped tower with clocks and a golden top. */
function landmark(mayor: Mayor): Model {
  const { color, dark } = MAYOR[mayor];
  const k = lot('#e4dccb', 0.92);
  k.add(box(0.84, 0.06, 0.84), '#cfc6b4', { at: [0, LOT, 0] });
  let y = LOT + 0.06;
  for (const [w, h, floors] of [[0.74, 0.46, 3], [0.54, 0.74, 5], [0.36, 0.56, 4]] as const) {
    k.add(box(w, h, w), '#fbf4e6', { at: [0, y, 0] });
    for (const side of [-1, 1]) for (const [x, z] of [[side * (w / 2 - 0.03), w / 2], [w / 2, side * (w / 2 - 0.03)]]) k.add(box(0.06, h, 0.06), '#ffffff', { at: [x, y, z] });
    const n = Math.round(w / 0.14);
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n - 0.5) * (w - 0.14);
      const at = y + 0.04 + (f * (h - 0.04)) / floors;
      k.glow(box(0.05, 0.09, 0.014), { at: [a, at, w / 2 + 0.002] });
      k.glow(box(0.014, 0.09, 0.05), { at: [w / 2 + 0.002, at, a] });
    }
    y += h;
    k.add(box(w + 0.05, 0.045, w + 0.05), color, { at: [0, y, 0] });
    y += 0.045;
  }
  k.add(box(0.27, 0.27, 0.27), '#ffffff', { at: [0, y, 0] });
  k.glow(cyl(0.09, 0.09, 0.014, 18), { at: [0, y + 0.13, 0.137], turn: [Math.PI / 2, 0, 0] });
  k.glow(cyl(0.09, 0.09, 0.014, 18), { at: [0.137, y + 0.13, 0], turn: [0, 0, -Math.PI / 2] });
  k.add(box(0.31, 0.035, 0.31), '#e2d6bf', { at: [0, y + 0.27, 0] });
  k.add(cone(0.21, 0.34, 4), color, { at: [0, y + 0.305, 0], turn: [0, Math.PI / 4, 0] });
  k.add(ball(0.045), '#f5b72e', { at: [0, y + 0.66, 0] });
  k.add(cyl(0.008, 0.008, 0.22, 5), '#6d767c', { at: [0, y + 0.68, 0] });
  k.add(box(0.2, 0.11, 0.012), color, { at: [0.105, y + 0.8, 0] });
  k.add(box(0.16, 0.24, 0.02), dark, { at: [0, LOT + 0.06, 0.372] });
  k.add(box(0.3, 0.03, 0.12), color, { at: [0, LOT + 0.32, 0.42] });
  return { ...k.build(), height: 2.85 };
}

/** Pictures for the ideas page. */
function stall(): Model {
  const k = lot('#d9c7a2');
  k.add(box(0.66, 0.2, 0.36), '#a9713f', { at: [0, LOT, 0] });
  for (const [x, c] of [[-0.21, '#e2503f'], [0, '#f5b72e'], [0.21, '#6fbe4e']] as const) for (const z of [-0.09, 0.02, 0.12]) for (const d of [-0.05, 0.05]) k.add(ball(0.05), c, { at: [x + d, LOT + 0.22, z] });
  for (const x of [-0.31, 0.31]) for (const z of [-0.16, 0.16]) k.add(cyl(0.016, 0.016, 0.62, 6), '#83593f', { at: [x, LOT, z] });
  for (let i = 0; i < 6; i++) k.add(box(0.12, 0.03, 0.5), i % 2 ? '#ffffff' : '#58a84c', { at: [-0.3 + i * 0.12, LOT + 0.62, 0] });
  return { ...k.build(), height: 0.7 };
}
function turbine(): Model {
  const k = lot('#8fd06c');
  k.add(cyl(0.022, 0.045, 0.95, 10), '#ffffff', { at: [0, LOT, 0] });
  k.add(box(0.07, 0.07, 0.16, 0.02), '#e3ebef', { at: [0, LOT + 0.93, 0.02] });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.3; k.add(box(0.06, 0.46, 0.014), '#ffffff', { at: [Math.sin(a) * -0.03, LOT + 0.965, 0.11], turn: [0, 0, a] }); }
  k.add(ball(0.04), '#58b64c', { at: [0, LOT + 0.965, 0.12] });
  tree(k, -0.28, 0.24, 1.1);
  tree(k, 0.28, -0.2, 1.2);
  tree(k, 0.26, 0.28, 0.8);
  return { ...k.build(), height: 1.3 };
}
function boardwalk(): Model {
  const k = new Kit();
  k.add(slab(0.94, 0.1, 0.1, 0.012), '#3f9fd6', { at: [0, -0.06, 0] });
  for (let i = 0; i < 9; i++) k.add(box(0.095, 0.03, 0.42), i % 2 ? '#c99257' : '#b88149', { at: [-0.42 + i * 0.105, 0.14, 0] });
  for (const x of [-0.4, 0, 0.4]) for (const z of [-0.18, 0.18]) k.add(cyl(0.025, 0.025, 0.16, 6), '#83593f', { at: [x, 0, z] });
  for (const x of [-0.34, 0.34]) { k.add(cyl(0.012, 0.012, 0.42, 6), '#37414d', { at: [x, 0.17, -0.17] }); k.glow(ball(0.045), { at: [x, 0.61, -0.17] }); }
  k.add(cyl(0.012, 0.012, 0.34, 6), '#ffffff', { at: [0.02, 0.17, 0.02] });
  k.add(cone(0.2, 0.12, 8), '#e2503f', { at: [0.02, 0.47, 0.02] });
  k.add(cyl(0.07, 0.07, 0.02, 10), '#ffffff', { at: [0.02, 0.3, 0.02] });
  return { ...k.build(), height: 0.65 };
}
function fair(): Model {
  const k = lot('#8fd06c');
  const y = LOT + 0.56;
  for (const x of [-0.16, 0.16]) k.add(box(0.03, 0.62, 0.05), '#e9eef1', { at: [x, LOT, 0], turn: [0, 0, x > 0 ? 0.27 : -0.27] });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    k.add(box(0.225, 0.025, 0.03), '#e2503f', { at: [Math.cos(a) * 0.41, y + Math.sin(a) * 0.41 - 0.012, 0], turn: [0, 0, a + Math.PI / 2] });
    if (i % 2) k.add(box(0.1, 0.09, 0.1, 0.015), ['#f5b72e', '#2a7de1', '#58b64c'][(i >> 1) % 3], { at: [Math.cos(a) * 0.41, y + Math.sin(a) * 0.41 - 0.1, 0] });
    else k.add(box(0.41, 0.012, 0.012), '#ffffff', { at: [Math.cos(a) * 0.205, y + Math.sin(a) * 0.205, 0], turn: [0, 0, a] });
  }
  k.add(cyl(0.05, 0.05, 0.1, 12), '#f5b72e', { at: [0, y, -0.05], turn: [Math.PI / 2, 0, 0] });
  return { ...k.build(), height: 1.1 };
}

/** The center of a small town: a chapel with a bell tower and a well. Villages that are not yours yet are plain. */
function chapel(color: string, dark: string): Model {
  const k = lot('#ddd3bf', 0.9);
  k.add(box(0.34, 0.24, 0.42), '#fbf4e6', { at: [-0.1, LOT, -0.08] });
  k.add(gable(0.48, 0.2, 0.42), color, { at: [-0.1, LOT + 0.24, -0.08], turn: [0, Math.PI / 2, 0] });
  k.add(box(0.19, 0.52, 0.19), '#ffffff', { at: [0.17, LOT, -0.16] });
  k.add(box(0.23, 0.03, 0.23), '#e2d6bf', { at: [0.17, LOT + 0.52, -0.16] });
  k.add(cone(0.165, 0.3, 4), color, { at: [0.17, LOT + 0.55, -0.16], turn: [0, Math.PI / 4, 0] });
  k.glow(box(0.07, 0.11, 0.012), { at: [0.17, LOT + 0.36, -0.06] });
  k.glow(box(0.012, 0.11, 0.07), { at: [0.27, LOT + 0.36, -0.16] });
  k.add(box(0.1, 0.15, 0.014), dark, { at: [-0.1, LOT, 0.135] });
  for (const z of [-0.2, 0.02]) k.glow(box(0.012, 0.1, 0.06), { at: [0.075, LOT + 0.08, z] });
  k.add(cyl(0.075, 0.085, 0.08, 10), '#a7a4ae', { at: [0.22, LOT, 0.22] });
  k.add(cyl(0.055, 0.055, 0.085, 10), '#4aa6dd', { at: [0.22, LOT, 0.22] });
  for (const x of [0.15, 0.29]) k.add(box(0.016, 0.17, 0.016), '#83593f', { at: [x, LOT, 0.22] });
  k.add(gable(0.2, 0.07, 0.14, 0.006), dark, { at: [0.22, LOT + 0.16, 0.22] });
  tree(k, -0.33, 0.3, 0.8);
  return { ...k.build(), height: 0.95 };
}

/** Only for the ideas page: what Engineering is about. */
function bridge(): Model {
  const k = new Kit();
  k.add(slab(0.92, 0.1, 0.1, 0.012), '#3f9fd6', { at: [0, -0.06, 0] });
  for (const x of [-0.24, 0.24]) {
    k.add(box(0.1, 0.5, 0.06), '#d9583f', { at: [x, 0.02, 0.14] });
    k.add(box(0.1, 0.5, 0.06), '#d9583f', { at: [x, 0.02, -0.14] });
    k.add(box(0.1, 0.05, 0.34), '#d9583f', { at: [x, 0.46, 0] });
  }
  k.add(box(0.98, 0.05, 0.24), '#a9adb4', { at: [0, 0.18, 0] });
  k.add(box(0.98, 0.01, 0.02), '#ffffff', { at: [0, 0.231, 0] });
  for (const z of [-0.14, 0.14]) for (const [x, a, l] of [[-0.36, 0.95, 0.3], [0.36, -0.95, 0.3], [-0.12, -0.95, 0.28], [0.12, 0.95, 0.28]]) k.add(box(0.012, l, 0.012), '#f2ece0', { at: [x - Math.sin(-a) * -0.12, 0.24, z], turn: [0, 0, -a] });
  return { ...k.build(), height: 0.6 };
}

/** A small figure with a hat, a pack and a flag. Afloat, it sits in a boat. */
function scout(color: string, dark: string, afloat: boolean): Model {
  const k = new Kit(0);
  const y = afloat ? 0.02 : 0;
  if (afloat) {
    k.add(box(0.2, 0.08, 0.36, 0.03), '#b0713d', { at: [0, -0.06, 0] });
    k.add(box(0.15, 0.02, 0.3), '#7d4d28', { at: [0, 0.015, 0] });
  } else for (const x of [-0.035, 0.035]) k.add(cyl(0.024, 0.026, 0.1, 7), '#37414d', { at: [x, 0, 0] });
  k.add(cyl(0.052, 0.078, 0.16, 10), color, { at: [0, y + 0.09, 0] });
  k.add(box(0.1, 0.11, 0.06, 0.015), '#8a5c34', { at: [0, y + 0.115, -0.075] });
  k.add(ball(0.066, 2), '#f0c39a', { at: [0, y + 0.305, 0] });
  k.add(cyl(0.115, 0.115, 0.014, 14), '#f3e3b8', { at: [0, y + 0.335, 0] });
  k.add(cyl(0.055, 0.066, 0.055, 12), '#f3e3b8', { at: [0, y + 0.345, 0] });
  k.add(cyl(0.067, 0.068, 0.016, 12), dark, { at: [0, y + 0.349, 0] });
  k.add(cyl(0.008, 0.008, 0.52, 6), '#7d5a3a', { at: [0.11, y, 0.03] });
  k.add(box(0.16, 0.1, 0.012), color, { at: [0.195, y + 0.41, 0.03] });
  return { ...k.build(), height: 0.55 };
}

/** Only for the build bar. */
function roadPiece(): Model {
  const k = new Kit();
  k.add(slab(0.92, 0.1, 0.1, 0.012), '#86cf62', { at: [0, -0.04, 0] });
  k.add(box(0.94, 0.05, 0.36), '#e9e2d2', { at: [0, 0.05, 0] });
  k.add(box(0.94, 0.012, 0.29), '#4a5361', { at: [0, 0.095, 0] });
  for (const x of [-0.3, 0, 0.3]) k.add(box(0.17, 0.006, 0.035), '#ffe08a', { at: [x, 0.107, 0] });
  tree(k, -0.26, -0.32, 1.1);
  tree(k, 0.28, 0.32, 0.9);
  return { ...k.build(), height: 0.5 };
}

const makers: Partial<Record<string, () => Model>> = { road: roadPiece, park, farm, market, lumber, mine, factory, harbor, school, theater, bridge, stall, turbine, boardwalk, fair };
/** Everything around a town center is a little smaller, so that the center stands out. */
const SIZE_OF: Record<string, number> = { shop: 0.86, market: 0.86, lumber: 0.9, mine: 0.9, factory: 0.86, school: 0.86, theater: 0.86, harbor: 0.9, park: 0.92, farm: 0.94, oldhall: 0.86, hall: 1.04, cityhall: 1.04, landmark: 1.04 };
const HOMES = [cottage, townhouse, apartments, tower];
const cache = new Map<string, Model>();

/** Which look a building has. Homes, shops and town centers change as they do better. */
export function lookOf(kind: Kind, o: { level?: number; variant?: number; mayor?: Mayor; earns?: number; town?: 'capital' | 'mine' | 'free' } = {}): string {
  if (kind === 'home') return `home${o.level ?? 1}-${(o.variant ?? 0) % ((o.level ?? 1) === 1 ? 4 : 3)}`;
  if (kind === 'shop') return `shop-${(o.earns ?? 0) >= 6 ? 2 : 1}`;
  // Town centers grow with every milestone. The capital starts one step ahead.
  if (kind === 'hall') return o.town === 'free' ? 'chapel-free' : `${(o.level ?? 1) >= 9 ? 'landmark' : (o.level ?? 1) >= 6 ? 'cityhall' : (o.level ?? 1) >= 3 ? 'hall' : o.town === 'capital' ? 'oldhall' : 'chapel'}-${o.mayor}`;
  return kind;
}

export function model(look: string): Model {
  let m = cache.get(look);
  if (m) return m;
  const [name, arg] = look.split('-');
  if (name.startsWith('home')) m = HOMES[Number(name[4]) - 1](Number(arg));
  else if (name === 'shop') m = shop(Number(arg));
  else if (name === 'hall' || name === 'oldhall') m = hall(arg as Mayor);
  else if (name === 'cityhall') m = cityHall(arg as Mayor);
  else if (name === 'landmark') m = landmark(arg as Mayor);
  else if (name === 'scout' || name === 'boat') m = scout(MAYOR[arg as Mayor].color, MAYOR[arg as Mayor].dark, name === 'boat');
  else if (name === 'chapel') m = arg === 'free' ? chapel('#a58f7a', '#6f5f50') : chapel(MAYOR[arg as Mayor].color, MAYOR[arg as Mayor].dark);
  else m = makers[name]!();
  const size = SIZE_OF[name] ?? (name.startsWith('home') ? 0.86 : 1);
  if (size !== 1) {
    m.body.scale(size, size, size);
    m.windows?.scale(size, size, size);
    m = { ...m, height: m.height * size, smoke: m.smoke?.map(([x, y, z]) => [x * size, y * size, z * size]) };
  }
  cache.set(look, m);
  return m;
}
export { palm, tree };
