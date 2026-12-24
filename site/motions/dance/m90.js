// M90 新宝岛大串烧，压轴。遮脸扯开甩一下肚、菱形步、左右各一次仙人指路加挠头、龙卷风转一整圈，跺下来两臂在头顶比一颗大心，这才第一次笑。
// 前面几段直接取 M87、M86、M88、M89 的姿势和落脚，只挪拍子。
import { score } from './score.js';
import m86 from './m86.js';
import m87 from './m87.js';
import m88 from './m88.js';
import m89 from './m89.js';

const TAU = Math.PI * 2;
// 取 [from, to) 这几拍，挪 by 拍
const part = (list, from, to, by) => list.filter(([t]) => t >= from && t < to).map(([t, ...rest]) => [t + by, ...rest]);
const cut = (dance, from, to, by = 0) => part(dance.keys.map((k) => [k.t, k.pose, k.force]), from, to, by);
const walk = (dance, from, to, by = 0) => part(dance.steps, from, to, by);
const heart = { f: 'h', p: [0.13, 0.25, 0.03], e: [1, 0, 0.1], d: [-1, -0.32, 0], n: [-0.35, -1, 0], g: 'cup' };
const love = {
  turn: TAU, smile: 1, mouth: 0.55, lid: 0, eyes: 1, brow: 0, w: 0.6, x: 0, z: 0.02, y: -0.09, hp: 0, hy: 0, hr: 0.12, cp: -0.06, cy: 0, cr: -0.12, np: 0.02, ny: 0, nr: -0.16,
  heelL: 0, heelR: 0.3, legL: null, legR: null, kneeL: 0.05, kneeR: -0.1, upL: 0.3, upR: 0.3, fwL: 0, fwR: 0, L: heart, R: heart,
};
const open = { f: 's', p: [0.42, 0.42, 0.6], e: [1, -0.4, 0], n: [0, 0, 1], g: 'flat' };
export default score({
  code: 'M90', beats: 16, laps: 1,
  keys: [
    ...cut(m87, 0, 3), ...cut(m87, 3.4, 4.2, -1), ...cut(m86, 0, 4, 4), ...cut(m88, 7.5, 9.2), ...cut(m88, 11.5, 13.2, -2), ...cut(m89, 7.4, 9.3, 4),
    ...cut(m89, 9.3, 9.9, 4).map(([t, p, f]) => [t, { ...p, L: { ...p.L, p: [0.9, 0.3, 0.15] }, R: { ...p.R, p: [0.62, 0.75, 0.1] } }, f]),
    [14, love, { in: 0.42, hit: 1.6, back: 0.07, wind: 0 }], [15, { w: -0.6, hr: -0.12, cr: 0.12, nr: 0.16, heelL: 0.3, heelR: 0, kneeL: -0.1, kneeR: 0.05 }, { in: 0.5, hit: 0.9, back: 0.06, wind: 0.05 }],
    [15.55, { w: 0, hr: 0, cr: 0, nr: 0, smile: 0.2, mouth: 0, heelL: 0, L: open, R: open }, { in: 0.42, hit: 0, back: 0, wind: 0 }],
  ],
  steps: [
    ...walk(m87, 0, 3), ...walk(m86, 0, 4, 4), ...walk(m88, 8, 9), ...walk(m88, 11, 12, -2),
    [11.4, 'L', 0.18, 0, 0.25, { h: 0.05, d: 0.42 }], [11.95, 'R', 0.2, 0, 0.3, { h: 0.03, d: 0.42 }],
    [13.9, 'L', 0.18, 0, 0.2 + TAU, { ball: 1, d: 2.05 }], [14, 'R', 0.2, 0, 0.22 - TAU, { h: 0, d: 1.6 }],
  ],
});
