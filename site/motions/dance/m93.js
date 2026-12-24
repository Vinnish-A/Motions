// M93 橙色正义 Orange Justice。橡皮腿：膝盖一拍夹、一拍开；小臂在胸前交叉着劈，再像甩鞭子一样左右轮流甩；
// 深蹲把两手从低处往外兜一大圈，跳起来在头顶拍手，连拍两下。
import { mirror, score, smooth } from './score.js';

const CHOP = { in: 0.44, hit: 1.5, back: 0.08, wind: 0.05 }, WHIP = { in: 0.6, hit: 1.4, back: 0.07, wind: 0.06 }, FLOW = { in: 0.5, hit: 0, back: 0, wind: 0 }, CLAP = { in: 0.4, hit: 1.8, back: 0.02, wind: 0.05 };
const zero = { w: 0, x: 0, z: 0, hp: 0.05, hy: 0, hr: 0, cp: 0.1, cy: 0, cr: 0, np: 0, ny: 0, nr: 0, upL: 0, upR: 0, fwL: 0, fwR: 0, heelL: 0, heelR: 0 };
const IN = { kneeL: -0.42, kneeR: -0.42 }, OUT = { kneeL: 0.5, kneeR: 0.5 };
const blade = { e: [1, -0.6, -0.2], d: [-0.5, 0.55, 0.65], n: [-0.8, -0.3, 0], g: 'flat' };
const cross = (k) => ({
  ...zero, ...IN, y: -0.19, w: 0.35 * k, hr: 0.05 * k, cy: 0.16 * k, nr: 0.06 * k, smile: 0.9, mouth: 0.2, fwL: 0.15, fwR: 0.15,
  // 一条在前一条在后，隔着一拳
  L: { f: 'c', p: k > 0 ? [-0.36, 0.08, 0.8] : [-0.36, -0.3, 0.46], ...blade, e: k > 0 ? [1, 0.1, 0.3] : [1, -0.9, -0.2] }, R: { f: 'c', p: k > 0 ? [-0.36, -0.3, 0.46] : [-0.36, 0.08, 0.8], ...blade, e: k > 0 ? [1, -0.9, -0.2] : [1, 0.1, 0.3] },
});
const apart = {
  ...OUT, y: -0.11, cp: 0, cy: 0, smile: 1, mouth: 0.5, upL: 0.08, upR: 0.08, fwL: 0, fwR: 0,
  L: { f: 'c', p: [0.62, 0.02, 0.34], e: [0.5, -1, -0.4], d: [0.55, 0.8, 0.2], n: [-0.2, 0, 1], g: 'splay' }, R: { f: 'c', p: [0.62, 0.02, 0.34], e: [0.5, -1, -0.4], d: [0.55, 0.8, 0.2], n: [-0.2, 0, 1], g: 'splay' },
};
// 甩鞭：左臂往左上抽出去，右臂收在肚子前，身子往右躲
const whip = {
  ...zero, kneeL: 0.45, kneeR: -0.3, y: -0.15, w: -0.7, hr: -0.09, cr: 0.16, cy: 0.2, ny: 0.15, nr: 0.05, smile: 1, mouth: 0.45, upL: 0.12,
  L: { f: 's', p: [0.8, 0.46, 0.22], e: [0.3, -1, 0], d: [0.85, 0.45, 0.2], n: [0, -0.4, 0.9], g: 'splay' }, R: { f: 'c', p: [0.0, -0.42, 0.5], e: [1, -0.2, -0.5], d: [-0.7, -0.1, 0.6], n: [-0.3, -0.6, -0.6], g: 'loose' },
};
const pass = { y: -0.1, L: { f: 'c', p: [0.25, -0.2, 0.62], e: [0.7, -0.8, 0], g: 'loose' }, R: { f: 'c', p: [0.25, -0.2, 0.62], e: [0.7, -0.8, 0], g: 'loose' } };
// 蹲到底，两手从低处往外兜
const scoop = {
  ...zero, ...OUT, kneeL: 0.6, kneeR: 0.6, y: -0.3, hp: 0.2, cp: 0.24, np: -0.12, smile: 0.9, mouth: 0.2,
  L: { f: 's', p: [0.6, -0.72, 0.4], e: [0.6, 0, -0.8], d: [0.5, -0.8, 0.3], n: [-0.3, -0.2, 0.9], g: 'splay' }, R: { f: 's', p: [0.6, -0.72, 0.4], e: [0.6, 0, -0.8], d: [0.5, -0.8, 0.3], n: [-0.3, -0.2, 0.9], g: 'splay' },
};
const fan = { y: -0.12, hp: 0.03, cp: -0.02, np: -0.1, L: { f: 's', p: [0.95, 0.15, 0.15], e: [0.1, -1, 0], d: [1, 0.2, 0.1], n: [0, 0.3, 1], g: 'splay' }, R: { f: 's', p: [0.95, 0.15, 0.15], e: [0.1, -1, 0], d: [1, 0.2, 0.1], n: [0, 0.3, 1], g: 'splay' } };
const over = (x) => ({ f: 'h', p: [x, 0.3 - x * 0.12, 0.05], e: [1, 0, 0.1], d: [0.02, 1, 0], n: [-1, 0, 0.1], g: 'blade' });
const clap = { ...zero, ...IN, kneeL: 0.1, kneeR: 0.1, hp: 0, cp: -0.08, np: -0.12, y: -0.03, upL: 0.22, upR: 0.22, smile: 1, mouth: 0.9, L: over(0.029), R: over(0.029) };
const part = { y: -0.07, L: over(0.16), R: over(0.16) };
const up = { f: 's', p: [0.42, 0.42, 0.5], e: [0.8, -0.8, 0], d: [-0.05, 1, 0.1], n: [-1, 0, 0.1], g: 'flat' };
const keys = [];
for (const t of [0, 2]) keys.push([t, cross(t ? -1 : 1), CHOP], [t + 1, apart, CHOP]);
for (const [t, flip] of [[4, (p) => p], [5, mirror], [6, (p) => p], [7, mirror]]) keys.push([t - 0.42, pass, FLOW], [t, flip(whip), WHIP]);
keys.push([8, scoop, { in: 0.6, hit: 1, back: 0.05, wind: 0 }], [9, fan, FLOW], [10, clap, CLAP], [10.5, part, FLOW], [11, { ...clap, y: -0.08 }, CLAP]);
keys.push([11.55, { ...pass, ...zero, ...OUT, smile: 0.9, mouth: 0.2 }, FLOW], [12, cross(-1), CHOP], [12.5, { ...apart, y: -0.14 }, { ...CHOP, in: 0.34 }], [13, cross(1), { ...CHOP, in: 0.34 }], [13.55, { y: -0.13, L: up, R: up }, FLOW], [14, clap, { ...CLAP, in: 0.45 }], [14.5, part, FLOW], [15, { ...clap, y: -0.1, nr: 0.12, cr: 0.05 }, CLAP], [15.5, apart, FLOW]);
const HOP = [10, 14];
export default score({
  code: 'M93', beats: 16, keys,
  steps: [[0, 'L', 0.2, 0, 0.26, { d: 0.4 }], [0.02, 'R', 0.2, 0, 0.26], [7.75, 'R', 0.29, 0, 0.5, { d: 0.42 }], [8, 'L', 0.29, 0, 0.5, { d: 0.42 }], [11.9, 'R', 0.2, 0, 0.26, { d: 0.42 }], [11.75, 'L', 0.2, 0, 0.26, { d: 0.42 }]],
  // 拍手那一下整个人蹦离地面
  groove(t, p) {
    for (const at of HOP) {
      const u = (t - at + 0.32) / 0.64; if (u <= 0 || u >= 1) continue;
      const k = 4 * u * (1 - u), y = 0.075 * k;
      for (const s of ['L', 'R']) p[s] = { ...p[s], y: p[s].y + y, pitch: 0.5 * k, air: Math.min(1, k * 2) };
      return { y: y + 0.015 * k };
    }
  },
});
