// M81 敦煌反弹琵琶，三拍子。三道弯：胯往一边送、胸往另一边、头再折回来；兰花指在胸前绕开，一高一低展成飞天；
// 吸起一条腿单脚立住，两手反到脑后，一手扶琴颈、一手拨弦，定格里拨三下；转一圈，换一边再来。
import { mirror, score, smooth } from './score.js';

const BEND = { in: 1.4, hit: 0.5, back: 0.03, wind: 0.03 }, FREEZE = { in: 0.95, hit: 1.4, back: 0.05, wind: 0.05 }, FLOW = { in: 1, hit: 0, back: 0, wind: 0 }, PLUCK = { in: 0.3, hit: 1.2, back: 0.1, wind: 0 };
const calm = { smile: 0.45, mouth: 0, lid: 0.28, brow: 0, eyes: 1 };
const bud = { f: 'c', p: [-0.1, -0.1, 0.62], e: [1, -0.4, 0], d: [-0.3, 0.9, 0.3], n: [-0.6, 0, 0.7], g: 'goggle' };
const low = { f: 'c', p: [-0.16, -0.36, 0.56], e: [1, -0.3, -0.2], d: [-0.8, -0.4, 0.3], n: [-0.1, -0.6, -0.8], g: 'goggle' };
// 起势：胯送到左边，双手叠在胸前
const start = { ...calm, w: 0.75, x: 0.045, z: 0, y: -0.09, hp: 0, hy: -0.12, hr: 0.2, cp: 0.02, cy: 0.05, cr: -0.16, np: 0.04, ny: -0.1, nr: 0.2, upL: 0, upR: 0.06, fwL: 0, fwR: 0, heelL: 0, heelR: 0.45, kneeL: 0.15, kneeR: 0.2, R: bud, L: low };
// 飞天：一手高高翻在头侧，一手低低托在胯外
const fly = {
  ...start, w: -0.75, x: -0.045, y: -0.12, hy: 0.15, hr: -0.22, cr: 0.18, cy: 0.12, cp: -0.05, np: -0.02, ny: 0.2, nr: -0.2, upL: 0.24, upR: 0, heelL: 0.45, heelR: 0, kneeL: 0.25, kneeR: 0.15,
  L: { f: 's', p: [0.4, 0.82, 0.12], e: [1, -0.2, 0], d: [0.35, 0.8, 0.1], n: [0.4, 0.7, 0.5], g: 'goggle' }, R: { f: 's', p: [0.66, -0.36, 0.3], e: [0.7, -0.2, -0.8], d: [0.85, 0.3, 0.25], n: [0, 0.6, 0.8], g: 'goggle' },
};
// 反弹：单脚立住。左手举在左肩后上方扶着琴颈，右肘抬高，手反到脖子后面拨弦
const strum = { f: 'h', p: [0.13, 0.05, -0.115], e: [1, 0.35, 0.2], d: [-0.85, 0.1, -0.35], n: [0.2, 0.4, 0.9], g: 'pinch' };
const pipa = {
  ...calm, w: 1.0, x: 0.03, z: 0, y: -0.07, hp: 0.02, hy: -0.18, hr: 0.2, cp: -0.03, cy: -0.12, cr: -0.24, np: 0.08, ny: 0.12, nr: 0.16, upL: 0.28, upR: 0.26, fwL: -0.15, fwR: -0.15, heelL: 0, heelR: 0, kneeL: 0.2, kneeR: 0.55,
  L: { f: 's', p: [0.5, 0.72, -0.24], e: [1, -0.1, 0.1], d: [-0.05, 0.95, -0.2], n: [-0.8, 0, -0.5], g: 'cup' }, R: strum,
};
const pluck = { y: -0.085, R: { ...strum, p: [0.155, 0.015, -0.125], d: [-0.8, -0.3, -0.4], g: 'splay' } }, back = { y: -0.07, R: strum };
const gather = { ...start, w: 0, x: 0, y: -0.06, hr: 0, hy: 0, cr: 0, cy: 0, nr: 0, ny: 0, np: 0.02, heelR: 0, kneeL: 0, kneeR: 0, L: { ...bud, p: [-0.06, -0.14, 0.6] }, R: { ...bud, p: [-0.02, -0.02, 0.62] } };
const fling = { ...gather, y: -0.05, upL: 0.15, upR: 0.15, L: { f: 's', p: [0.7, 0.45, 0.2], e: [0.8, -0.6, 0], d: [0.3, 0.9, 0.2], n: [-0.6, 0.1, 0.6], g: 'goggle' }, R: { f: 's', p: [0.62, 0.5, 0.05], e: [1, -0.4, 0], d: [-0.1, 0.9, 0.1], n: [-0.9, -0.1, 0.1], g: 'goggle' } };
const flip = (p) => mirror(p), plucks = (t, f) => [0, 1, 2].flatMap((i) => [[t + i, f(pluck), PLUCK], [t + i + 0.45, f(back), { in: 0.34, hit: 0, back: 0, wind: 0 }]]);
// 吸腿：膝盖往外提，脚背绷着停在另一条腿的膝盖边。[从哪拍到哪拍, 脚]
const LIFT = [[5.2, 6.05, 11.0, 11.9, 'R'], [17.2, 18.05, 22.4, 23.3, 'L']];
const SPIN = [12.2, 16.5];
const angle = (t) => t >= SPIN[1] ? 0 : 2 * Math.PI * smooth((t - SPIN[0]) / (SPIN[1] - SPIN[0]));
const tiny = [];
for (let i = 0; i < 8; i++) {
  const t = 12.65 + i * 0.52, s = i % 2 ? 'R' : 'L';
  tiny.push([t, s, 0.075, 0, 0.2, { d: 0.44, h: 0.03, toe: 0.1 }, i > 5 ? 2 * Math.PI : angle(t + 0.3)]);
}
export default score({
  code: 'M81', beats: 24,
  keys: [
    [0, start, BEND], [3, fly, BEND], [6, pipa, FREEZE], ...plucks(8, (p) => p), [11.5, fling, FLOW],
    [13.6, { ...gather, y: -0.02, upL: 0.2, L: { ...fly.L, p: [0.3, 0.88, 0.1] }, R: fly.R }, { in: 1.4, hit: 0, back: 0, wind: 0 }], [16.8, gather, FLOW], [18, flip(pipa), FREEZE], ...plucks(19.5, flip), [22.6, flip(fling), FLOW],
  ],
  steps: [[0, 'L', 0.1, 0, 0.25, { d: 0.6, h: 0.03 }], [0.05, 'R', 0.12, 0.05, 0.3, { d: 0.6, h: 0.04 }], [3, 'L', 0.12, 0.05, 0.3, { d: 0.6, h: 0.04 }], [2.45, 'R', 0.1, 0, 0.25, { d: 0.5, h: 0.03 }], [4.9, 'L', 0.075, 0, 0.2, { d: 0.6, h: 0.04 }], ...tiny],
  groove(t, p) {
    const a = angle(t);
    if (t > SPIN[0] && t < SPIN[1]) for (const [s, m] of [['L', 1], ['R', -1]]) {      // 两只脚各转各的，抬起来的时候才转
      let b = 0; for (const [at, side, , , , , to] of tiny) if (side === s) b += (to - b) * smooth((t - at + 0.42) / 0.4);
      const c = Math.cos(b), n = Math.sin(b), q = p[s], x = q.x * m;
      p[s] = { ...q, x: (x * c + q.z * n) * m, z: q.z * c - x * n, yaw: q.yaw + b * m };
    }
    for (const [u0, u1, d0, d1, s] of LIFT) {
      const k = smooth((t - u0) / (u1 - u0)) * (1 - smooth((t - d0) / (d1 - d0))); if (k <= 0) continue;
      const f = p[s], to = (x, y) => x + (y - x) * k;
      p[s] = { ...f, x: to(f.x, 0.05), y: to(f.y, 0.4), z: to(f.z, 0.09), yaw: to(f.yaw, 0.75), pitch: 0.8 * k, air: Math.min(1, k * 6) };
    }
    return { turn: a };
  },
});
