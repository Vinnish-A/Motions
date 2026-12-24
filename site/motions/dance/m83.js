// M83 极乐净土。蝴蝶步：前掌钉着，膝盖和脚尖一开一合，一小节换一边，换边时后腿弹起来；
// 一只手翻腕停在脸边，一只手翻出去，像拿着扇子。踮脚转一整圈，双手从头顶开出来，最后一手掩在嘴边，侧着头停住。
import { mirror, score } from './score.js';

const TAU = Math.PI * 2;
const HOP = { in: 0.7, hit: 1.3, back: 0.08, wind: 0.05 }, FLIP = { in: 0.62, hit: 0.9, back: 0.05, wind: 0 }, FLOW = { in: 0.95, hit: 0, back: 0, wind: 0 }, BLOOM = { in: 0.8, hit: 1.5, back: 0.05, wind: 0.05 };
const face = { smile: 0.55, mouth: 0, lid: 0.05, brow: 0, eyes: 1 };
const even = { x: 0, z: 0, hp: 0, hy: 0, hr: 0, cp: 0, cy: 0, cr: 0, np: 0, ny: 0, nr: 0, heelL: 0, heelR: 0, kneeL: 0, kneeR: 0, fwL: 0, fwR: 0, legL: null, legR: null };
// 脸边的手 / 翻出去的手；k 是手腕翻到哪面
const near = (k) => ({ f: 'h', p: [0.17, k ? 0.02 : -0.03, 0.12], e: [1, -0.9, 0], d: k ? [-0.3, 1, 0.1] : [0.5, 0.9, 0.2], n: k ? [-0.5, 0.1, 1] : [-0.9, 0.2, -0.4], g: 'open_palm' });
const away = (k) => ({ f: 's', p: [0.86, k ? 0.12 : -0.02, 0.26], e: [0.3, -1, -0.2], d: k ? [0.5, 0.95, 0.1] : [0.95, -0.35, 0.2], n: k ? [0.8, -0.3, 0.6] : [0, 0.9, 0.5], g: 'open_palm' });
// 蝴蝶步在左边：重心左，右手在脸边，左手翻出去。open 1 膝盖打开，0 膝盖并拢
const fly = (open) => ({
  ...face, ...even, turn: 0, w: open ? 0.55 : 0.25, y: open ? -0.14 : -0.075, hr: open ? 0.1 : -0.05, kneeL: open ? 0.3 : -0.2, kneeR: open ? 0.3 : -0.2, heelL: open ? 0.12 : 0.3, heelR: open ? 0.12 : 0.3,
  cp: open ? -0.05 : 0.04, cy: 0.12, cr: open ? -0.1 : 0.04, np: 0.02, ny: 0.08, nr: open ? 0.14 : 0.02, upL: 0.05, upR: 0.08, L: away(open), R: near(open),
});
// 弹起来换边：左脚单腿站，右小腿往后勾
const kick = { ...fly(1), w: 0.95, y: -0.05, hr: 0.14, cr: -0.16, heelL: 0.25, kneeR: 0.1, legR: { p: [0.14, -0.46, -0.3], a: 1.0, yaw: 0.3 }, L: { ...away(1), p: [0.7, 0.6, 0.2] } };
const yaw = (t, side, x, out, o) => [t, side, x, 0, out, { ball: 1, d: 0.7, ...o }];
const OUT = 0.62, IN = -0.24, X = 0.17;
const flap = (t) => ['L', 'R'].flatMap((s) => [yaw(t, s, X, OUT), yaw(t + 1, s, X, IN), yaw(t + 2, s, X, OUT)]);
const wing = (t, f) => [[t, f(fly(1)), HOP], [t + 1, f(fly(0)), FLIP], [t + 2, f(fly(1)), FLIP]];
const id = (p) => p;
// 左脚踮起来单脚转圈，右脚收到膝边，双手从胸前捧到头顶
const cup = (h, x) => ({ f: 'c', p: [x, h, 0.42], e: [1, -0.4, 0], d: [-0.3, 1, 0.1], n: [-0.4, 0.1, -0.9], g: 'open_palm' });
const whirl = (turn, h, x) => ({ ...face, ...even, turn, w: 0.99, y: 0.04, cp: -0.05, np: -0.06, heelL: 0.6, legR: { p: [0.1, -0.4, 0.17], a: 0.9, yaw: 0.35 }, kneeR: 0.5, upL: 0.06, upR: 0.06, L: cup(h, x), R: cup(h, x) });
const bloom = { ...face, ...even, smile: 0.9, mouth: 0.2, turn: TAU, w: -0.5, y: -0.14, hr: -0.12, cp: -0.12, cr: 0.1, np: -0.05, nr: -0.1, heelL: 0.3, kneeL: 0.05, upL: 0.14, upR: 0.14, L: { f: 's', p: [0.62, 0.68, 0.18], e: [0.8, -0.8, 0], d: [0.85, 0.5, 0.1], n: [-0.3, 0.8, 0.4], g: 'splay' }, R: { f: 's', p: [0.72, 0.5, 0.18], e: [0.8, -0.8, 0], d: [0.95, 0.2, 0.1], n: [-0.1, 0.9, 0.4], g: 'splay' } };
// 收尾：右手掩在嘴边，左手翻腕指出去，重心在右
const veil = {
  ...face, ...even, smile: 0.7, turn: TAU, w: -0.85, x: -0.02, y: -0.12, hr: -0.2, cy: 0.18, cp: -0.02, cr: 0.12, np: 0.08, ny: -0.12, nr: -0.18, heelL: 0.42, kneeL: -0.16, upL: 0.04, upR: 0.06,
  L: { f: 's', p: [0.88, -0.05, 0.3], e: [0.3, -0.9, -0.3], d: [0.55, 0.9, 0.1], n: [0.8, -0.35, 0.5], g: 'open_palm' }, R: { f: 'h', p: [0.1, -0.055, 0.16], e: [1, -0.6, 0.1], d: [-0.75, 0.7, 0.05], n: [-0.1, 0, -1], g: 'open_palm' },
};
export default score({
  code: 'M83', beats: 24, laps: 1,
  keys: [
    ...wing(0, id).slice(0, 2), [2, kick, HOP], ...wing(3, mirror).slice(0, 2), [5, mirror(kick), HOP],
    ...wing(6, id), ...wing(9, mirror).slice(0, 2), [11, { ...whirl(-0.3, -0.25, 0.12), w: 0.6, y: -0.12, heelL: 0, legR: null, kneeR: 0 }, FLOW],
    [12, whirl(0.9, -0.1, 0.1), { ...FLOW, in: 0.8 }], [13, whirl(2.6, 0.25, 0.1), { ...FLOW, in: 1.3 }], [14, whirl(4.5, 0.65, 0.12), { ...FLOW, in: 1.3 }], [15, bloom, BLOOM], [16, { y: -0.17, w: -0.6 }, FLIP], [17, { w: 0.4, hr: 0.1, cr: -0.08, nr: 0.08, y: -0.09, heelL: 0, heelR: 0.3, L: { ...bloom.R, p: [0.7, 0.56, 0.18] }, R: { ...bloom.L, p: [0.6, 0.7, 0.18] } }, FLIP], [18.3, { w: -0.4, hr: -0.1, cr: 0.08, nr: -0.08, y: -0.12, heelL: 0.25, heelR: 0, L: bloom.L, R: bloom.R }, FLIP],
    [19.7, { ...bloom, cp: 0.05, w: 0, hr: 0, cr: 0, nr: 0, heelL: 0, upL: 0.04, upR: 0.04, L: { f: 'c', p: [-0.1, -0.05, 0.62], e: [1, -0.4, 0], d: [-0.6, 0.8, 0], n: [-0.4, 0, -1], g: 'open_palm' }, R: { f: 'c', p: [-0.1, -0.15, 0.74], e: [1, -0.4, 0], d: [-0.6, 0.8, 0], n: [-0.4, 0, -1], g: 'open_palm' } }, { ...FLIP, in: 0.8 }],
    [21, veil, BLOOM], [22, { y: -0.14, nr: -0.22 }, FLIP], [23, { nr: -0.12, y: -0.115 }, FLIP],
  ],
  steps: [
    ...flap(0).filter(([t, s]) => t < 2 || s === 'L'), ...flap(3).filter(([t, s]) => t < 5 || s === 'R'), ...flap(6), ...flap(9).filter(([t]) => t < 11),
    [2.95, 'R', X, 0, OUT, { h: 0.02, d: 0.8 }], [5.95, 'L', X, 0, OUT, { h: 0.02, d: 0.8 }],
    [11, 'L', 0.06, 0.03, 0.1, { d: 0.8, h: 0.03 }], [11, 'R', 0.06, -0.03, 0.1, { d: 0.8, h: 0.03 }],
    [14.9, 'L', 0.06, 0.03, 0.2 + TAU, { ball: 1, d: 3.8 }], [15, 'R', 0.26, 0, 0.3 - TAU, { h: 0, d: 2 }], [21, 'L', 0.17, 0.05, 0.4 + TAU, { h: 0.05, d: 0.9 }],
  ],
});
