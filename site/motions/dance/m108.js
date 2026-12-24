// M108 假哭秒变狂喜。缩着肩膀，两只拳头揉眼睛，一抽一抽地哭；忽然停住，从拳头后面露出笑脸，
// 整个人炸开：双拳冲天，连蹦四下，最后一下落地又蹲回去捂眼睛。
import { hop, lift, score } from './score.js';

const SOB = { in: 0.45, hit: 0.8, back: 0.06, wind: 0 }, SLOW = { in: 0.8, hit: 0, back: 0, wind: 0 }, BURST = { in: 0.42, hit: 1.8, back: 0.06, wind: 0.12 }, LAND = { in: 0.34, hit: 1.3, back: 0.08, wind: 0 };
const eye = { f: 'h', p: [0.062, 0.03, 0.17], e: [1, -0.85, 0.1], d: [-0.35, 0.95, -0.05], n: [-0.35, 0, -1], g: 'fist', rub: 1 };
const cry = { w: 0, x: 0, z: -0.02, y: -0.15, hp: 0.14, hr: 0, hy: 0, cp: 0.36, cr: 0, cy: 0, np: 0.34, ny: 0, nr: 0, upL: 0.16, upR: 0.16, fwL: 0.25, fwR: 0.25, kneeL: -0.12, kneeR: -0.12, heelL: 0, heelR: 0, smile: 0, mouth: 0, lid: 0.94, brow: 0, L: eye, R: eye };
const peek = { ...cry, y: -0.17, cp: 0.24, np: 0.06, nr: 0.1, smile: 1, lid: 0, L: { ...eye, p: [0.12, -0.06, 0.17] }, R: { ...eye, p: [0.12, -0.06, 0.17] } };
const vee = { f: 's', p: [0.42, 0.82, 0.1], e: [0.9, -0.5, 0.1], d: [0.35, 0.95, 0.05], n: [0, 0, 1], g: 'fist' };
const joy = { w: 0, z: 0, y: -0.04, hp: -0.03, hr: 0, hy: 0, cp: -0.14, cr: 0, cy: 0, np: -0.14, nr: 0, ny: 0, upL: 0.22, upR: 0.22, fwL: 0, fwR: 0, kneeL: 0.1, kneeR: 0.1, smile: 1, mouth: 1, lid: 0, L: vee, R: vee };
const dip = { y: -0.19, cp: 0.06, np: 0.02, L: { ...vee, p: [0.6, 0.46, 0.2] }, R: { ...vee, p: [0.6, 0.46, 0.2] } };
// 落地那一拍拳头正好顶到最高，歪着头
const up = (k) => ({ ...joy, y: -0.14, cr: k, nr: k, L: { ...vee, p: [0.42 - k, 0.86 + k * 0.6, 0.1] }, R: { ...vee, p: [0.42 + k, 0.86 - k * 0.6, 0.1] } });
const JUMPS = [[7.55, 8.4], [9.2, 10], [11.2, 12], [12.3, 13]];
export default score({
  code: 'M108', beats: 16,
  keys: [
    [0, cry, SOB], [2, { y: -0.17, nr: 0.12, cr: 0.05 }, SOB], [4, { y: -0.15, nr: -0.12, cr: -0.05 }, SOB], [5.2, { nr: 0, cr: 0, y: -0.18, np: 0.4 }, SOB],
    [6, peek, { in: 0.5, hit: 0.2, back: 0, wind: 0 }], [7.1, { y: -0.27, cp: 0.34, np: -0.02, L: { ...vee, f: 'c', p: [0.42, -0.4, 0.42], d: [-0.2, 0.9, 0.3] }, R: { ...vee, f: 'c', p: [0.42, -0.4, 0.42], d: [-0.2, 0.9, 0.3] } }, { in: 0.45, hit: 0, back: 0, wind: 0 }],
    [8, joy, BURST], [9, dip, LAND], [10, up(0.1), { ...BURST, in: 0.5 }], [11, dip, LAND], [12, up(-0.1), { ...BURST, in: 0.5 }],
    [12.5, { ...dip, y: -0.13 }, { in: 0.36, hit: 0, back: 0, wind: 0 }], [13, { ...up(0), y: -0.15 }, BURST], [14, { y: -0.1, np: -0.08 }, LAND],
    [15.3, { ...cry, y: -0.12 }, SLOW],
  ],
  steps: [[0, 'L', 0.1, 0, -0.08, { d: 0.4, h: 0.03 }], [0, 'R', 0.1, 0, -0.08, { d: 0.4, h: 0.03 }], [8.4, 'L', 0.17, 0, 0.3, { d: 0.8, h: 0 }], [8.4, 'R', 0.17, 0, 0.3, { d: 0.8, h: 0 }]],
  groove(t, p) {
    const sob = Math.min(1, Math.max(0, p.lid * 1.4 - 0.3)), u = (t * 1.5) % 1, k = sob * Math.sin(Math.PI * u ** 0.5) * (t % 2 < 1.4 ? 1 : 0.3);
    const a = 0.016 * Math.sin(t * Math.PI * 3) * sob, rub = (h, s) => (h.rub ? { ...h, p: [h.p[0] + a * 0.5 * s, h.p[1] + a * s, h.p[2]] } : h);
    p.hands = p.hands.map(([pose, w]) => [pose.L.rub ? { ...pose, L: rub(pose.L, 1), R: rub(pose.R, -1) } : pose, w]);
    let y = 0;
    for (const [i, [t0, t1]] of JUMPS.entries()) { const j = hop(t, t0, t1), h = i ? 0.1 : 0.13; y += j * h; for (const s of ['L', 'R']) lift(p[s], j, { y: h, pitch: 0.75 }); }
    return { y, upL: k * 0.12, upR: k * 0.12, cp: k * 0.05 };
  },
});
