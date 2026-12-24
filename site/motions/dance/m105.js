// M105 无限连环 Dab。脸埋进弯着的那只胳膊肘，另一只胳膊朝同一个斜上方伸直；左右左右连砸四下，第四下埋住不动，
// 再换边来四下，最后越换越快。一只脚跨出去，膝盖顶上。
import { mirror, score } from './score.js';

const DAB = { in: 0.36, hit: 1.9, back: 0.06, wind: 0.07 }, FAST = { in: 0.28, hit: 1.6, back: 0.05, wind: 0 }, TICK = { in: 0.28, hit: 1.1, back: 0.12, wind: 0 }, OPEN = { in: 0.5, hit: 0.3, back: 0, wind: 0 };
// 朝她左上方
const dab = {
  w: 0.55, x: 0, z: 0, y: -0.14, hp: 0.06, hr: 0.06, hy: 0.12, cp: 0.2, cr: 0.14, cy: 0.12, np: 0.54, ny: -0.2, nr: 0.2, upL: 0.14, upR: 0.16, fwR: 0.3, fwL: 0, heelR: 0.4, heelL: 0, kneeL: 0.1, kneeR: 0.05, smile: 0.7, mouth: 0, lid: 0.5,
  L: { f: 's', p: [0.88, 0.42, 0.06], e: [0, -1, -0.2], d: [0.88, 0.45, 0.05], n: [0, -0.4, 1], g: 'blade' },
  R: { f: 's', p: [-0.6, 0.5, 0.52], e: [0.6, -0.1, 1], d: [-0.85, 0.5, -0.1], n: [-0.2, -0.4, -1], g: 'blade' },
};
const other = mirror(dab), deep = { y: -0.2, np: 0.6 };
const reveal = { w: 0, y: -0.06, hr: 0, hy: 0, hp: 0, cp: -0.04, cr: 0, cy: 0, np: -0.02, ny: 0, nr: 0, upL: 0.05, upR: 0.05, fwL: 0, fwR: 0, heelL: 0, heelR: 0, smile: 1, mouth: 0.4, lid: 0, L: { f: 'c', p: [0.5, -0.35, 0.5], e: [0.8, -0.7, 0], n: [-0.3, -1, 0], g: 'fist' }, R: { f: 'c', p: [0.5, -0.35, 0.5], e: [0.8, -0.7, 0], n: [-0.3, -1, 0], g: 'fist' } };
export default score({
  code: 'M105', beats: 16,
  keys: [
    [0, dab, DAB], [1, other, DAB], [2, dab, DAB], [3, { ...other, y: -0.18 }, DAB], [4, deep, TICK], [5, { y: -0.16 }, TICK], [6, reveal, OPEN], [7, { y: -0.12, np: 0.05 }, TICK],
    [8, other, DAB], [9, dab, DAB], [10, other, DAB], [11, { ...dab, y: -0.18 }, DAB], [12, deep, TICK],
    [12.67, other, FAST], [13.34, dab, FAST], [14, { ...other, y: -0.22 }, FAST], [15, { y: -0.18 }, TICK],
  ],
  steps: [
    [0, 'L', 0.24, 0.02, 0.4, { d: 0.42 }], [0.02, 'R', 0.18, 0, 0.3, { h: 0.05 }], [3, 'R', 0.3, 0.02, 0.4, { d: 0.42 }], [6, 'R', 0.14, 0, 0.2], [6.5, 'L', 0.14, 0, 0.2],
    [8, 'R', 0.24, 0.02, 0.4, { d: 0.42 }], [11, 'L', 0.3, 0.02, 0.4, { d: 0.42 }], [14, 'R', 0.3, 0.02, 0.4, { d: 0.42 }],
  ],
});
