// M107 慢鼓掌接敬礼。面无表情，两拍才拍一下，拍完手停在那儿看着你；三下以后手放下，脚跟一并，
// 唰地一个军礼，纹丝不动四拍，再利落放下。
import { score } from './score.js';

const CLAP = { in: 0.3, hit: 2, back: 0, wind: 0 }, OPEN = { in: 1, hit: 0, back: 0, wind: 0 }, SNAP = { in: 0.28, hit: 1.9, back: 0.035, wind: 0 }, NOD = { in: 0.4, hit: 0.4, back: 0.04, wind: 0 };
const left = { f: 'b', p: [0.024, 0.24, 0.31], e: [1, -0.9, -0.3], d: [-0.06, 0.6, 0.8], n: [-0.9, 0.45, 0], g: 'flat' };
const right = { f: 'b', p: [0.03, 0.265, 0.32], e: [1, -0.6, -0.2], d: [-0.14, 0.4, 0.9], n: [-0.9, -0.45, 0], g: 'flat' };
const wide = { L: { ...left, p: [0.25, 0.2, 0.3] }, R: { ...right, p: [0.29, 0.28, 0.3] } };
const slack = { w: 0.45, x: 0, z: 0, y: -0.045, hp: 0, hr: 0.07, hy: 0, cp: 0.05, cr: 0.05, cy: 0, np: 0.1, ny: 0, nr: 0.14, upL: 0, upR: 0, kneeR: 0.1, smile: 0, mouth: 0, lid: 0.32, eyes: 2 };
const seam = { f: 'c', p: [0.2, -0.94, 0.03], e: [0.3, 0, -1], d: [0.04, -1, 0.02], n: [-1, 0, 0], g: 'blade' };
const erect = { w: 0, y: -0.008, hr: 0, cp: -0.07, cr: 0, np: 0.05, nr: 0, kneeR: 0, lid: 0, L: seam, R: seam };
export default score({
  code: 'M107', beats: 16,
  keys: [
    [0, { ...slack, L: left, R: right }, CLAP], [1.35, wide, OPEN], [2, { L: left, R: right, np: 0.13 }, CLAP], [3.35, { ...wide, np: 0.08 }, OPEN], [4, { L: left, R: right, np: 0.16 }, CLAP],
    [5.6, { np: 0.06, nr: 0.06 }, { in: 0.5, hit: 0, back: 0, wind: 0 }], [7, erect, SNAP],
    [7.72, { R: { f: 'c', p: [0.62, -0.2, 0.22], e: [0.9, -0.5, -0.3], d: [-0.05, 0.95, 0.25], n: [-0.9, -0.1, 0.35], g: 'blade' } }, { in: 0.3, hit: 0, back: 0, wind: 0 }],
    [8, { np: 0.02, upR: 0.06, R: { f: 'h', p: [0.2, 0.0, 0.05], e: [1, 0.3, 0], d: [-0.62, 0.77, 0.08], n: [-0.3, -0.6, 0.7], g: 'blade' } }, SNAP],
    [11.62, { R: { f: 'c', p: [0.62, -0.2, 0.22], e: [0.9, -0.5, -0.3], d: [-0.05, 0.95, 0.25], n: [-0.9, -0.1, 0.35], g: 'blade' } }, { in: 0.3, hit: 0, back: 0, wind: 0 }], [12, { upR: 0, R: seam }, { ...SNAP, in: 0.36 }], [13, { np: 0.12 }, NOD], [13.6, { np: 0.04 }, NOD], [15.35, { ...slack, ...wide }, OPEN],
  ],
  steps: [[0, 'L', 0.075, 0, 0.3, { h: 0, d: 0.01 }], [7, 'R', 0.03, 0, 0.3, { d: 0.32, h: 0.05 }], [14.9, 'R', 0.15, 0.02, 0.35, { d: 0.5, h: 0.04 }]],
});
