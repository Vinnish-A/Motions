// M74 锁舞 Locking：甩出去、砸住、定住。指、转腕、锁，左右各来一遍；侧身连环拳接上锁、两脚踢，
// 再锁住，最后指着人停两拍。定住的时候只有膝盖在弹。
import { mirror, score } from './score.js';

const SNAP = { in: 0.26, hit: 2, back: 0.07, wind: 0.11 }, FLOW = { in: 0.5, hit: 0, back: 0, wind: 0 }, WHIP = { in: 0.26, hit: 0, back: 0, wind: 0 }, JAB = { in: 0.17, hit: 1.8, back: 0.06, wind: 0 };
const grin = { smile: 1, mouth: 0.75, brow: 0 };
const hip = { f: 'b', p: [0.17, 0.08, 0.06], e: [1, 0, -0.5], d: [-0.6, -0.5, 0.6], g: 'fist' };
// 从对面肩膀起手，往右指出去
const load = { w: -0.1, y: -0.05, cy: 0.35, cp: 0.05, R: { f: 'c', p: [-0.42, 0.06, 0.42], e: [1, 0.1, 0.2], g: 'point' }, L: hip };
const point = {
  ...grin, w: -0.8, y: -0.13, hy: -0.1, hr: 0.08, cr: 0.16, cy: -0.4, cp: -0.02, ny: -0.5, nr: 0.05, np: 0, upR: 0.08, heelL: 0.5,
  R: { f: 's', p: [0.93, 0.26, 0.26], e: [0, -1, -0.2], d: [0.95, 0.28, 0.28], n: [0, -1, 0], g: 'point' }, L: hip,
};
const twirl = (k) => ({
  w: 0, y: -0.02, cr: 0, cy: 0, cp: -0.08, ny: 0, nr: 0, np: -0.12, hr: 0, hy: 0, heelL: 0, upL: 0.16, upR: 0.16,
  L: { f: 'c', p: [0.6, 0.35 + k * 0.4, 0.28], e: [0.6, -1, 0], d: [k ? 0.8 : -0.9, 0.7, 0.2], n: [0, 0, k ? 1 : -1], g: 'point' },
  R: { f: 'c', p: [0.6, 0.35 + k * 0.4, 0.28], e: [0.6, -1, 0], d: [k ? 0.8 : -0.9, 0.7, 0.2], n: [0, 0, k ? 1 : -1], g: 'point' },
});
const lifted = { f: 'c', p: [0.42, -0.5, 0.44], e: [1, 0.5, -0.1], d: [-0.35, -0.8, 0.35], n: [-0.6, -0.1, -0.7], g: 'fist' };
const lock = { ...grin, w: 0, x: 0, y: -0.17, z: -0.04, hp: 0.16, cp: 0.36, np: 0.02, cr: 0, cy: 0, ny: 0, nr: 0, hr: 0, hy: 0, upL: 0.14, upR: 0.14, fwL: 0.22, fwR: 0.22, heelL: 0, L: lifted, R: lifted, kneeL: 0.18, kneeR: 0.18 };
const settle = { y: -0.21 }, bounce = { in: 0.3, hit: 1, back: 0.14, wind: 0 };
const punch = (out) => ({
  w: out ? -0.45 : 0.1, y: out ? -0.12 : -0.09, hy: -0.35, cy: out ? -0.75 : -0.35, cp: 0.05, ny: -0.75, nr: 0, np: 0.02, smile: 0.6, mouth: 0, hp: 0, z: 0, fwL: 0, fwR: 0, kneeL: 0, kneeR: 0, upL: 0.04, upR: 0.04,
  R: out ? { f: 's', p: [0.52, -0.02, 0.1], e: [0.2, -0.3, -1], g: 'fist' } : { f: 's', p: [0.92, 0.04, 0.24], e: [0.1, -1, -0.4], g: 'fist' },
  L: out ? { f: 's', p: [-0.72, 0.0, 0.5], e: [0.6, -0.6, 0], g: 'fist' } : { f: 'c', p: [0.05, -0.1, 0.45], e: [0.7, -0.7, -0.4], g: 'fist' },
});
const muscle = { f: 'c', p: [0.62, 0.42, 0.06], e: [1, -0.25, 0], d: [-0.5, 0.9, 0.05], n: [-0.7, -0.4, 0], g: 'fist' };
const upLock = { ...grin, w: 0.75, y: -0.07, hy: 0, cy: 0, ny: 0, cp: -0.1, np: -0.05, upL: 0.22, upR: 0.22, L: muscle, R: muscle };
const kickR = { w: 0.95, y: -0.09, hp: -0.1, cp: 0.12, cy: 0.12, np: 0.04, L: { ...muscle, p: [0.5, 0.1, 0.42] }, R: { ...muscle, p: [0.72, 0.12, -0.12] } };
const you = {
  smile: 1, mouth: 0.35, w: -0.55, y: -0.12, z: 0.03, hp: 0.05, hy: 0.18, hr: 0.05, cy: 0.42, cp: 0.12, cr: 0.06, ny: 0, nr: 0.12, np: 0.02, upR: 0.05, fwR: 0.2, upL: 0, fwL: 0, heelL: 0.42, kneeL: 0.1, kneeR: 0,
  R: { f: 's', p: [0.02, 0.1, 0.98], e: [0.6, -1, 0], d: [-0.02, 0.06, 1], n: [-0.4, -1, 0], g: 'point' }, L: hip,
};
const flip4 = (list) => list.map(([t, p, f]) => [t + 4, mirror(p), f]);
const phrase = [
  [-0.27, load, WHIP], [0, point, SNAP], [1, { y: -0.17 }, bounce], [1.55, twirl(0), FLOW], [2, twirl(1), { in: 0.4, hit: 0.6, back: 0.05, wind: 0 }],
  [2.5, { L: { ...twirl(0).L, p: [0.62, 0.72, 0.2] }, R: { ...twirl(0).R, p: [0.62, 0.72, 0.2] }, y: 0 }, { in: 0.38, hit: 0, back: 0, wind: 0 }], [3, lock, SNAP], [3.5, settle, bounce],
];
export default score({
  code: 'M74', beats: 16,
  keys: [
    ...phrase, ...flip4(phrase),
    [7.74, { ...punch(true) }, WHIP], [8, punch(false), JAB], [8.5, punch(true), JAB], [9, punch(false), JAB], [9.5, { ...load, cy: 0, L: lifted, R: lifted }, FLOW], [10, upLock, SNAP], [10.5, { y: -0.1 }, bounce],
    [11, kickR, SNAP], [12, mirror(kickR), SNAP], [12.5, { L: { ...muscle, p: [0.6, 0.75, 0.2] }, R: { ...muscle, p: [0.6, 0.75, 0.2] }, y: -0.02, w: 0 }, FLOW],
    [13, lock, SNAP], [13.5, settle, bounce], [14, you, { ...SNAP, in: 0.34 }], [14.98, { y: -0.155, np: 0.13 }, bounce], [15.4, { y: -0.125, np: 0.02 }, FLOW],
  ],
  steps: [
    [0, 'R', 0.27, 0, 0.35, { d: 0.4 }], [0, 'L', 0.16, 0, 0.2, { d: 0.01, h: 0 }], [2.6, 'R', 0.18, 0, 0.25], [4, 'L', 0.27, 0, 0.35, { d: 0.4 }], [6.6, 'L', 0.18, 0, 0.25],
    [8, 'R', 0.25, -0.02, 0.45, { d: 0.4 }], [11.38, 'R', 0.2, 0, 0.25, { d: 0.74, h: 0.3, reach: 0.42, toe: -0.25 }], [12.38, 'L', 0.19, 0, 0.25, { d: 0.74, h: 0.3, reach: 0.42, toe: -0.25 }],
    [14, 'R', 0.15, 0.1, 0.18, { d: 0.4 }], [15.2, 'L', 0.16, 0, 0.2, { d: 0.4, h: 0.04 }],
  ],
});
