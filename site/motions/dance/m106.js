// M106 撒钞票。左手掌心朝上端在胸前，右手压在掌心上一张一张往外拨，一拍一张，越拨越快；
// 两手对着搓两下，换手再拨，最后两手往上一扬。身子往后靠，脚下一步一并。没有钞票，全在手上。
import { mirror, score } from './score.js';

const FLICK = { in: 0.3, hit: 1.8, back: 0.06, wind: 0 }, BACK = { in: 0.4, hit: 0, back: 0, wind: 0 }, FAST = { in: 0.18, hit: 1.4, back: 0.05, wind: 0 }, IN = { in: 0.45, hit: 0.3, back: 0, wind: 0 }, TOSS = { in: 0.42, hit: 1.8, back: 0.06, wind: 0.1 };
const plate = { f: 'b', p: [0.09, 0.2, 0.33], e: [1, -0.7, -0.2], d: [-0.55, 0.12, 0.9], n: [0.05, 1, -0.1], g: 'flat' };
// 右手压在左手上 / 拨出去
const press = { f: 'b', p: [-0.02, 0.27, 0.32], e: [1, -0.1, -0.1], d: [-0.75, -0.02, 0.6], n: [0, -1, 0], g: 'flat' };
const out = { f: 'b', p: [0.4, 0.35, 0.29], e: [0.5, -0.9, -0.3], d: [0.88, 0.16, 0.45], n: [0.15, -0.95, 0.3], g: 'flat' };
const lean = (k, more) => ({ w: 0.6 * k, x: 0, z: 0, y: -0.1, hp: -0.06, hr: 0.09 * k, hy: 0.04 * k, cp: -0.08, cr: 0.09 * k, cy: 0.05 * k, np: 0.16, ny: 0, nr: -0.08 * k, upL: 0, upR: 0.02, kneeL: 0.05, kneeR: 0.05, heelL: k < 0 ? 0.3 : 0, heelR: k > 0 ? 0.3 : 0, smile: 0.9, mouth: 0, ...more });
const deal = [], flick = (t, k, more, force = FLICK, back = 0.42) => deal.push([t - back, { y: -0.07, L: plate, R: press }, { ...BACK, in: back * 0.9 }], [t, { ...lean(k, more), L: { ...plate, p: [0.09, 0.18, 0.33] }, R: out }, force]);
flick(0, 1); flick(1, 1, { y: -0.13 }); flick(2, -1); flick(3, -1, { y: -0.13 }); flick(4, 1, { np: 0.2 }); flick(4.5, 1, { y: -0.12 }, FAST, 0.25); flick(5, 1, { y: -0.13 }, FAST, 0.25);
const half = deal.map(([t, p, f]) => [t + 8, mirror(p), f]).filter(([t]) => t > 7.5);
const rub = { f: 'b', p: [0.028, 0.23, 0.33], e: [1, -0.5, -0.1], d: [-0.12, 0.75, 0.65], n: [-1, 0, 0], g: 'flat', rub: 1 };
const up = { f: 's', p: [0.5, 0.62, 0.42], e: [0.8, -1, 0], d: [0.3, 0.8, 0.45], n: [0, 0.75, 0.6], g: 'splay' };
export default score({
  code: 'M106', beats: 16,
  keys: [
    ...deal, [6, { ...lean(-0.6), y: -0.13, cp: 0.06, np: 0.05, L: rub, R: rub }, IN], [7, { y: -0.15, w: 0.2 }, FLICK], ...half.filter(([t]) => t < 13.2),
    [13.5, { ...lean(0), y: -0.16, cp: 0.1, np: 0.1, L: { ...rub, p: [0.04, 0.15, 0.3] }, R: { ...rub, p: [0.04, 0.15, 0.3] } }, IN],
    [14, { ...lean(0), y: -0.04, cp: -0.16, np: -0.1, upL: 0.18, upR: 0.18, mouth: 0.8, L: up, R: up }, TOSS], [15, { y: -0.09, np: -0.02, L: { ...up, p: [0.72, 0.36, 0.42] }, R: { ...up, p: [0.72, 0.36, 0.42] } }, { in: 0.9, hit: 0, back: 0, wind: 0 }],
  ],
  steps: [
    [0, 'L', 0.22, 0, 0.25], [1, 'R', 0.02, 0, 0.15], [2, 'R', 0.22, 0, 0.25], [3, 'L', 0.02, 0, 0.15], [4, 'L', 0.2, 0, 0.25], [6, 'R', 0.16, 0, 0.2],
    [8, 'R', 0.22, 0, 0.25], [9, 'L', 0.02, 0, 0.15], [10, 'L', 0.22, 0, 0.25], [11, 'R', 0.02, 0, 0.15], [12, 'R', 0.2, 0, 0.25], [14, 'L', 0.16, 0.02, 0.2, { d: 0.42 }], [15.4, 'R', 0.13, 0, 0.2, { h: 0.05 }],
  ],
  groove(t, p) {                       // 搓手：两掌一前一后错着滑
    const k = 0.035 * Math.sin(t * Math.PI * 4), slide = (h, s) => (h.rub ? { ...h, p: [h.p[0], h.p[1] + s * k * 0.7, h.p[2] + s * k] } : h);
    p.hands = p.hands.map(([pose, w]) => [pose.L.rub ? { ...pose, L: slide(pose.L, 1), R: slide(pose.R, -1) } : pose, w]);
  },
});
