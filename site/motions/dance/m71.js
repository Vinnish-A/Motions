// M71 托马斯大回旋 Thomas Flare。摆个架势，俯身双手撑地，两腿叉开蹬起来，绕着手连转四圈，两拍一圈，髋一直不落地：
// 转到哪边，哪边的手就离地让腿过去，重心压到另一只手上；在前面坐低、两腿抬成 V 字，在后面肚子朝下，侧面一条腿高高甩起、一条腿低低扫过。
// 落回大叉腿撑地，收腿蹲起，抱臂定住。
import { score } from './score.js';

const { PI, sin, cos, max, min } = Math;
const ease = (x) => { x = max(0, min(1, x)); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const HIT = { in: 0.36, hit: 1.8, back: 0.07, wind: 0.05 }, BOB = { in: 0.3, hit: 1, back: 0.12, wind: 0 }, FLOW = { in: 0.75, hit: 0, back: 0, wind: 0 };
const cocky = { smile: 0.55, mouth: 0.05, lid: 0.05, brow: 0.15, eyes: 1, legL: null, legR: null, prop: 0, on: 0, bx: 0, bz: 0 };

// ---------- 转圈 ----------
const FROM = 3.7, RAMP = 0.6, TURNS = 4, TO = FROM + TURNS * 2 + RAMP, Z = 0.38, LEG = 0.752;   // LEG：腿伸得几乎笔直
// 身子在手的哪边：PI 在后面。两拍一圈，起步、收住各缓 0.6 拍
const around = (t) => {
  const u = max(0, min(TO - FROM, t - FROM)), end = TO - FROM - u;
  return PI + PI * (u < RAMP ? u * u / RAMP / 2 : end < RAMP ? TURNS * 2 - end * end / RAMP / 2 : u - RAMP / 2);
};
const down = { p: [0.17, 0.028, Z], e: [0.3, -0.2, -1], d: [0.5, 0, 0.85], n: [0, -1, 0] }, up = { p: [0.06, 1.0, Z + 0.2], e: [0.3, -0.2, -1], d: [0.1, 1, 0.3], n: [0, 0, 1] };
// 抬手从身子外侧绕上去，不从肩膀中间穿
const hand = (k, c = 0) => {
  const side = [0.78, 0.45, Z - 0.15 * c], h = { f: 'g', press: max(0, 1 - 4 * k), g: 'splay', ...Object.fromEntries(Object.keys(down).map((i) => [i, mix(down[i], up[i], k)])) };
  return { ...h, p: mix(mix(down.p, side, k), mix(side, up.p, k), k) };
};
// 从骨盆量的一条腿：wide 往外张多少，bend 往前抬多少，n 有多长
const leg = (wide, bend, n) => ({ f: 'b', toe: 0.75, p: [n * sin(wide), -n * cos(wide) * cos(bend), n * cos(wide) * sin(bend)] });
export const circle = (a) => {
  const c = cos(a), r = -sin(a), cc = c * c, tilt = 1.75 - 0.61 * c - 0.37 * cc + 0.11 * c * cc;
  const open = 0.65 - 0.24 * c + 0.41 * cc, fold = 0.23 + 0.22 * c + 0.06 * max(0, c) + 0.99 * cc, o = (0.49 + 0.52 * c) * r, f = (-0.6 - 0.24 * c) * r;   // o、f：两条腿一高一低差多少
  const low = (x) => ease(x / 0.5) * ease((0.3 - c) / 0.6), lowL = low(r), lowR = low(-r);   // 低着从背后扫过去的那条腿屈一点膝，不碰背后的书桌
  const lift = (x) => ease((x - 0.12) / 0.5);
  return {
    ...cocky, smile: 0.4, turn: 0, bx: tilt * r, bz: -tilt * c, prop: 1, on: max(-1, min(1, r / 0.3)),
    hp: -0.12 * max(0, c), cp: 0.1 * c, np: 0.45 * c, ny: -0.15 * r, L: hand(lift(-r), c), R: hand(lift(r), c),
    legL: leg(open - o, fold - f + 0.45 * lowL, LEG - 0.16 * lowL), legR: leg(open + o, fold + f + 0.45 * lowR, LEG - 0.16 * lowR),
  };
};
const straddle = { ...circle(PI), legL: null, legR: null, heelL: 0.5, heelR: 0.5, hp: 0, L: hand(0), R: hand(0) };
const crouch = { ...cocky, w: 0, x: 0, z: 0, y: -0.42, hp: 0.55, cp: 0.95, cy: 0, cr: 0, hy: 0, hr: 0, np: 0.1, ny: 0, nr: 0, heelL: 0.4, heelR: 0.4, kneeL: 0.35, kneeR: 0.35, upL: 0, upR: 0, fwL: 0.1, fwR: 0.1, L: hand(0), R: hand(0) };
const off = { f: 's', p: [0.3, -0.45, 0.75], e: [0.9, -0.3, -0.5], g: 'loose' };
// 开场的架势：重心压低，两臂张开
const ready = {
  ...cocky, turn: 0, w: 0.5, x: 0, z: 0, y: -0.2, hp: 0.12, hr: 0.04, hy: 0.1, cp: 0.12, cr: -0.06, cy: -0.1, np: 0.02, ny: 0, nr: 0.1, heelL: 0, heelR: 0, kneeL: 0.2, kneeR: 0.2, upL: 0.08, upR: 0.08, fwL: 0, fwR: 0,
  L: { f: 'c', p: [0.76, -0.12, 0.42], e: [0.5, -1, -0.4], n: [0, -0.5, 1], g: 'splay' }, R: { f: 'c', p: [0.72, 0.2, 0.42], e: [0.5, -1, -0.4], n: [0, -0.5, 1], g: 'splay' },
};
// 收势：两臂交叉抱胸，下巴一抬
const folded = {
  ...cocky, smile: 0.8, turn: 0.2, w: -0.6, x: 0, z: 0, y: -0.09, hp: -0.02, hr: 0.05, hy: 0, cp: -0.1, cr: 0.05, cy: -0.1, np: -0.1, ny: -0.1, nr: 0.14, heelL: 0.2, heelR: 0, kneeL: 0.12, kneeR: 0.05, upL: 0.08, upR: 0.08, fwL: 0.2, fwR: 0.2,
  L: { f: 'c', p: [-0.3, -0.16, 0.56], e: [1, -0.35, 0], g: 'fist' }, R: { f: 'c', p: [-0.3, -0.03, 0.68], e: [1, -0.35, 0], g: 'fist' },
};
export default score({
  code: 'M71', beats: 16,
  keys: [
    [0, ready, HIT], [1, { y: -0.24, np: 0.1 }, BOB], [1.5, { y: -0.14, cp: 0.05 }, FLOW], [2.5, crouch, { in: 0.95, hit: 0.4, back: 0, wind: 0 }], [3.5, straddle, FLOW],
    [12.7, straddle, FLOW], [13.2, { ...crouch, y: -0.36, cp: 0.6, L: off, R: off }, { in: 0.6, hit: 0, back: 0, wind: 0 }], [14, folded, { ...HIT, in: 0.6 }], [15, { y: -0.12, np: 0 }, BOB],
  ],
  flow: [[3.4, 12.75, 0.45, (t) => circle(around(t))]],
  steps: [
    [0, 'L', 0.3, 0, 0.4, { h: 0.08, d: 0.45 }], [0.02, 'R', 0.24, 0, 0.35, { h: 0.04, d: 0.4 }],
    [3.3, 'L', 0.5, -0.38, 0.5, { h: 0.06, d: 0.5 }], [3.5, 'R', 0.5, -0.38, 0.5, { h: 0.06, d: 0.5 }],
    [13.05, 'L', 0.2, -0.02, 0.3, { h: 0.08, d: 0.6 }], [13.15, 'R', 0.2, -0.02, 0.3, { h: 0.08, d: 0.6 }], [14, 'L', 0.16, 0.08, 0.4, { h: 0.06, d: 0.45 }],
  ],
});
