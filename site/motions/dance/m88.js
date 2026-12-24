// M88 猛男版新宝岛。前两小节双臂举过头，一起被风吹得左右倒，胯往反方向顶；
// 后两小节大弓步，一只胳膊平着指出去，另一只弯过头顶拍脑袋，换边再来。全程面无表情盯着人。
import { mirror, score } from './score.js';

const SWAY = { in: 0.62, hit: 0.9, back: 0.06, wind: 0.05 }, LUNGE = { in: 0.42, hit: 1.6, back: 0.07, wind: 0.07 }, PAT = { in: 0.24, hit: 1.4, back: 0.1, wind: 0 };
const blank = { smile: 0, lid: 0.1, mouth: 0, eyes: 2 };
// 倒向她左边
const blown = {
  ...blank, w: -0.75, y: -0.13, hr: -0.1, hy: 0.05, cr: -0.27, cy: 0.08, cp: 0.03, nr: -0.14, np: 0.03, upL: 0.12, upR: 0.2,
  L: { f: 's', p: [0.66, 0.68, 0.1], e: [0.8, -0.5, 0.2], d: [0.95, 0.25, 0.1], n: [0.3, -0.9, 0.3], g: 'flat' },
  R: { f: 's', p: [-0.34, 0.92, 0.16], e: [0.9, 0.2, 0.2], d: [-0.9, 0.42, 0.1], n: [-0.4, -0.85, 0.3], g: 'flat' },
};
const up = { y: -0.055, L: { ...blown.L, p: [0.2, 0.96, 0.16], d: [0.15, 1, 0.05], n: [-0.4, 0, 1] }, R: { ...blown.R, p: [0.2, 0.96, 0.16], d: [0.15, 1, 0.05], n: [-0.4, 0, 1] } };
// 重心压右腿，左臂指出去，右手拍头
const point = {
  ...blank, w: -0.72, y: -0.2, hp: 0.05, hr: 0.05, hy: 0.06, cr: 0.1, cy: 0.05, cp: 0.06, ny: 0.03, nr: 0.08, np: 0.03, upL: 0.06, upR: 0.25, kneeL: 0.1, kneeR: 0.16,
  L: { f: 's', p: [0.97, 0.16, 0.12], e: [0, -1, -0.3], d: [1, 0.1, 0.08], n: [0, -1, 0.1], g: 'blade' },
  R: { f: 'h', p: [0.03, 0.31, 0.03], e: [1, 0.35, 0.1], d: [-0.85, -0.45, 0.05], n: [-0.3, -1, 0], g: 'flat' },
};
const pat = { y: -0.235, np: 0.1, R: { ...point.R, p: [0.02, 0.225, 0.03], d: [-0.9, -0.2, 0.05] } };
const over = { y: -0.15, w: 0, L: { f: 's', p: [0.55, 0.85, 0.1], e: [1, 0, 0], g: 'flat' }, R: { f: 's', p: [0.55, 0.85, 0.1], e: [1, 0, 0], g: 'flat' } };
const PASS = { in: 0.34, hit: 0, back: 0, wind: 0 }, keys = [];
for (const [i, t] of [0, 2, 4, 5, 6, 7].entries()) {
  const flip = i % 2 ? mirror : (p) => p;
  keys.push([t - 0.42, up, PASS], [t, flip(blown), SWAY]);
  if (t < 4) keys.push([t + 1, flip({ y: -0.16, cr: -0.32, hr: -0.13 }), PAT]);
}
for (const [t, flip] of [[8, (p) => p], [12, mirror]]) {
  keys.push([t - 0.4, over, PASS], [t, flip(point), LUNGE]);
  keys.push([t + 1, flip(pat), PAT], [t + 1.5, flip({ y: -0.18, np: 0.02, R: point.R }), PASS], [t + 2, flip(pat), PAT], [t + 2.5, flip({ y: -0.19, np: 0.02, R: point.R }), PASS], [t + 3, flip({ ...pat, y: -0.24 }), PAT]);
}
export default score({
  code: 'M88', beats: 16, keys,
  steps: [[0, 'L', 0.2, 0, 0.24, { d: 0.42 }], [8, 'R', 0.42, 0, 0.32, { h: 0.09, d: 0.55 }], [11.84, 'L', 0.34, 0, 0.32, { h: 0.08, d: 0.4 }], [15.5, 'R', 0.2, 0, 0.24, { d: 0.42 }]],
});
