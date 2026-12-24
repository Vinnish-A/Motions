// M77 韩舞 Body Wave。侧着身站，胸先顶出去，再一节一节传到腰、到胯，手贴着身子从颈边滑到胯；左右各一道。
// 正面举手左右摆两道大 S，蹲下去再从底下卷上来；最后顶胯叉腰，剪刀手比在眼睛边，停住。
import { mirror, score, stand } from './score.js';

const ROLL = { in: 0.72, hit: 0, back: 0, wind: 0 }, POP = { in: 0.3, hit: 1.6, back: 0.1, wind: 0.06 }, POSE = { in: 0.36, hit: 1.8, back: 0.07, wind: 0.06 }, TICK = { in: 0.26, hit: 1.1, back: 0.1, wind: 0 };
const cute = { smile: 0.7, mouth: 0, lid: 0, brow: 0, eyes: 1 };
const SIDE = 0.95;
const hipHand = { f: 'b', p: [0.17, 0.085, 0.04], e: [1, 0, -0.5], d: [-0.6, -0.55, 0.55], g: 'flat' };
const behind = { f: 'b', p: [0.18, 0.1, -0.05], e: [0.5, 0, -1], d: [-0.3, -0.8, 0.5], g: 'flat' };
// 手贴着身前往下滑：k 从 0（颈边）到 1（胯前）
const trace = (k) => ({ f: 'c', p: [0.02 - 0.04 * k, 0.1 - 0.72 * k, 0.5 + 0.02 * k], e: [1, -0.4 + 0.3 * k, -0.1], d: [-0.7, 0.45 - 0.9 * k, 0.1], n: [-0.1, 0, -1], g: 'flat' });
const base = { ...cute, x: 0, w: 0, hr: 0, hy: 0, cr: 0, nr: 0, heelL: 0, heelR: 0, kneeL: 0, kneeR: 0, upL: 0.03, upR: 0.03, fwL: 0, fwR: 0 };
// 一道波浪四节：胸顶出去 → 收胸顶腰 → 胯送到前面 → 坐回来
const wave = (turn, k) => [
  { ...base, turn, z: -0.075, y: -0.1, hp: 0.42, cp: -0.32, cy: 0, np: -0.24, ny: -turn * 0.85, R: behind, L: trace(0) },
  { ...base, turn, z: 0.03, y: -0.14, hp: 0.1, cp: 0.02, cy: 0, np: 0.1, ny: -turn * 0.85, R: behind, L: trace(0.4) },
  { ...base, turn, z: 0.13, y: -0.1, hp: -0.42, cp: 0.12, cy: 0, np: 0.14, ny: -turn * 0.85, R: behind, L: trace(0.85) },
  { ...base, turn, z: -0.05, y: -0.19, hp: 0.3, cp: 0.24, cy: 0, np: 0.02, ny: -turn * 0.85, R: behind, L: trace(1) },
][k];
const both = (t, turn) => [0, 1, 2, 3].map((k) => [t + k * 0.5, wave(turn, k), k ? ROLL : { ...POP, in: 0.4 }]);
// 正面的大 S：胯先往一边，胸和头再追过去，手在头顶拖着
const high = (x, y) => ({ f: 's', p: [x, y, 0.16], e: [1, 0.1, 0.1], n: [0, 0, 1], g: 'flat' });
const sway = { ...base, turn: 0, z: 0, y: -0.09, w: 0.95, x: 0.035, hp: 0, hr: 0.27, cp: -0.06, cr: 0.22, cy: -0.05, np: 0, ny: 0, nr: 0.14, heelR: 0.35, kneeR: -0.12, upL: 0.18, upR: 0.2, L: high(0.06, 0.9), R: high(0.46, 0.76) };
const chase = { ...sway, hr: 0.12, cr: -0.2, nr: -0.16, y: -0.13, w: 0.6 };
// 蹲到底，手撑着膝盖，胯先起
const low = { ...base, turn: 0, z: -0.09, y: -0.36, hp: 0.34, cp: 0.44, cy: 0, np: -0.2, ny: 0, kneeL: 0.12, kneeR: 0.12, heelL: 0.12, heelR: 0.12, L: { f: 'c', p: [0.22, -0.5, 0.74], e: [1, 0, -0.3], d: [-0.3, -0.7, 0.6], n: [0, -0.7, -0.7], g: 'flat' }, R: { f: 'c', p: [0.22, -0.5, 0.74], e: [1, 0, -0.3], d: [-0.3, -0.7, 0.6], n: [0, -0.7, -0.7], g: 'flat' } };
const rise = { ...low, z: 0.05, y: -0.2, hp: -0.15, cp: 0.34, np: 0.1, heelL: 0, heelR: 0, L: { ...trace(1), p: [0.3, -0.72, 0.3], d: [-0.2, -1, 0.2] }, R: { ...trace(1), p: [0.3, -0.72, 0.3], d: [-0.2, -1, 0.2] } };
const crest = { ...base, turn: 0, z: 0.02, y: -0.05, hp: 0.1, cp: -0.24, cy: 0, np: -0.22, ny: 0, upL: 0.2, upR: 0.2, L: { f: 'c', p: [0.34, 0.5, 0.22], e: [1, 0.1, 0], d: [-0.6, 0.6, -0.3], n: [-0.3, 0, -1], g: 'loose' }, R: { f: 'c', p: [0.34, 0.5, 0.22], e: [1, 0.1, 0], d: [-0.6, 0.6, -0.3], n: [-0.3, 0, -1], g: 'loose' } };
// 结尾：重心甩到右胯，左手叉腰，右手剪刀手横在眼睛边
const end = {
  ...base, smile: 1, mouth: 0.4, turn: 0.18, w: -0.9, x: -0.03, z: 0, y: -0.085, hp: 0, hr: -0.24, hy: 0, cp: -0.05, cr: 0.14, cy: -0.1, np: 0, ny: -0.12, nr: -0.2, heelL: 0.45, kneeL: -0.15, upR: 0.1, fwR: 0.15,
  L: hipHand, R: { f: 'h', p: [0.15, 0.03, 0.12], e: [1, -0.7, 0.1], d: [-0.35, 1, 0.1], n: [0, 0, 1], g: 'peace' },
};
const pop = (s) => ({ ...base, turn: 0, z: 0, y: -0.1, w: 0.8 * s, x: 0.02 * s, hp: 0.05, hr: 0.22 * s, cp: -0.02, cr: -0.03 * s, cy: 0, np: 0.02, ny: 0, nr: 0.08 * s, L: hipHand, R: hipHand, heelL: s < 0 ? 0.35 : 0, heelR: s > 0 ? 0.35 : 0 });
export default score({
  code: 'M77', beats: 16,
  keys: [
    ...both(0, SIDE), ...both(2, -SIDE).map(([t, p, f]) => [t, { ...p, L: p.R, R: p.L }, f]),
    [4, sway, { ...ROLL, in: 0.6 }], [4.5, chase, ROLL], [5, mirror(sway), ROLL], [5.5, mirror(chase), ROLL], [6, sway, ROLL], [6.5, chase, ROLL], [7, mirror(sway), ROLL],
    [8, pop(1), { ...POP, in: 0.44 }], [8.5, pop(-1), POP], [9, pop(1), POP], [10, low, { in: 0.7, hit: 0.7, back: 0.04, wind: 0 }], [11, rise, ROLL], [11.6, crest, ROLL],
    ...both(12, SIDE).slice(0, 3), [14, end, POSE], [15, { nr: -0.1, y: -0.1, np: 0.05 }, TICK],
  ],
  steps: [
    stand(0, 'L', SIDE, 0.12, 0.1, 0.05), stand(0.05, 'R', SIDE, 0.12, 0.2, -0.05, { d: 0.42 }), stand(2, 'R', -SIDE, 0.12, 0.1, 0.05), stand(2.05, 'L', -SIDE, 0.12, 0.2, -0.05, { d: 0.42 }),
    stand(3.95, 'R', 0, 0.16, 0.2), stand(4.4, 'L', 0, 0.16, 0.2), stand(10, 'L', 0, 0.2, 0.36, 0, { d: 0.5, h: 0.04 }),
    stand(12, 'L', SIDE, 0.12, 0.1, 0.05), stand(12.05, 'R', SIDE, 0.12, 0.2, -0.05, { d: 0.42 }), stand(13.75, 'R', 0.18, 0.12, 0.2, 0, { d: 0.4 }), stand(14.02, 'L', 0.18, 0.17, 0.3, 0.05, { d: 0.32 }),
  ],
});
