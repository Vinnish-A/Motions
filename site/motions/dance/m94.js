// M94 嘲讽 L 舞 Take the L。右手在额前竖起食指、横出拇指，比一个正对着人的 L，全程不放下；左手叉腰；
// 两脚左右倒着蹦，一条腿往外甩，歪着头坏笑。
import { mirror, score, smooth } from './score.js';

const SLAP = { in: 0.5, hit: 1.8, back: 0.06, wind: 0.05 }, HOP = { in: 0.5, hit: 1.1, back: 0.09, wind: 0.04 }, TICK = { in: 0.32, hit: 1, back: 0.1, wind: 0 }, FLOW = { in: 0.55, hit: 0, back: 0, wind: 0 };
const L = { f: 'h', p: [0.1, 0.13, 0.115], e: [0.8, -0.8, 0.35], d: [0, 1, 0.02], n: [0, 0, 1], g: 'finder_top' };
const waist = { f: 'b', p: [0.185, 0.08, 0.04], e: [1, 0, -0.45], d: [-0.6, -0.45, 0.65], g: 'fist' };
const smirk = { smile: 1, mouth: 0, brow: 0.12, lid: 0.18, eyes: 1 };
const base = { ...smirk, L: waist, R: L, upR: 0.14, upL: 0.02, fwL: 0, fwR: 0, z: 0, x: 0, hy: 0, hp: 0, cp: 0.02, cy: 0, ny: 0, np: 0, heelL: 0, heelR: 0, turn: 0 };
// 站左脚，右腿往外甩；头往右边歪
const right = { ...base, w: 1, y: -0.075, hr: 0.12, cr: 0.12, nr: 0.16 };
const left = { ...base, w: -1, y: -0.075, hr: -0.12, cr: -0.1, nr: -0.1 };
const dip = { y: -0.12 };
// 原地颠两下，身子往前凑，把 L 往人脸上怼
const poke = { ...base, w: 0.35, y: -0.13, z: 0.03, hp: 0.08, hr: 0.05, cp: 0.2, cy: -0.1, np: -0.06, nr: 0.2, lid: 0.3, mouth: 0.25 };
const sweep = { w: 0.2, y: -0.12, cr: -0.06, cp: 0.12, L: waist, R: { f: 's', p: [0.8, -0.35, 0.35], e: [0.5, -0.6, -0.6], d: [0.8, -0.2, 0.4], n: [0, 0, 1], g: 'finder_top' } };
const KICK = [[1, 'L', 1], [2, 'R', 1], [3, 'L', 1], [4, 'R', 1], [5, 'L', 1], [6, 'R', 1.1], [7, 'L', 1.1], [10, 'R', 0.75], [10.5, 'L', 0.75], [11, 'R', 0.75], [11.5, 'L', 0.75], [12, 'R', 1.25], [13, 'L', 1.25]];
export default score({
  code: 'M94', beats: 16,
  keys: [
    [-0.6, sweep, FLOW], [0, { ...right, y: -0.1, w: 0.4 }, SLAP],
    ...KICK.flatMap(([t, s, k]) => [[t - (k < 1 ? 0.25 : 0.5), dip, { in: k < 1 ? 0.25 : 0.4, hit: 0, back: 0, wind: 0 }], [t, { ...(s === 'R' ? right : left), ...(k > 1.2 ? { mouth: 0.5, y: -0.06 } : {}) }, k < 1 ? { ...HOP, in: 0.36 } : HOP]]),
    [8, poke, SLAP], [8.5, { np: 0.04, y: -0.15 }, TICK], [9, { ...poke, w: -0.35, hr: -0.05, nr: -0.16, cy: 0.05 }, TICK], [9.5, { np: 0.04, y: -0.15 }, TICK],
    [14, { ...poke, y: -0.16, nr: 0.24 }, SLAP], [14.6, { np: 0.05, y: -0.18 }, TICK],
  ],
  steps: [[0, 'L', 0.11, 0, 0.16], [0, 'R', 0.11, 0, 0.16, { d: 0.4 }], [8, 'R', 0.19, 0.05, 0.3, { d: 0.4 }], [9.72, 'R', 0.11, 0, 0.16, { d: 0.3, h: 0.04 }], [14, 'R', 0.2, 0.05, 0.3, { d: 0.45 }]],
  groove(t, p) {
    for (const [at, s, size] of KICK) {
      const d = size < 1 ? 0.27 : 0.46, k = smooth((t - at + d) / d) * (1 - smooth((t - at - (size < 1 ? 0.02 : 0.1)) / d)) * size;
      if (k > 0) p[s] = { ...p[s], x: p[s].x + 0.26 * k, y: p[s].y + 0.16 * k, pitch: 0.3 * k, air: Math.min(1, k * 5) };
    }
  },
});
