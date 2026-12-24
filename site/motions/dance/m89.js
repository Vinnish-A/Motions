// M89 猛男版新宝岛 · C 位 solo。秦王扫六合：两臂在胸前一抱，弓步劈开成一条线，左右各一下，再两臂并着平扫过去、扫回来；
// 龙卷风摧毁停车场：提膝，两臂抡成风车，单脚转一整圈，跺下来叉腰死盯。再反着转一圈。
import { mirror, score } from './score.js';

const TAU = Math.PI * 2;
const CHOP = { in: 0.37, hit: 2, back: 0.06, wind: 0.08 }, SWEEP = { in: 0.62, hit: 1.2, back: 0.05, wind: 0.07 }, HUG = { in: 0.42, hit: 1, back: 0.05, wind: 0 }, STOMP = { in: 0.36, hit: 1.8, back: 0.07, wind: 0 }, TICK = { in: 0.28, hit: 1.1, back: 0.1, wind: 0 }, MILL = { in: 0.8, hit: 0, back: 0, wind: 0 };
const blank = { smile: 0, lid: 0.08, mouth: 0, eyes: 2, legL: null, legR: null };
const even = { x: 0, z: 0, hp: 0, hy: 0, hr: 0, cp: 0, cy: 0, cr: 0, np: 0, ny: 0, nr: 0, heelL: 0, heelR: 0, fwL: 0, fwR: 0, upL: 0, upR: 0 };
// 抱臂蓄力：手腕在胸前交叉，重心缩到右腿
const hug = {
  ...blank, ...even, turn: -0.18, w: -0.5, y: -0.2, hp: 0.12, cp: 0.24, cy: -0.12, np: 0.1, ny: 0.2, fwL: 0.3, fwR: 0.3, kneeL: 0.1, kneeR: 0.18,
  L: { f: 'c', p: [-0.4, 0.02, 0.56], e: [1, -0.25, 0], n: [0, -0.2, -1], g: 'blade' }, R: { f: 'c', p: [-0.4, -0.1, 0.68], e: [1, -0.25, 0], n: [0, -0.2, -1], g: 'blade' },
};
// 劈开：重心砸进左弓步，两臂平着甩到底
const blade = { f: 's', p: [0.98, 0.1, -0.02], e: [0, -1, -0.4], n: [0, -1, 0.15], g: 'blade' };
const chop = { ...blank, ...even, turn: 0.12, w: 0.8, y: -0.2, hr: -0.04, cp: -0.08, cr: -0.12, np: 0.02, ny: -0.1, nr: 0.04, upL: 0.05, upR: 0.05, fwL: -0.1, fwR: -0.1, kneeL: 0.2, kneeR: 0.1, L: { ...blade, p: [0.98, 0.06, 0.05] }, R: { ...blade, p: [0.97, 0.2, -0.05] } };
// 平扫：两臂并着指向她左边
const swept = {
  ...blank, ...even, turn: 0.2, w: 0.75, y: -0.22, hp: 0.08, hy: 0.15, cp: 0.12, cy: 0.62, cr: -0.05, np: 0.04, ny: -0.12, fwR: 0.35, fwL: -0.05, kneeL: 0.18, kneeR: 0.08,
  L: { f: 's', p: [0.92, 0.12, 0.3], e: [0.1, -1, 0], n: [0, -1, 0], g: 'blade' }, R: { f: 's', p: [-0.68, 0.02, 0.62], e: [0.6, -1, 0.1], n: [0, -1, 0], g: 'blade' },
};
const through = (p) => ({ ...p, w: 0, y: -0.27, cp: 0.2, cy: 0, turn: 0, hy: 0, ny: 0, L: { ...p.L, p: [0.2, 0.0, 0.92] }, R: { ...p.R, p: [0.2, 0.0, 0.92] } });
// 风车：一条胳膊在上一条在下，a 是转到哪了
const mill = (a) => {
  const arm = (r) => ({ f: 's', p: [0.42 + 0.5 * Math.abs(Math.cos(r)), 0.86 * Math.sin(r), 0.16], e: [0.3, -0.2, -1], n: [0, 0, 1], g: 'blade' });
  return { L: arm(a), R: arm(a + Math.PI) };
};
const up = { p: [0.03, -0.36, 0.3], a: 0.55, yaw: 0 };
const spun = (turn, a, more) => ({ ...blank, ...even, turn, w: 0.98, x: 0.0, z: 0.03, y: -0.04, hp: -0.06, cp: 0.02, np: 0.04, hr: 0.06, cr: -0.03, heelL: 0.32, legR: up, kneeL: 0, kneeR: 0, ...mill(a), ...more });
const hip = { f: 'b', p: [0.185, 0.07, 0.05], e: [1, 0.1, -0.5], d: [-0.6, -0.5, 0.6], g: 'fist' };
const stop = (turn) => ({ ...blank, ...even, turn, w: 0, y: -0.2, z: 0.02, cp: -0.07, np: 0.1, kneeL: 0.2, kneeR: 0.2, upL: 0.06, upR: 0.06, L: hip, R: hip });
// 往她左边转一圈：左脚当轴，右膝提着
const spin = (t) => [
  [t - 0.5, { ...mirror(swept), turn: -0.4, y: -0.21, cy: -0.35, w: -0.35 }, { in: 0.42, hit: 0.6, back: 0, wind: 0 }],
  [t, spun(0.5, 0.1), { in: 0.4, hit: 0, back: 0, wind: 0 }], [t + 0.5, spun(2.1, Math.PI / 2), MILL], [t + 0.95, spun(3.7, Math.PI), MILL], [t + 1.4, spun(5.3, Math.PI * 1.5), MILL],
  [t + 2, stop(TAU), STOMP],
];
const back = spin(12).map(([t, p, f]) => [t, { ...mirror(p), turn: TAU - p.turn }, f]);
export default score({
  code: 'M89', beats: 16,
  keys: [
    [0, hug, HUG], [1, chop, CHOP], [2, mirror(hug), HUG], [3, mirror(chop), CHOP],
    [4, mirror(swept), { ...HUG, in: 0.5 }], [4.55, through(swept), { in: 0.5, hit: 0, back: 0, wind: 0 }], [5, swept, { ...SWEEP, in: 0.5 }], [5.55, through(swept), { in: 0.5, hit: 0, back: 0, wind: 0 }], [6, mirror(swept), { ...SWEEP, in: 0.5 }], [6.98, { y: -0.25, w: -0.85 }, TICK],
    ...spin(8), [10.98, { np: 0.18, y: -0.23 }, TICK], ...back, [15, { np: 0.18, y: -0.23 }, TICK],
  ],
  steps: [
    [0, 'R', 0.28, 0, 0.34, { h: 0.05, d: 0.42 }], [1, 'L', 0.4, 0, 0.42, { h: 0.1, d: 0.42 }], [2, 'L', 0.28, 0, 0.34, { h: 0.04, d: 0.42 }], [3, 'R', 0.4, 0, 0.42, { h: 0.1, d: 0.42 }], [7.4, 'L', 0.18, 0, 0.25, { h: 0.05, d: 0.4 }], [7.95, 'R', 0.2, 0, 0.3, { h: 0.02, d: 0.4 }],
    [9.9, 'L', 0.18, 0, 0.25 + TAU, { ball: 1, d: 2.05 }], [10, 'R', 0.32, 0, 0.36 - TAU, { h: 0, d: 1.6 }],
    [11.45, 'R', 0.18, 0, 0.3 - TAU, { h: 0.05, d: 0.45 }], [13.9, 'R', 0.18, 0, 0.3, { ball: 1, d: 2.05 }], [14, 'L', 0.32, 0, 0.36, { h: 0, d: 1.6 }],
  ],
});
