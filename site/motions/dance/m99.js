// M99 比利弹跳步 Billy Bounce。身子往后靠，单脚连弹两下，另一条腿第一下往前踢、第二下折回屁股底下，两只拳头一前一后地甩，
// 换脚再弹；中间一拍一换，最后双脚落地一顿。每一拍都离一次地。
import { hold, hop, lift, mirror, score } from './score.js';

const LAND = { in: 0.4, hit: 1.3, back: 0.09, wind: 0.05 }, SWAP = { in: 0.42, hit: 1.2, back: 0.07, wind: 0.04 };
const front = { f: 'c', p: [0.2, -0.16, 0.66], e: [0.8, -0.7, -0.1], n: [-0.6, -0.8, 0], g: 'fist' }, rear = { f: 'c', p: [0.68, -0.52, -0.34], e: [0.5, 0.2, -1], g: 'fist' };
// 左脚支撑，右膝提着；k 是哪只手在前
const on = (k, more) => ({
  w: 0.93, y: -0.12, z: 0.01, hp: -0.08, hr: 0.1, hy: 0.1 * k, cp: -0.16, cr: 0.12, cy: 0.24 * k, np: 0.12, ny: 0, nr: 0.08, kneeR: 0.35, kneeL: 0.06, heelL: 0, heelR: 0,
  upL: k > 0 ? 0 : 0.12, upR: k > 0 ? 0.12 : 0, smile: 0.9, mouth: 0.2, L: k > 0 ? rear : front, R: k > 0 ? front : rear, ...more,
});
const off = (k, more) => mirror(on(k, more));
const both = { w: 0, y: -0.2, z: 0, hp: 0.05, hr: 0, hy: 0, cp: 0.12, cr: 0, cy: 0, np: 0.02, nr: 0, kneeL: 0.2, kneeR: 0.2, upL: 0.16, upR: 0.16, mouth: 0.6, L: { ...front, p: [0.5, -0.1, 0.5] }, R: { ...front, p: [0.5, -0.1, 0.5] } };
// [脚, 从第几拍提到第几拍]
const UP = [['R', -0.5, 1.97], ['L', 1.6, 3.97], ['R', 3.6, 5.97], ['L', 5.6, 7.97], ['R', 7.6, 8.97], ['L', 8.6, 9.97], ['R', 9.6, 10.97], ['L', 10.6, 11.97], ['R', 11.6, 13.97], ['L', 13.6, 14.97], ['R', 15.5, 17.97]];
export default score({
  code: 'M99', beats: 16,
  keys: [
    [0, on(1), SWAP], [1, on(-1, { y: -0.14 }), LAND], [2, off(1), SWAP], [3, off(-1, { y: -0.14 }), LAND],
    [4, on(1, { cp: -0.24, np: 0.22 }), SWAP], [5, on(-1, { cp: -0.24, np: 0.22, y: -0.14 }), LAND], [6, off(1, { cp: -0.24, np: 0.22 }), SWAP], [7, off(-1, { cp: -0.24, np: 0.22, y: -0.14 }), LAND],
    [8, on(1), SWAP], [9, off(1), SWAP], [10, on(1, { y: -0.14 }), SWAP], [11, off(1, { y: -0.14 }), SWAP],
    [12, on(1, { mouth: 0.5 }), SWAP], [13, on(-1, { mouth: 0.5, y: -0.15 }), LAND], [14, off(1), SWAP], [15, both, LAND],
  ],
  steps: [[0, 'L', 0.13, 0, 0.2, { d: 0.01, h: 0 }], [0, 'R', 0.13, 0, 0.2, { d: 0.01, h: 0 }]],
  groove(t, p) {
    const n = Math.floor(t), air = hop(t, n + 0.5, n + 0.98);
    for (const [s, a, b] of UP) {
      const k = hold(t, a, b, 0.4, 0.34), tuck = b - a > 2 ? hold(t, a + 0.95, b + 1, 0.42) : 0;   // tuck：从往前踢换成折在身后
      lift(p[s], k, { x: 0.05 + 0.03 * tuck, y: 0.31 + 0.03 * tuck, z: 0.4 - 0.46 * tuck, pitch: -0.15 + 1.05 * tuck });
    }
    for (const s of ['L', 'R']) lift(p[s], air * (p[s].air > 0.99 ? 0 : 1), { y: 0.05, pitch: 0.3 });
    return { y: air * 0.06 };
  },
});
