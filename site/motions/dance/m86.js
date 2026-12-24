// M86 原版新宝岛：脚踩四拍菱形（交叉上前、斜后、斜后、并拢），两条胳膊始终平行，握拳往斜上方甩，一拍上一拍下，左右换。
// 上身不晃，脸上没表情，最后两拍停在斜上方。
import { mirror, mirrorSteps, score, shift } from './score.js';

const UP = { in: 0.42, hit: 1.6, back: 0.07, wind: 0.07 }, DOWN = { in: 0.46, hit: 0.8, back: 0.05, wind: 0.03 };
const blank = { smile: 0, lid: 0.1, mouth: 0, eyes: 2 };
// 往她左上方甩 / 收到右下
const high = {
  ...blank, y: -0.05, hr: 0.05, cr: -0.06, cy: 0.2, cp: -0.03, ny: 0.05, nr: -0.03, upL: 0.08, upR: 0.12,
  L: { f: 's', p: [0.74, 0.6, 0.22], e: [0.5, -1, 0], n: [0.3, -0.6, 0.6], g: 'fist' },
  R: { f: 's', p: [-0.5, 0.2, 0.74], e: [0.7, -1, 0.1], n: [-0.3, -0.6, 0.6], g: 'fist' },
};
const low = {
  y: -0.15, hr: -0.05, cr: 0.05, cy: -0.24, cp: 0.07, ny: -0.03, nr: 0.02, upL: 0, upR: 0,
  L: { f: 's', p: [-0.42, -0.62, 0.42], e: [1, -0.1, -0.3], g: 'fist' },
  R: { f: 's', p: [0.6, -0.72, 0.1], e: [0.7, 0.2, -0.8], g: 'fist' },
};
const box = [
  [0, 'R', -0.05, 0.2, 0, { h: 0.09 }], [1, 'L', 0.23, -0.14, 0.12, { h: 0.08, toe: 0.45 }],
  [2, 'R', 0.22, -0.14, 0.12, { h: 0.08, toe: 0.45 }], [3, 'L', 0.12, 0.02, 0.1, { h: 0.07 }],
];
const one = [];
for (const t of [0, 4]) {
  one.push([t, { ...high, w: -0.85 }, UP], [t + 1, { ...low, w: 0.75 }, DOWN]);
  one.push([t + 2, { ...mirror(high), w: -0.75 }, UP], [t + 3, { ...mirror(low), w: t ? -0.55 : 0.7 }, DOWN]);
}
const two = shift(one.map(([t, p, f]) => [t, mirror(p), f]), 8).filter(([t]) => t < 15);
two.push([15, { y: -0.075, np: 0.05 }, { in: 0.3, hit: 1, back: 0.1, wind: 0 }]);
export default score({
  code: 'M86', beats: 16, keys: [...one, ...two],
  steps: [...box, ...shift(box, 4), ...shift(mirrorSteps([...box, ...shift(box, 4)]), 8)],
});
