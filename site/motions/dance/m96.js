// M96 锤手跳 Hype。一只脚连着蹦，另一条腿一下一下往前踢；同侧的拳头从头顶沿着膝盖外侧往下砸，另一只拳护在腰上。
// 踢着踢着转身，换腿，再加速连踢。
import { mirror, score, smooth } from './score.js';

const HAMMER = { in: 0.46, hit: 1.9, back: 0.06, wind: 0.05 }, UP = { in: 0.5, hit: 0, back: 0, wind: 0 }, FAST = { in: 0.25, hit: 1.4, back: 0.05, wind: 0 };
const waist = { f: 'c', p: [0.32, -0.48, 0.36], e: [0.7, -0.1, -1], d: [-0.3, 0.2, 0.9], n: [-1, 0, 0], g: 'fist' };
// 踢右腿，右拳砸下来
const slam = (k = 1) => ({
  w: 1.05, x: 0, z: -0.03, y: -0.1, hp: -0.1 * k, hy: 0.1, hr: 0.05, cp: 0.24 * k, cy: -0.22 * k, cr: 0.1, np: 0.02, ny: 0.05, nr: 0.06, upL: 0.02, upR: -0.03, fwR: 0.1, smile: 1, mouth: 0.55, kneeL: 0.05, kneeR: 0,
  R: { f: 's', p: [0.42, -0.66, 0.5], e: [0.8, 0, -0.8], d: [0.1, -0.6, 0.8], n: [-0.8, -0.3, 0], g: 'fist' }, L: waist,
});
const raise = (k = 1) => ({
  y: -0.06, hp: 0.04, cp: 0.02, cy: 0.12, cr: 0.02, np: 0, upR: 0.2 * k, mouth: 0.25,
  R: { f: 's', p: k > 0.8 ? [0.5, 0.72, 0.3] : [0.52, 0.1, 0.5], e: [1, -0.4, 0], d: [-0.05, 1, 0.1], n: [-0.4, 0, 1], g: 'fist' }, L: { ...waist, p: [0.34, -0.4, 0.42] },
});
const stomp = {
  w: 0, x: 0, z: 0, y: -0.2, hp: 0.12, hy: 0, hr: 0, cp: 0.2, cy: 0, cr: 0, np: -0.02, ny: 0, nr: 0.1, upL: 0, upR: 0, fwR: 0, fwL: 0, kneeL: 0.25, kneeR: 0.25, mouth: 0.9,
  L: { f: 'c', p: [0.42, -0.62, 0.42], e: [1, 0.1, -0.5], d: [-0.2, -0.7, 0.6], g: 'fist' }, R: { f: 'c', p: [0.42, -0.62, 0.42], e: [1, 0.1, -0.5], d: [-0.2, -0.7, 0.6], g: 'fist' },
};
const KICK = [], keys = [];
[-0.8, -0.8, -0.45, -0.45, -0.1].forEach((turn, t) => { KICK.push([t, 'R', 1, turn]); keys.push([t - 0.5, raise(), UP], [t, slam(), HAMMER]); });
[0.8, 0.8, 0.45, 0.45].forEach((turn, i) => { const t = 6 + i; KICK.push([t, 'L', 1, turn]); keys.push([t - 0.5, mirror(raise()), UP], [t, mirror(slam()), HAMMER]); });
[-0.85, -0.85, -0.5, -0.5, -0.15, -0.15].forEach((turn, i) => { const t = 11 + i * 0.5; KICK.push([t, 'R', 0.75, turn]); keys.push([t - 0.25, raise(0.5), { in: 0.25, hit: 0, back: 0, wind: 0 }], [t, slam(0.7), FAST]); });
// 身子朝哪边：只在蹦起来的那半拍里转
const FACE = [...KICK.map(([t, , size, turn]) => [t, size < 1 ? 0.26 : 0.46, turn]), [5, 0.4, 0], [10, 0.4, 0], [15, 0.4, 0]].sort((a, b) => a[0] - b[0]);
function facing(t) {
  let a = 0;
  for (const [at, d, turn] of [...FACE, ...FACE.map(([q, ...r]) => [q + 16, ...r])]) a += (turn - a) * smooth((t - at + d) / d);
  return a;
}
keys.push([5, { ...stomp, y: -0.15 }, HAMMER], [10, { ...stomp, y: -0.15 }, HAMMER], [14.5, { ...stomp, y: -0.05, cp: 0, L: raise().R, R: raise().R }, UP], [15, stomp, HAMMER]);
export default score({
  code: 'M96', beats: 16, keys,
  steps: [[0, 'L', 0.06, 0, 0.1], [0, 'R', 0.1, 0, 0.12], [5, 'R', 0.17, 0, 0.25, { d: 0.4, h: 0.05 }], [5.45, 'R', 0.07, 0, 0.1, { d: 0.3, h: 0.03 }], [5.95, 'L', 0.1, 0, 0.12, { d: 0.3, h: 0.04 }], [10, 'L', 0.17, 0, 0.25, { d: 0.3, h: 0.05 }], [10.5, 'L', 0.06, 0, 0.1, { d: 0.3, h: 0.03 }],
    [15, 'L', 0.22, 0, 0.35, { d: 0.4 }], [15, 'R', 0.22, 0, 0.35, { d: 0.4 }], [15.6, 'L', 0.06, 0, 0.1, { d: 0.4, h: 0.04 }]],
  groove(t, p) {
    let y = 0;
    const turn = facing(t), c = Math.cos(turn), n = Math.sin(turn);
    for (const [at, s, size] of KICK) for (const q of [t, t - 16]) {
      const d = size < 1 ? 0.26 : 0.46, a = (q - at + d) / d, k = smooth(a) * (1 - smooth((q - at - 0.05) / d));
      if (k <= 0) continue;
      const o = s === 'L' ? 'R' : 'L', up = a < 1 ? Math.sin(Math.PI * a) * size : 0;
      p[s] = { ...p[s], z: p[s].z + 0.56 * k * size, y: p[s].y + 0.36 * k * size + 0.06 * Math.sin(Math.PI * k), pitch: 0.35 * k, air: Math.min(1, k * 5) };
      p[o] = { ...p[o], y: p[o].y + 0.045 * up, pitch: 0.35 * up, air: Math.max(p[o].air, Math.min(1, up * 2)) }; y += 0.05 * up;
    }
    for (const [s, m] of [['L', 1], ['R', -1]]) { const f = p[s], x = f.x * m; p[s] = { ...f, x: (x * c + f.z * n) * m, z: f.z * c - x * n, yaw: f.yaw + turn * m }; }
    return { y, turn, ny: -turn * 0.85 };
  },
});
