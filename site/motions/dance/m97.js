// M97 好哥们 Best Mates。小跑着左右蹦，一条腿往外撩，中间四拍改成往后勾小腿；两条胳膊抬肘、耷着手腕，成对平行地在胸肩的高度左右横甩，手不过头。
import { mirror, score, smooth } from './score.js';

const WIPE = { in: 0.66, hit: 1, back: 0.07, wind: 0.05 }, FAST = { in: 0.42, hit: 1, back: 0.06, wind: 0 }, PASS = { in: 0.42, hit: 0, back: 0, wind: 0 };
// 甩到她左边：人跳到左脚上，右腿往外撩
const side = {
  w: 1.0, x: 0.01, z: 0, y: -0.075, hp: 0.04, hy: 0.06, hr: 0.1, cp: 0.08, cy: 0.22, cr: -0.08, np: 0, ny: -0.06, nr: -0.04, smile: 1, mouth: 0.45, upL: 0.16, upR: 0.16, fwL: 0, fwR: 0.12,
  L: { f: 's', p: [0.8, 0.04, 0.3], e: [0.2, 0.55, -0.8], d: [0.75, -0.6, 0.25], n: [-0.2, -0.75, -0.5], g: 'loose' },
  R: { f: 's', p: [-0.34, 0.02, 0.66], e: [1, 0.7, 0], d: [-0.8, -0.55, 0.2], n: [0.3, -0.7, -0.6], g: 'loose' },
};
const mid = { y: -0.12, L: { ...side.L, p: [0.18, -0.12, 0.72], d: [0, -0.55, 0.8], n: [0, -0.8, -0.5], e: [0.9, 0.5, -0.3] }, R: { ...side.R, p: [0.18, -0.12, 0.72], d: [0, -0.55, 0.8], n: [0, -0.8, -0.5], e: [0.9, 0.5, -0.3] } };
const small = { ...side, y: -0.09, cy: 0.12, cr: -0.05, nr: -0.02, mouth: 0.2, L: { ...side.L, p: [0.52, 0.0, 0.52] }, R: { ...side.R, p: [-0.12, 0.0, 0.7] } };
const deep = { ...side, y: -0.13, hr: 0.13, cr: -0.14, nr: -0.08, cp: 0.12, mouth: 0.8, L: { ...side.L, p: [0.9, 0.1, 0.2] }, R: { ...side.R, p: [-0.44, 0.06, 0.62] } };
const flip = (i) => (i % 2 ? mirror : (p) => p), keys = [], kick = [];
for (let i = 0; i < 8; i++) { keys.push([i - 0.45, mid, PASS], [i, flip(i)(side), WIPE]); kick.push([i, i % 2 ? 'L' : 'R', 1, 0.45, i > 3]); }
for (let i = 0; i < 4; i++) { const t = 8 + i * 0.5; keys.push([t, flip(i)(small), FAST]); kick.push([t, i % 2 ? 'L' : 'R', 0.45, 0.26]); }
for (const [t, i] of [[10, 0], [11, 1]]) { keys.push([t - 0.45, mid, PASS], [t, flip(i)(deep), WIPE]); kick.push([t, i ? 'L' : 'R', 1.15, 0.45]); }
for (let i = 0; i < 4; i++) { const t = 12 + i * 0.5; keys.push([t, flip(i)(small), FAST]); kick.push([t, i % 2 ? 'L' : 'R', 0.45, 0.26]); }
for (const [t, i] of [[14, 0], [15, 1]]) { keys.push([t - 0.45, mid, PASS], [t, flip(i)(deep), WIPE]); kick.push([t, i ? 'L' : 'R', 1.15, 0.45]); }
export default score({
  code: 'M97', beats: 16, keys,
  steps: [[0, 'L', 0.1, 0, 0.15], [0, 'R', 0.1, 0, 0.15]],
  groove(t, p) {
    for (const [at, s, size, d, heel] of kick) for (const q of [t, t - 16]) {
      const k = smooth((q - at + d) / d) * (1 - smooth((q - at - 0.08) / d)) * size;
      if (k > 0) p[s] = { ...p[s], x: p[s].x + (heel ? 0.07 : 0.2) * k, y: p[s].y + (heel ? 0.26 : 0.17) * k, z: p[s].z - (heel ? 0.3 : 0.1) * k, pitch: (heel ? 1.1 : 0.6) * k, air: Math.min(1, k * 5) };
    }
  },
});
