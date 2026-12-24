// M101 骑小马接哥萨克蹲踢。两手在胸前拽缰绳，单脚颠，右、左、右右换着蹦；右手抡起来甩套马索；
// 抱臂一沉到底，蹲着左右换腿往前踢，最后蹿起来双脚落地。
import { hold, hop, lift, mirror, score } from './score.js';

const TROT = { in: 0.36, hit: 1.1, back: 0.09, wind: 0 }, DROP = { in: 0.55, hit: 1.2, back: 0.05, wind: 0.05 }, KICK = { in: 0.34, hit: 1.4, back: 0.05, wind: 0 }, LEAP = { in: 0.42, hit: 0.6, back: 0, wind: 0 };
const rein = { f: 'c', p: [-0.24, -0.22, 0.7], e: [0.9, -0.8, 0], d: [-0.3, 0, 1], n: [0, -1, 0], g: 'fist' };
const trot = (k, more) => ({
  w: 0.8 * k, x: 0, z: 0, y: -0.15, hp: 0.12, hr: 0.08 * k, hy: 0, cp: 0.1, cr: 0.04 * k, cy: 0.05 * k, np: 0.03, ny: 0, nr: -0.05 * k, kneeL: 0.22, kneeR: 0.22, heelL: 0, heelR: 0, upL: 0.03, upR: 0.03, fwL: 0.1, fwR: 0.1,
  smile: 0.9, mouth: 0.25, L: { ...rein, p: [rein.p[0], rein.p[1] - 0.12, 0.62] }, R: { ...rein, p: [rein.p[0] - 0.06, rein.p[1] + 0.07, 0.76] }, ...more,
});
const LASSO = { f: 's', p: [0.32, 0.86, 0.1], e: [1, -0.2, 0.1], d: [-0.1, 1, 0.1], n: [0, 0, 1], g: 'fist', roll: 1 };
const lasso = (k, more) => trot(k, { cr: 0.1, cy: -0.06, upR: 0.22, mouth: 0.5, L: { ...rein, p: [0.02, -0.28, 0.66] }, R: LASSO, ...more });
const fold = { upL: 0.08, upR: 0.08, fwL: 0.25, fwR: 0.25, L: { f: 'c', p: [-0.36, -0.02, 0.62], e: [1, 0.1, 0.3], d: [-1, 0, 0.05], n: [0, -0.9, -0.4], g: 'blade' }, R: { f: 'c', p: [-0.4, -0.2, 0.5], e: [1, 0, 0.3], d: [-1, 0, 0.05], n: [0, -0.9, -0.4], g: 'blade' } };
const squat = { w: 0, x: 0, y: -0.43, z: -0.03, hp: 0.16, hr: 0, hy: 0, cp: 0.14, cr: 0, cy: 0, np: -0.02, ny: 0, nr: 0, heelL: 0.6, heelR: 0.6, kneeL: 0.3, kneeR: 0.3, smile: 0.8, mouth: 0, ...fold };
// 压在左腿上，踢右腿
const kick = { ...squat, w: 0.85, y: -0.42, cp: 0.03, cr: 0.05, cy: 0.08, hy: 0.1, kneeR: 0.02, heelR: 0, mouth: 0.4 };
const fling = { f: 's', p: [0.66, 0.6, 0.14], e: [0.6, -1, 0], n: [0, 0, 1], g: 'fist' };
// [脚, 从第几拍离地到第几拍]：右、左、右右，左、右、左左
const UP = [['L', -0.48, 0.96], ['R', 0.52, 1.96], ['L', 1.52, 3.96], ['R', 3.52, 4.96], ['L', 4.52, 5.96], ['R', 5.52, 7.7], ['R', 14.52, 15.96], ['L', 15.52, 18]];
export default score({
  code: 'M101', beats: 16,
  keys: [
    [0, trot(-1), TROT], [1, trot(1), TROT], [2, trot(-1), TROT], [3, trot(1), TROT],
    [4, lasso(1), TROT], [5, lasso(-1), TROT], [6, lasso(1, { ny: -0.12 }), TROT], [7, lasso(-1), TROT],
    [8, squat, DROP], [9, kick, KICK], [10, mirror(kick), KICK], [11, kick, KICK], [12, mirror(kick), KICK],
    [12.9, { ...trot(0), y: 0.02, hp: 0, cp: -0.06, np: -0.08, mouth: 0.9, upL: 0.2, upR: 0.2, fwL: 0, fwR: 0, L: fling, R: fling }, LEAP],
    [14, { ...trot(0), y: -0.22, mouth: 0.9, L: { ...fling, p: [0.72, 0.5, 0.14] }, R: { ...fling, p: [0.72, 0.5, 0.14] } }, TROT], [15, trot(1), TROT],
  ],
  steps: [
    [0, 'L', 0.1, 0, 0.3, { h: 0, d: 0.01 }],
    [8, 'L', 0.09, -0.02, 0.3, { d: 0.4 }], [8.04, 'R', 0.09, -0.02, 0.3, { d: 0.3, h: 0.03 }], [13.92, 'L', 0.18, 0, 0.35, { d: 0.9, h: 0 }], [13.92, 'R', 0.18, 0, 0.35, { d: 0.9, h: 0 }], [15, 'L', 0.1, 0, 0.3, { d: 0.42, h: 0.08 }], [15.9, 'R', 0.1, 0, 0.3, { d: 1.2, h: 0 }],
  ],
  groove(t, p) {
    let y = 0;
    for (const [s, a, b] of [['R', 8.62, 9.72], ['L', 9.62, 10.72], ['R', 10.62, 11.72], ['L', 11.62, 12.6]]) lift(p[s], hold(t, a, b, 0.36, 0.32), { x: 0.02, y: 0.1, z: 0.64, pitch: -0.5, yaw: -0.15 });
    for (const [s, a, b] of UP) lift(p[s], hold(t, a, b, 0.4, 0.34), { x: 0.02, y: 0.17, z: -0.05, pitch: 0.75 });
    if (t < 7 || t > 15) { const j = hop(t % 1, 0.52, 0.97); y += 0.05 * j; for (const s of ['L', 'R']) lift(p[s], p[s].air > 0.99 ? 0 : j, { y: 0.045, pitch: 0.3 }); }
    const leap = hop(t, 13, 13.92);
    for (const s of ['L', 'R']) lift(p[s], leap, { x: 0.03, y: 0.11, pitch: 0.7 });
    const a = t * Math.PI * 2;         // 套马索：头顶一拍一圈
    p.hands = p.hands.map(([pose, w]) => [pose.R.roll ? { ...pose, R: { ...pose.R, p: [0.36 + 0.24 * Math.cos(a), 0.84, 0.1 + 0.24 * Math.sin(a)] } } : pose, w]);
    return { y: y + leap * 0.11 };
  },
});
