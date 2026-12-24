// M91 堡垒默认舞 Dance Moves。响亮一拍掌，两条小臂在胸前滚筒；阔步蹲下，胸前打叉、甩开，膝盖跟着一夹一开；
// 双臂摆钟一样甩向一边、另一条腿往外踢；最后横跨一步，手平着指住镜头。
import { mirror, score, smooth } from './score.js';

const SNAP = { in: 0.42, hit: 1.7, back: 0.08, wind: 0.08 }, SWING = { in: 0.6, hit: 1.1, back: 0.07, wind: 0.05 }, FLOW = { in: 0.5, hit: 0, back: 0, wind: 0 }, TICK = { in: 0.32, hit: 1, back: 0.12, wind: 0 };
const zero = { w: 0, x: 0, z: 0, hp: 0, hy: 0, hr: 0, cp: 0, cy: 0, cr: 0, np: 0, ny: 0, nr: 0, upL: 0, upR: 0, fwL: 0, fwR: 0, kneeL: 0, kneeR: 0, heelL: 0, heelR: 0 };
const palm = (x) => ({ f: 'c', p: [x, -0.08, 0.62], e: [1, -0.7, -0.3], d: [-0.1, 0.75, 0.6], n: [-1, 0, 0], g: 'flat' });
const wide = { ...zero, y: -0.06, cp: -0.06, np: -0.04, smile: 0.9, mouth: 0.3, L: { ...palm(0.35), n: [-0.8, 0, 0.5] }, R: { ...palm(0.35), n: [-0.8, 0, 0.5] } };
const clap = { ...zero, y: -0.15, hp: 0.08, cp: 0.12, np: 0.08, smile: 1, mouth: 0.6, L: palm(-0.2), R: palm(-0.2) };
// 小臂横在胸前，两只拳头一前一后绕着转，一拍一圈
const roll = (t) => {
  const a = (t - 1) * 2 * Math.PI, at = (q) => ({ f: 'c', p: [-0.2, -0.16 + 0.19 * Math.cos(q), 0.53 + 0.17 * Math.sin(q)], e: [1, -0.35, 0], n: [0, -1, 0], g: 'fist' });
  const side = t < 2 ? 1 : -1;
  return { ...zero, y: -0.1 - 0.03 * Math.cos(a), w: 0.45 * side, hr: 0.07 * side, cr: -0.06 * side, cp: 0.1, nr: -0.08 * side, smile: 0.9, mouth: 0.15, upL: 0.05, upR: 0.05, L: at(a), R: at(a + Math.PI) };
};
// 胸前打叉：一前一后分两层
const cross = {
  ...zero, y: -0.2, hp: 0.1, cp: 0.16, cy: 0.12, np: 0.05, smile: 0.7, mouth: 0, kneeL: -0.2, kneeR: -0.2, fwL: 0.2, fwR: 0.2,
  L: { f: 'c', p: [-0.42, 0.03, 0.68], e: [0.8, -1, 0], d: [-0.65, 0.7, 0.3], n: [-0.4, -0.7, -0.5], g: 'fist' }, R: { f: 'c', p: [-0.4, -0.12, 0.42], e: [0.8, -1, 0], d: [-0.65, 0.7, 0.3], n: [-0.4, -0.7, -0.5], g: 'fist' },
};
const open = {
  y: -0.15, hp: 0.02, cp: -0.06, cy: 0, np: -0.03, w: 0, smile: 1, mouth: 0.5, kneeL: 0.35, kneeR: 0.35, fwL: 0, fwR: 0, upL: 0.05, upR: 0.05,
  L: { f: 'c', p: [0.78, -0.48, 0.2], e: [0.3, -0.4, -1], d: [0.75, 0.15, 0.45], n: [-0.3, -0.8, 0.5], g: 'splay' }, R: { f: 'c', p: [0.78, -0.48, 0.2], e: [0.3, -0.4, -1], d: [0.75, 0.15, 0.45], n: [-0.3, -0.8, 0.5], g: 'splay' },
};
// 双臂甩向她左边，右腿往右踢，人压在左腿上
const swing = {
  ...zero, y: -0.09, w: 0.95, x: 0.02, hr: 0.12, cy: 0.35, cr: 0.1, cp: 0.05, ny: 0.1, nr: 0.08, np: 0, smile: 0.9, mouth: 0.25, upL: 0.08, upR: 0.08,
  L: { f: 's', p: [0.88, 0.1, 0.2], e: [0.2, -1, -0.2], g: 'fist' }, R: { f: 's', p: [-0.5, 0.0, 0.5], e: [0.8, -0.6, 0], g: 'fist' },
};
const low = { y: -0.13, L: { f: 'c', p: [0.1, -0.75, 0.42], e: [0.8, 0, -0.8], g: 'fist' }, R: { f: 'c', p: [0.1, -0.75, 0.42], e: [0.8, 0, -0.8], g: 'fist' } };
// 横跨一步，右手平肩指镜头
const point = {
  ...zero, w: -0.7, y: -0.14, hy: 0.1, hr: 0.06, cy: 0.38, cr: 0.08, cp: 0.08, nr: 0.1, np: 0.02, heelL: 0.4, fwR: 0.2, smile: 1, mouth: 0.5,
  R: { f: 's', p: [0.16, 0.06, 0.96], e: [0.5, -1, 0], d: [0.1, 0.06, 1], n: [-0.2, -1, 0], g: 'point' }, L: { f: 'b', p: [0.2, 0.07, 0.03], e: [1, 0, -0.6], d: [-0.6, -0.5, 0.6], g: 'fist' },
};
const KICK = [[8, 'R'], [9, 'L'], [10, 'R'], [11, 'L']];
export default score({
  code: 'M91', beats: 16,
  keys: [
    [-0.5, wide, FLOW], [0, clap, { ...SNAP, back: 0.02 }], ...Array.from({ length: 11 }, (_, i) => 0.6 + i * 0.25).map((t) => [t, roll(t), { in: 0.42, hit: 0, back: 0, wind: 0 }]),
    [4, cross, SNAP], [5, open, SNAP], [6, { ...cross, cy: -0.12, y: -0.22, L: cross.R, R: cross.L }, SNAP], [7, open, SNAP], [7.45, low, FLOW],
    ...KICK.flatMap(([t, s]) => [[t, s === 'R' ? swing : mirror(swing), SWING], [t + 0.5, low, FLOW]]),
    [12, point, SNAP], [13, { y: -0.18, np: 0.1 }, TICK], [14, { ...mirror(point), y: -0.16 }, SNAP], [14.9, { y: -0.19, np: 0.08 }, TICK],
  ],
  steps: [
    [0, 'L', 0.13, 0, 0.18], [0, 'R', 0.13, 0, 0.18, { d: 0.4 }], [3.98, 'L', 0.27, 0, 0.42, { d: 0.42 }], [5, 'R', 0.27, 0, 0.42, { d: 0.42 }],
    [7.6, 'L', 0.13, 0, 0.18, { d: 0.4 }], [7.95, 'R', 0.13, 0, 0.18, { d: 0.35 }], [12, 'R', 0.3, 0.03, 0.3, { d: 0.42 }], [13.8, 'L', 0.28, 0.03, 0.3, { d: 0.42 }], [15.6, 'L', 0.13, 0, 0.18, { d: 0.42 }],
  ],
  groove(t, p) {
    for (const [at, s] of KICK) {
      const k = smooth((t - at + 0.45) / 0.42) * (1 - smooth((t - at - 0.12) / 0.42));
      if (k > 0) p[s] = { ...p[s], x: p[s].x + 0.24 * k, y: p[s].y + 0.13 * k, pitch: 0.25 * k, air: Math.min(1, k * 5) };
    }
  },
});
