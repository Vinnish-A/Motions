// M87 猛男版新宝岛 · C 位出场。两条小臂交叉挡住脸，鼓点上猛地扯开，露出一张死盯着人的脸；
// 大岔腿扎马步，两肘往后一夹、肚子往前一甩，左右换着甩；再两臂一高一低往斜前推拳，划船一样狠狠拉回来。全程没表情，不眨眼。
import { mirror, score } from './score.js';

const RIP = { in: 0.24, hit: 2, back: 0.07, wind: 0.1 }, PUMP = { in: 0.3, hit: 1.7, back: 0.09, wind: 0.05 }, ROW = { in: 0.34, hit: 1.6, back: 0.06, wind: 0.08 }, REST = { in: 0.4, hit: 0, back: 0, wind: 0 }, CLOSE = { in: 0.42, hit: 1.5, back: 0.05, wind: 0.04 };
const blank = { smile: 0, lid: 0.08, mouth: 0, eyes: 2 };
// 两只小臂在脸前交叉，手掌朝自己
const cover = {
  ...blank, w: 0, x: 0, z: -0.03, y: -0.1, hp: 0.08, hr: 0, hy: 0, cp: 0.16, cy: 0, cr: 0, np: 0.1, ny: 0, nr: 0, upL: 0.1, upR: 0.1, fwL: 0.25, fwR: 0.25, kneeL: 0, kneeR: 0,
  L: { f: 'h', p: [-0.02, 0.015, 0.18], e: [1, -0.8, 0.1], d: [-0.22, 1, -0.05], n: [0, 0, -1], g: 'blade' },
  R: { f: 'h', p: [-0.02, 0, 0.23], e: [1, -0.8, 0.1], d: [-0.22, 1, -0.08], n: [0, 0, -1], g: 'blade' },
};
// 扯开：拳头架在两边，胸挺出来
const cocked = { f: 'c', p: [0.6, 0.3, 0.06], e: [1, -0.7, -0.6], d: [0.1, 1, 0.1], n: [0, 0, 1], g: 'fist' };
const bare = { ...blank, w: 0, z: 0.03, y: -0.2, hp: 0, hr: 0, hy: 0, cp: -0.1, cy: 0, cr: 0, np: 0.08, ny: 0, nr: 0, upL: 0.1, upR: 0.1, fwL: -0.12, fwR: -0.12, kneeL: 0.18, kneeR: 0.18, L: cocked, R: cocked };
// 甩肚：胯往前上顶，两肘往后夹
const tucked = { f: 'c', p: [0.38, -0.42, -0.02], e: [0.75, 0, -1], d: [-0.15, 0, 1], n: [-1, 0, 0], g: 'fist' };
const reach = { f: 'c', p: [0.36, -0.4, 0.5], e: [1, -0.3, -0.5], d: [-0.1, 0.1, 1], n: [-1, 0, 0], g: 'fist' };
const belly = (k, amp = 1) => ({
  ...blank, w: 0.72 * k, z: 0.1 * amp, y: -0.17, hp: -0.27 * amp, hr: 0.17 * k, hy: 0.1 * k, cp: -0.19 * amp, cy: -0.14 * k, cr: -0.07 * k, np: 0.07, ny: 0, nr: 0.05 * k, upL: 0.05, upR: 0.05, fwL: -0.2, fwR: -0.2, kneeL: 0.2, kneeR: 0.2, L: tucked, R: tucked,
});
const suck = (k) => ({ w: 0.2 * k, z: -0.07, y: -0.225, hp: 0.2, hr: 0, hy: 0, cp: 0.15, cy: 0, cr: 0, np: 0.1, fwL: 0.1, fwR: 0.1, L: reach, R: reach });
// 推拳：两只拳头往她左前方，左高右低
const push = {
  ...blank, w: 0.75, z: 0.03, y: -0.19, hp: 0.06, hr: 0.03, hy: 0.22, cp: 0.13, cy: 0.5, cr: -0.06, np: 0.05, ny: 0.06, nr: 0.05, upL: 0.08, upR: 0.02, fwL: 0.1, fwR: 0.28, kneeL: 0.16, kneeR: 0.08,
  L: { f: 's', p: [0.68, 0.2, 0.6], e: [0.6, -1, 0], g: 'fist' }, R: { f: 's', p: [-0.5, -0.2, 0.74], e: [0.8, -0.8, 0], g: 'fist' },
};
const pull = { ...belly(-0.7), cy: -0.3, y: -0.16, L: { ...tucked, p: [0.42, -0.32, -0.1] }, R: { ...tucked, p: [0.42, -0.5, -0.1] } };
export default score({
  code: 'M87', beats: 16,
  keys: [
    [0, cover, CLOSE], [1, { y: -0.15, np: 0.16, cp: 0.2 }, PUMP], [2, bare, RIP], [3, { y: -0.225, z: 0.06, np: 0.14 }, PUMP],
    [3.5, suck(0), REST], [4, belly(1), PUMP], [4.5, suck(-1), REST], [5, belly(-1), PUMP], [5.5, suck(1), REST], [6, belly(1, 0.8), { ...PUMP, in: 0.24 }], [6.26, suck(0), { ...REST, in: 0.24 }], [6.5, belly(-1, 0.8), { ...PUMP, in: 0.22 }], [6.76, suck(0), { ...REST, in: 0.24 }], [7, { ...belly(0, 1.2), y: -0.15 }, { ...PUMP, in: 0.24 }],
    [8, push, ROW], [9, pull, ROW], [10, mirror(push), ROW], [11, mirror(pull), ROW],
    [11.5, suck(0), REST], [12, belly(-1, 1.1), PUMP], [12.5, suck(1), REST], [13, belly(1, 1.1), PUMP],
    [13.6, { ...cover, y: -0.16 }, { in: 0.42, hit: 0, back: 0, wind: 0 }], [14, { ...bare, y: -0.215 }, RIP], [15, { y: -0.235, np: 0.15, z: 0.06 }, PUMP],
  ],
  steps: [
    [0, 'L', 0.15, 0, 0.16, { h: 0.06, d: 0.4 }], [2, 'L', 0.32, 0, 0.36, { h: 0.09, d: 0.34 }], [2, 'R', 0.27, 0, 0.36, { h: 0.05, d: 0.3 }],
    [8, 'L', 0.36, 0.06, 0.4, { h: 0.1, d: 0.4 }], [9, 'L', 0.3, 0, 0.36, { h: 0.04, d: 0.36 }], [10, 'R', 0.36, 0.06, 0.4, { h: 0.1, d: 0.4 }], [11, 'R', 0.3, 0, 0.36, { h: 0.04, d: 0.36 }],
    [15.6, 'R', 0.2, 0, 0.2, { h: 0.05, d: 0.4 }],
  ],
});
