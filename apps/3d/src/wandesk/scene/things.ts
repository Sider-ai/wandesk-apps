// The ready-made things: each builds its parts for a given size, stands on z = 0 and faces the viewer (-Y).
// `main` is the part that takes `color`, `accent` the one that takes `accent`.
import type { Part, V3 } from './parts';

export interface ThingOptions {
  /** width, depth, height */
  w: number;
  d: number;
  h: number;
  main: string;
  accent: string;
  /** shelves of a shelf, drawers of a cabinet… */
  levels?: number;
}

export interface ThingLight {
  color: string;
  /** watts */
  power: number;
  /** height as a share of the thing's height */
  at: number;
}

export interface Thing {
  about: string;
  size: V3;
  main: string;
  accent?: string;
  parts(o: ThingOptions): Part[];
  /** free space it needs around it */
  clear?: number;
  /** something to sit on: it should face a table, a fire, a screen… */
  seat?: boolean;
  /** lies flat: other things may stand on it */
  flat?: boolean;
  /** height of its underside on a wall */
  wall?: number;
  /** hangs from the ceiling */
  hang?: boolean;
  light?: ThingLight;
  /** several of them look better when they are not identical */
  natural?: boolean;
}

const box = (size: V3, at: V3, material: string, more: Partial<Part> = {}): Part => ({ shape: 'box', size, at, material, ...more });
const cyl = (width: number, h: number, at: V3, material: string, more: Partial<Part> = {}): Part => ({ shape: 'cylinder', size: [width, width, h], at, material, ...more });
const cone = (width: number, h: number, at: V3, material: string, more: Partial<Part> = {}): Part => ({ shape: 'cone', size: [width, width, h], at, material, ...more });
const ball = (size: V3, at: V3, material: string, more: Partial<Part> = {}): Part => ({ shape: 'sphere', size, at, material, ...more });
const soft = (size: V3, at: V3, material: string, more: Partial<Part> = {}): Part => ({ shape: 'cushion', size, at, material, ...more });
const bar = (from: V3, to: V3, width: number, material: string, more: Partial<Part> = {}): Part => ({ shape: 'bar', from, to, width, material, ...more });
const sheet = (points: V3[], material: string): Part => ({ shape: 'sheet', points, material });
const turned = (profile: [number, number][], at: V3, material: string, more: Partial<Part> = {}): Part => ({ shape: 'turned', profile, at, material, ...more });
/** The same part on the four corners of a w × d rectangle. */
const corners = (w: number, d: number, part: (x: number, y: number) => Part): Part[] => [part(-w / 2, -d / 2), part(w / 2, -d / 2), part(w / 2, d / 2), part(-w / 2, d / 2)];
const each = (n: number, part: (i: number) => Part | Part[]): Part[] => Array.from({ length: n }, (_, i) => part(i)).flat();

const table = ({ w, d, h, main, accent }: ThingOptions): Part[] => {
  const leg = Math.min(0.08, w / 8, d / 8);
  return [box([w, d, 0.04], [0, 0, h - 0.04], main), box([w - leg * 2, d - leg * 2, 0.07], [0, 0, h - 0.11], accent), ...corners(w - leg * 1.5, d - leg * 1.5, (x, y) => box([leg, leg, h - 0.04], [x, y, 0], accent))];
};

export const THINGS: Record<string, Thing> = {
  // outdoors
  tent: {
    about: 'ridge tent, open at the front',
    size: [2.2, 2.6, 1.6],
    main: 'canvas',
    accent: 'darkwood',
    clear: 0.5,
    parts({ w, d, h, main, accent }) {
      const x = w / 2,
        y = d / 2,
        z = h - 0.05;
      const flap = 0.42;
      return [
        sheet([[-x, -y, 0.02], [-x, y, 0.02], [0, y, z], [0, -y, z]], main),
        sheet([[x, y, 0.02], [x, -y, 0.02], [0, -y, z], [0, y, z]], main),
        sheet([[x, y, 0.02], [-x, y, 0.02], [0, y, z]], main),
        // the door flaps are folded back
        sheet([[-x, -y, 0.02], [-x * flap, -y - 0.12, 0.02], [0, -y, z]], main),
        sheet([[x * flap, -y - 0.12, 0.02], [x, -y, 0.02], [0, -y, z]], main),
        box([w * 0.94, d * 0.98, 0.04], [0, 0, 0], 'fabric #4b4038'),
        soft([w * 0.36, d * 0.72, 0.14], [-w * 0.2, 0, 0.04], 'fabric #48708c'),
        bar([0, -y, 0], [0, -y, h], 0.05, accent),
        bar([0, y, 0], [0, y, h], 0.05, accent),
        bar([0, -y - 0.12, z], [0, y + 0.12, z], 0.045, accent),
        ...[-1, 1].flatMap((s) => [bar([0, s * y, z], [0, s * (y + 0.75), 0], 0.015, 'white', { sides: 4 }), bar([0, s * (y + 0.75), 0.1], [0, s * (y + 0.8), 0], 0.03, accent, { sides: 4 })]),
      ];
    },
  },
  campfire: {
    about: 'ring of stones, logs, flames and a warm light',
    size: [1, 1, 0.75],
    main: 'stone',
    accent: 'bark',
    clear: 0.8,
    light: { color: '#ff9a45', power: 160, at: 0.95 },
    parts({ w, h, main, accent }) {
      const flame = (width: number, height: number, at: V3, m: string) => turned([[0, 0], [width * 0.42, height * 0.12], [width * 0.5, height * 0.3], [width * 0.3, height * 0.6], [width * 0.1, height * 0.85], [0, height]], at, m, { sides: 7 });
      return [
        { ...ball([w * 0.24, w * 0.2, w * 0.17], [0, 0, 0], main, { sides: 7 }), repeat: { count: 10, ring: w * 0.4 } },
        cyl(w * 0.62, 0.03, [0, 0, 0], 'black'),
        { ...bar([0, w * 0.28, 0.04], [0, -w * 0.02, h * 0.52], w * 0.09, accent), repeat: { count: 5, ring: 0.001 } },
        flame(w * 0.4, h * 0.95, [0, 0, 0.05], 'flame'),
        flame(w * 0.26, h * 0.62, [w * 0.13, -w * 0.08, 0.05], 'flame #ffb02e'),
        flame(w * 0.24, h * 0.55, [-w * 0.13, -w * 0.05, 0.05], 'ember'),
        flame(w * 0.18, h * 0.5, [0, -w * 0.14, 0.05], 'flame #ffd75a'),
      ];
    },
  },
  pine: {
    about: 'conifer',
    size: [1.7, 1.7, 3.4],
    main: 'pine',
    accent: 'bark',
    natural: true,
    parts: ({ w, h, main, accent }) => [cyl(w * 0.13, h * 0.3, [0, 0, 0], accent, { taper: 0.8, sides: 8 }), ...each(4, (i) => cone(w * (1 - i * 0.2), h * 0.36, [0, 0, h * (0.17 + i * 0.157)], main, { sides: 10, turn: i * 20 }))],
  },
  tree: {
    about: 'leafy tree with a round crown',
    size: [2.4, 2.4, 3.4],
    main: 'leaves',
    accent: 'bark',
    natural: true,
    parts: ({ w, h, main, accent }) => [
      cyl(w * 0.12, h * 0.55, [0, 0, 0], accent, { taper: 0.6, sides: 8 }),
      ball([w * 0.72, w * 0.72, h * 0.5], [0, 0, h * 0.5], main, { sides: 10 }),
      ball([w * 0.55, w * 0.55, h * 0.36], [w * 0.22, w * 0.05, h * 0.42], main, { sides: 9 }),
      ball([w * 0.55, w * 0.55, h * 0.36], [-w * 0.2, w * 0.12, h * 0.46], main, { sides: 9 }),
      ball([w * 0.5, w * 0.5, h * 0.32], [-w * 0.04, -w * 0.24, h * 0.43], main, { sides: 9 }),
    ],
  },
  palm: {
    about: 'palm tree',
    size: [2.8, 2.8, 3.6],
    main: 'leaves',
    accent: 'bark',
    natural: true,
    parts: ({ w, h, main, accent }) => [
      bar([0, 0, 0], [0.12, 0, h * 0.5], 0.24, accent, { taper: 0.8 }),
      bar([0.12, 0, h * 0.48], [0, 0, h * 0.9], 0.19, accent, { taper: 0.8 }),
      ...each(8, (i) => {
        const a = (i / 8) * 2 * Math.PI,
          c = Math.cos(a),
          s = Math.sin(a),
          at = (r: number, side: number, z: number): V3 => [c * r - s * side, s * r + c * side, z];
        return [
          sheet([at(0, 0, h * 0.89), at(w * 0.25, -w * 0.09, h * 0.95), at(w * 0.27, 0, h)], main),
          sheet([at(0, 0, h * 0.89), at(w * 0.27, 0, h), at(w * 0.25, w * 0.09, h * 0.95)], main),
          sheet([at(w * 0.27, 0, h), at(w * 0.25, -w * 0.09, h * 0.95), at(w * 0.5, 0, h * 0.78)], main),
          sheet([at(w * 0.27, 0, h), at(w * 0.5, 0, h * 0.78), at(w * 0.25, w * 0.09, h * 0.95)], main),
        ];
      }),
    ],
  },
  bush: { about: 'shrub', size: [1, 0.9, 0.7], main: 'leaves', natural: true, parts: ({ w, d, h, main }) => [ball([w * 0.7, d * 0.75, h], [0, 0, -h * 0.06], main, { sides: 9 }), ball([w * 0.5, d * 0.6, h * 0.7], [w * 0.25, 0, -h * 0.05], main, { sides: 8 }), ball([w * 0.5, d * 0.6, h * 0.75], [-w * 0.25, d * 0.08, -h * 0.05], main, { sides: 8 })] },
  grass: { about: 'tuft of grass', size: [0.4, 0.4, 0.3], main: 'grass', natural: true, parts: ({ w, h, main }) => each(9, (i) => cone(w * 0.1, h * (0.6 + 0.4 * ((i * 0.37) % 1)), [Math.cos(i * 2.4) * w * 0.05 * Math.sqrt(i * 3), Math.sin(i * 2.4) * w * 0.05 * Math.sqrt(i * 3), 0], main, { sides: 4, tilt: [Math.sin(i * 2.4) * -18, Math.cos(i * 2.4) * 18] })) },
  flower: { about: 'flower on a stem', size: [0.18, 0.18, 0.4], main: 'plastic #e4577a', accent: 'leaves', natural: true, parts: ({ w, h, main, accent }) => [bar([0, 0, 0], [0, 0, h * 0.9], 0.015, accent, { sides: 5 }), { ...ball([w * 0.4, w * 0.5, h * 0.06], [0, 0, h * 0.87], main, { sides: 7 }), repeat: { count: 6, ring: w * 0.27 } }, ball([w * 0.35, w * 0.35, h * 0.12], [0, 0, h * 0.86], 'gold', { sides: 8 })] },
  rock: { about: 'boulder', size: [0.8, 0.65, 0.45], main: 'stone', natural: true, parts: ({ w, d, h, main }) => [ball([w, d, h * 1.15], [0, 0, -h * 0.15], main, { sides: 6 })] },
  log: { about: 'log lying down, to sit on', size: [1.5, 0.35, 0.35], main: 'bark', accent: 'wood #c79a63', parts: ({ w, h, main, accent }) => [bar([-w / 2, 0, h / 2], [w / 2, 0, h / 2], h, main, { sides: 10 }), bar([-w / 2 - 0.005, 0, h / 2], [w / 2 + 0.005, 0, h / 2], h * 0.82, accent, { sides: 10 })] },
  firewood: { about: 'stack of logs', size: [0.7, 0.5, 0.45], main: 'bark', accent: 'wood #c79a63', parts: ({ w, d, h, main, accent }) => [[0, 3], [1, 2], [2, 1]].flatMap(([row, n]) => each(n, (i) => { const r = h / 2.75, x = (i - (n - 1) / 2) * r * 1.02, z = r / 2 + row * r * 0.87; return [bar([x, -d / 2, z], [x, d / 2, z], Math.min(r, w / 3), main, { sides: 8 }), bar([x, -d / 2 - 0.005, z], [x, d / 2 + 0.005, z], Math.min(r, w / 3) * 0.78, accent, { sides: 8 })]; })) },
  fence: { about: 'wooden fence section', size: [2, 0.1, 1], main: 'wood', parts: ({ w, d, h, main }) => [...[0.25, 0.7].map((z) => box([w, d * 0.35, 0.09], [0, d * 0.3, h * z], main)), ...each(Math.max(2, Math.round(w / 0.25)), (i) => { const n = Math.max(2, Math.round(w / 0.25)); return box([0.12, d * 0.3, h * 0.96], [-w / 2 + 0.07 + ((w - 0.14) * i) / (n - 1), -d * 0.05, 0], main); })] },
  bench: { about: 'park bench', size: [1.5, 0.6, 0.85], main: 'wood', accent: 'blackmetal', seat: true, parts: ({ w, d, h, main, accent }) => [...each(4, (i) => box([w, d * 0.19, 0.035], [0, -d * 0.38 + i * d * 0.22, h * 0.5], main)), ...each(2, (i) => box([w, 0.03, h * 0.15], [0, d * 0.44, h * (0.62 + i * 0.2)], main)), ...[-1, 1].flatMap((s) => [box([0.05, d * 0.85, 0.05], [s * w * 0.42, 0, h * 0.45], accent), box([0.05, 0.05, h * 0.47], [s * w * 0.42, -d * 0.4, 0], accent), box([0.05, 0.05, h * 0.98], [s * w * 0.42, d * 0.47, 0], accent)])] },
  streetlamp: { about: 'street lamp', size: [0.5, 0.5, 3.4], main: 'blackmetal', accent: 'light', light: { color: '#ffd9a0', power: 250, at: 0.9 }, parts: ({ w, h, main, accent }) => [cyl(w * 0.6, h * 0.07, [0, 0, 0], main, { taper: 0.6 }), cyl(w * 0.2, h * 0.84, [0, 0, h * 0.05], main, { taper: 0.6 }), cyl(w * 0.5, h * 0.12, [0, 0, h * 0.86], accent, { taper: 1.35, sides: 6 }), cone(w, h * 0.06, [0, 0, h * 0.94], main, { sides: 6 })] },
  house: {
    about: 'small house with a gable roof, door and windows',
    size: [5, 6, 4.4],
    main: 'plaster',
    accent: 'brick',
    clear: 0.5,
    parts({ w, d, h, main, accent }) {
      const wall = h * 0.58;
      const win = (x: number, y: number, z: number, across: boolean): Part[] => [box(across ? [0.06, 1, 1] : [1, 0.06, 1], [x, y, z], 'white'), box(across ? [0.1, 0.8, 0.8] : [0.8, 0.1, 0.8], [x, y, z + 0.1], 'glass #7fa3b8')];
      return [box([w * 0.9, d * 0.92, wall], [0, 0, 0], main), { shape: 'roof', size: [w * 0.9, d * 0.92, h * 0.38], at: [0, 0, wall], material: main }, ...[-1, 1].map((s): Part => sheet([[0, -d / 2, h], [0, d / 2, h], [(s * w) / 2, d / 2, wall - 0.1], [(s * w) / 2, -d / 2, wall - 0.1]], accent)), box([w * 0.13, w * 0.13, h * 0.24], [w * 0.2, d * 0.2, h * 0.76], accent), box([0.95, 0.08, 2], [0, -d * 0.46, 0], 'darkwood'), ball([0.07, 0.07, 0.07], [0.35, -d * 0.475, 0.95], 'gold'), ...[-1, 1].flatMap((s) => [...win(s * w * 0.3, -d * 0.46, wall * 0.38, false), ...win(s * w * 0.45, -d * 0.2, wall * 0.38, true), ...win(s * w * 0.45, d * 0.2, wall * 0.38, true)])];
    },
  },
  car: {
    about: 'compact car, its front toward the viewer',
    size: [1.8, 4.1, 1.45],
    main: 'plastic #c23b34',
    accent: 'glass #28353f',
    clear: 0.3,
    parts({ w, d, h, main, accent }) {
      return [soft([w, d, h * 0.42], [0, 0, h * 0.18], main), soft([w * 0.86, d * 0.56, h * 0.5], [0, d * 0.06, h * 0.49], accent), soft([w * 0.8, d * 0.4, 0.06], [0, d * 0.07, h * 0.96], main), ...[-1, 1].flatMap((s) => [...[-1, 1].flatMap((e) => [bar([s * w * 0.38, e * d * 0.31, h * 0.22], [s * w * 0.5, e * d * 0.31, h * 0.22], h * 0.44, 'rubber', { sides: 18 }), bar([s * w * 0.49, e * d * 0.31, h * 0.22], [s * w * 0.505, e * d * 0.31, h * 0.22], h * 0.26, 'metal', { sides: 14 })]), ball([w * 0.16, 0.08, h * 0.12], [s * w * 0.34, -d * 0.485, h * 0.38], 'light #fff2cf'), ball([w * 0.16, 0.08, h * 0.1], [s * w * 0.34, d * 0.485, h * 0.38], 'ember #c01818')]), box([w * 0.4, 0.05, h * 0.09], [0, -d * 0.495, h * 0.25], 'black')];
    },
  },

  // seats
  chair: { about: 'dining chair', size: [0.45, 0.5, 0.88], main: 'wood', seat: true, parts: ({ w, d, h, main }) => [box([w, d * 0.92, 0.04], [0, -d * 0.03, h * 0.5], main), ...corners(w * 0.86, d * 0.8, (x, y) => box([0.04, 0.04, y > 0 ? h : h * 0.5], [x, y, 0], main)), box([w * 0.82, 0.025, h * 0.13], [0, d * 0.4, h * 0.84], main), box([w * 0.82, 0.025, h * 0.09], [0, d * 0.4, h * 0.66], main)] },
  'folding-chair': {
    about: 'camping chair: crossed legs and a fabric seat',
    size: [0.6, 0.6, 0.85],
    main: 'canvas #3f6f8f',
    accent: 'metal',
    seat: true,
    parts({ w, d, h, main, accent }) {
      const x = w * 0.46,
        f = -d * 0.44,
        b = d * 0.3;
      return [
        ...[-1, 1].flatMap((s) => [bar([s * x, f, 0], [s * x, b, h * 0.52], 0.03, accent), bar([s * x, b, 0], [s * x, f, h * 0.52], 0.03, accent), bar([s * x, b, h * 0.45], [s * x, d * 0.46, h], 0.03, accent), bar([s * x, f, h * 0.5], [s * x, f, h * 0.72], 0.025, accent), box([0.06, d * 0.8, 0.025], [s * x, -d * 0.06, h * 0.72], 'darkwood')]),
        bar([-x, f, h * 0.52], [x, f, h * 0.52], 0.03, accent),
        bar([-x, b, 0.02], [x, b, 0.02], 0.025, accent),
        bar([-x, f, 0.02], [x, f, 0.02], 0.025, accent),
        box([x * 2, d * 0.76, 0.03], [0, -d * 0.06, h * 0.49], main),
        sheet([[-x, b + 0.02, h * 0.56], [x, b + 0.02, h * 0.56], [x, d * 0.46, h * 0.99], [-x, d * 0.46, h * 0.99]], main),
      ];
    },
  },
  stool: { about: 'round stool', size: [0.38, 0.38, 0.46], main: 'wood', accent: 'darkwood', seat: true, parts: ({ w, h, main, accent }) => [cyl(w, 0.05, [0, 0, h - 0.05], main), ...corners(w * 0.42, w * 0.42, (x, y) => bar([x * 1.7, y * 1.7, 0], [x, y, h - 0.05], 0.035, accent))] },
  armchair: { about: 'upholstered armchair', size: [0.9, 0.85, 0.85], main: 'fabric', accent: 'darkwood', seat: true, clear: 0.05, parts: (o) => sofa(o, 1) },
  sofa: { about: 'sofa', size: [2.1, 0.9, 0.82], main: 'fabric', accent: 'darkwood', seat: true, clear: 0.05, parts: (o) => sofa(o, Math.max(2, Math.round(o.w / 0.75))) },

  // furniture
  table: { about: 'four-legged table', size: [1.4, 0.8, 0.75], main: 'wood', accent: 'wood', parts: table },
  'coffee-table': { about: 'low table', size: [1, 0.55, 0.4], main: 'wood', accent: 'darkwood', parts: table },
  'round-table': { about: 'round table on one foot', size: [1, 1, 0.75], main: 'wood', accent: 'darkwood', parts: ({ w, h, main, accent }) => [cyl(w, 0.04, [0, 0, h - 0.04], main, { sides: 28 }), cyl(0.1, h - 0.06, [0, 0, 0.02], accent), cyl(w * 0.5, 0.04, [0, 0, 0], accent, { taper: 0.6 })] },
  desk: { about: 'desk with drawers', size: [1.3, 0.65, 0.75], main: 'wood', accent: 'white', parts: ({ w, d, h, main, accent }) => [box([w, d, 0.035], [0, 0, h - 0.035], main), box([w * 0.3, d * 0.9, h - 0.12], [w * 0.33, d * 0.02, 0.08], accent), ...each(3, (i) => [box([w * 0.27, 0.02, (h - 0.12) / 3 - 0.02], [w * 0.33, -d * 0.44, 0.09 + (i * (h - 0.12)) / 3], accent), box([w * 0.1, 0.03, 0.015], [w * 0.33, -d * 0.46, 0.08 + ((i + 0.6) * (h - 0.12)) / 3], 'blackmetal')]), box([0.04, 0.04, h - 0.03], [-w * 0.47, -d * 0.44, 0], main), box([0.04, 0.04, h - 0.03], [-w * 0.47, d * 0.44, 0], main), box([w * 0.3, d * 0.85, 0.08], [w * 0.33, d * 0.03, 0], 'black')] },
  bed: { about: 'double bed, its head at the back', size: [1.6, 2.1, 1], main: 'fabric #6f86a0', accent: 'wood', clear: 0.05, parts: ({ w, d, h, main, accent }) => [box([w, d, h * 0.22], [0, 0, h * 0.1], accent), box([w, 0.06, h], [0, d / 2 - 0.03, 0], accent), ...corners(w * 0.92, d * 0.92, (x, y) => box([0.07, 0.07, h * 0.12], [x, y, 0], accent)), soft([w * 0.96, d * 0.95, h * 0.26], [0, -0.03, h * 0.3], 'white'), soft([w, d * 0.68, h * 0.27], [0, -d * 0.15, h * 0.33], main), ...[-1, 1].map((s) => soft([w * 0.42, d * 0.18, h * 0.16], [s * w * 0.23, d * 0.34, h * 0.5], 'white'))] },
  shelf: {
    about: 'open shelves (levels: how many boards)',
    size: [1.2, 0.35, 1.8],
    main: 'wood',
    parts({ w, d, h, main, levels = 4 }) {
      const t = 0.03;
      const step = (h - t - 0.06) / levels;
      return [...[-1, 1].map((s) => box([t, d, h], [s * (w - t) * 0.5, 0, 0], main)), box([w - t * 2, 0.012, h - 0.06], [0, d / 2 - 0.006, 0.06], main), box([w - t * 2, d, t], [0, 0, h - t], main), { ...box([w - t * 2, d - 0.012, t], [0, -0.006, 0.06], main), repeat: { count: levels, step: [0, 0, step] } }];
    },
  },
  cabinet: { about: 'cabinet with doors', size: [1, 0.42, 0.85], main: 'wood', accent: 'blackmetal', parts: ({ w, d, h, main, accent }) => cabinet(w, d, h, main, accent) },
  wardrobe: { about: 'tall wardrobe', size: [1.2, 0.6, 2.1], main: 'wood', accent: 'blackmetal', parts: ({ w, d, h, main, accent }) => cabinet(w, d, h, main, accent) },
  nightstand: { about: 'bedside table', size: [0.45, 0.4, 0.5], main: 'wood', accent: 'blackmetal', parts: ({ w, d, h, main, accent }) => [box([w, d, 0.03], [0, 0, h - 0.03], main), box([w * 0.94, d * 0.92, h * 0.7], [0, 0.01, h * 0.24], main), ...each(2, (i) => [box([w * 0.86, 0.02, h * 0.29], [0, -d * 0.47, h * (0.28 + i * 0.33)], main), ball([0.03, 0.03, 0.03], [0, -d * 0.5, h * (0.4 + i * 0.33)], accent)]), ...corners(w * 0.85, d * 0.8, (x, y) => box([0.035, 0.035, h * 0.25], [x, y, 0], main))] },
  counter: { about: 'counter or bar', size: [1.8, 0.65, 1], main: 'marble', accent: 'wood', parts: ({ w, d, h, main, accent }) => [box([w, d, 0.05], [0, 0, h - 0.05], main), box([w * 0.96, d * 0.86, h - 0.13], [0, 0.02, 0.08], accent), box([w * 0.9, d * 0.8, 0.08], [0, 0.03, 0], 'black'), ...each(Math.max(2, Math.round(w / 0.4)), (i) => { const n = Math.max(2, Math.round(w / 0.4)); return box([(w * 0.92) / n - 0.03, 0.02, h - 0.25], [(((i + 0.5) / n) - 0.5) * w * 0.92, -d * 0.43 + 0.02, 0.13], accent); })] },
  pedestal: { about: 'plinth to show something on', size: [0.45, 0.45, 0.9], main: 'white', parts: ({ w, d, h, main }) => [box([w, d, h], [0, 0, 0], main)] },
  podium: { about: 'round, low display stand', size: [0.8, 0.8, 0.2], main: 'white', parts: ({ w, d, h, main }) => [{ shape: 'cylinder', size: [w, d, h], material: main, sides: 48 }] },

  // lamps
  lantern: { about: 'camping lantern', size: [0.18, 0.18, 0.34], main: 'blackmetal', accent: 'light', light: { color: '#ffc27a', power: 25, at: 0.75 }, parts: ({ w, h, main, accent }) => [cyl(w, h * 0.16, [0, 0, 0], main, { taper: 0.85 }), cyl(w * 0.72, h * 0.42, [0, 0, h * 0.16], accent), ...corners(w * 0.6, w * 0.6, (x, y) => bar([x, y, h * 0.14], [x, y, h * 0.6], 0.012, main, { sides: 5 })), cyl(w * 0.95, h * 0.12, [0, 0, h * 0.58], main, { taper: 0.5 }), bar([-w * 0.3, 0, h * 0.66], [-w * 0.2, 0, h * 0.98], 0.012, main), bar([w * 0.3, 0, h * 0.66], [w * 0.2, 0, h * 0.98], 0.012, main), bar([-w * 0.21, 0, h * 0.98], [w * 0.21, 0, h * 0.98], 0.014, main)] },
  'table-lamp': { about: 'lamp with a shade', size: [0.3, 0.3, 0.48], main: 'light #ffe2b5', accent: 'ceramic #58707a', light: { color: '#ffd2a0', power: 20, at: 0.8 }, parts: ({ w, h, main, accent }) => [turned([[0, 0], [w * 0.28, 0], [w * 0.34, h * 0.16], [w * 0.22, h * 0.36], [w * 0.05, h * 0.45], [w * 0.05, h * 0.6], [0, h * 0.6]], [0, 0, 0], accent), cyl(w, h * 0.42, [0, 0, h * 0.58], main, { taper: 0.65, sides: 24 })] },
  'floor-lamp': { about: 'standing lamp', size: [0.42, 0.42, 1.6], main: 'light #ffe2b5', accent: 'blackmetal', light: { color: '#ffd2a0', power: 45, at: 0.88 }, parts: ({ w, h, main, accent }) => [cyl(w * 0.75, 0.03, [0, 0, 0], accent), cyl(0.03, h * 0.86, [0, 0, 0.02], accent, { sides: 10 }), cyl(w, h * 0.19, [0, 0, h * 0.81], main, { taper: 0.7, sides: 24 })] },
  pendant: { about: 'lamp hanging from the ceiling', size: [0.4, 0.4, 0.9], main: 'blackmetal', accent: 'light', hang: true, light: { color: '#ffd9ab', power: 60, at: -0.1 }, parts: ({ w, h, main, accent }) => [bar([0, 0, 0.15], [0, 0, h], 0.012, 'black', { sides: 6 }), cyl(w, 0.2, [0, 0, 0.03], main, { taper: 0.3, sides: 24 }), ball([w * 0.4, w * 0.4, 0.1], [0, 0, 0], accent)] },

  // decoration
  plant: {
    about: 'potted plant',
    size: [0.55, 0.55, 0.95],
    main: 'leaves',
    accent: 'ceramic',
    natural: true,
    parts: ({ w, h, main, accent }) => [
      cyl(w * 0.42, h * 0.3, [0, 0, 0], accent, { taper: 1.3 }),
      cyl(w * 0.46, 0.02, [0, 0, h * 0.29], 'dirt'),
      ...each(11, (i) => {
        const a = i * 2.4,
          r = w * (0.25 + 0.25 * ((i * 0.31) % 1)),
          z = h * (0.6 + 0.4 * ((i * 0.43) % 1)),
          c = Math.cos(a),
          s = Math.sin(a),
          k = w * 0.09;
        return [sheet([[0, 0, h * 0.28], [c * r * 0.5 - s * k, s * r * 0.5 + c * k, z * 0.8], [c * r, s * r, z]], main), sheet([[0, 0, h * 0.28], [c * r, s * r, z], [c * r * 0.5 + s * k, s * r * 0.5 - c * k, z * 0.8]], main)];
      }),
    ],
  },
  vase: { about: 'vase', size: [0.18, 0.18, 0.32], main: 'ceramic #4a7c8c', parts: ({ w, h, main }) => [turned([[0, 0], [w * 0.26, 0], [w * 0.42, h * 0.18], [w * 0.5, h * 0.4], [w * 0.36, h * 0.68], [w * 0.2, h * 0.84], [w * 0.28, h], [w * 0.22, h], [w * 0.14, h * 0.84], [0, h * 0.8]], [0, 0, 0], main)] },
  picture: { about: 'framed picture for a wall', size: [0.9, 0.04, 0.6], main: 'paper #d9b48a', accent: 'darkwood', wall: 1.35, parts: ({ w, d, h, main, accent }) => [box([w, d * 0.8, h], [0, d * 0.1, 0], accent), box([w * 0.9, d * 0.3, h * 0.86], [0, -d * 0.35, h * 0.07], main), ball([h * 0.24, d * 0.2, h * 0.24], [w * 0.2, -d * 0.45, h * 0.55], 'paper #e8743b'), { shape: 'sheet', points: [[-w * 0.45, -d * 0.52, h * 0.07], [w * 0.45, -d * 0.52, h * 0.07], [w * 0.45, -d * 0.52, h * 0.28], [w * 0.15, -d * 0.52, h * 0.36], [-w * 0.16, -d * 0.52, h * 0.62], [-w * 0.45, -d * 0.52, h * 0.3]], material: 'paper #4e6b66' }] },
  mirror: { about: 'round wall mirror', size: [0.7, 0.05, 0.7], main: 'metal #dfe7ec', accent: 'gold', wall: 1.2, parts: ({ w, d, h, main, accent }) => [bar([0, d / 2, h / 2], [0, -d * 0.3, h / 2], Math.min(w, h), accent, { sides: 36 }), bar([0, 0, h / 2], [0, -d * 0.5, h / 2], Math.min(w, h) * 0.9, main, { sides: 36 })] },
  window: { about: 'window for a wall, daylight behind it', size: [1.3, 0.1, 1.2], main: 'white', accent: 'screen #cfe6f5', wall: 0.95, parts: ({ w, d, h, main, accent }) => [box([w, d * 0.5, h], [0, d * 0.25, 0], main), box([w - 0.14, d * 0.2, h - 0.14], [0, -d * 0.05, 0.07], accent), box([0.05, d * 0.5, h - 0.1], [0, -d * 0.1, 0.05], main), box([w - 0.1, d * 0.5, 0.05], [0, -d * 0.1, h * 0.55], main), box([w + 0.1, d * 1.4, 0.04], [0, -d * 0.2, -0.03], main)] },
  door: { about: 'door for a wall', size: [0.95, 0.1, 2.05], main: 'wood', accent: 'white', wall: 0, parts: ({ w, d, h, main, accent }) => [box([w, d * 0.7, h], [0, d * 0.15, 0], accent), box([w - 0.14, d * 0.5, h - 0.07], [0, -d * 0.1, 0], main), ...[0.12, 0.55].map((z) => box([w * 0.55, d * 0.2, h * 0.32], [0, -d * 0.36, h * z], main)), ball([0.06, 0.06, 0.06], [w * 0.34, -d * 0.55, h * 0.47], 'gold')] },
  rug: { about: 'rug', size: [2.2, 1.5, 0.015], main: 'fabric #a65a4a', accent: 'fabric #e3d3b8', flat: true, parts: ({ w, d, h, main, accent }) => [box([w, d, h * 0.7], [0, 0, 0], accent), box([w - 0.2, d - 0.2, h], [0, 0, 0], main)] },
  books: { about: 'row of books', size: [0.34, 0.17, 0.25], main: 'paper #a33c35', accent: 'paper #2f5673', parts: ({ w, d, h, main, accent }) => each(7, (i) => box([(w / 7) * 0.92, d * (0.85 + 0.15 * ((i * 0.6) % 1)), h * (0.78 + 0.22 * ((i * 0.7) % 1))], [((i + 0.5) / 7 - 0.5) * w, 0, 0], [main, accent, 'paper #d6a23f', 'paper', 'paper #4f7a55'][i % 5])) },
  tv: { about: 'flat screen on a foot', size: [1.2, 0.22, 0.75], main: 'black', accent: 'screen #35679a', parts: ({ w, d, h, main, accent }) => [box([w, 0.04, h - 0.08], [0, 0, 0.08], main), box([w - 0.05, 0.01, h - 0.13], [0, -0.022, 0.105], accent), box([w * 0.07, 0.03, 0.1], [0, 0.01, 0], main), box([w * 0.4, d, 0.015], [0, 0, 0], main)] },
  laptop: { about: 'open laptop', size: [0.34, 0.32, 0.23], main: 'metal', accent: 'screen', parts: ({ w, d, h, main, accent }) => [box([w, d * 0.7, 0.015], [0, -d * 0.13, 0], main), box([w * 0.88, d * 0.34, 0.004], [0, -d * 0.02, 0.014], 'black'), sheet([[-w / 2, d * 0.23, 0.01], [w / 2, d * 0.23, 0.01], [w / 2, d * 0.48, h], [-w / 2, d * 0.48, h]], main), sheet([[-w * 0.46, d * 0.23, 0.026], [w * 0.46, d * 0.23, 0.026], [w * 0.46, d * 0.455, h * 0.96], [-w * 0.46, d * 0.455, h * 0.96]], accent)] },
  mug: { about: 'mug', size: [0.12, 0.09, 0.1], main: 'ceramic', parts: ({ w, d, h, main }) => [turned([[0, 0], [d * 0.45, 0], [d * 0.5, h * 0.1], [d * 0.5, h], [d * 0.43, h], [d * 0.43, h * 0.2], [0, h * 0.15]], [-w * 0.1, 0, 0], main), { shape: 'torus', size: [h * 0.6, h * 0.6, h * 0.12], at: [w * 0.31, 0, h * 0.45], tilt: [90, 0], material: main, sides: 12 }] },
  plate: { about: 'plate', size: [0.26, 0.26, 0.025], main: 'ceramic', parts: ({ w, h, main }) => [turned([[0, 0], [w * 0.3, 0], [w * 0.5, h], [w * 0.47, h], [w * 0.3, h * 0.4], [0, h * 0.4]], [0, 0, 0], main, { sides: 28 })] },
  bowl: { about: 'bowl with fruit', size: [0.3, 0.3, 0.17], main: 'ceramic', accent: 'plastic #d9622f', parts: ({ w, h, main, accent }) => [turned([[0, 0], [w * 0.2, 0], [w * 0.42, h * 0.3], [w * 0.5, h * 0.62], [w * 0.47, h * 0.62], [w * 0.38, h * 0.35], [0, h * 0.2]], [0, 0, 0], main, { sides: 24 }), { ...ball([w * 0.3, w * 0.3, h * 0.52], [0, 0, h * 0.4], accent, { sides: 12 }), repeat: { count: 5, ring: w * 0.24 } }, ball([w * 0.3, w * 0.3, h * 0.5], [0, 0, h * 0.5], 'plastic #dcb23a', { sides: 12 })] },
  bottle: { about: 'bottle with a cap and label', size: [0.09, 0.09, 0.28], main: 'glass #3f7a5c', accent: 'gold', parts: ({ w, h, main, accent }) => [turned([[0, 0], [w * 0.46, 0], [w * 0.5, h * 0.03], [w * 0.5, h * 0.58], [w * 0.36, h * 0.7], [w * 0.17, h * 0.78], [w * 0.17, h * 0.9], [0, h * 0.9]], [0, 0, 0], main, { sides: 24 }), cyl(w * 0.42, h * 0.12, [0, 0, h * 0.88], accent), cyl(w * 1.015, h * 0.3, [0, 0, h * 0.18], 'paper', { sides: 24 })] },
  jar: { about: 'jar with a lid', size: [0.12, 0.12, 0.15], main: 'ceramic #e6d9c3', accent: 'gold', parts: ({ w, h, main, accent }) => [turned([[0, 0], [w * 0.44, 0], [w * 0.5, h * 0.06], [w * 0.5, h * 0.7], [w * 0.42, h * 0.78], [0, h * 0.78]], [0, 0, 0], main, { sides: 24 }), cyl(w * 0.92, h * 0.2, [0, 0, h * 0.78], accent, { sides: 24 })] },
  box: { about: 'cardboard or gift box', size: [0.3, 0.3, 0.22], main: 'paper #c79a63', accent: 'paper #9c4a3c', parts: ({ w, d, h, main, accent }) => [box([w * 0.97, d * 0.97, h * 0.8], [0, 0, 0], main), box([w, d, h * 0.24], [0, 0, h * 0.75], main), box([w * 0.14, d * 1.01, h * 1.01], [0, 0, 0], accent), box([w * 1.01, d * 0.14, h * 1.01], [0, 0, 0], accent)] },
  bag: { about: 'handbag or shopping bag', size: [0.32, 0.14, 0.34], main: 'leather', accent: 'gold', parts: ({ w, d, h, main, accent }) => [{ shape: 'cushion', size: [w, d, h * 0.68], at: [0, 0, 0], material: main }, box([w * 0.92, d * 0.5, h * 0.05], [0, 0, h * 0.62], main), ...[-1, 1].map((s): Part => ({ shape: 'torus', size: [w * 0.52, w * 0.52, 0.018], at: [0, s * d * 0.2, h * 0.68], tilt: [90, 0], material: main })), box([w * 0.14, 0.015, h * 0.07], [0, -d * 0.5, h * 0.46], accent)] },
  candle: { about: 'candle with a flame', size: [0.07, 0.07, 0.16], main: 'paper', accent: 'flame', parts: ({ w, h, main, accent }) => [cyl(w, h * 0.72, [0, 0, 0], main), bar([0, 0, h * 0.7], [0, 0, h * 0.78], 0.006, 'black', { sides: 4 }), turned([[0, 0], [w * 0.16, h * 0.07], [w * 0.08, h * 0.17], [0, h * 0.25]], [0, 0, h * 0.75], accent, { sides: 8 })] },
  backpack: { about: 'backpack', size: [0.36, 0.26, 0.52], main: 'fabric #4c6a52', accent: 'leather', parts: ({ w, d, h, main, accent }) => [soft([w, d * 0.75, h * 0.92], [0, d * 0.08, 0], main), soft([w * 0.7, d * 0.4, h * 0.42], [0, -d * 0.33, h * 0.06], main), soft([w * 0.98, d * 0.84, h * 0.24], [0, d * 0.02, h * 0.76], accent), ...[-1, 1].map((s) => box([w * 0.07, d * 0.03, h * 0.42], [s * w * 0.22, -d * 0.4, h * 0.42], accent))] },
  person: { about: 'simple figure of a person', size: [0.5, 0.3, 1.72], main: 'fabric #c8553d', accent: 'fabric #34445c', parts: ({ w, d, h, main, accent }) => [...[-1, 1].flatMap((s) => [bar([s * w * 0.18, 0, h * 0.04], [s * w * 0.16, 0, h * 0.5], w * 0.28, accent, { sides: 10 }), soft([w * 0.24, d * 0.95, h * 0.05], [s * w * 0.18, -d * 0.1, 0], 'black'), bar([s * w * 0.36, 0, h * 0.8], [s * w * 0.44, -d * 0.12, h * 0.47], w * 0.17, main, { sides: 10 }), ball([w * 0.17, w * 0.17, w * 0.2], [s * w * 0.44, -d * 0.14, h * 0.43], 'plastic #dba684', { sides: 10 })]), soft([w * 0.78, d * 0.8, h * 0.37], [0, 0, h * 0.47], main), cyl(w * 0.2, h * 0.07, [0, 0, h * 0.82], 'plastic #dba684'), ball([w * 0.4, w * 0.42, h * 0.14], [0, 0, h * 0.86], 'plastic #dba684'), { shape: 'dome', size: [w * 0.43, w * 0.45, h * 0.075], at: [0, d * 0.04, h * 0.935], material: 'black #3a2a20' }] },
};

function sofa({ w, d, h, main, accent }: ThingOptions, seats: number): Part[] {
  const arm = Math.min(0.2, w * 0.18);
  const inner = w - arm * 2;
  return [
    box([w * 0.98, d * 0.9, h * 0.22], [0, 0, h * 0.13], main),
    ...[-1, 1].map((s) => soft([arm, d * 0.95, h * 0.62], [(s * (w - arm)) / 2, 0, h * 0.12], main)),
    ...each(seats, (i) => {
      const x = ((i + 0.5) / seats - 0.5) * inner;
      return [soft([inner / seats - 0.01, d * 0.72, h * 0.24], [x, -d * 0.1, h * 0.33], main), soft([inner / seats - 0.01, d * 0.26, h * 0.56], [x, d * 0.35, h * 0.44], main)];
    }),
    ...corners(w * 0.88, d * 0.78, (x, y) => box([0.05, 0.05, h * 0.14], [x, y, 0], accent)),
  ];
}

function cabinet(w: number, d: number, h: number, main: string, accent: string): Part[] {
  const doors = Math.max(2, Math.round(w / 0.5));
  const dw = (w - 0.04) / doors;
  return [box([w * 0.94, d * 0.9, 0.06], [0, 0.01, 0], 'black'), box([w, d * 0.95, h - 0.06], [0, d * 0.025, 0.06], main), ...each(doors, (i) => { const x = (i - (doors - 1) / 2) * dw; const side = i % 2 ? -1 : 1; return [box([dw - 0.015, 0.02, h - 0.13], [x, -d * 0.47, 0.09], main), box([0.015, 0.025, Math.min(0.2, h * 0.2)], [x + side * (dw / 2 - 0.05), -d * 0.49, h * 0.48], accent)]; })];
}

/** The catalog in one line per thing, for error messages and the command list. */
export const thingNames = () => Object.keys(THINGS).join(', ');
