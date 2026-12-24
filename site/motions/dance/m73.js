// M73 街舞地板：先站着跳两个八拍步 Toprock（一脚交叉踏到身前、两臂甩开，收回来两臂抱胸），顺势蹲下去，双手撑地；
// 接一圈六步 Six-step：手撑着不动，两脚绕着手一步一拍走一整圈，肚子先朝下、转到朝上、再转回来，换边时一只手离地。
// 最后推地弹起来，侧身指着人定住。
import { mirror, score } from './score.js';

const { PI, sin, cos, max, min } = Math, TAU = PI * 2;
const ease = (x) => { x = max(0, min(1, x)); return x * x * (3 - 2 * x); }, mix = (a, b, k) => (Array.isArray(a) ? a.map((x, i) => x + (b[i] - x) * k) : a + (b - a) * k);
const THROW = { in: 0.4, hit: 1.6, back: 0.07, wind: 0.07 }, PULL = { in: 0.42, hit: 0.9, back: 0.07, wind: 0 }, SNAP = { in: 0.32, hit: 2, back: 0.06, wind: 0 }, BOB = { in: 0.3, hit: 1, back: 0.12, wind: 0 }, FLOW = { in: 0.6, hit: 0, back: 0, wind: 0 }, PUSH = { ...FLOW, in: 0.35 };
const cocky = { smile: 0.6, mouth: 0.1, lid: 0.05, brow: 0.15, eyes: 1, legL: null, legR: null, prop: 0, on: 0, bx: 0, bz: 0 };
// 右脚交叉踏到左前方，两臂往外甩，身子拧开
const cross = {
  ...cocky, turn: 0.12, w: -0.62, x: 0, z: 0, y: -0.12, hp: 0.05, hr: 0.05, hy: 0.35, cp: 0.05, cr: 0.08, cy: -0.3, np: 0, ny: 0, nr: 0.08, upL: 0.08, upR: 0.12, fwL: 0, fwR: 0, heelL: 0.45, heelR: 0, kneeL: 0.1, kneeR: 0.1,
  L: { f: 'c', p: [0.86, 0.05, 0.3], e: [0.3, -1, -0.3], n: [0, -0.3, 1], g: 'open_palm' }, R: { f: 'c', p: [0.84, 0.3, 0.12], e: [0.3, -1, -0.3], n: [0, -0.3, 1], g: 'open_palm' },
};
// 收回来：两臂交叉抱在胸前，弹一下
const hugged = { f: 'c', p: [-0.3, -0.12, 0.6], e: [1, -0.4, 0], g: 'fist' };
const back = { ...cocky, turn: 0, w: 0, x: 0, z: 0, y: -0.09, hp: 0.08, hr: 0, hy: 0, cp: 0.16, cr: 0, cy: 0, np: 0.02, ny: 0, nr: 0, upL: 0.04, upR: 0.04, fwL: 0.25, fwR: 0.25, heelL: 0.1, heelR: 0.1, kneeL: 0.05, kneeR: 0.05, L: hugged, R: { ...hugged, p: [-0.3, 0.0, 0.72] } };

// ---------- 六步 ----------
const START = 5, Z = 0.0, HAND = 0.17;                      // 第 5 拍摆好撑地，手撑在哪；右手抬起来以后往后挪一步再撑，腿好留在身前
const planted = { p: [HAND, 0.028, Z], e: [0.6, -0.5, -0.6], d: [0.5, 0, 0.85], n: [0, -1, 0] }, raised = { p: [0.42, 0.78, 0.12], e: [0.6, -1, -0.5], d: [0.4, 1, 0.2], n: [0, 0, 1] };
// 身子转到手的哪边：PI 在后面（肚子朝下），一拍走六十度，踩下去那一下快、停一停
const around = (t) => { const u = max(0, min(6, t - START)); return PI + (u - 0.09 * sin(TAU * u)) * PI / 3; };
// 抬手从身子外侧绕上去，不擦着膝盖
const hand = (up, z = Z) => {
  const from = [HAND, 0.028, z], side = [0.5, 0.3, 0.12], h = Object.fromEntries(Object.keys(planted).map((k) => [k, mix(planted[k], raised[k], up)]));
  return { ...h, f: 'g', press: max(0, 1 - 4 * up), g: 'splay', p: mix(mix(from, side, up), mix(side, raised.p, up), up) };
};
const sixstep = (t) => {
  const a = around(t), s = sin(a), c = cos(a), tilt = 1.2 - 0.12 * max(0, c), lift = (x) => ease((x - 0.1) / 0.45);
  return {
    ...cocky, smile: 0.5, turn: 0, bx: -tilt * s, bz: -tilt * c, prop: 1, on: max(-1, min(1, -s / 0.3 + 0.7 * ease(t - 10.2))),
    hp: -0.18 * max(0, c) + 0.15 * max(0, -c), cp: 0, hy: 0.25 * s, cy: 0.05 * s, np: 0.1 * c, heelL: 0.75 * ease(-c * 1.4 + 0.1), heelR: 0.75 * ease(-c * 1.4 + 0.1), kneeL: 0.2, kneeR: 0.2,
    L: hand(lift(s)), R: hand(lift(-s), t < 6.5 ? Z : -0.13),
  };
};
const plank = sixstep(START), lastly = sixstep(START + 6);
const crouch = { ...cocky, turn: 0, w: 0, x: 0, z: -0.05, y: -0.44, hp: 0.6, cp: 0.95, cy: 0, cr: 0, hy: 0, hr: 0, np: 0.2, ny: 0, nr: 0, heelL: 0.5, heelR: 0.5, kneeL: 0.35, kneeR: 0.35, upL: 0, upR: 0, fwL: 0.1, fwR: 0.1, L: hand(0), R: hand(0) };
const knee = { f: 's', p: [0.5, -0.4, 0.7], e: [0.9, -0.3, -0.5], g: 'loose' };
// 起来：侧身，右手直指着人
const point = {
  ...cocky, smile: 0.9, mouth: 0.3, turn: 0.1, w: -0.6, y: -0.13, z: 0.02, hp: 0.04, hy: 0.2, hr: 0.05, cy: 0.4, cp: 0.08, cr: 0.08, np: 0.02, ny: 0, nr: 0.14, upR: 0.06, fwR: 0.2, upL: 0.05, fwL: -0.1, heelL: 0.4, heelR: 0, kneeL: 0.1, kneeR: 0.05,
  R: { f: 's', p: [0.03, 0.08, 0.98], e: [0.6, -1, 0], d: [-0.02, 0.05, 1], n: [-0.4, -1, 0], g: 'point' }, L: { f: 'c', p: [0.36, -0.2, 0.3], e: [1, -0.2, -0.8], n: [-0.8, 0, -0.5], g: 'fist' },
};
export default score({
  code: 'M73', beats: 16,
  keys: [
    [0, cross, THROW], [0.5, { y: -0.15 }, BOB], [1, back, PULL], [2, mirror(cross), THROW], [2.5, { y: -0.15 }, BOB], [3, back, PULL], [3.4, { y: -0.03, cp: 0.05 }, FLOW],
    [4.2, crouch, { in: 0.8, hit: 0.4, back: 0, wind: 0 }], [5, plank, FLOW], [11.4, lastly, FLOW], 
    // 起身：右手先离地，再左手，膝盖后到，手不擦着小腿上来
    [11.65, { R: knee }, PUSH], [11.95, { L: knee }, PUSH], [12.1, { ...crouch, z: -0.12, kneeL: 0.2, kneeR: 0.15, L: knee, R: knee }, { in: 0.55, hit: 0, back: 0, wind: 0 }],
    [13, { ...back, y: 0, cp: -0.05, z: 0 }, { in: 0.6, hit: 1, back: 0, wind: 0 }], [14, point, SNAP], [15, { y: -0.165, np: 0.12 }, BOB], [15.5, { ...back, y: -0.04 }, FLOW],
  ],
  flow: [[4.7, 11.5, 0.35, sixstep]],
  steps: [
    [0, 'R', -0.12, 0.16, 0.5, { h: 0.1, d: 0.5 }], [1, 'R', 0.17, -0.04, 0.25, { d: 0.45 }], [2, 'L', -0.12, 0.16, 0.5, { h: 0.1, d: 0.5 }], [3, 'L', 0.17, -0.04, 0.25, { d: 0.45 }],
    [4.35, 'R', 0.2, -0.41, 0.15, { h: 0.05, d: 0.5 }], [4.6, 'L', 0.2, -0.41, 0.15, { h: 0.05, d: 0.5 }],
    // 一拍一步：左脚从身子底下穿到右前，右脚跟到右边，左脚迈到左边（肚子朝上）；右脚跨到左前，左脚收回后面，右脚从底下穿回后面
    [6, 'L', -0.2, 0.2, -0.6, { h: 0.05, d: 0.8 }], [7, 'R', 0.38, 0.16, 0.7, { h: 0.06, d: 0.8 }], [8, 'L', 0.24, 0.26, 0.35, { h: 0.06, d: 0.8 }],
    [9, 'R', -0.04, 0.24, -0.3, { h: 0.06, d: 0.8 }], [10, 'L', 0.3, -0.34, 0.6, { h: 0.06, d: 0.8 }], [11, 'R', 0.18, -0.42, 0.15, { h: 0.05, d: 0.8 }],
    [12.25, 'L', 0.17, -0.16, 0.2, { h: 0.06, d: 0.55 }], [12.4, 'R', 0.17, -0.16, 0.2, { h: 0.06, d: 0.55 }], [13.9, 'R', 0.2, 0.08, 0.2, { h: 0.08, d: 0.5 }], [14, 'L', 0.17, -0.1, 0.35, { h: 0.05, d: 0.45 }],
    [15.5, 'L', 0.17, -0.04, 0.25, { h: 0.04, d: 0.4 }],
  ],
});
