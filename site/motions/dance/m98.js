// M98 卡尔顿 Fresh。两只拳头成对，像钟摆一样从身前低处荡过去，在齐肩高的地方砸住；膝盖每拍一沉一弹，
// 脚跟着左右换重心，脑袋得意地跟着歪。四下单荡、两下双顿、侧过身再四下、最后越荡越快。
import { mirror, score } from './score.js';

const SWING = { in: 0.5, hit: 1.5, back: 0.08, wind: 0.05 }, LOW = { in: 0.42, hit: 0, back: 0, wind: 0 }, DIP = { in: 0.3, hit: 1.2, back: 0.12, wind: 0 };
// 荡到她左边
const side = {
  w: 0.72, x: 0, y: -0.1, hr: 0.09, hy: 0.16, cr: 0.11, cy: 0.34, cp: -0.02, ny: 0.1, nr: -0.12, np: -0.02, upL: 0.1, upR: 0.08, fwR: 0.18, fwL: 0,
  heelL: 0, heelR: 0.42, kneeL: 0.08, kneeR: -0.12, smile: 1, mouth: 0.25,
  L: { f: 's', p: [0.84, 0.03, 0.34], e: [0.3, -1, -0.2], n: [0, -1, 0], g: 'fist' },
  R: { f: 's', p: [-0.52, -0.02, 0.66], e: [0.7, -0.8, 0], n: [0, -1, 0], g: 'fist' },
};
// 荡过最低点
const low = {
  w: 0, y: -0.165, hr: 0, hy: 0, cr: 0, cy: 0, cp: 0.1, ny: 0, nr: 0, np: 0.04, upL: -0.04, upR: -0.04, fwL: 0, fwR: 0, heelL: 0.1, heelR: 0.1, kneeL: 0.05, kneeR: 0.05,
  L: { f: 's', p: [-0.04, -0.66, 0.62], e: [0.9, -0.2, -0.6], g: 'fist' }, R: { f: 's', p: [-0.04, -0.66, 0.62], e: [0.9, -0.2, -0.6], g: 'fist' },
};
const right = mirror(side), keys = [];
const go = (t, pose, more, d = 0.42) => keys.push([t - d * 0.98, { ...low, ...(more?.turn != null && { turn: more.turn }) }, { ...LOW, in: d * 0.8 }], [t, { ...pose, ...more }, { ...SWING, in: d }]);
go(0, side, { turn: 0 }); go(1, right); go(2, side, { y: -0.12 }); go(3, right, { y: -0.12 });
go(4, side, { mouth: 0.6 }); keys.push([5, { y: -0.17, cr: 0.17, nr: -0.18, L: { ...side.L, p: [0.86, 0.12, 0.26] }, R: { ...side.R, p: [-0.5, 0.08, 0.68] } }, DIP]);
go(6, right, { mouth: 0.6 }); keys.push([7, mirror({ y: -0.17, cr: 0.17, nr: -0.18, L: { ...side.L, p: [0.86, 0.12, 0.26] }, R: { ...side.R, p: [-0.5, 0.08, 0.68] } }), DIP]);
go(8, side, { turn: -0.5, ny: 0.45 }); go(9, right, { turn: -0.5, ny: 0.3, y: -0.13 }); go(10, side, { turn: -0.5, ny: 0.45, y: -0.13 }); go(11, right, { turn: 0, y: -0.13 });
go(12, side, { turn: 0 }, 0.42); go(12.67, right, null, 0.32); go(13.34, side, { y: -0.13 }, 0.32); go(14, right, { y: -0.17, cr: -0.17, mouth: 0.8 }, 0.32); keys.push([15, { y: -0.12 }, DIP]);
export default score({
  code: 'M98', beats: 16, keys,
  steps: [
    [0, 'L', 0.2, 0, 0.25], [0.06, 'R', 0.18, 0, 0.2, { h: 0.03 }], [4, 'L', 0.31, 0, 0.25, { d: 0.42 }], [5, 'R', -0.03, 0, 0.12, { d: 0.44 }], [6, 'R', 0.29, 0, 0.25, { d: 0.44 }], [7, 'L', -0.03, 0, 0.12, { d: 0.44 }],
    [8, 'L', 0.2, 0.08, -0.2, { d: 0.44 }], [9, 'R', 0.18, -0.06, 0.6, { d: 0.4 }], [11, 'L', 0.2, 0, 0.25, { d: 0.42 }], [12, 'R', 0.18, 0, 0.2, { d: 0.4, h: 0.05 }],
  ],
});
