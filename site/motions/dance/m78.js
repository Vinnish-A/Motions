// M78 芭蕾，三拍子。立着脚尖碎步横移，手臂像天鹅翅膀一起一落；双手圆着举过头；
// 四位蹲一下，立起来吸腿转两圈，头留在正面最后才甩过去；侧过身抬后腿停成阿拉贝斯；收回来行礼。
import { score, smooth } from './score.js';

const BREATH = { in: 1.5, hit: 0, back: 0, wind: 0 }, WING = { in: 1.35, hit: 0.35, back: 0.03, wind: 0.02 }, UP = { in: 0.8, hit: 0.9, back: 0.03, wind: 0.04 }, HOLD = { in: 1.2, hit: 0.5, back: 0.03, wind: 0.03 };
const both = (h) => ({ L: h, R: h });
const face = { smile: 0.5, mouth: 0, lid: 0.08, brow: 0, eyes: 1 };
const tall = { ...face, w: 0, x: 0, z: 0, y: 0.085, hp: 0, hy: 0, hr: 0, cp: -0.05, cy: 0, cr: 0, np: -0.05, ny: 0, nr: 0, upL: 0, upR: 0, fwL: 0, fwR: 0, heelL: 0.9, heelR: 0.9, kneeL: 0.35, kneeR: 0.35 };
const low = { f: 'c', p: [-0.02, -0.74, 0.42], e: [1, 0.1, -0.2], d: [-0.6, -0.65, 0.25], n: [-0.4, 0.5, -0.8], g: 'relaxed' };       // 一位
const round = { f: 'c', p: [0.0, -0.2, 0.74], e: [1, -0.05, 0], d: [-0.9, 0, 0.25], n: [0, -0.1, -1], g: 'relaxed' };          // 胸前抱圆
const side = { f: 's', p: [0.86, -0.06, 0.3], e: [0, -0.5, -1], d: [0.85, -0.2, 0.3], n: [0, -0.4, 0.9], g: 'flat' };          // 二位
const crown = { f: 'h', p: [0.115, 0.31, 0.09], e: [1, 0, 0.15], d: [-0.8, 0.45, 0.05], n: [-0.4, -0.9, 0.1], g: 'relaxed' };     // 五位
// 翅膀：抬的时候手腕最后跟，手指垂着；落的时候手指翘着
const wing = (k, lean) => ({
  ...tall, cr: lean, nr: lean * 1.2, np: k > 0 ? -0.08 : 0.06, ny: lean * 1.5, cp: k > 0 ? -0.1 : 0, upL: 0.05, upR: 0.05,
  ...both(k > 0 ? { f: 's', p: [0.84, 0.36, 0.02], e: [0.3, -0.4, -1], d: [0.75, -0.55, 0.1], n: [-0.4, -0.8, 0.1], g: 'flat' } : { f: 's', p: [0.8, -0.4, 0.16], e: [0.3, 0.4, -1], d: [0.8, 0.45, 0.1], n: [0.3, -0.9, 0.1], g: 'flat' }),
});
const prep = { ...tall, w: 0.1, y: -0.13, heelL: 0, heelR: 0.35, cy: -0.25, cp: 0, np: 0, kneeL: 0.3, kneeR: 0.3, R: round, L: side };
const whirl = { ...tall, w: 1, y: 0.085, heelL: 0.85, heelR: 0, cp: -0.03, np: 0, cy: 0, ...both(round) };
const arabesque = {
  ...tall, w: 1, y: -0.015, z: 0.03, hp: 0.5, heelL: 0, heelR: 0, cp: 0.14, np: -0.12, kneeL: 0.05, kneeR: 0.1, lid: 0.12, upL: 0.1,
  L: { f: 's', p: [-0.05, 0.38, 0.9], e: [0.8, -0.7, 0], d: [0, 0.25, 1], n: [-0.1, -1, 0.1], g: 'flat' }, R: { f: 's', p: [0.88, 0.02, -0.3], e: [0, -0.5, -0.8], d: [0.9, -0.1, -0.3], n: [0, -1, 0.2], g: 'flat' },
};
const bow = { ...tall, w: 0, y: -0.09, heelL: 0, heelR: 0.3, hp: 0.06, cp: 0.12, np: 0.14, nr: 0.08, cr: 0.03, kneeL: 0.3, kneeR: 0.3, ...both(side) };
// 碎步：半拍一步，只离地一点点
const tiny = [], X = (t) => 0.2 * smooth((t - 2.6) / 5.4);
for (let i = 0; i < 12; i++) { const t = 2.9 + i * 0.46, s = i % 2 ? 'R' : 'L', x = X(t); tiny.push([t, s, s === 'L' ? 0.045 + x : 0.045 - x, s === 'L' ? 0.05 : -0.055, 0.4, { d: 0.4, h: 0.018, toe: 0 }]); }
// 左脚前掌当轴：转两圈，多出来的一截停成侧身，最后再转回正面
const PIVOT = [0.278, 0.174], SIDE = 1.2, FULL = 4 * Math.PI + SIDE;
const spun = (t) => t < 12.3 ? -0.0 : t < 17.6 ? FULL * smooth((t - 12.2) / 5.4 * 0.96 + 0.04) : SIDE * (1 - smooth((t - 20.7) / 1.3));
const near = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
export default score({
  code: 'M78', beats: 24,
  keys: [
    [0, { ...tall, ...both(low), y: 0.08 }, UP], [2.7, wing(1, 0.05), WING], [4.4, wing(-1, 0.06), WING], [6, wing(1, 0.05), WING], [7.5, wing(-1, 0.02), WING], [9, { ...tall, cp: -0.1, np: -0.1, upL: 0.16, upR: 0.16, ...both(crown) }, HOLD],
    [11.6, prep, { in: 1.1, hit: 0.3, back: 0.02, wind: 0 }], [12.75, whirl, UP], [17, { L: { ...round, p: [0.1, 0.05, 0.85], d: [-0.3, 0.1, 0.95], n: [-0.5, -0.8, 0] }, R: { f: 'c', p: [0.62, -0.05, 0.62], e: [0.4, -0.7, -0.6], d: [0.35, 0, 0.9], n: [-0.2, -0.9, 0.2], g: 'flat' } }, { in: 0.8, hit: 0, back: 0, wind: 0 }], [18, arabesque, HOLD], [20, { hp: 0.54, y: -0.01 }, BREATH], [21.6, bow, BREATH], [23.2, { ...tall, ...both(low), y: -0.03, heelL: 0.2, heelR: 0.2 }, BREATH],
  ],
  steps: [
    [0, 'L', 0.045, 0.05, 0.4, { d: 0.6, h: 0.02 }], [0, 'R', 0.045, -0.055, 0.4, { d: 0.6, h: 0.02 }], ...tiny,
    [11.4, 'L', 0.24, 0.07, 0.35, { d: 0.6, h: 0.03 }], [11.5, 'R', -0.06, -0.16, 0.5, { d: 0.7, h: 0.03 }], [22.1, 'R', -0.12, -0.15, 0.5, { d: 0.5, h: 0.02 }], [23.4, 'L', 0.045, 0.05, 0.4, { d: 0.5, h: 0.03 }], [23.8, 'R', 0.045, -0.055, 0.4, { d: 0.5, h: 0.03 }],
  ],
  groove(t, p) {
    const whole = spun(t), a = t < 12 ? 0 : near(whole), c = Math.cos(a), n = Math.sin(a);
    const lift = (u0, u1, d0, d1) => smooth((t - u0) / (u1 - u0)) * (1 - smooth((t - d0) / (d1 - d0)));
    const pass = lift(12.05, 12.9, 17, 18), rear = lift(17, 18.05, 20.4, 21.9), f = p.R, to = (x, u, v) => x + (u - x) * pass + (v - x) * rear;
    if (pass + rear > 0) p.R = { ...f, x: to(f.x, -0.19, -0.12), y: to(f.y, 0.46, 0.62), z: to(f.z, 0.1, -0.86), yaw: to(f.yaw, 1.05, 0.25), pitch: 1.25 * pass + 2.45 * rear, air: Math.min(1, (pass + rear) * 6) };
    if (a) for (const [s, m] of [['L', 1], ['R', -1]]) {
      const q = p[s], x = q.x * m - PIVOT[0], z = q.z - PIVOT[1];
      p[s] = { ...q, x: (PIVOT[0] + x * c + z * n) * m, z: PIVOT[1] + z * c - x * n, yaw: q.yaw + a * m };
    }
    // 留头：身子先走，头盯着正面，盯不住了再甩过去
    const m = whole % (2 * Math.PI), tail = -SIDE * 0.25 * smooth((t - 17) / 1) * (1 - smooth((t - 20.7) / 1.3));
    const spot = t < 12 || t > 17.6 ? tail : whole > 4 * Math.PI ? -Math.min(m, SIDE) * 0.25 : -Math.min(m, 1.25) + smooth((m - 1.5) / 3.2) * (1.25 + Math.min(1.25, 2 * Math.PI - m));
    return { turn: a, ny: spot };
  },
});
