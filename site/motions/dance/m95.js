// M95 眼镜步 Get Griddy。弓着身子小跳，脚跟一左一右往前点地，两条胳膊一起往身后甩、再荡到身前；
// 然后两手比圈，架在眼睛前当眼镜，脚下不停；最后凑近了再架一次。
import { score, smooth } from './score.js';

const SWING = { in: 0.72, hit: 0.9, back: 0.06, wind: 0.04 }, SNAP = { in: 0.5, hit: 1.6, back: 0.05, wind: 0.05 }, TICK = { in: 0.34, hit: 1, back: 0.1, wind: 0 };
const both = (h) => ({ L: h, R: h });
const lean = { x: 0, z: -0.05, hy: 0, ny: 0, fwL: 0, fwR: 0, heelL: 0, heelR: 0, smile: 0.9, mouth: 0.2, lid: 0 };
const back = (k) => ({ ...lean, w: 0.8 * k, y: -0.15, hp: 0.2, hr: 0.06 * k, cp: 0.42, cy: 0.1 * k, cr: 0.05 * k, np: -0.02, nr: 0.08 * k, upL: 0.05, upR: 0.05, ...both({ f: 's', p: [0.42, -0.56, -0.62], e: [0.8, 0.1, -0.6], d: [0.3, -0.5, -0.8], g: 'loose' }) });
const front = (k) => ({ ...lean, w: 0.8 * k, y: -0.11, hp: 0.12, hr: 0.06 * k, cp: 0.24, cy: 0.08 * k, cr: 0.03 * k, np: 0, nr: 0.06 * k, upL: 0.08, upR: 0.08, ...both({ f: 's', p: [0.22, -0.12, 0.86], e: [0.6, -1, 0], d: [0.05, 0.2, 1], n: [-0.6, -0.8, 0], g: 'loose' }) });
const ring = { f: 'h', p: [0.09, -0.008, 0.168], e: [1, -0.55, 0.1], d: [0.02, 1, 0], n: [-1, -0.1, -0.1], g: 'goggle' };
const glasses = (k) => ({ ...lean, w: 0.75 * k, y: -0.1, hp: 0.06, hr: 0.07 * k, cp: 0.12, cy: 0.06 * k, cr: 0.05 * k, np: 0.02, nr: 0.12 * k, upL: 0.12, upR: 0.12, smile: 1, mouth: 0.35, ...both(ring) });
const throwOut = { ...lean, w: 0, y: -0.12, hp: 0.05, cp: 0.0, np: -0.05, hr: 0, cr: 0, nr: 0, cy: 0, upL: 0.1, upR: 0.1, mouth: 0.7, ...both({ f: 's', p: [0.84, 0.02, 0.3], e: [0.4, -0.5, -0.8], d: [0.9, 0.2, 0.3], n: [0, 0.3, 1], g: 'splay' }) };
const close = { ...glasses(0.3), y: -0.15, z: 0.05, hp: 0.12, cp: 0.24, np: -0.08, nr: 0.16, mouth: 0.6 };
const FLOW = { in: 0.5, hit: 0, back: 0, wind: 0 }, dangle = { y: -0.12, cp: 0.3, ...both({ f: 's', p: [0.45, -0.72, 0.4], e: [0.8, -0.2, -0.8], d: [0.2, -0.5, 0.8], g: 'loose' }) };
const keys = [];
for (let i = 0; i < 8; i++) keys.push([i, (i % 2 ? front : back)(i % 4 < 2 ? (i % 2 ? -1 : 1) : (i % 2 ? -1 : 1)), SWING]);
for (let i = 8; i < 12; i++) keys.push([i, glasses(i % 2 ? -1 : 1), i === 8 ? SNAP : TICK]);
keys.push([12, throwOut, SNAP], [13, back(-1), SWING], [13.5, dangle, FLOW], [14, close, SNAP], [14.5, { y: -0.17, np: 0 }, TICK], [15, { ...close, nr: -0.14, w: -0.3 }, TICK], [15.5, dangle, FLOW]);
// 哪一拍哪只脚的脚跟点到前面；站着的那只脚跟着小跳一下
const TAP = Array.from({ length: 14 }, (_, i) => [i, i % 2 ? 'L' : 'R']);
export default score({
  code: 'M95', beats: 16, keys,
  steps: [[0, 'L', 0.095, -0.05, 0.12], [0, 'R', 0.095, -0.05, 0.12], [14, 'R', 0.17, 0, 0.2, { d: 0.4, h: 0.05 }], [14.2, 'L', 0.14, -0.02, 0.2, { d: 0.35, h: 0.04 }]],
  groove(t, p) {
    let y = 0;
    for (const [at, s] of TAP) for (const q of [t, t - 16]) {
      const k = smooth((q - at + 0.42) / 0.4) * (1 - smooth((q - at - 0.2) / 0.4));
      if (k <= 0) continue;
      const o = s === 'L' ? 'R' : 'L', up = Math.max(0, Math.sin(Math.PI * (q - at + 0.42) / 0.42)) * (q < at ? 1 : 0);
      p[s] = { ...p[s], z: p[s].z + 0.29 * k, x: p[s].x + 0.03 * k, y: p[s].y + 0.09 * Math.sin(Math.PI * k), pitch: -0.5 * k, air: Math.min(1, k * 6) };
      p[o] = { ...p[o], y: p[o].y + 0.03 * up, pitch: 0.25 * up, air: Math.max(p[o].air, Math.min(1, up * 2)) }; y += 0.035 * up;
    }
    return { y };
  },
});
