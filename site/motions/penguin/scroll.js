// 没事你继续刷吧。身子歪在一边，一只翅膀在胸前上上下下地刷，刷到下巴再刷下去；换一边再刷；
// 然后两只手轮着往头上甩，最后一只手平着伸出去钉住，原地一颠一颠，换一只手再来一遍。
import { hop, lift } from '../dance/score.js';
import { act, ARM, both, EASE, PENG, plank, SNAP, WHIP, wing } from './stance.js';

const { sin, PI } = Math;
// 刷：身子歪向 s 那边，对面那只手跟着翘，这边的手横在身前刷
const swipe = (s, own, far, o) => ({ ...PENG, ...plank(s * 0.14), x: s * 0.03, hy: -s * 0.22, cy: -s * 0.42, cr: -s * 0.12, ny: -s * 0.1, nr: -s * 0.16, [s > 0 ? 'L' : 'R']: own, [s > 0 ? 'R' : 'L']: far, ...o });
const brush = { ...ARM.belly, p: [-0.2, -0.66, 0.42], d: [-0.6, -0.75, 0.1] };
const veil = { f: 'h', p: [0.05, 0.03, 0.14], e: [0.9, -0.6, 0], d: [-0.75, 0.6, 0.1], n: [0, 0, -1], g: 'flat' };
// 甩：s 那只手举过头，另一只垂着
const toss = (s) => ({ ...PENG, ...plank(-s * 0.1), hy: s * 0.12, cy: s * 0.2, cr: -s * 0.1, ny: -s * 0.08, nr: s * 0.16, [s > 0 ? 'L' : 'R']: ARM.high, [s > 0 ? 'R' : 'L']: { ...wing, p: [0.32, -0.9, -0.14] }, [s > 0 ? 'upL' : 'upR']: 0.25 });
const pass = { ...both({ ...ARM.flick, p: [0.62, -0.2, 0.22] }), y: 0.0, np: -0.04 };
const point = (s, rest) => ({ ...PENG, hy: s * 0.18, cy: s * 0.26, cr: -s * 0.06, ny: -s * 0.12, nr: s * 0.12, [s > 0 ? 'L' : 'R']: ARM.level, [s > 0 ? 'R' : 'L']: rest });

const ON = 4.55, SWAP = 6.25, END = 7.5, BOB = 0.42;
export default act({
  code: 'P04', id: 'penguin_scroll', zh: '没事你继续刷吧', dur: END + 0.4, cues: { swipe: 0.42, toss: 2.35, point: ON, swap: SWAP },
  keys: [
    [0, PENG], [0.24, { ...PENG, ...both(ARM.low) }],
    [0.42, swipe(1, ARM.chest, ARM.high, { y: -0.09 })], [0.62, swipe(1, brush, wing)], [0.84, swipe(1, ARM.chest, ARM.chest)], [0.98, swipe(1, ARM.chin, wing, { y: -0.05 })], [1.12, swipe(1, ARM.belly, ARM.flick, { y: -0.07 })],
    [1.3, { ...PENG, ...both(ARM.low) }], [1.48, swipe(-1, veil, ARM.high, { y: -0.05 })],
    [1.68, swipe(-1, brush, ARM.low)], [1.9, swipe(-1, ARM.chest, ARM.level)], [2.04, swipe(-1, ARM.chin, ARM.flick, { y: -0.05 })], [2.18, swipe(-1, ARM.belly, ARM.low, { y: -0.03 })],
    [2.35, { ...PENG, ...both(ARM.low) }, WHIP], [2.54, toss(-1), WHIP], [2.84, pass], [2.98, toss(1), WHIP], [3.32, pass], [3.46, toss(-1), WHIP], [3.8, pass], [3.94, toss(1), WHIP], [4.28, pass],
    [4.41, { ...toss(-1), R: ARM.out }], [ON, point(-1, ARM.hip), WHIP],
    [SWAP - 0.2, { y: -0.09, hp: 0.12, cp: 0.12 }], [SWAP, { ...PENG, ...both(ARM.akimbo), y: 0 }, WHIP], [SWAP + 0.22, point(1, ARM.low), WHIP],
    [END + 0.25, PENG, EASE],
  ],
  groove(t, p) {
    const a = t > ON + 0.1 && t < ON + 0.1 + 3 * BOB ? t - ON - 0.1 : t > SWAP + 0.3 && t < SWAP + 0.3 + 2 * BOB ? t - SWAP - 0.3 : -1;
    const bob = a < 0 ? 0 : sin(PI * ((a / BOB) % 1)) ** 2;
    const up = hop(t, 0.1, 0.3) + hop(t, SWAP - 0.1, SWAP + 0.1);
    for (const side of ['L', 'R']) lift(p[side], up, { y: 0.05, pitch: 0.4 });
    return { y: 0.07 * up - 0.075 * bob, hp: 0.06 * bob, cp: 0.04 * bob, np: 0.05 * bob };
  },
});
