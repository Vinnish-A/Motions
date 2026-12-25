// 咕咕嘎嘎。猛地弯腰低头，脸快碰到膝盖（咕咕）；整个人往后甩，仰头张嘴，两臂往后下方撑开，钉死一秒（嘎嘎）；
// 再慢慢把头压回来，低着头从下往上盯着人看。身子一直斜着，朝她自己的右前方，只有最后脸转回正面。
import { act, both, EASE, PENG, PRESS, ramp, smooth, SNAP, WHIP } from './stance.js';

const TILT = -0.5;       // 身子转开多少
// 翅膀往前一兜，抱在肚子前面，跟着身子折下去
const hug = { f: 'c', p: [0.22, -0.06, 0.62], e: [1, -0.3, -0.4], g: 'flat' };
const bent = { ...PENG, hy: TILT, cy: TILT - 0.1, ny: TILT - 0.1, y: -0.16, z: -0.2, hp: 1.15, cp: 1.95, np: 2.35, kneeL: 0.1, kneeR: 0.1, fwL: 0.3, fwR: 0.3, ...both(hug) };
const flung = { f: 'c', p: [0.74, -0.42, -0.42], e: [0.2, -0.5, -1], d: [0.8, -0.3, -0.35], n: [0, -1, 0.3], g: 'splay' };
const pinned = { ...flung, p: [0.5, -0.74, -0.46], d: [0.6, -0.62, -0.4] };
const back = { ...PENG, hy: TILT, cy: TILT, ny: TILT, y: -0.025, z: 0.02, bz: -0.14, hp: -0.1, cp: -0.42, np: -1.1, upL: 0.05, upR: 0.05, fwL: -0.2, fwR: -0.2, eyes: 2, ...both(flung) };
const glare = { ...PENG, hy: TILT * 0.8, cy: TILT * 0.7, ny: 0.02, y: -0.06, z: -0.08, hp: 0.3, cp: 0.66, np: 0.3, nr: 0.16, fwL: 0.1, fwR: 0.1, eyes: 2, ...both({ ...pinned, p: [0.46, -0.8, -0.2] }) };

const CUES = { gu: 0.42, ga: 0.76, press: 1.86, stare: 2.5, done: 3.6 };
export default act({
  code: 'P02', id: 'penguin_gugugaga', zh: '咕咕嘎嘎', dur: CUES.done, cues: CUES,
  keys: [
    [0, PENG], [CUES.gu, bent, { ...SNAP, in: 0.16 }],
    [CUES.ga, back, WHIP], [CUES.ga + 0.16, both(pinned), { ...SNAP, in: 0.16, hit: 0, back: 0 }],
    [CUES.stare, glare, PRESS], [3.5, PENG, EASE],
  ],
  face(t) {
    const caw = smooth(ramp(t, CUES.ga - 0.08, CUES.ga)) * (1 - smooth(ramp(t, CUES.press + 0.1, CUES.press + 0.4)));
    const low = smooth(ramp(t, CUES.press + 0.2, CUES.stare)) * (1 - smooth(ramp(t, 3.25, 3.5)));
    return { Fcl_MTH_A: 0.95 * caw, Fcl_BRW_Angry: 0.35 * low, up: 0.05 * low };
  },
});
