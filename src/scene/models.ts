import type * as THREE from 'three';
import { MAYOR, type Kind, type Mayor } from '../game/content';
import { Kit, ball, box, cone, cyl, dome, gable, ring, slab } from './kit';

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

function station(): Model {
  const k = lot('#c9c2b6');
  // Tracks along the front
  k.add(box(0.84, 0.01, 0.2), '#9b8f80', { at: [0, LOT, 0.26] });
  for (let i = 0; i < 9; i++) k.add(box(0.03, 0.012, 0.18), '#7a5a44', { at: [-0.37 + i * 0.093, LOT + 0.006, 0.26] });
  for (const z of [0.2, 0.32]) k.add(box(0.84, 0.014, 0.014), '#d5dade', { at: [0, LOT + 0.018, z] });
  // Train
  k.add(box(0.3, 0.14, 0.13, 0.03), '#2f6fb0', { at: [0.18, LOT + 0.04, 0.26] });
  k.add(box(0.28, 0.14, 0.13, 0.02), '#f1ede2', { at: [-0.14, LOT + 0.04, 0.26] });
  k.glow(box(0.22, 0.045, 0.01), { at: [0.18, LOT + 0.105, 0.326] });
  k.glow(box(0.22, 0.045, 0.01), { at: [-0.14, LOT + 0.105, 0.326] });
  // Hall with a glass arch and clock
  k.add(box(0.74, 0.26, 0.32), '#d98f63', { at: [0, LOT, -0.16] });
  k.add(cyl(0.16, 0.16, 0.72, 16), '#8fb9cf', { at: [0.36, LOT + 0.25, -0.16], turn: [0, 0, Math.PI / 2] });
  k.add(box(0.2, 0.5, 0.2), '#e9a878', { at: [-0.25, LOT, -0.12] });
  k.add(cone(0.16, 0.16, 4), '#4d6473', { at: [-0.25, LOT + 0.5, -0.12], turn: [0, Math.PI / 4, 0] });
  k.glow(cyl(0.06, 0.06, 0.014, 14), { at: [-0.25, LOT + 0.4, -0.02], turn: [Math.PI / 2, 0, 0] });
  k.glow(cyl(0.06, 0.06, 0.014, 14), { at: [-0.15, LOT + 0.4, -0.12], turn: [0, 0, -Math.PI / 2] });
  for (let i = 0; i < 4; i++) k.glow(box(0.07, 0.14, 0.014), { at: [-0.06 + i * 0.115, LOT + 0.05, 0.002] });
  return { ...k.build(), height: 0.76 };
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

function power(): Model {
  const k = lot('#b3b8bd');
  for (const [x, z, s] of [[-0.18, -0.18, 1], [0.2, -0.2, 0.86]]) {
    k.add(cyl(0.12 * s, 0.185 * s, 0.34 * s, 16), '#eef0f1', { at: [x, LOT, z] });
    k.add(cyl(0.14 * s, 0.12 * s, 0.2 * s, 16), '#e3e7e9', { at: [x, LOT + 0.34 * s, z] });
    k.add(cyl(0.143 * s, 0.143 * s, 0.03, 16), '#e5573f', { at: [x, LOT + 0.5 * s, z] });
    k.add(cyl(0.11 * s, 0.11 * s, 0.006, 16), '#7e878d', { at: [x, LOT + 0.54 * s, z] });
  }
  k.add(box(0.4, 0.2, 0.22), '#5f7f95', { at: [-0.13, LOT, 0.2] });
  k.add(box(0.43, 0.03, 0.25), '#e9eef1', { at: [-0.13, LOT + 0.2, 0.2] });
  panes(k, { w: 0.4, d: 0.22, x: -0.13, z: 0.2, y: LOT + 0.07, rows: 1, step: 1, cols: 4, colsX: 2, size: [0.06, 0.08] });
  // Pylon
  for (const [x, z] of [[-0.05, -0.05], [0.05, -0.05], [-0.05, 0.05], [0.05, 0.05]]) k.add(box(0.014, 0.5, 0.014), '#6d767c', { at: [0.27 + x * 0.6, LOT, 0.22 + z * 0.6] });
  for (const y of [0.32, 0.44]) k.add(box(0.22, 0.016, 0.02), '#6d767c', { at: [0.27, LOT + y, 0.22] });
  for (const x of [-0.1, 0.1]) k.add(ball(0.02, 0), '#ffd23c', { at: [0.27 + x, LOT + 0.31, 0.22] });
  return { ...k.build(), smoke: [[-0.18, 0.64, -0.18], [0.2, 0.55, -0.2]], height: 0.65 };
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

function hotel(): Model {
  const k = lot('#e9d9bd');
  k.add(box(0.6, 0.62, 0.3), '#fff3e6', { at: [0, LOT, -0.2] });
  k.add(box(0.26, 0.8, 0.34), '#f29a86', { at: [-0.06, LOT, -0.19] });
  k.add(box(0.3, 0.03, 0.38), '#ffffff', { at: [-0.06, LOT + 0.8, -0.19] });
  k.add(box(0.63, 0.03, 0.33), '#f29a86', { at: [0, LOT + 0.62, -0.2] });
  for (let r = 0; r < 4; r++) {
    for (const x of [-0.24, 0.13, 0.24]) k.glow(box(0.06, 0.08, 0.012), { at: [x, LOT + 0.08 + r * 0.14, -0.046] });
    for (const x of [-0.12, 0]) k.glow(box(0.06, 0.08, 0.012), { at: [x, LOT + 0.16 + r * 0.15, -0.016] });
    for (const z of [-0.27, -0.14]) k.glow(box(0.012, 0.08, 0.06), { at: [0.304, LOT + 0.08 + r * 0.14, z] });
  }
  // Pool with loungers and palms
  k.add(box(0.4, 0.016, 0.24), '#ffffff', { at: [0.06, LOT, 0.2] });
  k.add(box(0.35, 0.02, 0.19), '#46c3e0', { at: [0.06, LOT, 0.2] });
  for (const x of [-0.06, 0.06, 0.18]) k.add(box(0.05, 0.02, 0.09), '#f5b72e', { at: [x, LOT + 0.02, 0.36] });
  for (const [x, z] of [[-0.27, 0.2], [0.33, 0.06]]) palm(k, x, z, 0.8);
  return { ...k.build(), height: 0.9 };
}

function palm(k: Kit, x: number, z: number, s = 1, y = LOT) {
  k.add(cyl(0.014 * s, 0.022 * s, 0.3 * s, 6), '#a9805a', { at: [x, y, z], turn: [0.08, 0, -0.1] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.add(box(0.17 * s, 0.012, 0.05 * s), i % 2 ? '#4fa85a' : '#63ba66', { at: [x + 0.03 * s + Math.cos(a) * 0.07 * s, y + 0.29 * s, z + Math.sin(a) * 0.07 * s + 0.02 * s], turn: [0, -a, -0.45] });
  }
}

function outpost(): Model {
  const k = lot('#b9a27c', 0.6);
  for (const [x, z] of [[-0.1, -0.1], [0.1, -0.1], [-0.1, 0.1], [0.1, 0.1]]) k.add(box(0.03, 0.42, 0.03), '#9a6a43', { at: [x, LOT, z] });
  k.add(box(0.3, 0.03, 0.3), '#c08a58', { at: [0, LOT + 0.4, 0] });
  k.add(box(0.22, 0.14, 0.22), '#d6a765', { at: [0, LOT + 0.43, 0] });
  k.add(cone(0.22, 0.14, 4), '#4d6473', { at: [0, LOT + 0.57, 0], turn: [0, Math.PI / 4, 0] });
  k.glow(box(0.1, 0.06, 0.012), { at: [0, LOT + 0.48, 0.108] });
  k.glow(box(0.012, 0.06, 0.1), { at: [0.108, LOT + 0.48, 0] });
  for (const y of [0.1, 0.2, 0.3]) k.add(box(0.1, 0.016, 0.02), '#7e573a', { at: [0, LOT + y, 0.12] });
  return { ...k.build(), height: 0.78 };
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

function lighthouse(): Model {
  const k = new Kit(0.15);
  for (const [x, z, r] of [[0, 0, 0.34], [0.22, 0.14, 0.16], [-0.2, 0.18, 0.18], [0.1, -0.24, 0.18]]) k.add(ball(r, 1), '#8f8d99', { at: [x, SEA, z], scale: [1, 0.55, 1] });
  for (let i = 0; i < 5; i++) k.add(cyl(0.135 - (i + 1) * 0.012, 0.135 - i * 0.012, 0.15, 14), i % 2 ? '#e5473a' : '#ffffff', { at: [0, 0.06 + i * 0.15, 0] });
  k.add(cyl(0.12, 0.12, 0.025, 14), '#3d4a55', { at: [0, 0.81, 0] });
  k.glow(cyl(0.06, 0.06, 0.1, 10), { at: [0, 0.835, 0] });
  k.add(cone(0.1, 0.1, 12), '#e5473a', { at: [0, 0.935, 0] });
  k.add(box(0.2, 0.13, 0.16), '#ffffff', { at: [0.22, 0.05, 0.08] });
  k.add(gable(0.23, 0.08, 0.2, 0.006), '#2f7fc4', { at: [0.22, 0.18, 0.08] });
  return { ...k.build(), height: 1.05 };
}

function bazaar(): Model {
  const k = lot('#f0d9a4');
  k.add(box(0.7, 0.26, 0.62), '#f7e3bb', { at: [0, LOT, -0.03] });
  k.add(box(0.74, 0.04, 0.66), '#d99a35', { at: [0, LOT + 0.26, -0.03] });
  for (const [x, z, r, c] of [[-0.17, -0.16, 0.16, '#2f8f9f'], [0.18, -0.18, 0.14, '#d9503f'], [0.02, 0.1, 0.17, '#f0a92a']] as const) {
    k.add(cyl(r, r, 0.05, 14), '#fff8ec', { at: [x, LOT + 0.29, z] });
    k.add(dome(r), c, { at: [x, LOT + 0.34, z], scale: [1, 1.2, 1] });
    k.add(cone(0.02, 0.1, 6), '#f5d04a', { at: [x, LOT + 0.33 + r * 1.2, z] });
  }
  for (const x of [-0.22, 0, 0.22]) {
    k.glow(box(0.12, 0.13, 0.014), { at: [x, LOT + 0.01, 0.283] });
    k.glow(cyl(0.06, 0.06, 0.014, 12), { at: [x, LOT + 0.14, 0.276], turn: [Math.PI / 2, 0, 0] });
  }
  for (const z of [-0.2, 0.02]) k.glow(box(0.014, 0.15, 0.12), { at: [0.353, LOT + 0.02, z] });
  awning(k, 0, LOT + 0.22, 0.29, 0.68, '#8a4fd6');
  return { ...k.build(), height: 0.7 };
}

function foundry(): Model {
  const k = lot('#8d8a88');
  k.add(box(0.44, 0.34, 0.5), '#5a6570', { at: [-0.16, LOT, -0.04] });
  k.add(box(0.48, 0.04, 0.54), '#3f4850', { at: [-0.16, LOT + 0.34, -0.04] });
  k.add(cyl(0.13, 0.17, 0.52, 14), '#a8543c', { at: [0.2, LOT, -0.14] });
  k.add(cyl(0.15, 0.13, 0.08, 14), '#7e3b2a', { at: [0.2, LOT + 0.52, -0.14] });
  k.glow(cyl(0.11, 0.11, 0.01, 14), { at: [0.2, LOT + 0.595, -0.14] });
  for (const y of [0.14, 0.32]) k.add(cyl(0.166 - y * 0.06, 0.17 - y * 0.06, 0.03, 14), '#3f4850', { at: [0.2, LOT + y, -0.14] });
  k.glow(box(0.2, 0.16, 0.014), { at: [-0.16, LOT + 0.02, 0.213] });
  k.add(cyl(0.035, 0.045, 0.72, 8), '#4a545d', { at: [-0.28, LOT, -0.2] });
  k.add(cyl(0.035, 0.045, 0.62, 8), '#4a545d', { at: [-0.12, LOT, -0.2] });
  // A stream of hot metal
  k.glow(box(0.05, 0.02, 0.26), { at: [0.2, LOT, 0.14] });
  k.add(box(0.16, 0.08, 0.12), '#3f4850', { at: [0.2, LOT, 0.3] });
  k.glow(box(0.12, 0.014, 0.08), { at: [0.2, LOT + 0.075, 0.3] });
  return { ...k.build(), smoke: [[-0.28, 0.8, -0.2], [0.2, 0.7, -0.14]], height: 0.8 };
}

function conservatory(): Model {
  const k = lot('#9ad07a');
  k.add(box(0.7, 0.05, 0.5), '#f6efe4', { at: [0, LOT, -0.08] });
  k.add(box(0.64, 0.2, 0.44), '#bfe6e2', { at: [0, LOT + 0.05, -0.08] });
  k.add(cyl(0.22, 0.22, 0.62, 16), '#d3f1ee', { at: [0.31, LOT + 0.24, -0.08], turn: [0, 0, Math.PI / 2] });
  k.add(dome(0.2), '#e4f8f5', { at: [0, LOT + 0.36, -0.08], scale: [1, 1.25, 1] });
  for (let i = 0; i <= 5; i++) {
    const x = -0.31 + i * 0.124;
    k.add(ring(0.223, 0.009, Math.PI), '#ffffff', { at: [x, LOT + 0.24, -0.08], turn: [0, Math.PI / 2, 0] });
    k.add(box(0.016, 0.2, 0.016), '#ffffff', { at: [x, LOT + 0.05, 0.142] });
  }
  for (let i = 0; i < 5; i++) k.glow(box(0.08, 0.13, 0.01), { at: [-0.248 + i * 0.124, LOT + 0.08, 0.142] });
  k.add(ball(0.03), '#f5b72e', { at: [0, LOT + 0.62, -0.08] });
  for (const [x, c] of [[-0.28, '#8a4fd6'], [-0.14, '#f29ab8'], [0.14, '#ffd15c'], [0.28, '#8a4fd6']] as const) {
    k.add(box(0.12, 0.03, 0.08), '#8b6248', { at: [x, LOT, 0.28] });
    for (const a of [-0.03, 0.03]) k.add(ball(0.032, 0), c, { at: [x + a, LOT + 0.05, 0.28] });
  }
  return { ...k.build(), height: 0.72 };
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

const makers: Partial<Record<Kind, () => Model>> = {
  park, farm, market, station, lumber, mine, factory, power, harbor, hotel, outpost, school, theater, lighthouse, bazaar, foundry, conservatory,
};
const HOMES = [cottage, townhouse, apartments, tower];
const cache = new Map<string, Model>();

/** Which look a building has. Homes and shops change as they do better. */
export function lookOf(kind: Kind, o: { level?: number; variant?: number; mayor?: Mayor; earns?: number }): string {
  if (kind === 'home') return `home${o.level ?? 1}-${(o.variant ?? 0) % ((o.level ?? 1) === 1 ? 4 : 3)}`;
  if (kind === 'shop') return `shop-${(o.earns ?? 0) >= 4 ? 2 : 1}`;
  if (kind === 'hall') return `hall-${o.mayor}`;
  return kind;
}

export function model(look: string): Model {
  let m = cache.get(look);
  if (m) return m;
  const [name, arg] = look.split('-');
  if (name.startsWith('home')) m = HOMES[Number(name[4]) - 1](Number(arg));
  else if (name === 'shop') m = shop(Number(arg));
  else if (name === 'hall') m = hall(arg as Mayor);
  else m = makers[name as Kind]!();
  cache.set(look, m);
  return m;
}
export { palm, tree };
