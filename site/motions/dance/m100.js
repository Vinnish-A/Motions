// M100 复古迪斯科 Boogie Down。一根手指斜指天，胯顶到对面；砸下来指到对侧胯边，再指回去；
// 双拳在胸前滚轮子，横着挪两步，换边再指天，最后跨开一大步指着天停住。
import { mirror, score } from './score.js';

const HIT = { in: 0.42, hit: 1.7, back: 0.07, wind: 0.08 }, DOWN = { in: 0.42, hit: 1.4, back: 0.07, wind: 0.05 }, IN = { in: 0.4, hit: 0.4, back: 0.03, wind: 0 }, TICK = { in: 0.3, hit: 1.1, back: 0.1, wind: 0 };
const waist = { f: 'b', p: [0.17, 0.08, 0.05], e: [1, 0, -0.5], d: [-0.6, -0.5, 0.6], g: 'fist' };
// 右手指天，胯顶到左边
const sky = {
  w: 0.8, x: 0.01, y: -0.09, z: 0, hp: 0, hr: 0.16, hy: 0.06, cp: -0.08, cr: 0.17, cy: -0.14, np: -0.16, ny: -0.3, nr: 0.08, upR: 0.2, upL: 0, fwR: 0, heelR: 0.45, heelL: 0, kneeR: 0.12, kneeL: 0.05, smile: 1, mouth: 0.35,
  R: { f: 's', p: [0.62, 0.76, 0.12], e: [0.7, -0.7, -0.1], d: [0.64, 0.78, 0.1], n: [0, -0.1, 1], g: 'point' }, L: waist,
};
const cross = {
  w: -0.35, x: 0, y: -0.17, hr: -0.05, hy: 0.05, cp: 0.12, cr: -0.06, cy: 0.3, np: 0.16, ny: 0.28, nr: -0.04, upR: 0, fwR: 0.2, heelR: 0, heelL: 0.12, mouth: 0,
  R: { f: 's', p: [-0.58, -0.64, 0.48], e: [0.7, -0.1, -0.7], d: [-0.7, -0.65, 0.25], n: [0.2, -0.3, -1], g: 'point' }, L: waist,
};
const wheel = { f: 'c', p: [-0.06, -0.3, 0.6], e: [1, -0.35, -0.1], d: [-1, 0, 0.1], n: [0, -1, 0], g: 'fist', roll: 1 };
const roll = (k, more) => ({ turn: 0, w: 0.5 * k, x: 0, y: -0.13, hr: 0.1 * k, hy: 0, cp: 0.06, cr: 0.05 * k, cy: 0.06 * k, np: 0.02, ny: 0, nr: -0.08 * k, upL: 0.06, upR: 0.06, fwR: 0.12, fwL: 0.12, heelL: 0, heelR: 0, kneeL: 0.08, kneeR: 0.08, smile: 0.9, mouth: 0.2, L: wheel, R: wheel, ...more });
export default score({
  code: 'M100', beats: 16,
  keys: [
    [0, sky, HIT], [1, cross, DOWN], [2, sky, HIT], [3, cross, DOWN],
    [4, roll(1), IN], [5, roll(-1, { y: -0.15 }), TICK], [6, roll(1), TICK], [7, roll(-1, { y: -0.17 }), TICK],
    [8, mirror(sky), HIT], [9, mirror(cross), DOWN], [10, mirror(sky), HIT], [11, mirror(cross), DOWN],
    [12, roll(-1), IN], [13, roll(1, { y: -0.19, cp: 0.1 }), TICK], [14, { ...mirror(sky), y: -0.17, w: -0.75, cr: -0.24, mouth: 0.8 }, HIT], [15, { y: -0.21, np: -0.22 }, TICK],
  ],
  steps: [
    [0, 'R', 0.22, 0, 0.3, { d: 0.42 }], [0.02, 'L', 0.13, 0, 0.15, { d: 0.3, h: 0.04 }], [4, 'L', 0.26, 0, 0.2], [5, 'R', 0.02, 0, 0.15], [6, 'L', 0.36, 0, 0.2], [7, 'R', -0.12, 0, 0.15],
    [8, 'L', 0.22, 0, 0.3, { d: 0.42 }], [8.02, 'R', 0.13, 0, 0.15, { d: 0.5, h: 0.05 }], [12, 'R', 0.2, 0, 0.2], [13, 'L', 0.1, 0, 0.15], [14, 'L', 0.33, 0, 0.4, { d: 0.42 }], [15.5, 'L', 0.13, 0, 0.15, { d: 0.45 }],
  ],
  groove(t, p) {                       // 滚轮子：两拳绕着同一根轴，一拍一圈半
    const a = t * Math.PI * 3, spin = (h, q) => (h.roll ? { ...h, p: [h.p[0], h.p[1] + 0.2 * Math.sin(q), h.p[2] + 0.2 * Math.cos(q)] } : h);
    p.hands = p.hands.map(([pose, w]) => [pose.L.roll || pose.R.roll ? { ...pose, L: spin(pose.L, a), R: spin(pose.R, a + Math.PI) } : pose, w]);
  },
});
