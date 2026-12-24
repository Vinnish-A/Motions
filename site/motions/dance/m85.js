// M85 宿舍开心舞。侧身蹲着盯旁边的屏幕，拳头举过头一上一下地捶；胸前小碎拳；双臂冲开大甩；
// 架拳合到鼻子前；猛一回头对着人笑，一手高举一手横摆；绷不住了，转过去抱头蹲下。
import { mirror, score, stand } from './score.js';

const THUMP = { in: 0.36, hit: 1.7, back: 0.08, wind: 0.08 }, TICK = { in: 0.2, hit: 1.2, back: 0.08, wind: 0 }, FLOW = { in: 0.5, hit: 0, back: 0, wind: 0 }, TURN = { in: 0.62, hit: 1, back: 0.05, wind: 0.06 };
const SIDE = 0.62;
const raise = { f: 'c', p: [0.3, 0.9, 0.16], e: [1, -0.1, 0.1], d: [-0.1, 1, 0.1], n: [0, 0, 1], g: 'fist' }, pull = { f: 'c', p: [0.34, 0.22, 0.4], e: [0.8, -0.8, 0], d: [-0.1, 1, 0.15], n: [-0.3, 0, -1], g: 'fist' };
const watch = { turn: SIDE, hp: 0.12, cp: 0.22, ny: 0.22, np: 0.06, smile: 0.4, mouth: 0, eyes: 0, z: -0.03, kneeL: 0.05, kneeR: 0.05 };
const hammer = { ...watch, y: -0.17, w: 0.5, hr: 0.07, cy: -0.16, cr: 0.09, nr: 0.05, upL: 0.18, upR: 0, L: raise, R: pull };
const small = (k) => ({
  ...watch, y: k > 0 ? -0.12 : -0.09, w: 0.3 * k, hr: 0.06 * k, cy: 0.12 * k, cr: 0, nr: 0.06 * k, upL: 0.06, upR: 0.06,
  L: { f: 'c', p: [0.02, -0.2 + 0.15 * k, 0.52], e: [1, -0.5, 0], n: [-0.4, -1, 0], g: 'fist' }, R: { f: 'c', p: [0.02, -0.2 - 0.15 * k, 0.52], e: [1, -0.5, 0], n: [-0.4, -1, 0], g: 'fist' },
});
const hang = { ...watch, turn: 0.4, y: -0.22, w: -0.3, hr: -0.08, cp: 0.34, cy: 0, cr: 0, nr: 0, np: 0.16, upL: -0.05, upR: -0.05, L: { f: 's', p: [0.34, -0.86, 0.28], e: [0.7, 0, -1], g: 'loose' }, R: { f: 's', p: [0.34, -0.86, 0.28], e: [0.7, 0, -1], g: 'loose' } };
// 张开手掌往斜上方甩，左高右低，再换边
const burst = {
  turn: 0.22, w: 0.6, y: -0.05, hp: 0, hr: 0.09, hy: 0, cp: -0.1, cr: 0.16, cy: 0, nr: 0.08, ny: 0.1, np: -0.08, smile: 1, mouth: 0.55, upL: 0.24, upR: 0.1,
  L: { f: 's', p: [0.66, 0.74, 0.12], e: [0.6, -1, 0], n: [0, 0.1, 1], g: 'splay' }, R: { f: 's', p: [0.88, 0.32, 0.12], e: [0.2, -1, 0], n: [0, 0.1, 1], g: 'splay' },
};
const guard = { f: 'c', p: [0.36, -0.12, 0.3], e: [1, -0.45, -0.5], d: [-0.3, 1, 0.2], n: [-0.3, 0, -1], g: 'fist' };
const cock = { turn: 0.2, w: 0, y: -0.12, hp: 0.05, hr: 0, cp: 0.08, cr: 0, cy: 0, ny: 0.05, nr: 0, np: 0.06, smile: 0.5, mouth: 0, upL: 0.02, upR: 0.02, L: { ...guard, p: [0.62, 0.02, -0.04] }, R: { ...guard, p: [0.62, 0.02, -0.04] } };
const meet = { y: -0.17, cp: 0.2, np: 0.18, smile: 0.6, L: { f: 'h', p: [0.028, 0.02, 0.185], e: [1, -0.5, 0], d: [-0.1, 1, 0.05], n: [-1, 0, -0.1], g: 'fist' }, R: { f: 'h', p: [0.028, 0.02, 0.185], e: [1, -0.5, 0], d: [-0.1, 1, 0.05], n: [-1, 0, -0.1], g: 'fist' } };
const grin = {
  turn: -0.12, w: -0.7, y: -0.08, z: 0, hp: 0, hr: 0.09, hy: 0, cp: -0.02, cr: 0.12, cy: 0, ny: 0, nr: 0.16, np: -0.02, smile: 1, mouth: 1, eyes: 1, heelL: 0.35, upL: 0.3, upR: 0, kneeL: 0, kneeR: 0,
  L: { f: 's', p: [0.24, 0.96, 0.1], e: [1, -0.1, 0], n: [0, 0, 1], g: 'splay' }, R: { f: 'c', p: [-0.35, -0.55, 0.42], e: [1, 0, -0.2], n: [0, -1, 0.2], g: 'flat' },
};
const wipe = { w: 0.2, y: -0.1, cr: 0.05, nr: -0.08, heelL: 0, L: { ...grin.L, p: [0.42, 0.9, 0.1] }, R: { ...grin.R, p: [0.62, -0.62, 0.3] } };
const hide = {
  turn: 2.55, w: 0.1, y: -0.36, z: -0.05, hp: 0.42, hr: 0, cp: 0.72, cr: 0, cy: 0, ny: 0, nr: 0, np: 0.62, smile: 0.8, mouth: 0, eyes: 0, lid: 0.8, heelL: 0.12, heelR: 0.12, kneeL: 0.12, kneeR: 0.12, upL: 0.2, upR: 0.2,
  L: { f: 'h', p: [0.1, 0.17, -0.04], e: [1, 0.1, 0.5], d: [-0.6, 0.2, -0.7], n: [-0.8, -0.5, 0], g: 'cup' }, R: { f: 'h', p: [0.1, 0.17, -0.04], e: [1, 0.1, 0.5], d: [-0.6, 0.2, -0.7], n: [-0.8, -0.5, 0], g: 'cup' },
};
const swap = (p, more) => ({ ...p, w: -p.w, hr: -p.hr, cy: -p.cy, cr: -p.cr, nr: -p.nr, upL: p.upR, upR: p.upL, L: p.R, R: p.L, ...more });
export default score({
  code: 'M85', beats: 16,
  keys: [
    [0, { ...hammer, lid: 0, heelL: 0, heelR: 0 }, THUMP], [1, swap(hammer), THUMP], [2, hammer, THUMP], [3, swap(hammer, { y: -0.2 }), THUMP],
    ...[4, 4.5, 5, 5.5].map((t, i) => [t, small(i % 2 ? -1 : 1), TICK]),
    [6, hang, { in: 0.42, hit: 0.8, back: 0.05, wind: 0 }],
    [7, burst, { in: 0.46, hit: 1.8, back: 0.07, wind: 0.05 }], [8, swap(burst), THUMP], [9, { ...burst, y: -0.08 }, THUMP],
    [10, cock, THUMP], [11, meet, THUMP], [11.5, { y: -0.19 }, FLOW],
    [12, grin, { ...THUMP, in: 0.4, lead: { head: 0.22, hips: 0.12 } }], [12.5, wipe, { in: 0.34, hit: 0.6, back: 0.05, wind: 0 }], [13, { ...grin, y: -0.1 }, TICK],
    [14, hide, TURN], [14.5, { y: -0.33 }, TICK], [15, { y: -0.375 }, TICK], [15.45, { y: -0.3, lid: 0.4 }, FLOW],
  ],
  steps: [
    stand(0, 'L', SIDE, 0.17, 0.28), stand(0.02, 'R', SIDE, 0.17, 0.28, 0, { d: 0.42 }),
    stand(6.9, 'R', 0.2, 0.18, 0.2), stand(9.9, 'L', 0.15, 0.16, 0.2), stand(12, 'R', -0.12, 0.17, 0.2, 0, { d: 0.36 }),
    stand(13.7, 'L', 1.3, 0.1, 0.1, 0.05, { d: 0.42 }), stand(14.05, 'R', 2.55, 0.17, 0.24, 0, { d: 0.5 }), stand(14.4, 'L', 2.55, 0.17, 0.24, 0, { d: 0.34 }), stand(15.6, 'R', 1.35, 0.13, 0.1, 0, { d: 0.4 }),
  ],
});
