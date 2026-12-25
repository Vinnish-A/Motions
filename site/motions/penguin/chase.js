// 追给（新晋新星）。人往上蹦，手举高；人往下蹲，手在头边一翘。右边两下、左边两下；
// 然后两只前臂在胸前一搓，甩一只手出去，整个人倒向那边，一边一下；最后两手一翘、架起来、撑下去，歪着身子停住。
import { hop, lift } from '../dance/score.js';
import { act, ARM, both, EASE, PENG, plank, SNAP, WHIP, wing } from './stance.js';

const { exp } = Math;
const w = (s, own, far) => ({ [s > 0 ? 'L' : 'R']: own, [s > 0 ? 'R' : 'L']: far });
const up1 = (s) => ({ ...PENG, y: 0.03, np: -0.08, hy: s * 0.12, cy: s * 0.16, cr: s * 0.03, ny: -s * 0.1, ...w(s, ARM.flick, ARM.hip) });
const low1 = (s) => ({ ...PENG, ...plank(-s * 0.1), y: -0.13, hp: 0.12, cp: 0.1, np: 0.08, hy: s * 0.15, cy: s * 0.18, cr: -s * 0.12, ny: -s * 0.12, nr: s * 0.18, ...w(s, { ...ARM.high, p: [0.46, 0.78, 0.1] }, ARM.hip) });
const roll = (s) => ({ ...PENG, y: -0.02, cp: 0.05, np: 0.02, ...w(s, ARM.chest, { ...ARM.belly, p: [-0.24, -0.4, 0.56] }) });
const fling = (s, own = ARM.out) => ({ ...PENG, ...plank(-s * 0.16), x: -s * 0.035, y: -0.06, hy: s * 0.12, cy: s * 0.2, cr: -s * 0.1, ny: -s * 0.14, nr: -s * 0.1, ...w(s, own, ARM.low), [s > 0 ? 'heelL' : 'heelR']: 0.4 });
const cup = { f: 'h', p: [0.15, 0.05, 0.06], e: [1, -0.6, 0], d: [-0.35, 0.9, 0], n: [-0.9, 0, -0.3], g: 'flat' };      // 两手捧着头
const HOPS = [0.3, 0.8, 1.28, 1.76];
const LAST = 7.1;

export default act({
  code: 'P05', id: 'penguin_chase', zh: '追给（新晋新星）', dur: LAST + 1.15, cues: { hop: HOPS[0], roll: 2.55, w: 5.95, stop: LAST },
  keys: [
    [0, PENG], [0.14, { ...PENG, y: -0.12, hp: 0.12, cp: 0.12, ...both(ARM.hip) }],
    [0.36, up1(-1)], [0.58, low1(-1)], [0.86, up1(-1)], [1.08, low1(-1)], [1.32, up1(1)], [1.54, low1(1)], [1.8, up1(1)], [2.02, low1(1)],
    [2.26, { ...PENG, ...both({ ...ARM.flick, p: [0.18, -0.2, 0.5] }) }],
    [2.52, fling(-1), WHIP], [2.76, roll(1)], [2.98, fling(1), WHIP], [3.24, roll(-1)], [3.38, { ...PENG, y: -0.1, cp: 0.16, hp: 0.12, ...both(ARM.belly) }],
    [3.58, fling(-1, { ...ARM.out, p: [0.9, 0.38, 0.02] }), WHIP], [3.78, { ...PENG, ...both(cup) }],
    [3.98, { ...PENG, ...plank(0.1), y: -0.12, hp: 0.14, cp: 0.14, np: 0.12, nr: 0.24, ...both(wing) }], [4.2, { ...PENG, ...both(ARM.chest) }],
    [4.42, fling(1), WHIP], [4.68, roll(-1)], [4.94, fling(-1), WHIP], [5.16, { ...PENG, ...both(cup) }], [5.28, roll(1)],
    [5.46, fling(1, ARM.low), WHIP], [5.68, { ...PENG, cr: 0.1, cy: 0.15, nr: 0.1, L: ARM.high, R: ARM.out }], [5.9, { ...PENG, y: -0.12, cp: 0.24, hp: 0.14, np: 0.1, ...both(ARM.belly) }],
    [6.14, { ...PENG, y: 0.02, np: -0.1, ...both(ARM.flick) }, WHIP], [6.46, { ...PENG, ...plank(0.08), nr: 0.2, y: -0.05, ...both({ ...ARM.level, p: [0.62, -0.06, 0.12], e: [1, 0.1, -0.5] }) }],
    [6.68, { ...PENG, nr: 0.12, y: -0.03, ...both(ARM.akimbo) }], [6.88, { ...PENG, y: 0.02, ...both(ARM.flick) }],
    [LAST, { ...PENG, ...plank(-0.12), y: -0.03, hy: 0.1, cy: 0.16, cr: -0.08, ny: -0.12, nr: 0.22, L: ARM.hip, R: ARM.akimbo, eyes: 2 }, WHIP],
    [LAST + 1, PENG, EASE],
  ],
  groove(t, p) {
    let up = 0, sink = 0;
    for (const h of HOPS) { up += hop(t, h - 0.12, h + 0.16); sink += exp(-(((t - h - 0.2) / 0.05) ** 2)); }
    up += hop(t, 2.2, 2.44);
    for (const side of ['L', 'R']) lift(p[side], up, { y: 0.09, pitch: 0.45 });
    return { y: 0.1 * up - 0.04 * sink };
  },
});
